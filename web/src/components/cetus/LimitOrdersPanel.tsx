"use client";

import { useState, useMemo } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useLimitOrders } from '@/hooks/cetus/useLimitOrders';
import {
  LimitOrderStatus,
  LimitOrderUtils,
} from '@/lib/cetus/limit-orders';
import type { LimitOrder } from '@/lib/cetus/limit-orders';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface LimitOrdersPanelProps {
  payCoinType: string;
  targetCoinType: string;
  paySymbol: string;
  targetSymbol: string;
  payDecimals: number;
  targetDecimals: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const EXPIRY_OPTIONS = [
  { label: '1 day', ms: 24 * 60 * 60 * 1000 },
  { label: '7 days', ms: 7 * 24 * 60 * 60 * 1000 },
  { label: '30 days', ms: 30 * 24 * 60 * 60 * 1000 },
] as const;

const STATUS_STYLES: Record<
  LimitOrderStatus,
  { bg: string; text: string; label: string }
> = {
  [LimitOrderStatus.Running]: {
    bg: 'bg-yellow-500/15',
    text: 'text-yellow-400',
    label: 'Running',
  },
  [LimitOrderStatus.PartialCompleted]: {
    bg: 'bg-blue-500/15',
    text: 'text-blue-400',
    label: 'Partial',
  },
  [LimitOrderStatus.Completed]: {
    bg: 'bg-emerald-500/15',
    text: 'text-emerald-400',
    label: 'Completed',
  },
  [LimitOrderStatus.Cancelled]: {
    bg: 'bg-white/5',
    text: 'text-white/40',
    label: 'Cancelled',
  },
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatAmount(raw: string, decimals: number): string {
  const value = Number(raw) / 10 ** decimals;
  if (value === 0) return '0';
  if (value < 0.0001) return '<0.0001';
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

function formatExpiry(timestampMs: number): string {
  const now = Date.now();
  const diff = timestampMs - now;
  if (diff <= 0) return 'Expired';
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  const minutes = Math.floor(diff / (1000 * 60)) % 60;
  return `${hours}h ${minutes}m`;
}

function truncateAddress(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function StatusBadge({ status }: { status: LimitOrderStatus }) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES[LimitOrderStatus.Running];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${style.bg} ${style.text}`}
    >
      {style.label}
    </span>
  );
}

function OrderRow({
  order,
  paySymbol,
  targetSymbol,
  payDecimals,
  targetDecimals,
  onCancel,
  onClaim,
  isBusy,
}: {
  order: LimitOrder;
  paySymbol: string;
  targetSymbol: string;
  payDecimals: number;
  targetDecimals: number;
  onCancel: (order: LimitOrder) => void;
  onClaim: (order: LimitOrder) => void;
  isBusy: boolean;
}) {
  const price = LimitOrderUtils.rateToPrice(
    String(order.rate),
    payDecimals,
    targetDecimals,
  );

  const payAmount = formatAmount(order.total_pay_amount, payDecimals);
  const obtained = formatAmount(order.obtained_amount, targetDecimals);
  const expiry = formatExpiry(order.expire_ts);

  const canCancel =
    order.status === LimitOrderStatus.Running ||
    order.status === LimitOrderStatus.PartialCompleted;

  const canClaim =
    order.status === LimitOrderStatus.Completed ||
    (order.status === LimitOrderStatus.PartialCompleted &&
      BigInt(order.obtained_amount) > BigInt(order.claimed_amount));

  return (
    <div className="rounded-lg border border-white/8 bg-white/[0.03] p-3 space-y-2">
      {/* Top row: pair + status */}
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-white">
          {paySymbol}
          <span className="text-white/30 mx-1">&rarr;</span>
          {targetSymbol}
        </span>
        <StatusBadge status={order.status} />
      </div>

      {/* Details grid */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div>
          <span className="text-white/40">Pay</span>
          <span className="ml-1.5 text-white/80 tabular-nums">
            {payAmount} {paySymbol}
          </span>
        </div>
        <div>
          <span className="text-white/40">Price</span>
          <span className="ml-1.5 text-cyan-400 tabular-nums">
            {Number(price).toLocaleString(undefined, { maximumFractionDigits: 6 })}
          </span>
        </div>
        <div>
          <span className="text-white/40">Filled</span>
          <span className="ml-1.5 text-white/80 tabular-nums">
            {obtained} {targetSymbol}
          </span>
        </div>
        <div>
          <span className="text-white/40">Expiry</span>
          <span className="ml-1.5 text-white/60 tabular-nums">{expiry}</span>
        </div>
      </div>

      {/* Order ID (truncated) */}
      <div className="text-[10px] text-white/20 font-mono">
        {truncateAddress(order.id)}
      </div>

      {/* Action buttons */}
      {(canCancel || canClaim) && (
        <div className="flex items-center gap-2 pt-1">
          {canCancel && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onCancel(order)}
              className="flex-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
          )}
          {canClaim && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onClaim(order)}
              className="flex-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Claim
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function LimitOrdersPanel({
  payCoinType,
  targetCoinType,
  paySymbol,
  targetSymbol,
  payDecimals,
  targetDecimals,
}: LimitOrdersPanelProps) {
  const currentAccount = useCurrentAccount();
  const {
    orders,
    isLoading,
    error,
    placeLimitOrder,
    cancelOrder,
    claimOrder,
    refreshOrders,
  } = useLimitOrders();

  // Form state
  const [price, setPrice] = useState('');
  const [amount, setAmount] = useState('');
  const [expiryIndex, setExpiryIndex] = useState(1); // default 7 days
  const [formError, setFormError] = useState<string | null>(null);

  // Filter orders to the current pair
  const pairOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        o.pay_coin_type === payCoinType &&
        o.target_coin_type === targetCoinType,
    );
  }, [orders, payCoinType, targetCoinType]);

  // -------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------

  const handlePlace = async () => {
    setFormError(null);

    const priceNum = parseFloat(price);
    const amountNum = parseFloat(amount);

    if (!priceNum || priceNum <= 0) {
      setFormError('Enter a valid target price');
      return;
    }
    if (!amountNum || amountNum <= 0) {
      setFormError('Enter a valid pay amount');
      return;
    }

    const expiredTs = Date.now() + EXPIRY_OPTIONS[expiryIndex].ms;

    // pay_coin_amount is in raw units (smallest denomination)
    const rawPayAmount = Math.floor(amountNum * 10 ** payDecimals);

    const digest = await placeLimitOrder({
      pay_coin_type: payCoinType,
      target_coin_type: targetCoinType,
      pay_coin_amount: rawPayAmount,
      price: priceNum,
      expired_ts: expiredTs,
      pay_decimal: payDecimals,
      target_decimal: targetDecimals,
    });

    if (digest) {
      // Clear form on success
      setPrice('');
      setAmount('');
    }
  };

  const handleCancel = async (order: LimitOrder) => {
    await cancelOrder(order.id, order.pay_coin_type, order.target_coin_type);
  };

  const handleClaim = async (order: LimitOrder) => {
    await claimOrder(order.id, order.pay_coin_type, order.target_coin_type);
  };

  // -------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------

  if (!currentAccount) {
    return (
      <div className="rounded-xl border border-white/10 bg-black/60 p-6 text-center">
        <p className="text-sm text-white/50">
          Connect your wallet to use limit orders.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm overflow-hidden">
      {/* ---- Header ---- */}
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
        <h3 className="text-sm font-semibold text-white tracking-wide">
          Limit Orders
        </h3>
        <button
          type="button"
          onClick={() => refreshOrders()}
          disabled={isLoading}
          className="text-[10px] font-medium text-cyan-400 transition-colors hover:text-cyan-300 disabled:opacity-40"
        >
          Refresh
        </button>
      </div>

      {/* ---- Create Order Form ---- */}
      <div className="border-b border-white/8 p-4 space-y-3">
        {/* Pair display */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-white/60">Pair</span>
          <span className="text-xs font-semibold text-white">
            {paySymbol}
            <span className="text-white/30 mx-1">/</span>
            {targetSymbol}
          </span>
        </div>

        {/* Price input */}
        <div>
          <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1">
            Target Price
          </label>
          <div className="relative">
            <input
              type="number"
              step="any"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white tabular-nums placeholder:text-white/20 outline-none transition-colors focus:border-cyan-400/50 focus:bg-white/[0.06]"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/30">
              {targetSymbol}/{paySymbol}
            </span>
          </div>
        </div>

        {/* Amount input */}
        <div>
          <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1">
            Pay Amount
          </label>
          <div className="relative">
            <input
              type="number"
              step="any"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white tabular-nums placeholder:text-white/20 outline-none transition-colors focus:border-cyan-400/50 focus:bg-white/[0.06]"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/30">
              {paySymbol}
            </span>
          </div>
        </div>

        {/* Expiry selector */}
        <div>
          <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-1.5">
            Expiry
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
                    : 'bg-white/[0.04] text-white/50 border border-white/8 hover:bg-white/[0.06] hover:text-white/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Error display */}
        {(formError || error) && (
          <p className="text-xs text-red-400">{formError || error}</p>
        )}

        {/* Submit button */}
        <button
          type="button"
          onClick={handlePlace}
          disabled={isLoading}
          className="w-full rounded-lg bg-[#c3ff36] px-4 py-2.5 text-sm font-semibold text-black transition-all hover:bg-[#d4ff66] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
        >
          {isLoading ? 'Processing...' : 'Place Limit Order'}
        </button>
      </div>

      {/* ---- Active Orders List ---- */}
      <div className="p-4 space-y-2">
        <div className="flex items-center justify-between mb-1">
          <h4 className="text-xs font-medium text-white/50 uppercase tracking-wider">
            Your Orders
          </h4>
          {pairOrders.length > 0 && (
            <span className="text-[10px] text-white/30 tabular-nums">
              {pairOrders.length} order{pairOrders.length !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* Loading skeleton */}
        {isLoading && pairOrders.length === 0 && (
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
        {!isLoading && pairOrders.length === 0 && (
          <div className="rounded-lg border border-dashed border-white/8 py-8 text-center">
            <p className="text-xs text-white/30">
              No limit orders for this pair yet.
            </p>
          </div>
        )}

        {/* Order rows */}
        {pairOrders.map((order) => (
          <OrderRow
            key={order.id}
            order={order}
            paySymbol={paySymbol}
            targetSymbol={targetSymbol}
            payDecimals={payDecimals}
            targetDecimals={targetDecimals}
            onCancel={handleCancel}
            onClaim={handleClaim}
            isBusy={isLoading}
          />
        ))}
      </div>
    </div>
  );
}
