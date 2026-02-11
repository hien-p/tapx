import {
  initCetusSDK,
  d,
} from '@cetusprotocol/cetus-sui-clmm-sdk';
import type {
  CetusClmmSDK,
  Pool as CetusPool,
} from '@cetusprotocol/cetus-sui-clmm-sdk';
import type { Transaction } from '@mysten/sui/transactions';
import BN from 'bn.js';
import type { Pool } from '@/lib/swipebook/types';
import { SUI_NETWORK, DUMMY_SENDER } from './config';

// ---------------------------------------------------------------------------
// Cetus SDK singleton
// ---------------------------------------------------------------------------

let _sdk: CetusClmmSDK | null = null;

/**
 * Returns the singleton CetusClmmSDK instance, initialised for the current
 * network. The SDK internally resolves all necessary on-chain config IDs
 * (global config, pools, partner caps, etc.) so we do not need to specify them.
 */
export function getCetusSDK(): CetusClmmSDK {
  if (!_sdk) {
    _sdk = initCetusSDK({ network: SUI_NETWORK, wallet: DUMMY_SENDER });
  }
  return _sdk;
}

// ---------------------------------------------------------------------------
// Helpers: coin-type normalisation
// ---------------------------------------------------------------------------

/**
 * Normalise a coin type string by stripping the leading "0x" prefix zeros so
 * comparisons between our Pool config and the on-chain Cetus pool data work
 * reliably (e.g. "0x0000...0002::sui::SUI" vs "0x2::sui::SUI").
 */
function normaliseCoinType(ct: string): string {
  // Match the address part (hex after 0x), module, and name
  const match = ct.match(/^0x(0*)([0-9a-fA-F]+)(::.*)/);
  if (!match) return ct.toLowerCase();
  return `0x${match[2]}${match[3]}`.toLowerCase();
}

/**
 * Determine the a2b direction for a Cetus CLMM swap.
 *
 * In Cetus pools, coinTypeA and coinTypeB are the two coin types stored in the
 * pool object. a2b=true means we swap coinTypeA -> coinTypeB.
 *
 * For a "sell" (base -> quote) we need a2b=true when baseType === coinTypeA.
 * For a "buy" (quote -> base) we need the opposite direction.
 *
 * We determine the mapping by fetching the pool from the SDK and comparing coin
 * types, but also provide a synchronous helper that uses the fetched pool data.
 */
function determineA2B(
  cetusPool: CetusPool,
  pool: Pool,
  side: 'buy' | 'sell',
): boolean {
  const coinTypeA = normaliseCoinType(cetusPool.coinTypeA);
  const baseNorm = normaliseCoinType(pool.baseType);

  // Is base == coinTypeA?
  const baseIsCoinA = coinTypeA === baseNorm;

  if (side === 'sell') {
    // sell: base -> quote
    return baseIsCoinA; // a2b=true when base is coinA
  }
  // buy: quote -> base
  return !baseIsCoinA; // a2b=true when quote is coinA
}

// ---------------------------------------------------------------------------
// Estimate swap output
// ---------------------------------------------------------------------------

/**
 * Estimate the output of a swap using the Cetus SDK `preswap` method.
 * This does NOT submit a transaction; it simulates the swap off-chain using
 * the on-chain pool state (tick arrays, liquidity, sqrt price).
 *
 * @returns The estimated output amount and fee amount, both in human-readable
 *          units. Returns `{ output: 0, feeAmount: 0 }` when there is
 *          insufficient liquidity.
 */
export async function estimateSwapOutput(
  pool: Pool,
  side: 'buy' | 'sell',
  amount: number,
): Promise<{ output: number; feeAmount: number }> {
  try {
    const sdk = getCetusSDK();
    const cetusPool = await sdk.Pool.getPool(pool.address);

    const a2b = determineA2B(cetusPool, pool, side);

    // For sell (base->quote): input is base, byAmountIn=true
    // For buy (quote->base): input is quote, byAmountIn=true
    const inputDecimals = side === 'sell' ? pool.baseDecimals : pool.quoteDecimals;
    const outputDecimals = side === 'sell' ? pool.quoteDecimals : pool.baseDecimals;

    const rawAmount = new BN(d(amount).mul(d(10).pow(d(inputDecimals))).toFixed(0));

    const result = await sdk.Swap.preswap({
      pool: cetusPool,
      currentSqrtPrice: cetusPool.current_sqrt_price,
      coinTypeA: cetusPool.coinTypeA,
      coinTypeB: cetusPool.coinTypeB,
      decimalsA: a2b ? inputDecimals : outputDecimals,
      decimalsB: a2b ? outputDecimals : inputDecimals,
      a2b,
      byAmountIn: true,
      amount: rawAmount.toString(),
    });

    if (!result || result.isExceed) {
      return { output: 0, feeAmount: 0 };
    }

    const outputRaw = new BN(result.estimatedAmountOut);
    const feeRaw = new BN(result.estimatedFeeAmount);

    const output = Number(outputRaw.toString()) / Math.pow(10, outputDecimals);
    const feeAmount = Number(feeRaw.toString()) / Math.pow(10, inputDecimals);

    return { output, feeAmount };
  } catch {
    return { output: 0, feeAmount: 0 };
  }
}

// ---------------------------------------------------------------------------
// Build swap transaction
// ---------------------------------------------------------------------------

/**
 * Build a Cetus CLMM swap transaction that can be signed and executed by the
 * user's wallet.
 *
 * @param params.pool      Our Pool descriptor (from pools.ts)
 * @param params.side      'buy' (quote->base) or 'sell' (base->quote)
 * @param params.amount    Human-readable input amount
 * @param params.minOutput Human-readable minimum output (after slippage)
 * @param params.sender    Wallet address of the transaction sender
 * @returns A ready-to-sign Transaction object
 */
export async function buildSwapTransaction(params: {
  pool: Pool;
  side: 'buy' | 'sell';
  amount: number;
  minOutput: number;
  sender: string;
}): Promise<Transaction> {
  const { pool, side, amount, minOutput, sender } = params;
  const sdk = getCetusSDK();

  // Set sender so the SDK can resolve coin objects
  sdk.senderAddress = sender;

  const cetusPool = await sdk.Pool.getPool(pool.address);
  const a2b = determineA2B(cetusPool, pool, side);

  const inputDecimals = side === 'sell' ? pool.baseDecimals : pool.quoteDecimals;
  const outputDecimals = side === 'sell' ? pool.quoteDecimals : pool.baseDecimals;

  const rawAmount = new BN(d(amount).mul(d(10).pow(d(inputDecimals))).toFixed(0));
  const rawMinOutput = new BN(d(minOutput).mul(d(10).pow(d(outputDecimals))).toFixed(0));

  // For byAmountIn=true, amount_limit is the minimum output
  const amountLimit = rawMinOutput.toString();

  const tx = await sdk.Swap.createSwapTransactionPayload({
    pool_id: pool.address,
    coinTypeA: cetusPool.coinTypeA,
    coinTypeB: cetusPool.coinTypeB,
    a2b,
    by_amount_in: true,
    amount: rawAmount.toString(),
    amount_limit: amountLimit,
  });

  return tx;
}

// ---------------------------------------------------------------------------
// Utility functions
// ---------------------------------------------------------------------------

/**
 * Calculate minimum output with slippage tolerance (human-readable numbers).
 */
export function calculateMinOutput(
  estimatedOutput: number,
  slippagePercent: number,
): number {
  return estimatedOutput * (1 - slippagePercent / 100);
}

/**
 * Convert a human-readable amount to on-chain representation.
 * Used by queries that need raw u64 amounts.
 */
export function toOnChainAmount(amount: number, decimals: number): bigint {
  return BigInt(Math.round(amount * Math.pow(10, decimals)));
}

/**
 * Convert an on-chain u64 amount to human-readable.
 * Used by queries that return raw u64 amounts.
 */
export function fromOnChainAmount(amount: bigint, decimals: number): number {
  return Number(amount) / Math.pow(10, decimals);
}
