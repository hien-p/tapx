import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { SuiJsonRpcClient } from '@mysten/sui/jsonRpc';
import type { Pool, TradeSide, TradeResult } from '@/lib/swipebook/types';
import {
  estimateSwapOutput,
  buildSwapTransaction,
  calculateMinOutput,
} from '@/lib/cetus/transactions';
import { getUserFriendlyError } from '@/lib/cetus/tx-utils';

interface ExecuteTradeParams {
  pool: Pool;
  side: TradeSide;
  amount: number; // Human-readable amount
  estimatedOutput: number; // Human-readable estimated output (fallback)
  slippagePercent: number; // e.g., 0.5 for 0.5%
}

/**
 * Hook for executing trades on Cetus CLMM pools.
 *
 * Uses sign-only via wallet + direct RPC execution to bypass
 * the wallet's backend proxy which can return 502 on testnet.
 */
export function useTradeExecution() {
  const currentAccount = useCurrentAccount();
  const dAppKit = useDAppKit();
  const suiClient = useCurrentClient() as SuiJsonRpcClient;
  const queryClient = useQueryClient();

  const { mutate, mutateAsync, isPending, error, reset } = useMutation({
    mutationFn: async (params: ExecuteTradeParams): Promise<TradeResult> => {
      const { pool, side, amount, slippagePercent } = params;

      if (!currentAccount) {
        throw new Error('Wallet not connected');
      }

      // Pre-check: estimate real output from Cetus preswap.
      // This catches "no liquidity" BEFORE prompting the wallet popup.
      const estimate = await estimateSwapOutput(pool, side, amount);

      if (estimate.output <= 0) {
        throw new Error(
          'Not enough liquidity in the pool. Try a smaller amount or different pair.',
        );
      }

      // Use the real estimated output for minOut (more accurate than fallback).
      const minOut = calculateMinOutput(estimate.output, slippagePercent);

      // Build the Cetus swap transaction.
      const tx = await buildSwapTransaction({
        pool,
        side,
        amount,
        minOutput: minOut,
        sender: currentAccount.address,
      });

      // Sign via wallet (1 prompt), then execute directly via Sui RPC.
      // This bypasses the wallet's backend proxy which can return 502.
      const signed = await dAppKit.signTransaction({ transaction: tx });
      const result = await suiClient.executeTransactionBlock({
        transactionBlock: signed.bytes,
        signature: signed.signature,
        options: { showEffects: true },
      });

      if (!result.digest) {
        throw new Error('Transaction submitted but no digest returned');
      }

      const effects = result.effects;
      if (effects?.status?.status === 'failure') {
        throw new Error(effects.status.error || 'Transaction failed on-chain');
      }

      return {
        success: true,
        digest: result.digest,
        timestamp: Date.now(),
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-balance'] });
      queryClient.invalidateQueries({ queryKey: ['pool-market-data'] });
    },
    onError: (err) => {
      console.error('Trade failed:', getUserFriendlyError(err));
    },
  });

  return {
    executeTrade: mutate,
    executeTradeAsync: mutateAsync,
    isPending,
    error: error ? new Error(getUserFriendlyError(error)) : null,
    reset,
  };
}
