// Cetus swap wrapper — Aggregator on mainnet, direct CLMM on testnet.
// The Aggregator SDK has no indexed pools on testnet, so we fall back to
// the CLMM SDK for direct pool swaps when running on testnet.

import { AggregatorClient, Env } from '@cetusprotocol/aggregator-sdk';
import { Transaction } from '@mysten/sui/transactions';
import BN from 'bn.js';
import { SUI_NETWORK } from './config';
import type { Pool } from '@/lib/swipebook/types';
import {
  estimateSwapOutput,
  buildSwapTransaction,
  calculateMinOutput,
} from './transactions';

// ---------------------------------------------------------------------------
// Singleton Aggregator client
// ---------------------------------------------------------------------------

let _aggregatorClient: AggregatorClient | null = null;

export function getAggregatorClient(): AggregatorClient {
  if (!_aggregatorClient) {
    const env = SUI_NETWORK === 'mainnet' ? Env.Mainnet : Env.Testnet;
    _aggregatorClient = new AggregatorClient({ env });
  }
  return _aggregatorClient;
}

// ---------------------------------------------------------------------------
// Route finding
// ---------------------------------------------------------------------------

export interface RoutePath {
  provider: string;
  inputAmount: string;
  outputAmount: string;
  percentage: number;
}

export interface SwapRoute {
  routerData: unknown;
  amountIn: string;
  amountOut: string;
  paths: RoutePath[];
  insufficientLiquidity: boolean;
}

/**
 * Find the best swap route across all available DEXes.
 * Uses the Cetus Aggregator to route through Cetus, DeepBook, Turbos, etc.
 */
export async function findBestRoute(
  fromCoinType: string,
  toCoinType: string,
  amount: number,
  inputDecimals: number,
): Promise<SwapRoute> {
  const client = getAggregatorClient();
  const rawAmount = new BN(Math.floor(amount * 10 ** inputDecimals).toString());

  const router = await client.findRouters({
    from: fromCoinType,
    target: toCoinType,
    amount: rawAmount,
    byAmountIn: true,
  });

  if (!router) {
    return {
      routerData: null,
      amountIn: rawAmount.toString(),
      amountOut: '0',
      paths: [{ provider: 'None', inputAmount: '0', outputAmount: '0', percentage: 100 }],
      insufficientLiquidity: true,
    };
  }

  return {
    routerData: router,
    amountIn: router.amountIn.toString(),
    amountOut: router.amountOut.toString(),
    paths: extractRoutePaths(router),
    insufficientLiquidity: router.insufficientLiquidity,
  };
}

/**
 * Find the best route for a pool swap (convenience wrapper).
 * On testnet: uses the CLMM SDK directly (no aggregator pools indexed).
 * On mainnet: uses the Aggregator SDK for multi-hop routing.
 */
export async function findPoolSwapRoute(
  pool: Pool,
  side: 'buy' | 'sell',
  amount: number,
): Promise<SwapRoute> {
  // ── Testnet: direct CLMM swap (aggregator has no testnet pools) ──
  if (SUI_NETWORK === 'testnet') {
    const inputDecimals = side === 'buy' ? pool.quoteDecimals : pool.baseDecimals;
    const outputDecimals = side === 'buy' ? pool.baseDecimals : pool.quoteDecimals;
    const rawAmountIn = Math.floor(amount * 10 ** inputDecimals).toString();

    const { output, feeAmount } = await estimateSwapOutput(pool, side, amount);

    if (output <= 0) {
      return {
        routerData: { _clmmDirect: true, pool, side, amount },
        amountIn: rawAmountIn,
        amountOut: '0',
        paths: [{ provider: 'Cetus CLMM', inputAmount: '0', outputAmount: '0', percentage: 100 }],
        insufficientLiquidity: true,
      };
    }

    const rawAmountOut = Math.floor(output * 10 ** outputDecimals).toString();

    return {
      routerData: { _clmmDirect: true, pool, side, amount, estimatedOutput: output, feeAmount },
      amountIn: rawAmountIn,
      amountOut: rawAmountOut,
      paths: [{
        provider: 'Cetus CLMM',
        inputAmount: rawAmountIn,
        outputAmount: rawAmountOut,
        percentage: 100,
      }],
      insufficientLiquidity: false,
    };
  }

  // ── Mainnet: Aggregator for optimal multi-hop routing ──
  const fromType = side === 'buy' ? pool.quoteType : pool.baseType;
  const toType = side === 'buy' ? pool.baseType : pool.quoteType;
  const inputDecimals = side === 'buy' ? pool.quoteDecimals : pool.baseDecimals;

  return findBestRoute(fromType, toType, amount, inputDecimals);
}

// ---------------------------------------------------------------------------
// Transaction building
// ---------------------------------------------------------------------------

/**
 * Build a swap transaction using the Aggregator's fastRouterSwap.
 * Returns an unsigned Transaction ready for wallet signing.
 */
export async function buildAggregatorSwapTx(
  route: SwapRoute,
  slippage: number,
  sender?: string,
): Promise<Transaction> {
  if (!route.routerData) {
    throw new Error('No route data available — insufficient liquidity');
  }

  // ── Testnet: build direct CLMM swap transaction ──
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rd = route.routerData as any;
  if (rd._clmmDirect) {
    const slippagePercent = slippage * 100; // e.g. 0.01 → 1%
    const minOutput = calculateMinOutput(rd.estimatedOutput, slippagePercent);
    const tx = await buildSwapTransaction({
      pool: rd.pool,
      side: rd.side,
      amount: rd.amount,
      minOutput,
      sender: sender ?? '0x0',
    });
    // The CLMM SDK returns its own Transaction type — cast for compatibility.
    return tx as unknown as Transaction;
  }

  // ── Mainnet: Aggregator multi-hop swap ──
  const client = getAggregatorClient();
  const txb = new Transaction();

  // Cast to bridge @mysten/sui v1 (aggregator SDK) ↔ v2 (project) type mismatch.
  // Runtime behavior is identical — only TS private field declarations differ between versions.
  /* eslint-disable @typescript-eslint/no-explicit-any */
  await client.fastRouterSwap({
    router: route.routerData as any,
    slippage,
    txb: txb as any,
    refreshAllCoins: true,
  });
  /* eslint-enable @typescript-eslint/no-explicit-any */

  return txb;
}

// ---------------------------------------------------------------------------
// Route visualization helpers
// ---------------------------------------------------------------------------

/**
 * Extract human-readable route path information from router data.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractRoutePaths(router: any): RoutePath[] {
  try {
    if (!router?.paths || !Array.isArray(router.paths)) {
      return [{ provider: 'Cetus', inputAmount: '0', outputAmount: '0', percentage: 100 }];
    }

    // Aggregate by provider — the router may split a single trade across
    // multiple hops through the same DEX, inflating per-hop amounts.
    // We aggregate by provider and normalise to 100%.
    const providerMap = new Map<string, { inputAmount: bigint; outputAmount: bigint }>();

    for (const path of router.paths) {
      const provider = path.provider ?? path.label ?? 'Unknown';
      const inputAmount = BigInt(path.amountIn?.toString() ?? '0');
      const outputAmount = BigInt(path.amountOut?.toString() ?? '0');
      const existing = providerMap.get(provider);
      if (existing) {
        existing.inputAmount += inputAmount;
        existing.outputAmount += outputAmount;
      } else {
        providerMap.set(provider, { inputAmount, outputAmount });
      }
    }

    // Use the sum of all aggregated inputs as the denominator for percentage.
    let totalInput = 0n;
    for (const v of providerMap.values()) totalInput += v.inputAmount;
    if (totalInput === 0n) totalInput = 1n;

    const paths: RoutePath[] = [];
    for (const [provider, v] of providerMap) {
      const pct = Math.round(Number((v.inputAmount * 100n) / totalInput));
      paths.push({
        provider,
        inputAmount: v.inputAmount.toString(),
        outputAmount: v.outputAmount.toString(),
        percentage: Math.min(pct, 100), // safety cap
      });
    }

    // Sort by percentage descending
    paths.sort((a, b) => b.percentage - a.percentage);

    return paths.length > 0 ? paths : [{ provider: 'Cetus', inputAmount: '0', outputAmount: '0', percentage: 100 }];
  } catch {
    return [{ provider: 'Cetus', inputAmount: '0', outputAmount: '0', percentage: 100 }];
  }
}

/**
 * Calculate savings compared to a single-DEX route.
 * Returns the percentage improvement of the aggregated route.
 */
export function calculateRouteSavings(
  aggregatedOutput: string,
  singleDexOutput: string,
): number {
  const agg = Number(aggregatedOutput);
  const single = Number(singleDexOutput);
  if (single <= 0) return 0;
  return ((agg - single) / single) * 100;
}
