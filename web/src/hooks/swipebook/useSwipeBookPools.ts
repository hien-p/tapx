import { useQueries } from '@tanstack/react-query';
import type { Pool, PoolWithMarketData } from '@/lib/swipebook/types';
import { getSwipeBookPools } from '@/lib/cetus/pools';
import { getCetusSDK } from '@/lib/cetus/transactions';

/**
 * Convert a Cetus CLMM sqrt_price (X64 fixed-point) to a human-readable price.
 *
 * Formula: price = (sqrtPrice / 2^64)^2 * 10^(decimalsA - decimalsB)
 */
function sqrtPriceX64ToPrice(
  sqrtPriceStr: string,
  decimalsA: number,
  decimalsB: number,
): number {
  const sqrtPrice = BigInt(sqrtPriceStr);
  const Q64 = BigInt(1) << BigInt(64);
  const priceNum = Number(sqrtPrice) / Number(Q64);
  return priceNum * priceNum * Math.pow(10, decimalsA - decimalsB);
}

/**
 * Normalise a coin type string so leading-zero differences in the address
 * do not break equality checks.
 */
function normaliseCoinType(ct: string): string {
  const match = ct.match(/^0x(0*)([0-9a-fA-F]+)(::.*)/);
  if (!match) return ct.toLowerCase();
  return `0x${match[2]}${match[3]}`.toLowerCase();
}

/**
 * Fetch market data for a single Cetus CLMM pool.
 *
 * Derives the mid price from the pool's current_sqrt_price and approximates
 * bid/ask using the pool fee rate as an effective spread.
 */
async function fetchPoolMarketData(pool: Pool): Promise<PoolWithMarketData> {
  const sdk = getCetusSDK();
  const cetusPool = await sdk.Pool.getPool(pool.address);

  if (!cetusPool || !cetusPool.current_sqrt_price) {
    // Return zero-price entry so the UI can still render the pool card
    return {
      ...pool,
      midPrice: 0,
      bestBid: 0,
      bestAsk: 0,
      spread: 0,
      spreadPercent: 0,
      volume24h: 0,
      priceChange24h: 0,
      priceChangePercent24h: 0,
    };
  }

  // Determine whether our base coin maps to Cetus coinTypeA or coinTypeB.
  const coinTypeA = normaliseCoinType(cetusPool.coinTypeA);
  const baseNorm = normaliseCoinType(pool.baseType);
  const baseIsCoinA = coinTypeA === baseNorm;

  const decimalsA = baseIsCoinA ? pool.baseDecimals : pool.quoteDecimals;
  const decimalsB = baseIsCoinA ? pool.quoteDecimals : pool.baseDecimals;

  const rawPrice = sqrtPriceX64ToPrice(
    String(cetusPool.current_sqrt_price),
    decimalsA,
    decimalsB,
  );

  // rawPrice = price of coinA in units of coinB.
  // If base is coinA: midPrice (quote per base) = rawPrice
  // If base is coinB: midPrice (quote per base) = 1 / rawPrice
  const midPrice = baseIsCoinA ? rawPrice : (rawPrice > 0 ? 1 / rawPrice : 0);

  // Approximate bid/ask using the pool fee rate.
  const feeRateBps =
    typeof cetusPool.fee_rate === 'number'
      ? cetusPool.fee_rate
      : Number(cetusPool.fee_rate ?? 2500);
  const halfSpread = feeRateBps / 1_000_000 / 2;

  const bestBid = midPrice * (1 - halfSpread);
  const bestAsk = midPrice * (1 + halfSpread);
  const spread = bestAsk - bestBid;
  const spreadPercent = midPrice > 0 ? (spread / midPrice) * 100 : 0;

  return {
    ...pool,
    midPrice,
    bestBid,
    bestAsk,
    spread,
    spreadPercent,
    volume24h: 0,
    priceChange24h: 0,
    priceChangePercent24h: 0,
  };
}

/**
 * Hook to fetch market data for all SwipeBook pools using the Cetus CLMM SDK.
 */
export function useSwipeBookPools() {
  const pools = getSwipeBookPools();

  const results = useQueries({
    queries: pools.map((pool) => ({
      queryKey: ['pool-market-data', pool.poolKey],
      queryFn: () => fetchPoolMarketData(pool),
      refetchInterval: 10000,
      staleTime: 5000,
    })),
  });

  const isLoading = results.some((r) => r.isLoading);
  const error = results.find((r) => r.error)?.error;
  const poolsWithData = results
    .map((r) => r.data)
    .filter((p): p is PoolWithMarketData => p !== undefined);

  return {
    pools: poolsWithData,
    isLoading,
    error,
    refetch: () => results.forEach((r) => r.refetch()),
  };
}
