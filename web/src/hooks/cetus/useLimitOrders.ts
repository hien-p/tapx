"use client";

import { useState, useCallback, useEffect, useRef } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { SuiJsonRpcClient } from '@mysten/sui/jsonRpc';
import {
  placeLimitOrder as sdkPlaceLimitOrder,
  cancelLimitOrders as sdkCancelLimitOrders,
  claimLimitOrder as sdkClaimLimitOrder,
  getUserLimitOrders,
} from '@/lib/cetus/limit-orders';
import type { LimitOrder, PlaceLimitOrderParams } from '@/lib/cetus/limit-orders';
import { getUserFriendlyError } from '@/lib/cetus/tx-utils';

// ---------------------------------------------------------------------------
// Hook return type
// ---------------------------------------------------------------------------

interface UseLimitOrdersReturn {
  /** Current list of user's limit orders */
  orders: LimitOrder[];
  /** True while any async operation (fetch / sign / execute) is in progress */
  isLoading: boolean;
  /** Last error message, or null */
  error: string | null;
  /** Place a new limit order. Prompts wallet signing. */
  placeLimitOrder: (params: PlaceLimitOrderParams) => Promise<string | null>;
  /** Cancel a running/partial order. Prompts wallet signing. */
  cancelOrder: (
    orderId: string,
    payCoinType: string,
    targetCoinType: string,
  ) => Promise<string | null>;
  /** Claim target coin from a completed order. Prompts wallet signing. */
  claimOrder: (
    orderId: string,
    payCoinType: string,
    targetCoinType: string,
  ) => Promise<string | null>;
  /** Manually re-fetch the user's order list */
  refreshOrders: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Hook implementation
// ---------------------------------------------------------------------------

/**
 * React hook wrapping Cetus limit order SDK functions with wallet signing
 * via `@mysten/dapp-kit-react`.
 *
 * Orders are fetched on mount (when a wallet is connected) and automatically
 * refreshed after every mutation (place / cancel / claim).
 */
export function useLimitOrders(): UseLimitOrdersReturn {
  const currentAccount = useCurrentAccount();
  const dAppKit = useDAppKit();
  const suiClient = useCurrentClient() as SuiJsonRpcClient;

  const [orders, setOrders] = useState<LimitOrder[]>([]);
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
  // Fetch orders
  // -------------------------------------------------------------------

  const refreshOrders = useCallback(async () => {
    if (!currentAccount?.address) return;
    try {
      const list = await getUserLimitOrders(currentAccount.address);
      if (mountedRef.current) {
        setOrders(list);
      }
    } catch (err) {
      console.error('Failed to fetch limit orders:', err);
    }
  }, [currentAccount?.address]);

  // Auto-fetch on mount / account change
  useEffect(() => {
    if (currentAccount?.address) {
      refreshOrders();
    } else {
      setOrders([]);
    }
  }, [currentAccount?.address, refreshOrders]);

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
  // Place limit order
  // -------------------------------------------------------------------

  const placeLimitOrder = useCallback(
    async (params: PlaceLimitOrderParams): Promise<string | null> => {
      setError(null);
      setIsLoading(true);
      try {
        const tx = await sdkPlaceLimitOrder(params);

        if (currentAccount?.address) {
          tx.setSenderIfNotSet(currentAccount.address);
        }

        const digest = await signAndExecute(tx);
        await refreshOrders();
        return digest;
      } catch (err) {
        const msg = getUserFriendlyError(err);
        if (mountedRef.current) setError(msg);
        return null;
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [currentAccount, signAndExecute, refreshOrders],
  );

  // -------------------------------------------------------------------
  // Cancel order
  // -------------------------------------------------------------------

  const cancelOrder = useCallback(
    async (
      orderId: string,
      payCoinType: string,
      targetCoinType: string,
    ): Promise<string | null> => {
      setError(null);
      setIsLoading(true);
      try {
        const tx = await sdkCancelLimitOrders([
          {
            order_id: orderId,
            pay_coin_type: payCoinType,
            target_coin_type: targetCoinType,
          },
        ]);

        if (currentAccount?.address) {
          tx.setSenderIfNotSet(currentAccount.address);
        }

        const digest = await signAndExecute(tx);
        await refreshOrders();
        return digest;
      } catch (err) {
        const msg = getUserFriendlyError(err);
        if (mountedRef.current) setError(msg);
        return null;
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [currentAccount, signAndExecute, refreshOrders],
  );

  // -------------------------------------------------------------------
  // Claim order
  // -------------------------------------------------------------------

  const claimOrder = useCallback(
    async (
      orderId: string,
      payCoinType: string,
      targetCoinType: string,
    ): Promise<string | null> => {
      setError(null);
      setIsLoading(true);
      try {
        const tx = await sdkClaimLimitOrder({
          order_id: orderId,
          pay_coin_type: payCoinType,
          target_coin_type: targetCoinType,
        });

        if (currentAccount?.address) {
          tx.setSenderIfNotSet(currentAccount.address);
        }

        const digest = await signAndExecute(tx);
        await refreshOrders();
        return digest;
      } catch (err) {
        const msg = getUserFriendlyError(err);
        if (mountedRef.current) setError(msg);
        return null;
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [currentAccount, signAndExecute, refreshOrders],
  );

  return {
    orders,
    isLoading,
    error,
    placeLimitOrder,
    cancelOrder,
    claimOrder,
    refreshOrders,
  };
}
