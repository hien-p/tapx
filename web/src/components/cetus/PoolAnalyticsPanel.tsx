"use client";

import { useState, useEffect } from "react";
import { getClmmPools } from "@/lib/cetus/clmm";
import type { ClmmPool } from "@/lib/cetus/clmm";
import { getPoolByAddress } from "@/lib/cetus/pools";
import { SUI_NETWORK } from "@/lib/cetus/config";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Extract a human-readable symbol from a full coin type string. */
function extractSymbol(coinType: string): string {
  // e.g. "0xabc...::usdc::USDC" -> "USDC"
  const parts = coinType.split("::");
  return parts[parts.length - 1] || coinType;
}

/** Format large numbers with locale separators. */
function formatBigNumber(value: string | number | bigint): string {
  try {
    return BigInt(value).toLocaleString();
  } catch {
    return String(value);
  }
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function PoolCard({ pool }: { pool: ClmmPool }) {
  const symbolA = extractSymbol(pool.coinTypeA);
  const symbolB = extractSymbol(pool.coinTypeB);

  // Look up the project pool config to get human-readable names
  const projectPool = getPoolByAddress(pool.poolAddress);
  const displayName = projectPool
    ? `${projectPool.baseCoin} / ${projectPool.quoteCoin}`
    : `${symbolA} / ${symbolB}`;

  const feeRate = ((pool.fee_rate ?? 0) / 10000).toFixed(2);
  const positionCount =
    typeof pool.position_manager === "object" && pool.position_manager !== null
      ? (pool.position_manager as { size?: number }).size ?? 0
      : 0;

  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-3 transition-colors hover:border-white/20">
      {/* Pool name */}
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-white tracking-wide">
          {displayName}
        </h4>
        <span className="inline-flex items-center rounded-full bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-400 uppercase tracking-wide">
          {feeRate}% fee
        </span>
      </div>

      {/* Sqrt price */}
      <div>
        <span className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-0.5">
          Sqrt Price
        </span>
        <span className="text-xs text-white/80 font-mono tabular-nums break-all">
          {pool.current_sqrt_price?.toString() ?? "N/A"}
        </span>
      </div>

      {/* Details grid */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <div>
          <span className="text-white/40">Liquidity</span>
          <p className="text-white/80 font-mono tabular-nums mt-0.5">
            {pool.liquidity ? formatBigNumber(pool.liquidity) : "0"}
          </p>
        </div>
        <div>
          <span className="text-white/40">Positions</span>
          <p className="text-white/80 font-mono tabular-nums mt-0.5">
            {positionCount.toLocaleString()}
          </p>
        </div>
        <div>
          <span className="text-white/40">{symbolA} Amount</span>
          <p className="text-white/80 font-mono tabular-nums mt-0.5">
            {pool.coinAmountA ? formatBigNumber(pool.coinAmountA) : "0"}
          </p>
        </div>
        <div>
          <span className="text-white/40">{symbolB} Amount</span>
          <p className="text-white/80 font-mono tabular-nums mt-0.5">
            {pool.coinAmountB ? formatBigNumber(pool.coinAmountB) : "0"}
          </p>
        </div>
      </div>

      {/* Pool address (truncated) */}
      <div className="text-[10px] text-white/20 font-mono">
        {pool.poolAddress.slice(0, 10)}...{pool.poolAddress.slice(-6)}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="rounded-xl border border-white/8 bg-white/[0.02] p-4 space-y-3"
        >
          <div className="flex justify-between">
            <div className="h-4 w-28 rounded bg-white/10" />
            <div className="h-4 w-16 rounded bg-white/10" />
          </div>
          <div className="h-3 w-48 rounded bg-white/5" />
          <div className="grid grid-cols-2 gap-3">
            <div className="h-3 w-20 rounded bg-white/5" />
            <div className="h-3 w-16 rounded bg-white/5" />
            <div className="h-3 w-24 rounded bg-white/5" />
            <div className="h-3 w-20 rounded bg-white/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface PoolAnalyticsPanelProps {
  poolIds?: string[];
}

export function PoolAnalyticsPanel({ poolIds }: PoolAnalyticsPanelProps) {
  const [pools, setPools] = useState<ClmmPool[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPools = async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Use provided CLMM poolIds if given, otherwise let the SDK discover
      // pools from its built-in network config. Do NOT use getSwipeBookPools()
      // here — those are DeepBook pool addresses, not Cetus CLMM pools.
      const result = await getClmmPools(poolIds);
      setPools(result);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const isTestnetIssue =
        SUI_NETWORK === "testnet" &&
        (raw.includes("notExists") || raw.includes("Could not find"));
      const message = isTestnetIssue
        ? "Cetus CLMM pools are not available on testnet. Switch to mainnet for live pool data."
        : raw;
      setError(message);
      console.error("PoolAnalyticsPanel fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPools();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-white tracking-wide">
            Pool Analytics
          </h3>
          <p className="text-[10px] text-white/30 mt-0.5">
            Cetus CLMM on-chain pool data
          </p>
        </div>
        <button
          type="button"
          onClick={fetchPools}
          disabled={isLoading}
          className="text-[10px] font-medium text-cyan-400 transition-colors hover:text-cyan-300 disabled:opacity-40"
        >
          Refresh
        </button>
      </div>

      {/* Content */}
      <div className="p-4 space-y-3">
        {/* Pool count */}
        {!isLoading && pools.length > 0 && (
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] text-white/30 tabular-nums">
              {pools.length} pool{pools.length !== 1 ? "s" : ""}
            </span>
          </div>
        )}

        {/* Loading */}
        {isLoading && <LoadingSkeleton />}

        {/* Error */}
        {error && !isLoading && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-4 text-center space-y-2">
            <p className="text-sm text-red-400">{error}</p>
            <button
              type="button"
              onClick={fetchPools}
              className="text-xs text-red-300 hover:text-red-200 underline transition-colors"
            >
              Try again
            </button>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !error && pools.length === 0 && (
          <div className="rounded-lg border border-dashed border-white/8 py-10 text-center">
            <p className="text-xs text-white/30">No pool data available.</p>
          </div>
        )}

        {/* Pool cards */}
        {!isLoading &&
          pools.map((pool) => (
            <PoolCard key={pool.poolAddress} pool={pool} />
          ))}
      </div>

      {/* Footer */}
      <div className="border-t border-white/5 px-4 py-2 text-center">
        <span className="text-[10px] text-white/20">
          Powered by Cetus CLMM Protocol
        </span>
      </div>
    </div>
  );
}
