"use client";

import { useMemo } from "react";
import type { SwapRoute } from "@/lib/cetus/aggregator";

interface RouteVisualizationProps {
  route: SwapRoute | null;
  fromSymbol: string;
  toSymbol: string;
  fromDecimals: number;
  toDecimals: number;
  isLoading?: boolean;
  savings?: number;
}

/**
 * Format a raw token amount (bigint string) into a human-readable number
 * by dividing by 10^decimals and showing up to 4 decimal places.
 */
function formatAmount(raw: string, decimals: number): string {
  const value = Number(raw) / 10 ** decimals;
  if (value === 0) return "0";
  if (value < 0.0001) return "<0.0001";
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

/**
 * Assign a unique gradient accent to each provider based on its index.
 * Falls back through a palette of cyan/lime/pink/purple shades that
 * match the app's neon aesthetic.
 */
const PROVIDER_COLORS = [
  { bar: "from-cyan-400 to-emerald-400", text: "text-cyan-400" },
  { bar: "from-neon-lime to-emerald-300", text: "text-neon-lime" },
  { bar: "from-neon-pink to-fuchsia-400", text: "text-neon-pink" },
  { bar: "from-neon-purple to-indigo-400", text: "text-neon-purple" },
  { bar: "from-neon-yellow to-amber-300", text: "text-neon-yellow" },
  { bar: "from-sky-400 to-cyan-300", text: "text-sky-400" },
];

function getProviderColor(index: number) {
  return PROVIDER_COLORS[index % PROVIDER_COLORS.length];
}

// ---------------------------------------------------------------------------
// Skeleton / shimmer shown while a route is being fetched
// ---------------------------------------------------------------------------
function RouteSkeleton() {
  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-3 animate-pulse">
      {/* Header shimmer */}
      <div className="h-4 w-3/4 rounded bg-white/10" />

      {/* Two fake route bars */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="h-3 w-20 rounded bg-white/10" />
          <div className="h-3 w-10 rounded bg-white/10" />
        </div>
        <div className="h-2 rounded-full bg-white/5">
          <div className="h-full w-3/5 rounded-full bg-white/10" />
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="h-3 w-16 rounded bg-white/10" />
          <div className="h-3 w-10 rounded bg-white/10" />
        </div>
        <div className="h-2 rounded-full bg-white/5">
          <div className="h-full w-2/5 rounded-full bg-white/10" />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function RouteVisualization({
  route,
  fromSymbol,
  toSymbol,
  fromDecimals,
  toDecimals,
  isLoading = false,
  savings,
}: RouteVisualizationProps) {
  // Format the headline amounts once
  const formattedIn = useMemo(
    () => (route ? formatAmount(route.amountIn, fromDecimals) : ""),
    [route, fromDecimals],
  );
  const formattedOut = useMemo(
    () => (route ? formatAmount(route.amountOut, toDecimals) : ""),
    [route, toDecimals],
  );

  // Loading state
  if (isLoading) {
    return <RouteSkeleton />;
  }

  // Nothing to show
  if (!route) {
    return null;
  }

  return (
    <div className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-3">
      {/* Swap summary headline */}
      <p className="text-sm text-white/80 leading-snug">
        <span className="text-white/50">Your swap: </span>
        <span className="font-medium text-white">
          {formattedIn} {fromSymbol}
        </span>
        <span className="text-white/40 mx-1">&rarr;</span>
        <span className="font-medium text-white">
          {formattedOut} {toSymbol}
        </span>
      </p>

      {/* Insufficient liquidity warning */}
      {route.insufficientLiquidity && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
          <svg
            className="h-4 w-4 shrink-0 text-amber-400"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.168 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 6a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 6zm0 9a1 1 0 100-2 1 1 0 000 2z"
              clipRule="evenodd"
            />
          </svg>
          <span className="text-xs text-amber-300">
            Insufficient liquidity — the output amount may be lower than
            expected or the swap may fail.
          </span>
        </div>
      )}

      {/* Route paths */}
      <div className="space-y-2.5">
        {route.paths.map((path, idx) => {
          const colors = getProviderColor(idx);
          return (
            <div key={`${path.provider}-${idx}`} className="space-y-1">
              {/* Provider label + percentage */}
              <div className="flex items-center justify-between text-xs">
                <span className={`font-medium ${colors.text}`}>
                  {path.provider}
                </span>
                <span className="tabular-nums text-white/60">
                  {path.percentage}%
                </span>
              </div>

              {/* Progress bar */}
              <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${colors.bar} transition-all duration-500 ease-out`}
                  style={{ width: `${Math.max(path.percentage, 2)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Savings badge */}
      {typeof savings === "number" && savings > 0 && (
        <div className="flex items-center gap-1.5 pt-1">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-neon-lime" />
          <span className="text-xs text-neon-lime font-medium">
            Savings vs single DEX: +{savings.toFixed(1)}%
          </span>
        </div>
      )}
    </div>
  );
}
