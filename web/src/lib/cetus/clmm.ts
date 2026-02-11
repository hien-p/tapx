// Cetus CLMM (Concentrated Liquidity Market Maker) SDK wrapper.
// Provides a singleton SDK instance and convenience functions for querying
// pools, fetching user LP positions, collecting fees, and closing positions.
//
// IMPORTANT: The CLMM SDK bundles @mysten/sui v1.x Transaction types, but our
// project uses @mysten/sui v2.x. Transaction objects returned from the SDK are
// structurally identical at runtime, so they work fine when passed to dapp-kit's
// signTransaction(). We type transaction returns as `any` here and let the
// consuming hook cast them to the project's Transaction type.

import { initCetusSDK } from '@cetusprotocol/cetus-sui-clmm-sdk';
import type {
  Position,
  Pool as CetusClmmPool,
  CollectFeesQuote,
} from '@cetusprotocol/cetus-sui-clmm-sdk';
import { SUI_NETWORK } from './config';

// ---------------------------------------------------------------------------
// Re-export types for consumers (aliased to avoid conflicts with project types)
// ---------------------------------------------------------------------------

export type ClmmPosition = Position;
export type ClmmPool = CetusClmmPool;
export type { CollectFeesQuote };

// ---------------------------------------------------------------------------
// Singleton SDK
// ---------------------------------------------------------------------------

/** The SDK instance type, inferred from initCetusSDK. */
type CetusClmmSDK = ReturnType<typeof initCetusSDK>;

let _clmmSDK: CetusClmmSDK | null = null;

/**
 * Returns the singleton CetusClmmSDK instance, initialised for the current
 * network (`testnet` or `mainnet`).
 */
export function getClmmSDK(): CetusClmmSDK {
  if (!_clmmSDK) {
    _clmmSDK = initCetusSDK({ network: SUI_NETWORK });
  }
  return _clmmSDK;
}

// ---------------------------------------------------------------------------
// Pool queries
// ---------------------------------------------------------------------------

/**
 * Fetch a single CLMM pool by its on-chain object ID.
 *
 * @param poolId - The Sui object ID of the pool (0x...).
 * @param forceRefresh - When `true`, bypasses any SDK-level cache.
 * @returns The pool object, or throws if not found.
 */
export async function getClmmPool(poolId: string): Promise<ClmmPool> {
  const sdk = getClmmSDK();
  const pool = await sdk.Pool.getPool(poolId, true);
  return pool;
}

/**
 * Fetch multiple CLMM pools. If `poolIds` is provided, only those pools are
 * returned; otherwise all pools are fetched (may be slow on mainnet).
 *
 * @param poolIds - Optional array of pool object IDs to fetch.
 * @returns Array of pool objects.
 */
export async function getClmmPools(poolIds?: string[]): Promise<ClmmPool[]> {
  const sdk = getClmmSDK();
  const pools = await sdk.Pool.getPools(poolIds);
  return pools;
}

// ---------------------------------------------------------------------------
// Position queries
// ---------------------------------------------------------------------------

/**
 * Fetch all CLMM LP positions owned by the given wallet address.
 *
 * @param address - The Sui wallet address (0x...).
 * @param poolIds - Optional pool ID filter. When provided, only positions in
 *   the specified pools are returned.
 * @returns Array of Position objects.
 */
export async function getUserPositions(
  address: string,
  poolIds?: string[],
): Promise<ClmmPosition[]> {
  const sdk = getClmmSDK();
  const positions = await sdk.Position.getPositionList(address, poolIds);
  return positions;
}

/**
 * Batch-fetch uncollected fee quotes for multiple positions.
 *
 * @param positionIds - Array of position object IDs.
 * @returns A map from position ID to its fee quote (amounts of coinA and coinB).
 */
export async function getPositionFees(
  positionIds: string[],
): Promise<Record<string, CollectFeesQuote>> {
  const sdk = getClmmSDK();
  const fees = await sdk.Position.batchFetchPositionFees(positionIds);
  return fees;
}

// ---------------------------------------------------------------------------
// Transaction builders
// ---------------------------------------------------------------------------

/**
 * Build an unsigned transaction to collect accumulated fees from a CLMM
 * position.
 *
 * @param params.poolId - The pool object ID.
 * @param params.posId - The position object ID.
 * @param params.coinTypeA - Full coin type of the pool's token A.
 * @param params.coinTypeB - Full coin type of the pool's token B.
 * @returns An unsigned Transaction (typed as `any` due to SDK v1/v2 mismatch).
 */
export async function collectFees(params: {
  poolId: string;
  posId: string;
  coinTypeA: string;
  coinTypeB: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
}): Promise<any> {
  const sdk = getClmmSDK();
  const tx = await sdk.Position.collectFeeTransactionPayload({
    pool_id: params.poolId,
    pos_id: params.posId,
    coinTypeA: params.coinTypeA,
    coinTypeB: params.coinTypeB,
  });
  return tx;
}

/**
 * Build an unsigned transaction to close a CLMM position. This removes all
 * remaining liquidity, collects fees, and claims any rewarder emissions.
 *
 * @param params.poolId - The pool object ID.
 * @param params.posId - The position object ID.
 * @param params.coinTypeA - Full coin type of the pool's token A.
 * @param params.coinTypeB - Full coin type of the pool's token B.
 * @param params.rewarderCoinTypes - Optional array of rewarder coin types to
 *   claim. Defaults to an empty array (no rewarder claims).
 * @returns An unsigned Transaction (typed as `any` due to SDK v1/v2 mismatch).
 */
export async function closePosition(params: {
  poolId: string;
  posId: string;
  coinTypeA: string;
  coinTypeB: string;
  rewarderCoinTypes?: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
}): Promise<any> {
  const sdk = getClmmSDK();
  const tx = await sdk.Position.closePositionTransactionPayload({
    pool_id: params.poolId,
    pos_id: params.posId,
    coinTypeA: params.coinTypeA,
    coinTypeB: params.coinTypeB,
    min_amount_a: '0',
    min_amount_b: '0',
    collect_fee: true,
    rewarder_coin_types: params.rewarderCoinTypes ?? [],
  });
  return tx;
}
