"use client"

// CLMM Liquidity Management Panel.
// Allows users to view their Cetus CLMM positions, open new positions,
// add/remove liquidity, and collect fees.

import { useState } from 'react'
import { useCurrentAccount } from '@mysten/dapp-kit-react'
import { useLiquidity } from '@/hooks/cetus/useLiquidity'
import { getSwipeBookPools, getPool } from '@/lib/cetus/pools'
import { priceToTick } from '@/lib/cetus/liquidity'

export default function LiquidityPanel() {
    const currentAccount = useCurrentAccount()
    const {
        positions,
        isLoading,
        error,
        open,
        close,
        collect,
        refreshPositions,
    } = useLiquidity()

    // Form state for opening a new position
    const [selectedPoolKey, setSelectedPoolKey] = useState('')
    const [priceLower, setPriceLower] = useState('')
    const [priceUpper, setPriceUpper] = useState('')
    const [amountA, setAmountA] = useState('')
    const [slippage] = useState(0.5) // 0.5% default
    const [txDigest, setTxDigest] = useState<string | null>(null)
    const [activeTab, setActiveTab] = useState<'positions' | 'add'>('positions')

    const pools = getSwipeBookPools()

    const handleOpenPosition = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!selectedPoolKey || !priceLower || !priceUpper || !amountA) return

        const pool = getPool(selectedPoolKey)
        if (!pool) return

        const tickLower = priceToTick(
            parseFloat(priceLower),
            pool.baseDecimals,
            pool.quoteDecimals,
        )
        const tickUpper = priceToTick(
            parseFloat(priceUpper),
            pool.baseDecimals,
            pool.quoteDecimals,
        )

        const digest = await open({
            poolAddress: pool.address,
            tickLower,
            tickUpper,
            amountA: parseFloat(amountA),
            amountB: 0,
            fixAmountA: true,
            slippage: slippage / 100,
            decimalsA: pool.baseDecimals,
            decimalsB: pool.quoteDecimals,
        })

        if (digest) {
            setTxDigest(digest)
            setAmountA('')
            setPriceLower('')
            setPriceUpper('')
        }
    }

    if (!currentAccount) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] p-6">
                <div className="text-center space-y-4">
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-500/20 flex items-center justify-center">
                        <svg className="w-8 h-8 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                        </svg>
                    </div>
                    <h2 className="text-xl font-semibold text-white">Cetus CLMM Liquidity</h2>
                    <p className="text-white/50 text-sm max-w-[280px]">
                        Connect your wallet to manage concentrated liquidity positions on Cetus.
                    </p>
                </div>
            </div>
        )
    }

    return (
        <div className="flex flex-col gap-6 p-4 max-w-2xl mx-auto">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-bold text-white">CLMM Liquidity</h1>
                    <p className="text-white/50 text-xs mt-1">
                        Manage concentrated liquidity positions on Cetus
                    </p>
                </div>
                <button
                    onClick={refreshPositions}
                    disabled={isLoading}
                    className="px-3 py-1.5 text-xs rounded-lg bg-white/5 hover:bg-white/10 text-white/70 transition-colors disabled:opacity-50"
                >
                    ↻ Refresh
                </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 p-1 bg-white/5 rounded-xl">
                <button
                    onClick={() => setActiveTab('positions')}
                    className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${activeTab === 'positions'
                        ? 'bg-cyan-500/20 text-cyan-400'
                        : 'text-white/50 hover:text-white/70'
                        }`}
                >
                    My Positions ({positions.length})
                </button>
                <button
                    onClick={() => setActiveTab('add')}
                    className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${activeTab === 'add'
                        ? 'bg-cyan-500/20 text-cyan-400'
                        : 'text-white/50 hover:text-white/70'
                        }`}
                >
                    + New Position
                </button>
            </div>

            {/* Error display */}
            {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
            )}

            {/* Success notification */}
            {txDigest && (
                <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/20 text-green-400 text-sm flex items-center justify-between">
                    <span>✓ Transaction successful</span>
                    <a
                        href={`https://suiscan.xyz/testnet/tx/${txDigest}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-green-300 underline text-xs"
                    >
                        View →
                    </a>
                </div>
            )}

            {/* Positions tab */}
            {activeTab === 'positions' && (
                <div className="space-y-3">
                    {positions.length === 0 ? (
                        <div className="text-center py-12 text-white/40 text-sm">
                            <p>No CLMM positions found.</p>
                            <button
                                onClick={() => setActiveTab('add')}
                                className="mt-3 text-cyan-400 hover:text-cyan-300 text-sm underline"
                            >
                                Open your first position →
                            </button>
                        </div>
                    ) : (
                        positions.map((pos) => (
                            <div
                                key={pos.pos_object_id}
                                className="p-4 rounded-2xl bg-gradient-to-br from-white/[0.04] to-white/[0.02] border border-white/[0.06] space-y-3"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="text-sm font-medium text-white">
                                        Position
                                    </div>
                                    <span className="text-[10px] text-white/30 font-mono">
                                        {pos.pos_object_id.slice(0, 8)}...{pos.pos_object_id.slice(-6)}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-3 text-xs">
                                    <div className="p-2 rounded-lg bg-white/5">
                                        <span className="text-white/40">Tick Range</span>
                                        <p className="text-white font-mono mt-1">
                                            {pos.tick_lower_index} — {pos.tick_upper_index}
                                        </p>
                                    </div>
                                    <div className="p-2 rounded-lg bg-white/5">
                                        <span className="text-white/40">Liquidity</span>
                                        <p className="text-white font-mono mt-1">
                                            {pos.liquidity ? BigInt(pos.liquidity).toLocaleString() : '0'}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => collect(pos.pool, pos.pos_object_id)}
                                        disabled={isLoading}
                                        className="flex-1 py-2 text-xs rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition-colors disabled:opacity-50"
                                    >
                                        Collect Fees
                                    </button>
                                    <button
                                        onClick={() => close(pos.pool, pos.pos_object_id)}
                                        disabled={isLoading}
                                        className="flex-1 py-2 text-xs rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                                    >
                                        Close Position
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}

            {/* Add position tab */}
            {activeTab === 'add' && (
                <form onSubmit={handleOpenPosition} className="space-y-4">
                    {/* Pool selector */}
                    <div className="space-y-2">
                        <label className="text-xs text-white/50 font-medium">Pool</label>
                        <select
                            value={selectedPoolKey}
                            onChange={(e) => setSelectedPoolKey(e.target.value)}
                            className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-sm outline-none focus:border-cyan-500/50 transition-colors appearance-none"
                        >
                            <option value="" className="bg-slate-900">Select a pool...</option>
                            {pools.map((pool) => (
                                <option key={pool.poolKey} value={pool.poolKey} className="bg-slate-900">
                                    {pool.baseCoin} / {pool.quoteCoin}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Price range */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                            <label className="text-xs text-white/50 font-medium">Min Price</label>
                            <input
                                type="number"
                                step="any"
                                value={priceLower}
                                onChange={(e) => setPriceLower(e.target.value)}
                                placeholder="0.00"
                                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-sm outline-none focus:border-cyan-500/50 transition-colors"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs text-white/50 font-medium">Max Price</label>
                            <input
                                type="number"
                                step="any"
                                value={priceUpper}
                                onChange={(e) => setPriceUpper(e.target.value)}
                                placeholder="0.00"
                                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-sm outline-none focus:border-cyan-500/50 transition-colors"
                            />
                        </div>
                    </div>

                    {/* Amount */}
                    <div className="space-y-2">
                        <label className="text-xs text-white/50 font-medium">
                            Amount ({selectedPoolKey ? getPool(selectedPoolKey)?.baseCoin || 'Token A' : 'Token A'})
                        </label>
                        <input
                            type="number"
                            step="any"
                            value={amountA}
                            onChange={(e) => setAmountA(e.target.value)}
                            placeholder="0.00"
                            className="w-full px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-sm outline-none focus:border-cyan-500/50 transition-colors"
                        />
                    </div>

                    {/* Slippage info */}
                    <div className="flex items-center justify-between text-xs text-white/40 px-1">
                        <span>Slippage Tolerance</span>
                        <span>{slippage}%</span>
                    </div>

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={isLoading || !selectedPoolKey || !priceLower || !priceUpper || !amountA}
                        className="w-full py-3.5 rounded-xl font-semibold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-gradient-to-r from-cyan-500 to-blue-500 text-white hover:from-cyan-400 hover:to-blue-400 active:scale-[0.98]"
                    >
                        {isLoading ? (
                            <span className="flex items-center justify-center gap-2">
                                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                Opening Position...
                            </span>
                        ) : (
                            'Open Position'
                        )}
                    </button>
                </form>
            )}

            {/* Powered by Cetus */}
            <div className="text-center text-[10px] text-white/20 mt-4">
                Powered by Cetus CLMM Protocol
            </div>
        </div>
    )
}
