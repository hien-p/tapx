"use client";

// React hook for the Grid Bot — manages grid state, order placement,
// polling for fills, and auto-rebalancing via Cetus Limit Orders.

import { useState, useCallback, useEffect, useRef } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { SuiJsonRpcClient } from '@mysten/sui/jsonRpc';
import {
  calculateGridLevels,
  placeGridOrders,
  matchOrdersToLevels,
  getRebalanceLevels,
  cancelAllGridOrders,
  getGridSpacing,
  estimateProfitPerRoundTrip,
  saveGridState,
  loadGridState,
  clearGridState,
  getUserLimitOrders,
} from '@/lib/cetus/grid-bot';
import type {
  GridConfig,
  GridLevel,
  GridState,
} from '@/lib/cetus/grid-bot';
import { getUserFriendlyError } from '@/lib/cetus/tx-utils';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type GridBotStatus = 'idle' | 'configuring' | 'placing' | 'running' | 'pausing' | 'paused' | 'error';

interface UseGridBotReturn {
  /** Current bot status */
  status: GridBotStatus;
  /** Grid levels with live status */
  levels: GridLevel[];
  /** Grid config (null if not started) */
  config: GridConfig | null;
  /** Number of completed round-trips */
  roundTrips: number;
  /** Realized profit in quote token */
  realizedProfit: number;
  /** Grid spacing (price between levels) */
  gridSpacing: number;
  /** Estimated profit per round-trip */
  estimatedProfit: number;
  /** Error message */
  error: string | null;
  /** Is any operation in progress */
  isLoading: boolean;
  /** Start the grid bot with given config and current price */
  startGrid: (config: GridConfig, currentPrice: number) => Promise<void>;
  /** Pause the grid (cancel all active orders) */
  pauseGrid: () => Promise<void>;
  /** Stop and clear the grid completely */
  stopGrid: () => Promise<void>;
  /** Manually trigger a refresh of order statuses */
  refreshStatus: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const POLL_INTERVAL_MS = 10_000; // Poll for fills every 10 seconds

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useGridBot(): UseGridBotReturn {
  const currentAccount = useCurrentAccount();
  const dAppKit = useDAppKit();
  const suiClient = useCurrentClient() as SuiJsonRpcClient;

  const [status, setStatus] = useState<GridBotStatus>('idle');
  const [levels, setLevels] = useState<GridLevel[]>([]);
  const [config, setConfig] = useState<GridConfig | null>(null);
  const [roundTrips, setRoundTrips] = useState(0);
  const [realizedProfit, setRealizedProfit] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const mountedRef = useRef(true);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const address = currentAccount?.address;

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // Load persisted grid state on wallet connect
  useEffect(() => {
    if (!address) {
      setStatus('idle');
      setLevels([]);
      setConfig(null);
      return;
    }

    const saved = loadGridState(address);
    if (saved && saved.isActive) {
      setConfig(saved.config);
      setLevels(saved.levels);
      setRoundTrips(saved.roundTrips);
      setRealizedProfit(saved.realizedProfit);
      setStatus('running');
    }
  }, [address]);

  // -------------------------------------------------------------------
  // Sign + execute helper
  // -------------------------------------------------------------------

  const signAndExecute = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async (tx: any): Promise<string> => {
      if (!currentAccount) throw new Error('Wallet not connected');

      tx.setSenderIfNotSet(currentAccount.address);
      const signed = await dAppKit.signTransaction({ transaction: tx });
      const result = await suiClient.executeTransactionBlock({
        transactionBlock: signed.bytes,
        signature: signed.signature,
        options: { showEffects: true },
      });

      if (!result.digest) throw new Error('No digest returned');
      const effects = result.effects;
      if (effects?.status?.status === 'failure') {
        throw new Error(effects.status.error || 'Transaction failed');
      }
      return result.digest;
    },
    [currentAccount, dAppKit, suiClient],
  );

  // -------------------------------------------------------------------
  // Persist state helper
  // -------------------------------------------------------------------

  const persist = useCallback(
    (
      cfg: GridConfig,
      lvls: GridLevel[],
      trips: number,
      profit: number,
      active: boolean,
    ) => {
      if (!address) return;
      const state: GridState = {
        config: cfg,
        levels: lvls,
        roundTrips: trips,
        realizedProfit: profit,
        isActive: active,
        createdAt: Date.now(),
      };
      saveGridState(address, state);
    },
    [address],
  );

  // -------------------------------------------------------------------
  // Poll for order fills
  // -------------------------------------------------------------------

  const refreshStatus = useCallback(async () => {
    if (!address || !config || levels.length === 0) return;

    try {
      const onChainOrders = await getUserLimitOrders(address);
      const updated = matchOrdersToLevels(levels, onChainOrders, config);

      // Count new fills
      const prevFilled = levels.filter((l) => l.status === 'filled').length;
      const newFilled = updated.filter((l) => l.status === 'filled').length;
      const newFillCount = newFilled - prevFilled;

      if (newFillCount > 0) {
        const spacing = getGridSpacing(config);
        const newProfit = realizedProfit + newFillCount * (spacing * (config.totalInvestment / config.gridCount / ((config.lowerPrice + config.upperPrice) / 2)));
        const newTrips = roundTrips + newFillCount;

        if (mountedRef.current) {
          setLevels(updated);
          setRoundTrips(newTrips);
          setRealizedProfit(Number(newProfit.toFixed(4)));
          persist(config, updated, newTrips, newProfit, true);
        }

        // Auto-rebalance: place opposite orders for filled levels
        const rebalanceLevels = getRebalanceLevels(updated);
        if (rebalanceLevels.length > 0) {
          try {
            const { transactions } = await placeGridOrders(rebalanceLevels, config);
            for (const { level, tx } of transactions) {
              const digest = await signAndExecute(tx);
              // Update the level with the new order ID
              level.orderId = digest;
              level.status = 'placed';
            }
            // Merge rebalanced levels back
            const merged = updated.map((l) => {
              const rebalanced = rebalanceLevels.find((r) => r.index === l.index);
              return rebalanced || l;
            });
            if (mountedRef.current) {
              setLevels(merged);
              persist(config, merged, newTrips, newProfit, true);
            }
          } catch (err) {
            console.warn('[GridBot] Rebalance failed:', err);
          }
        }
      } else if (mountedRef.current) {
        setLevels(updated);
      }
    } catch (err) {
      console.warn('[GridBot] Poll failed:', err);
    }
  }, [address, config, levels, roundTrips, realizedProfit, signAndExecute, persist]);

  // Start/stop polling when status changes
  useEffect(() => {
    if (status === 'running') {
      pollRef.current = setInterval(refreshStatus, POLL_INTERVAL_MS);
      return () => {
        if (pollRef.current) clearInterval(pollRef.current);
      };
    }
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [status, refreshStatus]);

  // -------------------------------------------------------------------
  // Start grid
  // -------------------------------------------------------------------

  const startGrid = useCallback(
    async (newConfig: GridConfig, currentPrice: number) => {
      if (!address) throw new Error('Wallet not connected');
      setError(null);
      setIsLoading(true);
      setStatus('placing');

      try {
        const gridLevels = calculateGridLevels(newConfig, currentPrice);
        setConfig(newConfig);
        setLevels(gridLevels);

        // Place all orders one by one (each requires wallet signature)
        const { transactions } = await placeGridOrders(gridLevels, newConfig);

        const placedLevels = [...gridLevels];
        for (const { level, tx } of transactions) {
          const digest = await signAndExecute(tx);
          const idx = placedLevels.findIndex((l) => l.index === level.index);
          if (idx !== -1) {
            placedLevels[idx] = { ...placedLevels[idx], orderId: digest, status: 'placed' };
          }
        }

        if (mountedRef.current) {
          setLevels(placedLevels);
          setRoundTrips(0);
          setRealizedProfit(0);
          setStatus('running');
          persist(newConfig, placedLevels, 0, 0, true);
        }
      } catch (err) {
        const msg = getUserFriendlyError(err);
        if (mountedRef.current) {
          setError(msg);
          setStatus('error');
        }
      } finally {
        if (mountedRef.current) setIsLoading(false);
      }
    },
    [address, signAndExecute, persist],
  );

  // -------------------------------------------------------------------
  // Pause grid (cancel all orders, keep state)
  // -------------------------------------------------------------------

  const pauseGrid = useCallback(async () => {
    if (!config || levels.length === 0) return;
    setIsLoading(true);
    setStatus('pausing');

    try {
      const cancelTx = await cancelAllGridOrders(levels, config);
      if (cancelTx) {
        await signAndExecute(cancelTx);
      }

      const paused = levels.map((l) =>
        l.status === 'placed' ? { ...l, status: 'cancelled' as const } : l,
      );

      if (mountedRef.current) {
        setLevels(paused);
        setStatus('paused');
        persist(config, paused, roundTrips, realizedProfit, false);
      }
    } catch (err) {
      const msg = getUserFriendlyError(err);
      if (mountedRef.current) {
        setError(msg);
        setStatus('error');
      }
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [config, levels, roundTrips, realizedProfit, signAndExecute, persist]);

  // -------------------------------------------------------------------
  // Stop grid (cancel + clear state)
  // -------------------------------------------------------------------

  const stopGrid = useCallback(async () => {
    if (!address) return;
    setIsLoading(true);

    try {
      if (config && levels.length > 0) {
        const cancelTx = await cancelAllGridOrders(levels, config);
        if (cancelTx) {
          await signAndExecute(cancelTx);
        }
      }
    } catch (err) {
      console.warn('[GridBot] Cancel failed during stop:', err);
    }

    if (mountedRef.current) {
      setLevels([]);
      setConfig(null);
      setRoundTrips(0);
      setRealizedProfit(0);
      setStatus('idle');
      setError(null);
      setIsLoading(false);
      clearGridState(address);
    }
  }, [address, config, levels, signAndExecute]);

  // -------------------------------------------------------------------
  // Computed values
  // -------------------------------------------------------------------

  const gridSpacing = config ? getGridSpacing(config) : 0;
  const estimatedProfit = config ? estimateProfitPerRoundTrip(config) : 0;

  return {
    status,
    levels,
    config,
    roundTrips,
    realizedProfit,
    gridSpacing,
    estimatedProfit,
    error,
    isLoading,
    startGrid,
    pauseGrid,
    stopGrid,
    refreshStatus,
  };
}
