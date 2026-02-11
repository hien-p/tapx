"use client"

// Self-contained panel for creating and managing Cetus DCA (Dollar Cost Averaging) orders.
// Dark theme with cyan-400 and neon-lime (#c3ff36) accents, compact mobile-first layout.

import { useState, useMemo, useCallback, useEffect } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useDCA } from '@/hooks/cetus/useDCA';
import type { DcaOrder } from '@/lib/cetus/dca';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface DCAPanelProps {
  defaultInCoinType?: string;
  defaultOutCoinType?: string;
}

// ---------------------------------------------------------------------------
// Frequency options
// ---------------------------------------------------------------------------

const FREQUENCY_OPTIONS = [
  { value: 3600, label: 'Hourly' },
  { value: 86400, label: 'Daily' },
  { value: 604800, label: 'Weekly' },
] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Truncate a coin type to a readable symbol (last segment after ::) */
function coinSymbol(coinType: string): string {
  const parts = coinType.split('::');
  return parts[parts.length - 1] ?? coinType;
}

/** Truncate an address/ID for display */
function truncateId(id: string): string {
  if (id.length <= 16) return id;
  return id.slice(0, 8) + '...' + id.slice(-6);
}

/** Format a timestamp to a short date string */
function formatDate(ts: number | string): string {
  const num = typeof ts === 'string' ? parseInt(ts, 10) : ts;
  if (!num || isNaN(num)) return '--';
  const d = new Date(num);
  if (isNaN(d.getTime())) return '--';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Get frequency label from seconds */
function frequencyLabel(seconds: number | string): string {
  const secs = typeof seconds === 'string' ? parseInt(seconds, 10) : seconds;
  if (!secs || isNaN(secs)) return '--';
  const opt = FREQUENCY_OPTIONS.find((o) => o.value === secs);
  if (opt) return opt.label;
  if (secs < 3600) return `${secs}s`;
  if (secs < 86400) return `${(secs / 3600).toFixed(1)}h`;
  return `${(secs / 86400).toFixed(1)}d`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DCAPanel({ defaultInCoinType, defaultOutCoinType }: DCAPanelProps) {
  const currentAccount = useCurrentAccount();
  const {
    orders,
    whitelist,
    globalConfig,
    isLoading,
    error,
    create,
    close,
    withdraw,
    refreshOrders,
  } = useDCA();

  // ── Form state ───────────────────────────────────────────────────────
  const [inCoinType, setInCoinType] = useState(defaultInCoinType ?? '');
  const [outCoinType, setOutCoinType] = useState(defaultOutCoinType ?? '');
  const [totalAmount, setTotalAmount] = useState('');
  const [perCycleAmount, setPerCycleAmount] = useState('');
  const [frequency, setFrequency] = useState<number>(86400);
  const [cycleCount, setCycleCount] = useState('');
  const [minOutPerCycle, setMinOutPerCycle] = useState('');
  const [maxOutPerCycle, setMaxOutPerCycle] = useState('');
  const [activeTab, setActiveTab] = useState<'create' | 'orders'>('create');
  const [txDigest, setTxDigest] = useState<string | null>(null);

  // ── Derive coin lists from whitelist ─────────────────────────────────
  const { inCoinOptions, outCoinOptions } = useMemo(() => {
    if (!whitelist) return { inCoinOptions: [], outCoinOptions: [] };
    const inList = (whitelist.in_coin_list ?? []).map((ct: string) => ({
      type: ct,
      symbol: coinSymbol(ct),
    }));
    const outList = (whitelist.out_coin_list ?? []).map((ct: string) => ({
      type: ct,
      symbol: coinSymbol(ct),
    }));
    return { inCoinOptions: inList, outCoinOptions: outList };
  }, [whitelist]);

  // Set defaults when coin options load
  useEffect(() => {
    if (inCoinOptions.length > 0 && !inCoinType) {
      setInCoinType(inCoinOptions[0].type);
    }
    if (outCoinOptions.length > 0 && !outCoinType) {
      setOutCoinType(outCoinOptions[0].type);
    }
  }, [inCoinOptions, outCoinOptions, inCoinType, outCoinType]);

  // ── Auto-calculate cycle count from total / per-cycle ────────────────
  useEffect(() => {
    const total = parseFloat(totalAmount);
    const perCycle = parseFloat(perCycleAmount);
    if (total > 0 && perCycle > 0 && !cycleCount) {
      setCycleCount(Math.ceil(total / perCycle).toString());
    }
  }, [totalAmount, perCycleAmount, cycleCount]);

  // ── Validation ───────────────────────────────────────────────────────
  const validationError = useMemo(() => {
    if (!currentAccount) return 'Connect wallet to create DCA orders';
    if (!inCoinType) return 'Select input coin';
    if (!outCoinType) return 'Select output coin';
    if (inCoinType === outCoinType) return 'Input and output coins must differ';
    const total = parseFloat(totalAmount);
    if (!total || total <= 0) return 'Enter total amount';
    const perCycle = parseFloat(perCycleAmount);
    if (!perCycle || perCycle <= 0) return 'Enter per-cycle amount';
    if (perCycle > total) return 'Per-cycle cannot exceed total';
    const cycles = parseInt(cycleCount, 10);
    if (!cycles || cycles <= 0) return 'Enter number of cycles';
    if (globalConfig?.min_cycle_count && cycles < globalConfig.min_cycle_count) {
      return `Minimum ${globalConfig.min_cycle_count} cycles required`;
    }
    return null;
  }, [currentAccount, inCoinType, outCoinType, totalAmount, perCycleAmount, cycleCount, globalConfig]);

  // ── Create handler ───────────────────────────────────────────────────
  const handleCreate = useCallback(async () => {
    if (validationError) return;

    setTxDigest(null);
    const digest = await create({
      inCoinType,
      outCoinType,
      inAmountTotal: totalAmount,
      inAmountPerCycle: perCycleAmount,
      cycleCount: parseInt(cycleCount, 10),
      cycleFrequency: frequency,
      minOutAmountPerCycle: minOutPerCycle || '0',
      maxOutAmountPerCycle: maxOutPerCycle || '18446744073709551615',
    });

    if (digest) {
      setTxDigest(digest);
      // Reset form
      setTotalAmount('');
      setPerCycleAmount('');
      setCycleCount('');
      setMinOutPerCycle('');
      setMaxOutPerCycle('');
      // Switch to orders tab
      setActiveTab('orders');
    }
  }, [validationError, create, inCoinType, outCoinType, totalAmount, perCycleAmount, cycleCount, frequency, minOutPerCycle, maxOutPerCycle]);

  // ── Close handler ────────────────────────────────────────────────────
  const handleClose = useCallback(async (order: DcaOrder) => {
    await close(order.id, order.in_coin_type, order.out_coin_type);
  }, [close]);

  // ── Withdraw handler ─────────────────────────────────────────────────
  const handleWithdraw = useCallback(async (order: DcaOrder) => {
    await withdraw(order.id, order.in_coin_type, order.out_coin_type);
  }, [withdraw]);

  // ── Render helpers for coin selectors ────────────────────────────────
  function renderCoinSelector(
    label: string,
    value: string,
    onChange: (v: string) => void,
    options: { type: string; symbol: string }[],
  ) {
    return (
      <div>
        <label className="block text-[11px] text-white/40 mb-1 font-medium">{label}</label>
        {options.length > 0 ? (
          <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50 transition-colors appearance-none cursor-pointer"
          >
            {options.map((c) => (
              <option key={c.type} value={c.type} className="bg-[#0d0d12]">
                {c.symbol}
              </option>
            ))}
          </select>
        ) : (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="0x2::sui::SUI"
            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 outline-none focus:border-cyan-400/50 transition-colors font-mono"
          />
        )}
      </div>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <div className="w-full max-w-md mx-auto bg-[#0d0d12] border border-white/[0.06] rounded-2xl overflow-hidden">
      {/* Tab bar */}
      <div className="flex border-b border-white/[0.06]">
        <button
          onClick={() => setActiveTab('create')}
          className={`flex-1 py-3 text-sm font-bold transition-colors ${
            activeTab === 'create'
              ? 'text-cyan-400 border-b-2 border-cyan-400'
              : 'text-white/40 hover:text-white/60'
          }`}
        >
          Create DCA
        </button>
        <button
          onClick={() => setActiveTab('orders')}
          className={`flex-1 py-3 text-sm font-bold transition-colors relative ${
            activeTab === 'orders'
              ? 'text-cyan-400 border-b-2 border-cyan-400'
              : 'text-white/40 hover:text-white/60'
          }`}
        >
          Orders
          {orders.length > 0 && (
            <span className="ml-1.5 inline-flex items-center justify-center w-5 h-5 text-[10px] font-bold rounded-full bg-cyan-400/20 text-cyan-400">
              {orders.length}
            </span>
          )}
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20">
          <p className="text-[11px] text-red-400">{error}</p>
        </div>
      )}

      {/* Success banner */}
      {txDigest && (
        <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-green-500/10 border border-green-500/20">
          <p className="text-[11px] text-green-400">
            DCA order created.{' '}
            <span className="font-mono text-green-400/70">{truncateId(txDigest)}</span>
          </p>
        </div>
      )}

      {/* ─── CREATE TAB ─────────────────────────────────────────── */}
      {activeTab === 'create' && (
        <div className="flex flex-col gap-3 p-4">
          {/* Input coin */}
          {renderCoinSelector('Input Coin', inCoinType, setInCoinType, inCoinOptions)}

          {/* Output coin */}
          {renderCoinSelector('Output Coin', outCoinType, setOutCoinType, outCoinOptions)}

          {/* Total amount + Per-cycle amount */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-white/40 mb-1 font-medium">Total Amount</label>
              <input
                type="number"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="1000"
                min="0"
                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 outline-none focus:border-cyan-400/50 transition-colors tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/40 mb-1 font-medium">Per Cycle</label>
              <input
                type="number"
                value={perCycleAmount}
                onChange={(e) => setPerCycleAmount(e.target.value)}
                placeholder="100"
                min="0"
                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 outline-none focus:border-cyan-400/50 transition-colors tabular-nums"
              />
            </div>
          </div>

          {/* Frequency + Cycle count */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-white/40 mb-1 font-medium">Frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(Number(e.target.value))}
                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50 transition-colors appearance-none cursor-pointer"
              >
                {FREQUENCY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#0d0d12]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-white/40 mb-1 font-medium">Cycles</label>
              <input
                type="number"
                value={cycleCount}
                onChange={(e) => setCycleCount(e.target.value)}
                placeholder="10"
                min="1"
                className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 outline-none focus:border-cyan-400/50 transition-colors tabular-nums"
              />
            </div>
          </div>

          {/* Min / Max output per cycle (optional, collapsible) */}
          <details className="group">
            <summary className="text-[11px] text-white/30 cursor-pointer hover:text-white/50 transition-colors select-none">
              Advanced: Min/Max output per cycle
            </summary>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <div>
                <label className="block text-[10px] text-white/30 mb-1">Min Output</label>
                <input
                  type="number"
                  value={minOutPerCycle}
                  onChange={(e) => setMinOutPerCycle(e.target.value)}
                  placeholder="0"
                  min="0"
                  className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white placeholder-white/20 outline-none focus:border-cyan-400/50 transition-colors tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] text-white/30 mb-1">Max Output</label>
                <input
                  type="number"
                  value={maxOutPerCycle}
                  onChange={(e) => setMaxOutPerCycle(e.target.value)}
                  placeholder="No limit"
                  min="0"
                  className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white placeholder-white/20 outline-none focus:border-cyan-400/50 transition-colors tabular-nums"
                />
              </div>
            </div>
          </details>

          {/* Summary */}
          {totalAmount && perCycleAmount && cycleCount && (
            <div className="bg-white/[0.02] border border-white/[0.06] rounded-xl px-3 py-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-white/40">Strategy</span>
                <span className="text-white/70">
                  {perCycleAmount} {coinSymbol(inCoinType)} {frequencyLabel(frequency)} x {cycleCount}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] mt-1">
                <span className="text-white/40">Total invest</span>
                <span className="text-[#c3ff36] font-bold">
                  {totalAmount} {coinSymbol(inCoinType)}
                </span>
              </div>
            </div>
          )}

          {/* Validation hint */}
          {validationError && (
            <p className="text-[10px] text-white/30 text-center">{validationError}</p>
          )}

          {/* Create button */}
          <button
            onClick={handleCreate}
            disabled={!!validationError || isLoading}
            className={`
              w-full py-3 rounded-xl font-bold text-sm transition-all duration-200
              ${validationError || isLoading
                ? 'bg-white/[0.04] text-white/20 cursor-not-allowed'
                : 'bg-gradient-to-r from-cyan-500 to-[#c3ff36] text-black hover:shadow-[0_0_24px_rgba(34,211,238,0.25)] active:scale-[0.98]'
              }
            `}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                Processing...
              </span>
            ) : (
              'Create DCA Order'
            )}
          </button>

          {/* Global config info */}
          {globalConfig && (
            <p className="text-[10px] text-white/20 text-center">
              Min {globalConfig.min_cycle_count} cycles
              {globalConfig.min_cycle_frequency ? ` / ${globalConfig.min_cycle_frequency}s interval` : ''}
            </p>
          )}
        </div>
      )}

      {/* ─── ORDERS TAB ─────────────────────────────────────────── */}
      {activeTab === 'orders' && (
        <div className="flex flex-col gap-2 p-4">
          {/* Refresh button */}
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-white/40 font-medium">
              {orders.length} active order{orders.length !== 1 ? 's' : ''}
            </span>
            <button
              onClick={refreshOrders}
              disabled={isLoading}
              className="text-[11px] text-cyan-400/60 hover:text-cyan-400 transition-colors disabled:opacity-40"
            >
              {isLoading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {/* Empty state */}
          {!currentAccount && (
            <div className="text-center py-8">
              <p className="text-sm text-white/30">Connect wallet to view DCA orders</p>
            </div>
          )}

          {currentAccount && orders.length === 0 && (
            <div className="text-center py-8">
              <p className="text-sm text-white/30">No DCA orders yet</p>
              <button
                onClick={() => setActiveTab('create')}
                className="mt-2 text-xs text-cyan-400/60 hover:text-cyan-400 transition-colors"
              >
                Create your first DCA order
              </button>
            </div>
          )}

          {/* Order cards */}
          {orders.map((order) => {
            // DcaOrder fields use snake_case per the SDK type definitions
            const cyclesDone = order.in_deposited && order.in_amount_per_cycle
              ? Math.floor(
                  (parseInt(order.in_deposited, 10) - parseInt(order.in_balance, 10)) /
                  Math.max(parseInt(order.in_amount_per_cycle, 10), 1)
                )
              : 0;
            const totalCycles = order.in_deposited && order.in_amount_per_cycle
              ? Math.ceil(
                  parseInt(order.in_deposited, 10) /
                  Math.max(parseInt(order.in_amount_per_cycle, 10), 1)
                )
              : 0;

            return (
              <div
                key={order.id}
                className="bg-white/[0.02] border border-white/[0.06] rounded-xl px-3 py-3"
              >
                {/* Header: Coin pair */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white">
                      {coinSymbol(order.in_coin_type)}
                    </span>
                    <span className="text-[10px] text-white/30">-&gt;</span>
                    <span className="text-xs font-bold text-[#c3ff36]">
                      {coinSymbol(order.out_coin_type)}
                    </span>
                  </div>
                  <span className="text-[10px] text-white/20 font-mono">
                    {truncateId(order.id)}
                  </span>
                </div>

                {/* Info rows */}
                <div className="flex flex-col gap-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-white/40">Deposited</span>
                    <span className="text-white/70 tabular-nums">{order.in_deposited}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/40">Remaining</span>
                    <span className="text-white/70 tabular-nums">{order.in_balance}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/40">Cycles</span>
                    <span className="text-white/70 tabular-nums">
                      {cyclesDone} / {totalCycles}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/40">Frequency</span>
                    <span className="text-white/70">{frequencyLabel(order.cycle_frequency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/40">Output balance</span>
                    <span className="text-[#c3ff36] tabular-nums">{order.out_balance}</span>
                  </div>
                  {order.created_at && (
                    <div className="flex justify-between">
                      <span className="text-white/40">Created</span>
                      <span className="text-white/50 text-[10px]">{formatDate(order.created_at)}</span>
                    </div>
                  )}
                </div>

                {/* Progress bar */}
                {totalCycles > 0 && (
                  <div className="mt-2 h-1 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-[#c3ff36] rounded-full transition-all duration-500"
                      style={{ width: `${Math.min((cyclesDone / totalCycles) * 100, 100)}%` }}
                    />
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => handleWithdraw(order)}
                    disabled={isLoading}
                    className="flex-1 py-2 rounded-xl text-xs font-bold bg-white/[0.04] text-cyan-400 border border-cyan-400/20 hover:bg-cyan-400/10 hover:border-cyan-400/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Withdraw
                  </button>
                  <button
                    onClick={() => handleClose(order)}
                    disabled={isLoading}
                    className="flex-1 py-2 rounded-xl text-xs font-bold bg-white/[0.04] text-red-400 border border-red-400/20 hover:bg-red-400/10 hover:border-red-400/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
