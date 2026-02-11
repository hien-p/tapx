"use client"

import { useState } from 'react';
import { useCurrentAccount } from '@mysten/dapp-kit-react';
import { useTradeHistory, type TradeRecord } from '@/hooks/swipebook/useTradeHistory';
import { PortfolioView } from './PortfolioView';
import { cn } from '@/lib/utils';

type HistoryFilter = 'all' | 'quick' | 'grid' | 'wins' | 'losses';

function formatTimeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function TradeHistoryItem({ trade }: { trade: TradeRecord }) {
  const resultConfig = {
    win: { label: 'Win', color: 'text-emerald-400', bg: 'bg-emerald-500/20', icon: '+' },
    loss: { label: 'Loss', color: 'text-red-400', bg: 'bg-red-500/20', icon: '-' },
    closed: { label: 'Closed', color: 'text-slate-400', bg: 'bg-slate-500/20', icon: '~' },
    repaid: { label: 'Repaid', color: 'text-amber-400', bg: 'bg-amber-500/20', icon: '!' },
    swap: { label: 'Swap', color: 'text-blue-400', bg: 'bg-blue-500/20', icon: '~' },
  }[trade.result];

  return (
    <div className="flex items-center justify-between py-3 border-b border-slate-800/50 last:border-0">
      <div className="flex items-center gap-2.5">
        <span className={cn(
          "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold",
          resultConfig.bg, resultConfig.color,
        )}>
          {resultConfig.icon}
        </span>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-200">
              {trade.baseCoin}/{trade.quoteCoin}
            </span>
            <span className={cn(
              "text-[10px] font-medium uppercase",
              trade.direction === 'long' || trade.direction === 'buy'
                ? "text-emerald-400"
                : "text-red-400"
            )}>
              {trade.direction}
            </span>
            {trade.leverage && (
              <span className="text-[10px] text-slate-500">{trade.leverage}x</span>
            )}
          </div>
          <span className="text-[10px] text-slate-500">
            {formatTimeAgo(trade.closedAt ?? trade.timestamp)}
            {trade.mode === 'grid' && ' (Grid)'}
          </span>
        </div>
      </div>
      <div className="text-right">
        {trade.pnl != null ? (
          <span className={cn(
            "text-xs font-mono font-medium",
            trade.pnl >= 0 ? "text-emerald-400" : "text-red-400"
          )}>
            {trade.pnl >= 0 ? '+' : ''}{trade.pnl.toFixed(4)}
          </span>
        ) : (
          <span className="text-xs text-slate-500">—</span>
        )}
        {trade.txDigest && (
          <a
            href={`https://suiscan.xyz/testnet/tx/${trade.txDigest}`}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-[10px] text-blue-400/60 hover:text-blue-400"
          >
            tx
          </a>
        )}
      </div>
    </div>
  );
}

export function PositionsDashboard() {
  const currentAccount = useCurrentAccount();
  const { trades, clearHistory } = useTradeHistory(currentAccount?.address);

  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  const filteredTrades = trades
    .filter((t) => {
      if (historyFilter === 'quick') return t.mode === 'quick';
      if (historyFilter === 'grid') return t.mode === 'grid';
      if (historyFilter === 'wins') return t.result === 'win';
      if (historyFilter === 'losses') return t.result === 'loss';
      return true;
    })
    .sort((a, b) => (b.closedAt ?? b.timestamp) - (a.closedAt ?? a.timestamp));

  const filters: { key: HistoryFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'quick', label: 'Quick' },
    { key: 'grid', label: 'Grid' },
    { key: 'wins', label: 'Wins' },
    { key: 'losses', label: 'Losses' },
  ];

  if (!currentAccount) {
    return (
      <div className="flex items-center justify-center h-full p-4">
        <div className="text-center">
          <p className="text-xl font-semibold mb-2">Connect Wallet</p>
          <p className="text-slate-400">Connect your wallet to view positions</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-5">
      {/* Wallet Balances */}
      <section>
        <h3 className="text-sm font-medium text-slate-400 mb-3">Wallet Balances</h3>
        <PortfolioView />
      </section>

      {/* Trade History */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-slate-400">Trade History</h3>
          {trades.length > 0 && (
            <button
              onClick={clearHistory}
              className="text-[10px] text-slate-600 hover:text-slate-400"
            >
              Clear
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex gap-1.5 mb-3">
          {filters.map((f) => (
            <button
              key={f.key}
              onClick={() => setHistoryFilter(f.key)}
              className={cn(
                "px-2.5 py-1 rounded-full text-[10px] font-medium transition-colors",
                historyFilter === f.key
                  ? "bg-blue-500/20 text-blue-400"
                  : "bg-slate-800/50 text-slate-500 hover:text-slate-400"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        {filteredTrades.length > 0 ? (
          <div className="bg-slate-800/30 rounded-xl px-4">
            {filteredTrades.slice(0, 50).map((trade) => (
              <TradeHistoryItem key={trade.id} trade={trade} />
            ))}
          </div>
        ) : (
          <div className="bg-slate-800/30 rounded-xl p-6 text-center">
            <p className="text-slate-500 text-sm">
              {trades.length === 0
                ? "No trades yet — start trading to build your history"
                : "No trades match this filter"}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
