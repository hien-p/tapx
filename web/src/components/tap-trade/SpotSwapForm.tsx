"use client";

// Simple spot swap form using Cetus Aggregator for best-price routing.
// No leverage, no TP/SL — just a straightforward token swap.

import { useState, useCallback, useEffect, useRef } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { SuiJsonRpcClient } from '@mysten/sui/jsonRpc';
import { findPoolSwapRoute, buildAggregatorSwapTx } from '@/lib/cetus/aggregator';
import type { SwapRoute } from '@/lib/cetus/aggregator';
import { RouteVisualization } from '@/components/swap/RouteVisualization';
import { getUserFriendlyError } from '@/lib/cetus/tx-utils';
import type { Pool } from '@/lib/swipebook/types';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface SpotSwapFormProps {
  pool: Pool;
  currentPrice: number | null;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const DEFAULT_SLIPPAGE = 0.01; // 1%

export function SpotSwapForm({ pool }: SpotSwapFormProps) {
  const currentAccount = useCurrentAccount();
  const dAppKit = useDAppKit();
  const suiClient = useCurrentClient() as SuiJsonRpcClient;

  const [amount, setAmount] = useState('');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [route, setRoute] = useState<SwapRoute | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fetchRef = useRef(0);

  const address = currentAccount?.address;

  // Debounced route preview
  useEffect(() => {
    const amountNum = parseFloat(amount);
    if (!amountNum || amountNum <= 0) {
      setRoute(null);
      return;
    }

    const id = ++fetchRef.current;
    setIsLoadingRoute(true);

    const timer = setTimeout(async () => {
      try {
        const r = await findPoolSwapRoute(pool, side, amountNum);
        if (id === fetchRef.current) setRoute(r);
      } catch {
        if (id === fetchRef.current) setRoute(null);
      } finally {
        if (id === fetchRef.current) setIsLoadingRoute(false);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [amount, side, pool]);

  const handleSwap = useCallback(async () => {
    if (!address || !route || !route.routerData) return;
    setError(null);
    setSuccess(null);
    setIsSwapping(true);

    try {
      const tx = await buildAggregatorSwapTx(route, DEFAULT_SLIPPAGE);
      tx.setSenderIfNotSet(address);

      const signed = await dAppKit.signTransaction({ transaction: tx });
      const result = await suiClient.executeTransactionBlock({
        transactionBlock: signed.bytes,
        signature: signed.signature,
        options: { showEffects: true },
      });

      if (!result.digest) throw new Error('No digest returned');
      const effects = result.effects;
      if (effects?.status?.status === 'failure') {
        throw new Error(effects.status.error || 'Swap failed');
      }

      setSuccess(`Swap confirmed! Tx: ${result.digest.slice(0, 12)}...`);
      setAmount('');
      setRoute(null);
      setTimeout(() => setSuccess(null), 4000);
    } catch (err) {
      setError(getUserFriendlyError(err));
    } finally {
      setIsSwapping(false);
    }
  }, [address, route, dAppKit, suiClient]);

  const fromSymbol = side === 'buy' ? pool.quoteCoin : pool.baseCoin;
  const toSymbol = side === 'buy' ? pool.baseCoin : pool.quoteCoin;
  const fromDecimals = side === 'buy' ? pool.quoteDecimals : pool.baseDecimals;
  const toDecimals = side === 'buy' ? pool.baseDecimals : pool.quoteDecimals;

  const estimatedOutput = route && !route.insufficientLiquidity
    ? (Number(route.amountOut) / 10 ** toDecimals).toFixed(4)
    : null;

  return (
    <div className="flex flex-col gap-3 px-3 sm:px-4 py-2 sm:py-3">
      {/* Side toggle */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => setSide('buy')}
          className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition-colors ${
            side === 'buy'
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              : 'bg-white/[0.04] text-white/40 border border-white/8'
          }`}
        >
          Buy {pool.baseCoin}
        </button>
        <button
          onClick={() => setSide('sell')}
          className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition-colors ${
            side === 'sell'
              ? 'bg-red-500/15 text-red-400 border border-red-500/30'
              : 'bg-white/[0.04] text-white/40 border border-white/8'
          }`}
        >
          Sell {pool.baseCoin}
        </button>
      </div>

      {/* Amount input */}
      <div>
        <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1">
          You Pay
        </label>
        <div className="relative">
          <input
            type="number"
            step="any"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white tabular-nums placeholder:text-white/20 outline-none focus:border-cyan-400/50"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/30">
            {fromSymbol}
          </span>
        </div>
      </div>

      {/* Estimated output */}
      {estimatedOutput && (
        <div className="rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2 flex items-center justify-between">
          <span className="text-[10px] text-white/40">You Receive</span>
          <span className="text-sm font-medium text-cyan-400 tabular-nums">
            ~{estimatedOutput} {toSymbol}
          </span>
        </div>
      )}

      {/* Route visualization */}
      <RouteVisualization
        route={route}
        fromSymbol={fromSymbol}
        toSymbol={toSymbol}
        fromDecimals={fromDecimals}
        toDecimals={toDecimals}
        isLoading={isLoadingRoute}
      />

      {/* Error / Success */}
      {error && <p className="text-xs text-red-400">{error}</p>}
      {success && <p className="text-xs text-emerald-400">{success}</p>}

      {/* Swap button */}
      <button
        type="button"
        onClick={handleSwap}
        disabled={isSwapping || !route || route.insufficientLiquidity || !amount}
        className={`w-full rounded-xl py-3 text-sm font-bold transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed ${
          side === 'buy'
            ? 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-black hover:from-emerald-500 hover:to-emerald-400'
            : 'bg-gradient-to-r from-red-600 to-red-500 text-white hover:from-red-500 hover:to-red-400'
        }`}
      >
        {isSwapping
          ? 'Swapping...'
          : route?.insufficientLiquidity
            ? 'Insufficient Liquidity'
            : `${side === 'buy' ? 'Buy' : 'Sell'} ${pool.baseCoin}`}
      </button>
    </div>
  );
}
