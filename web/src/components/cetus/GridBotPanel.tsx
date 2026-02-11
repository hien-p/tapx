"use client";

// Grid Bot UI — Configure, visualize, and manage a Cetus Limit Order grid bot.
// Shows a visual grid of price levels with buy/sell orders and their statuses.

import { useState, useMemo } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useGridBot } from '@/hooks/cetus/useGridBot';
import type { GridConfig } from '@/lib/cetus/grid-bot';
import type { Pool } from '@/lib/swipebook/types';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface GridBotPanelProps {
  pool: Pool;
  currentPrice: number | null;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const GRID_COUNT_OPTIONS = [5, 8, 10, 15, 20] as const;

const EXPIRY_OPTIONS = [
  { label: '1d', ms: 24 * 60 * 60 * 1000 },
  { label: '3d', ms: 3 * 24 * 60 * 60 * 1000 },
  { label: '7d', ms: 7 * 24 * 60 * 60 * 1000 },
  { label: '30d', ms: 30 * 24 * 60 * 60 * 1000 },
] as const;

const STATUS_COLORS = {
  pending: { bg: 'bg-white/5', border: 'border-white/10', dot: 'bg-white/30' },
  placed: { bg: 'bg-yellow-500/8', border: 'border-yellow-500/20', dot: 'bg-yellow-400' },
  filled: { bg: 'bg-emerald-500/8', border: 'border-emerald-500/20', dot: 'bg-emerald-400' },
  cancelled: { bg: 'bg-white/3', border: 'border-white/5', dot: 'bg-white/20' },
} as const;

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function GridLevelRow({
  price,
  side,
  status,
  quoteAmount,
  quoteSymbol,
  isCurrentPrice,
}: {
  price: number;
  side: 'buy' | 'sell';
  status: 'pending' | 'placed' | 'filled' | 'cancelled';
  quoteAmount: number;
  quoteSymbol: string;
  isCurrentPrice: boolean;
}) {
  const colors = STATUS_COLORS[status];
  const sideColor = side === 'buy' ? 'text-emerald-400' : 'text-red-400';
  const sideLabel = side === 'buy' ? 'BUY' : 'SELL';

  return (
    <div
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${colors.bg} ${colors.border} ${
        isCurrentPrice ? 'ring-1 ring-cyan-400/30' : ''
      }`}
    >
      {/* Status dot */}
      <div className={`h-2 w-2 rounded-full shrink-0 ${colors.dot}`} />

      {/* Price */}
      <span className="text-xs font-mono text-white/80 tabular-nums w-20">
        ${price.toFixed(4)}
      </span>

      {/* Side */}
      <span className={`text-[10px] font-bold uppercase w-8 ${sideColor}`}>
        {sideLabel}
      </span>

      {/* Amount */}
      <span className="text-[10px] text-white/40 tabular-nums ml-auto">
        {quoteAmount.toFixed(2)} {quoteSymbol}
      </span>

      {/* Status label */}
      <span className="text-[10px] text-white/30 uppercase w-16 text-right">
        {status}
      </span>
    </div>
  );
}

function StatsBar({
  roundTrips,
  realizedProfit,
  gridSpacing,
  estimatedProfit,
  quoteSymbol,
  levelsPlaced,
  levelsFilled,
  totalLevels,
}: {
  roundTrips: number;
  realizedProfit: number;
  gridSpacing: number;
  estimatedProfit: number;
  quoteSymbol: string;
  levelsPlaced: number;
  levelsFilled: number;
  totalLevels: number;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 text-xs">
      <div className="rounded-lg border border-white/8 bg-white/[0.03] p-2.5">
        <div className="text-white/40">Round Trips</div>
        <div className="text-lg font-bold text-white tabular-nums">{roundTrips}</div>
      </div>
      <div className="rounded-lg border border-white/8 bg-white/[0.03] p-2.5">
        <div className="text-white/40">Realized Profit</div>
        <div className={`text-lg font-bold tabular-nums ${realizedProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
          {realizedProfit >= 0 ? '+' : ''}{realizedProfit.toFixed(4)} {quoteSymbol}
        </div>
      </div>
      <div className="rounded-lg border border-white/8 bg-white/[0.03] p-2.5">
        <div className="text-white/40">Grid Spacing</div>
        <div className="text-sm font-medium text-white tabular-nums">${gridSpacing.toFixed(4)}</div>
      </div>
      <div className="rounded-lg border border-white/8 bg-white/[0.03] p-2.5">
        <div className="text-white/40">Est. Profit/Trip</div>
        <div className="text-sm font-medium text-cyan-400 tabular-nums">
          ~{estimatedProfit.toFixed(4)} {quoteSymbol}
        </div>
      </div>
      <div className="col-span-2 rounded-lg border border-white/8 bg-white/[0.03] p-2.5">
        <div className="text-white/40 mb-1">Orders</div>
        <div className="flex items-center gap-3">
          <span className="text-yellow-400 tabular-nums">{levelsPlaced} placed</span>
          <span className="text-emerald-400 tabular-nums">{levelsFilled} filled</span>
          <span className="text-white/30 tabular-nums ml-auto">{totalLevels} total</span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function GridBotPanel({ pool, currentPrice }: GridBotPanelProps) {
  const currentAccount = useCurrentAccount();
  const {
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
  } = useGridBot();

  // Config form state
  const [lowerPrice, setLowerPrice] = useState('');
  const [upperPrice, setUpperPrice] = useState('');
  const [gridCount, setGridCount] = useState<number>(10);
  const [investment, setInvestment] = useState('');
  const [expiryIndex, setExpiryIndex] = useState(2); // 7 days default
  const [formError, setFormError] = useState<string | null>(null);

  // Auto-fill price range when current price is available
  const suggestRange = () => {
    if (!currentPrice) return;
    const spread = currentPrice * 0.1; // ±10% range
    setLowerPrice((currentPrice - spread).toFixed(4));
    setUpperPrice((currentPrice + spread).toFixed(4));
  };

  // Level stats
  const levelsPlaced = levels.filter((l) => l.status === 'placed').length;
  const levelsFilled = levels.filter((l) => l.status === 'filled').length;

  // Sort levels by price descending (highest price at top)
  const sortedLevels = useMemo(
    () => [...levels].sort((a, b) => b.price - a.price),
    [levels],
  );

  // -------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------

  const handleStart = async () => {
    setFormError(null);

    const lower = parseFloat(lowerPrice);
    const upper = parseFloat(upperPrice);
    const invest = parseFloat(investment);

    if (!lower || lower <= 0) {
      setFormError('Enter a valid lower price');
      return;
    }
    if (!upper || upper <= 0 || upper <= lower) {
      setFormError('Upper price must be greater than lower price');
      return;
    }
    if (!invest || invest <= 0) {
      setFormError('Enter a valid investment amount');
      return;
    }
    if (!currentPrice || currentPrice < lower || currentPrice > upper) {
      setFormError('Current price must be within the grid range');
      return;
    }

    const gridConfig: GridConfig = {
      pair: {
        baseType: pool.baseType,
        quoteType: pool.quoteType,
        baseSymbol: pool.baseCoin,
        quoteSymbol: pool.quoteCoin,
        baseDecimals: pool.baseDecimals,
        quoteDecimals: pool.quoteDecimals,
      },
      lowerPrice: lower,
      upperPrice: upper,
      gridCount,
      totalInvestment: invest,
      expiryMs: EXPIRY_OPTIONS[expiryIndex].ms,
    };

    await startGrid(gridConfig, currentPrice);
  };

  // -------------------------------------------------------------------
  // Render: Not connected
  // -------------------------------------------------------------------

  if (!currentAccount) {
    return (
      <div className="rounded-xl border border-white/10 bg-black/60 p-6 text-center">
        <p className="text-sm text-white/50">Connect your wallet to use Grid Bot.</p>
      </div>
    );
  }

  // -------------------------------------------------------------------
  // Render: Grid running / paused
  // -------------------------------------------------------------------

  if (status === 'running' || status === 'paused' || status === 'placing' || status === 'pausing') {
    return (
      <div className="rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-white tracking-wide">
              Grid Bot
            </h3>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                status === 'running'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : status === 'placing'
                    ? 'bg-yellow-500/15 text-yellow-400'
                    : status === 'pausing'
                      ? 'bg-orange-500/15 text-orange-400'
                      : 'bg-white/5 text-white/40'
              }`}
            >
              {status}
            </span>
          </div>
          <button
            type="button"
            onClick={refreshStatus}
            disabled={isLoading}
            className="text-[10px] font-medium text-cyan-400 hover:text-cyan-300 disabled:opacity-40"
          >
            Refresh
          </button>
        </div>

        {/* Pair info */}
        <div className="border-b border-white/8 px-4 py-2 flex items-center justify-between">
          <span className="text-xs font-medium text-white">
            {pool.baseCoin}/{pool.quoteCoin}
          </span>
          {currentPrice && (
            <span className="text-xs text-cyan-400 tabular-nums font-mono">
              ${currentPrice.toFixed(4)}
            </span>
          )}
        </div>

        {/* Stats */}
        <div className="border-b border-white/8 p-4">
          <StatsBar
            roundTrips={roundTrips}
            realizedProfit={realizedProfit}
            gridSpacing={gridSpacing}
            estimatedProfit={estimatedProfit}
            quoteSymbol={config?.pair.quoteSymbol ?? pool.quoteCoin}
            levelsPlaced={levelsPlaced}
            levelsFilled={levelsFilled}
            totalLevels={levels.length}
          />
        </div>

        {/* Grid levels visualization */}
        <div className="p-4 space-y-1.5 max-h-80 overflow-y-auto">
          <h4 className="text-[10px] font-medium text-white/40 uppercase tracking-wider mb-2">
            Grid Levels
          </h4>
          {sortedLevels.map((level) => (
            <GridLevelRow
              key={level.index}
              price={level.price}
              side={level.side}
              status={level.status}
              quoteAmount={level.quoteAmount}
              quoteSymbol={config?.pair.quoteSymbol ?? pool.quoteCoin}
              isCurrentPrice={
                currentPrice !== null &&
                Math.abs(level.price - currentPrice) < gridSpacing * 0.5
              }
            />
          ))}
        </div>

        {/* Error */}
        {error && <p className="px-4 pb-2 text-xs text-red-400">{error}</p>}

        {/* Actions */}
        <div className="border-t border-white/8 p-4 flex items-center gap-2">
          {status === 'running' && (
            <button
              type="button"
              onClick={pauseGrid}
              disabled={isLoading}
              className="flex-1 rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-4 py-2.5 text-sm font-medium text-yellow-400 hover:bg-yellow-500/20 disabled:opacity-40"
            >
              {isLoading ? 'Pausing...' : 'Pause'}
            </button>
          )}
          <button
            type="button"
            onClick={stopGrid}
            disabled={isLoading}
            className="flex-1 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-400 hover:bg-red-500/20 disabled:opacity-40"
          >
            {isLoading ? 'Stopping...' : 'Stop Grid'}
          </button>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------
  // Render: Configuration form (idle / error)
  // -------------------------------------------------------------------

  return (
    <div className="rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <h3 className="text-sm font-semibold text-white tracking-wide">
          Grid Bot
        </h3>
        <span className="text-[10px] text-white/30">
          Powered by Cetus Limit Orders
        </span>
      </div>

      {/* Current price display */}
      <div className="border-b border-white/8 px-4 py-2 flex items-center justify-between">
        <span className="text-xs text-white/50">
          {pool.baseCoin}/{pool.quoteCoin}
        </span>
        {currentPrice ? (
          <span className="text-xs text-cyan-400 tabular-nums font-mono">
            ${currentPrice.toFixed(4)}
          </span>
        ) : (
          <span className="text-xs text-white/20">Loading price...</span>
        )}
      </div>

      {/* Config form */}
      <div className="p-4 space-y-3">
        {/* Price range */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] font-medium text-white/40 uppercase tracking-wider">
              Price Range
            </label>
            <button
              type="button"
              onClick={suggestRange}
              disabled={!currentPrice}
              className="text-[10px] text-cyan-400 hover:text-cyan-300 disabled:opacity-30"
            >
              Auto ±10%
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="any"
              min="0"
              value={lowerPrice}
              onChange={(e) => setLowerPrice(e.target.value)}
              placeholder="Lower"
              className="flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white tabular-nums placeholder:text-white/20 outline-none focus:border-cyan-400/50"
            />
            <span className="text-white/20">—</span>
            <input
              type="number"
              step="any"
              min="0"
              value={upperPrice}
              onChange={(e) => setUpperPrice(e.target.value)}
              placeholder="Upper"
              className="flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white tabular-nums placeholder:text-white/20 outline-none focus:border-cyan-400/50"
            />
          </div>
        </div>

        {/* Grid count */}
        <div>
          <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1.5">
            Grid Levels
          </label>
          <div className="flex items-center gap-1.5">
            {GRID_COUNT_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setGridCount(count)}
                className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                  count === gridCount
                    ? 'bg-cyan-400/15 text-cyan-400 border border-cyan-400/30'
                    : 'bg-white/[0.04] text-white/50 border border-white/8 hover:bg-white/[0.06]'
                }`}
              >
                {count}
              </button>
            ))}
          </div>
        </div>

        {/* Investment amount */}
        <div>
          <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1">
            Total Investment
          </label>
          <div className="relative">
            <input
              type="number"
              step="any"
              min="0"
              value={investment}
              onChange={(e) => setInvestment(e.target.value)}
              placeholder="100"
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white tabular-nums placeholder:text-white/20 outline-none focus:border-cyan-400/50"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/30">
              {pool.quoteCoin}
            </span>
          </div>
        </div>

        {/* Expiry */}
        <div>
          <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1.5">
            Order Expiry
          </label>
          <div className="flex items-center gap-1.5">
            {EXPIRY_OPTIONS.map((opt, idx) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setExpiryIndex(idx)}
                className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                  idx === expiryIndex
                    ? 'bg-cyan-400/15 text-cyan-400 border border-cyan-400/30'
                    : 'bg-white/[0.04] text-white/50 border border-white/8 hover:bg-white/[0.06]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Preview stats */}
        {lowerPrice && upperPrice && investment && currentPrice && (
          <div className="rounded-lg border border-white/8 bg-white/[0.02] p-3 space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-white/40">Grid Spacing</span>
              <span className="text-white/70 tabular-nums">
                ${((parseFloat(upperPrice) - parseFloat(lowerPrice)) / gridCount).toFixed(4)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/40">Amount per Level</span>
              <span className="text-white/70 tabular-nums">
                {(parseFloat(investment) / gridCount).toFixed(2)} {pool.quoteCoin}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/40">Buy Orders</span>
              <span className="text-emerald-400 tabular-nums">
                ~{Math.floor(gridCount * (currentPrice - parseFloat(lowerPrice)) / (parseFloat(upperPrice) - parseFloat(lowerPrice)))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-white/40">Sell Orders</span>
              <span className="text-red-400 tabular-nums">
                ~{Math.ceil(gridCount * (parseFloat(upperPrice) - currentPrice) / (parseFloat(upperPrice) - parseFloat(lowerPrice)))}
              </span>
            </div>
          </div>
        )}

        {/* Error */}
        {(formError || error) && (
          <p className="text-xs text-red-400">{formError || error}</p>
        )}

        {/* Submit */}
        <button
          type="button"
          onClick={handleStart}
          disabled={isLoading || !currentPrice}
          className="w-full rounded-lg bg-[#c3ff36] px-4 py-2.5 text-sm font-semibold text-black transition-all hover:bg-[#d4ff66] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isLoading ? 'Placing Orders...' : 'Start Grid Bot'}
        </button>

        {/* Info notice */}
        <p className="text-[10px] text-white/20 text-center leading-relaxed">
          Places {gridCount} limit orders across the price range.
          Each order requires wallet signature.
          Grid monitors for fills every 10s while app is open.
        </p>
      </div>
    </div>
  );
}
