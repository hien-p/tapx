"use client";

// Tab switcher for Quick Trade modes: Spot Swap, Leveraged, and Auto-Buy (DCA).
// Each tab renders different controls below the shared chart area.

import { useState, useCallback } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useDCA } from '@/hooks/cetus/useDCA';
import type { Pool } from '@/lib/swipebook/types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type QuickTradeTab = 'spot' | 'leveraged' | 'dca';

interface QuickTradeTabsProps {
  activeTab: QuickTradeTab;
  onTabChange: (tab: QuickTradeTab) => void;
}

interface DCAQuickFormProps {
  pool: Pool;
  currentPrice: number | null;
}

// ---------------------------------------------------------------------------
// Tab bar
// ---------------------------------------------------------------------------

const TABS: { key: QuickTradeTab; label: string; desc: string }[] = [
  { key: 'spot', label: 'Spot', desc: 'Best-price swap' },
  { key: 'leveraged', label: 'Leveraged', desc: 'Virtual leverage + TP/SL' },
  { key: 'dca', label: 'Auto-Buy', desc: 'Recurring buys' },
];

export function QuickTradeTabBar({ activeTab, onTabChange }: QuickTradeTabsProps) {
  return (
    <div className="flex items-center gap-1 px-3 py-1.5 bg-white/[0.02]">
      {TABS.map((tab) => (
        <button
          key={tab.key}
          onClick={() => onTabChange(tab.key)}
          className={`
            flex-1 rounded-lg px-2 py-1.5 text-center transition-all
            ${activeTab === tab.key
              ? 'bg-white/10 text-white border border-white/15'
              : 'text-white/40 hover:text-white/60 border border-transparent'
            }
          `}
        >
          <div className="text-xs font-bold">{tab.label}</div>
          <div className="text-[9px] text-white/30">{tab.desc}</div>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// DCA Quick Form — simplified DCA creation in the quick trade UI
// ---------------------------------------------------------------------------

const FREQUENCY_OPTIONS = [
  { label: 'Hourly', seconds: 3600 },
  { label: 'Daily', seconds: 86400 },
  { label: 'Weekly', seconds: 604800 },
] as const;

const CYCLE_OPTIONS = [4, 7, 14, 30] as const;

export function DCAQuickForm({ pool }: DCAQuickFormProps) {
  const currentAccount = useCurrentAccount();
  const { create, isLoading, error } = useDCA();

  const [amount, setAmount] = useState('');
  const [frequencyIndex, setFrequencyIndex] = useState(1); // daily
  const [cycles, setCycles] = useState(7);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleCreate = useCallback(async () => {
    setFormError(null);
    setSuccess(false);

    const totalAmount = parseFloat(amount);
    if (!totalAmount || totalAmount <= 0) {
      setFormError('Enter a valid total amount');
      return;
    }

    const perCycle = totalAmount / cycles;
    const rawTotal = Math.floor(totalAmount * 10 ** pool.quoteDecimals);
    const rawPerCycle = Math.floor(perCycle * 10 ** pool.quoteDecimals);

    const digest = await create({
      inCoinType: pool.quoteType,
      outCoinType: pool.baseType,
      inAmountTotal: rawTotal.toString(),
      inAmountPerCycle: rawPerCycle.toString(),
      cycleCount: cycles,
      cycleFrequency: FREQUENCY_OPTIONS[frequencyIndex].seconds,
    });

    if (digest) {
      setAmount('');
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    }
  }, [amount, cycles, frequencyIndex, pool, create]);

  if (!currentAccount) {
    return (
      <div className="px-4 py-6 text-center text-sm text-white/50">
        Connect wallet to use Auto-Buy
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 px-3 sm:px-4 py-2 sm:py-3">
      {/* Amount */}
      <div>
        <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1">
          Total Investment
        </label>
        <div className="relative">
          <input
            type="number"
            step="any"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="100"
            className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white tabular-nums placeholder:text-white/20 outline-none focus:border-cyan-400/50"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/30">
            {pool.quoteCoin}
          </span>
        </div>
      </div>

      {/* Frequency */}
      <div>
        <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1.5">
          Frequency
        </label>
        <div className="flex items-center gap-1.5">
          {FREQUENCY_OPTIONS.map((opt, idx) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setFrequencyIndex(idx)}
              className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                idx === frequencyIndex
                  ? 'bg-cyan-400/15 text-cyan-400 border border-cyan-400/30'
                  : 'bg-white/[0.04] text-white/50 border border-white/8 hover:bg-white/[0.06]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Cycles */}
      <div>
        <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1.5">
          Cycles
        </label>
        <div className="flex items-center gap-1.5">
          {CYCLE_OPTIONS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCycles(c)}
              className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                c === cycles
                  ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                  : 'bg-white/[0.04] text-white/50 border border-white/8 hover:bg-white/[0.06]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Summary */}
      {amount && parseFloat(amount) > 0 && (
        <div className="rounded-lg border border-white/8 bg-white/[0.02] p-2.5 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-white/40">Per Cycle</span>
            <span className="text-white/70 tabular-nums">
              {(parseFloat(amount) / cycles).toFixed(2)} {pool.quoteCoin}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/40">Duration</span>
            <span className="text-white/70">
              {cycles} × {FREQUENCY_OPTIONS[frequencyIndex].label.toLowerCase()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/40">Buying</span>
            <span className="text-cyan-400">{pool.baseCoin}</span>
          </div>
        </div>
      )}

      {/* Error / Success */}
      {(formError || error) && (
        <p className="text-xs text-red-400">{formError || error}</p>
      )}
      {success && (
        <p className="text-xs text-emerald-400">DCA order created successfully!</p>
      )}

      {/* Submit */}
      <button
        type="button"
        onClick={handleCreate}
        disabled={isLoading}
        className="w-full rounded-lg bg-[#c3ff36] px-4 py-2.5 text-sm font-semibold text-black transition-all hover:bg-[#d4ff66] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {isLoading ? 'Creating...' : `Start Auto-Buy ${pool.baseCoin}`}
      </button>
    </div>
  );
}
