import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Pool, PoolWithMarketData } from '@/lib/swipebook/types';
import { getCetusSDK } from '@/lib/cetus/transactions';

/**
 * Convert a Cetus CLMM sqrt_price (X64 fixed-point) to a human-readable price.
 *
 * Formula: price = (sqrtPrice / 2^64)^2 * 10^(decimalsA - decimalsB)
 *
 * Note: Cetus stores coinTypeA and coinTypeB in a deterministic order which may
 * differ from our base/quote convention. The caller must account for this by
 * comparing coin types and inverting when necessary.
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
 * Normalise a coin type string so that leading-zero differences in the address
 * part do not break equality checks (e.g. "0x0002::sui::SUI" vs "0x2::sui::SUI").
 */
function normaliseCoinType(ct: string): string {
  const match = ct.match(/^0x(0*)([0-9a-fA-F]+)(::.*)/);
  if (!match) return ct.toLowerCase();
  return `0x${match[2]}${match[3]}`.toLowerCase();
}

/**
 * Fetch pool price data for a single pool using the Cetus CLMM SDK.
 *
 * Cetus CLMM pools do not have a traditional orderbook with discrete bids and
 * asks. Instead we derive the mid price from the pool's `current_sqrt_price`
 * and approximate the best bid / best ask using the pool's fee rate as an
 * effective half-spread.
 */
export function usePoolData(pool: Pool | null) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['pool-data', pool?.poolKey],
    queryFn: async () => {
      if (!pool) return null;

      const sdk = getCetusSDK();
      const cetusPool = await sdk.Pool.getPool(pool.address);

      if (!cetusPool || !cetusPool.current_sqrt_price) {
        throw new Error('Failed to fetch pool data from Cetus');
      }

      // Determine whether our base coin maps to Cetus coinTypeA or coinTypeB.
      const coinTypeA = normaliseCoinType(cetusPool.coinTypeA);
      const baseNorm = normaliseCoinType(pool.baseType);
      const baseIsCoinA = coinTypeA === baseNorm;

      // The raw price from sqrtPriceX64ToPrice gives price of coinA in terms
      // of coinB. If our base is coinA, that is already base-per-quote
      // (inverted from what we want — we want quote-per-base i.e. how much
      // quote for 1 base). If our base is coinB, the raw price IS
      // quote-per-base directly.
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

      // Approximate bid/ask spread using the pool fee rate.
      // Cetus fee_rate is stored in basis points * 100 (e.g. 2500 = 0.25%).
      // If fee_rate is unavailable, default to 0.3% (3000).
      const feeRateBps =
        typeof cetusPool.fee_rate === 'number'
          ? cetusPool.fee_rate
          : Number(cetusPool.fee_rate ?? 2500);
      const halfSpread = feeRateBps / 1_000_000 / 2; // Convert to fraction, halve

      const bestBid = midPrice * (1 - halfSpread);
      const bestAsk = midPrice * (1 + halfSpread);

      return {
        midPrice,
        bestBid,
        bestAsk,
      };
    },
    enabled: !!pool,
    refetchInterval: 5000,
    staleTime: 2000,
  });

  const poolWithData = useMemo((): PoolWithMarketData | null => {
    if (!pool || !data) return null;

    const spread = data.bestAsk - data.bestBid;
    const spreadPercent = data.midPrice > 0 ? (spread / data.midPrice) * 100 : 0;

    return {
      ...pool,
      midPrice: data.midPrice,
      bestBid: data.bestBid,
      bestAsk: data.bestAsk,
      spread,
      spreadPercent,
      volume24h: 0,
      priceChange24h: 0,
      priceChangePercent24h: 0,
    };
  }, [pool, data]);

  return {
    data: poolWithData,
    isLoading,
    error,
  };
}
