"use client";

// Panel for viewing and managing Cetus CLMM LP positions.
// Dark neon aesthetic matching LimitOrdersPanel / DCAPanel.

import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useCLMMPositions } from '@/hooks/cetus/useCLMMPositions';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Extract a readable coin symbol from a full Move type string.
 *  e.g. `0x2::sui::SUI` -> `SUI` */
function extractCoinSymbol(coinType: string): string {
  const parts = coinType.split('::');
  return parts[parts.length - 1] ?? coinType.slice(0, 8);
}

/** Truncate an object ID for compact display: first 6 + last 4 chars. */
function truncateId(id: string): string {
  if (id.length <= 12) return id;
  return `${id.slice(0, 6)}...${id.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CLMMPositionsPanel() {
  const currentAccount = useCurrentAccount();
  const {
    positions,
    fees,
    isLoading,
    error,
    collectPositionFees,
    closePositionFull,
    refreshPositions,
  } = useCLMMPositions();

  // -------------------------------------------------------------------
  // Wallet not connected
  // -------------------------------------------------------------------

  if (!currentAccount) {
    return (
      <div className="rounded-xl border border-white/10 bg-black/60 p-6 text-center">
        <p className="text-sm text-white/50">
          Connect your wallet to view LP positions.
        </p>
      </div>
    );
  }

  // -------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------

  return (
    <div className="rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm overflow-hidden">
      {/* ---- Header ---- */}
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <h3 className="text-sm font-semibold text-white tracking-wide">
          LP Positions
        </h3>
        <button
          type="button"
          onClick={() => refreshPositions()}
          disabled={isLoading}
          className="text-[10px] font-medium text-cyan-400 transition-colors hover:text-cyan-300 disabled:opacity-40"
        >
          Refresh
        </button>
      </div>

      {/* ---- Error banner ---- */}
      {error && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20">
          <p className="text-[11px] text-red-400">{error}</p>
        </div>
      )}

      {/* ---- Content ---- */}
      <div className="p-4 space-y-2">
        <div className="flex items-center justify-between mb-1">
          <h4 className="text-xs font-medium text-white/50 uppercase tracking-wider">
            Your Positions
          </h4>
          {positions.length > 0 && (
            <span className="text-[10px] text-white/30 tabular-nums">
              {positions.length} position{positions.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* Loading skeleton */}
        {isLoading && positions.length === 0 && (
          <div className="space-y-2 animate-pulse">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="rounded-lg border border-white/8 bg-white/[0.02] p-3 space-y-2"
              >
                <div className="flex justify-between">
                  <div className="h-3.5 w-24 rounded bg-white/10" />
                  <div className="h-3.5 w-14 rounded bg-white/10" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-3 w-20 rounded bg-white/5" />
                  <div className="h-3 w-16 rounded bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!isLoading && positions.length === 0 && (
          <div className="rounded-lg border border-dashed border-white/8 py-8 text-center">
            <p className="text-xs text-white/30">
              No LP positions found.
            </p>
          </div>
        )}

        {/* Position cards */}
        {positions.map((position) => {
          const posId = position.pos_object_id;
          const symbolA = extractCoinSymbol(position.coin_type_a);
          const symbolB = extractCoinSymbol(position.coin_type_b);
          const positionFees = fees[posId];
          const isActive = position.position_status === 'Exists';

          return (
            <div
              key={posId}
              className="rounded-lg border border-white/8 bg-white/[0.03] p-3 space-y-2"
            >
              {/* Top row: pair + status badge */}
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-white">
                  {symbolA}
                  <span className="text-white/30 mx-1">/</span>
                  {symbolB}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-white/5 text-white/40'
                  }`}
                >
                  {isActive ? 'Active' : 'Closed'}
                </span>
              </div>

              {/* Details grid */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <div>
                  <span className="text-white/40">Tick Range</span>
                  <span className="ml-1.5 text-white/80 tabular-nums">
                    {position.tick_lower_index} - {position.tick_upper_index}
                  </span>
                </div>
                <div>
                  <span className="text-white/40">Liquidity</span>
                  <span className="ml-1.5 text-cyan-400 tabular-nums">
                    {position.liquidity}
                  </span>
                </div>
              </div>

              {/* Uncollected fees */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <div>
                  <span className="text-white/40">Fee {symbolA}</span>
                  <span className="ml-1.5 text-white/80 tabular-nums">
                    {positionFees?.feeOwedA?.toString() ?? '0'}
                  </span>
                </div>
                <div>
                  <span className="text-white/40">Fee {symbolB}</span>
                  <span className="ml-1.5 text-white/80 tabular-nums">
                    {positionFees?.feeOwedB?.toString() ?? '0'}
                  </span>
                </div>
              </div>

              {/* Position ID */}
              <div className="text-[10px] text-white/20 font-mono">
                {truncateId(posId)}
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    collectPositionFees(
                      position.pool,
                      position.pos_object_id,
                      position.coin_type_a,
                      position.coin_type_b,
                    )
                  }
                  className="flex-1 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-400 transition-colors hover:bg-cyan-500/25 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Collect Fees
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    closePositionFull(
                      position.pool,
                      position.pos_object_id,
                      position.coin_type_a,
                      position.coin_type_b,
                      [],
                    )
                  }
                  className="flex-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Close Position
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
