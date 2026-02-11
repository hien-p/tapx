import { useQuery } from '@tanstack/react-query';
import type { Pool, TradeIntent, TradePreview, TradeSide } from '@/lib/swipebook/types';
import { estimateSwapOutput } from '@/lib/cetus/transactions';

/**
 * Hook to calculate trade preview (estimated output, price impact, fees)
 * using the Cetus CLMM SDK preswap simulation.
 */
export function useTradePreview(
  pool: Pool | null,
  side: TradeSide | null,
  amount: number,
  slippageTolerance: number = 0.5,
) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['trade-preview', pool?.poolKey, side, amount],
    queryFn: async (): Promise<TradePreview | null> => {
      if (!pool || !side || amount <= 0) return null;

      // Use Cetus SDK preswap to estimate the output amount and fee.
      const estimate = await estimateSwapOutput(pool, side, amount);

      if (estimate.output <= 0) {
        throw new Error('Insufficient liquidity for this trade size');
      }

      const estimatedOutput = estimate.output;

      // Calculate estimated price (quote per base).
      // For buy: spending `amount` quote to receive `estimatedOutput` base.
      // For sell: spending `amount` base to receive `estimatedOutput` quote.
      const estimatedPrice =
        side === 'buy'
          ? amount / estimatedOutput // quote spent / base received
          : estimatedOutput / amount; // quote received / base spent

      // Minimum received after applying slippage tolerance.
      const minReceived = estimatedOutput * (1 - slippageTolerance / 100);

      // Price impact is hard to determine precisely from the Cetus preswap
      // result alone (would need the mid price to compare against). Set to 0
      // for now; the UI can compute it from the pool mid price if needed.
      const priceImpact = 0;

      // Fee from the Cetus preswap estimate (already in human-readable units).
      const estimatedFee = estimate.feeAmount;

      const intent: TradeIntent = {
        pool,
        side,
        amount,
        isBaseAmount: side === 'sell',
      };

      return {
        intent,
        estimatedPrice,
        estimatedReceived: estimatedOutput,
        estimatedFee,
        priceImpact,
        slippageTolerance,
        minReceived,
      };
    },
    enabled: !!pool && !!side && amount > 0,
    staleTime: 5000,
  });

  return {
    preview: data,
    isLoading,
    error,
  };
}
