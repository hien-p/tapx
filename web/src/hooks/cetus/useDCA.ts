"use client"

// React hook for Cetus DCA (Dollar Cost Averaging) operations.
// Wraps the SDK functions with wallet signing and on-chain execution.

import { useState, useCallback, useEffect } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { SuiJsonRpcClient } from '@mysten/sui/jsonRpc';
import {
  createDCAOrder,
  closeDCAOrder,
  withdrawDCAOrder,
  getUserDCAOrders,
  getDCAWhitelist,
  getDCAGlobalConfig,
} from '@/lib/cetus/dca';
import type {
  CreateDCAOrderParams,
  DcaOrder,
  DcaCoinWhiteList,
  DCAGlobalConfig,
} from '@/lib/cetus/dca';

// ---------------------------------------------------------------------------
// Hook return type
// ---------------------------------------------------------------------------

interface UseDCAReturn {
  /** List of the connected wallet's DCA orders */
  orders: DcaOrder[];
  /** Whitelist of coins supported for DCA */
  whitelist: DcaCoinWhiteList | null;
  /** Global DCA config (min cycles, frequency, etc.) */
  globalConfig: DCAGlobalConfig | null;
  /** Whether any async operation is in progress */
  isLoading: boolean;
  /** Last error message, if any */
  error: string | null;
  /** Create a new DCA order: builds tx, signs with wallet, executes on-chain */
  create: (params: Omit<CreateDCAOrderParams, 'sender'>) => Promise<string | null>;
  /** Close (cancel) a DCA order and return remaining funds */
  close: (orderId: string, inCoinType: string, outCoinType: string) => Promise<string | null>;
  /** Withdraw accumulated output tokens from a DCA order */
  withdraw: (orderId: string, inCoinType: string, outCoinType: string) => Promise<string | null>;
  /** Re-fetch orders from on-chain */
  refreshOrders: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Helper: sign and execute a transaction via wallet
// ---------------------------------------------------------------------------

async function signAndExecute(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  address: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dAppKit: any,
  suiClient: SuiJsonRpcClient,
): Promise<string> {
  // Ensure sender is set on the transaction
  if (typeof tx.setSenderIfNotSet === 'function') {
    tx.setSenderIfNotSet(address);
  }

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

  return result.digest;
}

// ---------------------------------------------------------------------------
// useDCA hook
// ---------------------------------------------------------------------------

export function useDCA(): UseDCAReturn {
  const currentAccount = useCurrentAccount();
  const dAppKit = useDAppKit();
  const suiClient = useCurrentClient() as SuiJsonRpcClient;

  const [orders, setOrders] = useState<DcaOrder[]>([]);
  const [whitelist, setWhitelist] = useState<DcaCoinWhiteList | null>(null);
  const [globalConfig, setGlobalConfig] = useState<DCAGlobalConfig | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const address = currentAccount?.address;

  // ── Fetch orders when wallet connects ────────────────────────────────
  const refreshOrders = useCallback(async () => {
    if (!address) {
      setOrders([]);
      return;
    }

    try {
      const result = await getUserDCAOrders(address);
      setOrders(result);
    } catch (err) {
      console.error('[useDCA] Failed to fetch orders:', err);
      // Don't overwrite the error state for background refreshes
    }
  }, [address]);

  // Auto-fetch orders and config on mount / wallet change
  useEffect(() => {
    refreshOrders();
  }, [refreshOrders]);

  // Fetch whitelist and global config once
  useEffect(() => {
    let cancelled = false;

    async function fetchConfig() {
      try {
        const [wl, config] = await Promise.all([
          getDCAWhitelist(),
          getDCAGlobalConfig(),
        ]);
        if (!cancelled) {
          setWhitelist(wl);
          setGlobalConfig(config);
        }
      } catch (err) {
        console.error('[useDCA] Failed to fetch DCA config:', err);
      }
    }

    fetchConfig();
    return () => { cancelled = true; };
  }, []);

  // ── Create DCA order ─────────────────────────────────────────────────
  const create = useCallback(async (
    params: Omit<CreateDCAOrderParams, 'sender'>,
  ): Promise<string | null> => {
    if (!address) {
      setError('Wallet not connected');
      return null;
    }

    setIsLoading(true);
    setError(null);

    try {
      const tx = await createDCAOrder({ ...params, sender: address });
      const digest = await signAndExecute(tx, address, dAppKit, suiClient);

      // Refresh orders after successful creation
      await refreshOrders();
      return digest;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[useDCA] Create failed:', msg);

      if (msg.includes('Rejected') || msg.includes('rejected')) {
        setError('Transaction was rejected in your wallet.');
      } else if (msg.includes('Insufficient') || msg.includes('insufficient')) {
        setError('Insufficient balance for this DCA order.');
      } else {
        setError(msg.length > 150 ? msg.slice(0, 150) + '...' : msg);
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [address, dAppKit, suiClient, refreshOrders]);

  // ── Close DCA order ──────────────────────────────────────────────────
  const close = useCallback(async (
    orderId: string,
    inCoinType: string,
    outCoinType: string,
  ): Promise<string | null> => {
    if (!address) {
      setError('Wallet not connected');
      return null;
    }

    setIsLoading(true);
    setError(null);

    try {
      const tx = closeDCAOrder(orderId, inCoinType, outCoinType);
      const digest = await signAndExecute(tx, address, dAppKit, suiClient);

      // Refresh orders after closing
      await refreshOrders();
      return digest;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[useDCA] Close failed:', msg);

      if (msg.includes('Rejected') || msg.includes('rejected')) {
        setError('Transaction was rejected in your wallet.');
      } else {
        setError(msg.length > 150 ? msg.slice(0, 150) + '...' : msg);
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [address, dAppKit, suiClient, refreshOrders]);

  // ── Withdraw from DCA order ──────────────────────────────────────────
  const withdraw = useCallback(async (
    orderId: string,
    inCoinType: string,
    outCoinType: string,
  ): Promise<string | null> => {
    if (!address) {
      setError('Wallet not connected');
      return null;
    }

    setIsLoading(true);
    setError(null);

    try {
      const tx = await withdrawDCAOrder({ orderId, inCoinType, outCoinType });
      const digest = await signAndExecute(tx, address, dAppKit, suiClient);

      // Refresh orders after withdrawal
      await refreshOrders();
      return digest;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[useDCA] Withdraw failed:', msg);

      if (msg.includes('Rejected') || msg.includes('rejected')) {
        setError('Transaction was rejected in your wallet.');
      } else {
        setError(msg.length > 150 ? msg.slice(0, 150) + '...' : msg);
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [address, dAppKit, suiClient, refreshOrders]);

  return {
    orders,
    whitelist,
    globalConfig,
    isLoading,
    error,
    create,
    close,
    withdraw,
    refreshOrders,
  };
}
