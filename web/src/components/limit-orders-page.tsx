"use client"

import { useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useCurrentAccount, ConnectButton } from "@mysten/dapp-kit-react"
import { SwipeBookProvider, useSwipeBook } from "@/context/SwipeBookContext"
import { BottomNav } from "@/components/swipebook/BottomNav"
import { LimitOrdersPanel } from "@/components/cetus/LimitOrdersPanel"
import { getSwipeBookPools } from "@/lib/cetus/pools"
import type { Pool } from "@/lib/swipebook/types"
import type { SwipeBookView } from "@/lib/swipebook/types"
import { SUI_NETWORK } from "@/lib/cetus/config"

function LimitOrdersContent() {
  const router = useRouter()
  const currentAccount = useCurrentAccount()
  const { state, setView } = useSwipeBook()
  const allPools = getSwipeBookPools()
  const [selectedPool, setSelectedPool] = useState<Pool>(allPools[0])

  const handleViewChange = useCallback(
    (view: SwipeBookView) => {
      if (view === "leaderboard") { router.push("/swipebook/leaderboard"); return }
      if (view === "profile") { router.push("/swipebook/profile"); return }
      setView(view)
    },
    [router, setView]
  )

  return (
    <div className="fixed inset-0 overflow-hidden gradient-bg dotted-bg">
      {/* Network indicator */}
      {SUI_NETWORK === 'testnet' && (
        <div className="absolute top-0 left-0 right-0 z-30 bg-amber-500/90 text-black text-center text-[10px] font-bold py-0.5">
          TESTNET
        </div>
      )}

      {/* Top bar */}
      <div className="absolute left-0 right-0 z-20 px-3 pb-1 top-[20px] pt-2">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-white font-bold text-lg">Limit Orders</h1>
          <ConnectButton />
        </div>

        {/* Pool selector */}
        <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1">
          {allPools.map((pool) => (
            <button
              key={pool.address}
              onClick={() => setSelectedPool(pool)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                selectedPool.address === pool.address
                  ? "bg-cyan-400/20 text-cyan-400 border border-cyan-400/40"
                  : "bg-white/5 text-white/50 border border-white/10 hover:text-white/80"
              }`}
            >
              {pool.baseCoin}/{pool.quoteCoin}
            </button>
          ))}
        </div>
      </div>

      {/* Main content */}
      <div className="absolute top-[100px] bottom-[72px] left-0 right-0 overflow-y-auto px-3">
        {!currentAccount ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center text-white/50">
              <p className="text-sm mb-2">Connect wallet to use Limit Orders</p>
              <p className="text-xs text-white/30">On-chain limit orders powered by Cetus SDK</p>
            </div>
          </div>
        ) : (
          <LimitOrdersPanel
            payCoinType={selectedPool.quoteType}
            targetCoinType={selectedPool.baseType}
            paySymbol={selectedPool.quoteCoin}
            targetSymbol={selectedPool.baseCoin}
            payDecimals={selectedPool.quoteDecimals}
            targetDecimals={selectedPool.baseDecimals}
          />
        )}
      </div>

      {/* Bottom nav */}
      <BottomNav
        currentView={state.currentView}
        onViewChange={handleViewChange}
        isAuthenticated={!!currentAccount}
      />
    </div>
  )
}

export default function LimitOrdersPage() {
  return (
    <SwipeBookProvider>
      <LimitOrdersContent />
    </SwipeBookProvider>
  )
}
