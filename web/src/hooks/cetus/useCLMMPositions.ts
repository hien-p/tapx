"use client";

import { useState, useCallback, useEffect, useRef } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { SuiJsonRpcClient } from '@mysten/sui/jsonRpc';
import {
  getUserPositions,
  getPositionFees,
  collectFees,
  closePosition,
} from '@/lib/cetus/clmm';
import type { ClmmPosition, CollectFeesQuote } from '@/lib/cetus/clmm';
import { getUserFriendlyError } from '@/lib/cetus/tx-utils';

// ---------------------------------------------------------------------------
// Hook return type
// ---------------------------------------------------------------------------

interface UseCLMMPositionsReturn {
  /** Current list of user's CLMM LP positions */
  positions: ClmmPosition[];
  /** Map from position ID to its uncollected fee quote */
  fees: Record<string, CollectFeesQuote>;
  /** True while any async operation (fetch / sign / execute) is in progress */
  isLoading: boolean;
  /** Last error message, or null */
  error: string | null;
  /** Collect accumulated fees from a position. Prompts wallet signing. */
  collectPositionFees: (
    poolId: string,
    posId: string,
    coinTypeA: string,
    coinTypeB: string,
  ) => Promise<string | null>;
  /** Close a position entirely (remove liquidity, collect fees, claim rewards). Prompts wallet signing. */
  closePositionFull: (
    poolId: string,
    posId: string,
    coinTypeA: string,
    coinTypeB: string,
    rewarderCoinTypes?: string[],
  ) => Promise<string | null>;
  /** Manually re-fetch the user's positions and fees */
  refreshPositions: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Hook implementation
// ---------------------------------------------------------------------------

/**
 * React hook wrapping Cetus CLMM position SDK functions with wallet signing
 * via `@mysten/dapp-kit-react`.
 *
 * Positions and their uncollected fees are fetched on mount (when a wallet is
 * connected) and automatically refreshed after every mutation (collect fees /
 * close position).
 */
export function useCLMMPositions(): UseCLMMPositionsReturn {
  const currentAccount = useCurrentAccount();
  const dAppKit = useDAppKit();
  const suiClient = useCurrentClient() as SuiJsonRpcClient;

  const [positions, setPositions] = useState<ClmmPosition[]>([]);
  const [fees, setFees] = useState<Record<string, CollectFeesQuote>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Track mounted state to avoid state updates after unmount
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // -------------------------------------------------------------------
  // Fetch positions + fees
  // -------------------------------------------------------------------

  const refreshPositions = useCallback(async () => {
    if (!currentAccount?.address) return;
    try {
      const list = await getUserPositions(currentAccount.address);
      if (mountedRef.current) {
        setPositions(list);
      }

      // Batch-fetch fees for all positions
      if (list.length > 0) {
        const positionIds = list.map((p) => p.pos_object_id);
        const feeQuotes = await getPositionFees(positionIds);
        if (mountedRef.current) {
          setFees(feeQuotes);
        }
      } else if (mountedRef.current) {
        setFees({});
      }
    } catch (err) {
      console.error('Failed to fetch CLMM positions:', err);
    }
  }, [currentAccount?.address]);

  // Auto-fetch on mount / account change
  useEffect(() => {
    if (currentAccount?.address) {
      refreshPositions();
    } else {
      setPositions([]);
      setFees({});
    }
  }, [currentAccount?.address, refreshPositions]);

  // -------------------------------------------------------------------
  // Internal: sign + execute a transaction, return digest
  // -------------------------------------------------------------------

  const signAndExecute = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async (tx: any): Promise<string> => {
      if (!currentAccount) {
        throw new Error('Wallet not connected');
      }

      // Sign via wallet (1 prompt)
      const signed = await dAppKit.signTransaction({ transaction: tx });

      // Execute directly via Sui RPC (bypasses wallet backend proxy)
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

      return result.digest;
    },
    [currentAccount, dAppKit, suiClient],
  );

  // -------------------------------------------------------------------
  // Collect fees
  // -------------------------------------------------------------------

  const collectPositionFees = useCallback(
    async (
      poolId: string,
      posId: string,
      coinTypeA: string,
      coinTypeB: string,
    ): Promise<string | null> => {
      setError(null);
      setIsLoading(true);
      try {
        const tx = await collectFees({ poolId, posId, coinTypeA, coinTypeB });

        if (currentAccount?.address && typeof tx.setSenderIfNotSet === 'function') {
          tx.setSenderIfNotSet(currentAccount.address);
        }

        const digest = await signAndExecute(tx);
        await refreshPositions();
        return digest;
      } catch (err) {
        const msg = getUserFriendlyError(err);
        if (mountedRef.current) setError(msg);
        return null;
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [currentAccount, signAndExecute, refreshPositions],
  );

  // -------------------------------------------------------------------
  // Close position
  // -------------------------------------------------------------------

  const closePositionFull = useCallback(
    async (
      poolId: string,
      posId: string,
      coinTypeA: string,
      coinTypeB: string,
      rewarderCoinTypes?: string[],
    ): Promise<string | null> => {
      setError(null);
      setIsLoading(true);
      try {
        const tx = await closePosition({
          poolId,
          posId,
          coinTypeA,
          coinTypeB,
          rewarderCoinTypes,
        });

        if (currentAccount?.address && typeof tx.setSenderIfNotSet === 'function') {
          tx.setSenderIfNotSet(currentAccount.address);
        }

        const digest = await signAndExecute(tx);
        await refreshPositions();
        return digest;
      } catch (err) {
        const msg = getUserFriendlyError(err);
        if (mountedRef.current) setError(msg);
        return null;
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [currentAccount, signAndExecute, refreshPositions],
  );

  return {
    positions,
    fees,
    isLoading,
    error,
    collectPositionFees,
    closePositionFull,
    refreshPositions,
  };
}
