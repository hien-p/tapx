"use client"

import { useCallback } from "react"
import { useRouter } from "next/navigation"
import { useCurrentAccount, ConnectButton } from "@mysten/dapp-kit-react"
import { SwipeBookProvider, useSwipeBook } from "@/context/SwipeBookContext"
import { BottomNav } from "@/components/swipebook/BottomNav"
import { DCAPanel } from "@/components/cetus/DCAPanel"
import { getSwipeBookPools } from "@/lib/cetus/pools"
import type { SwipeBookView } from "@/lib/swipebook/types"
import { SUI_NETWORK } from "@/lib/cetus/config"

function DCAContent() {
  const router = useRouter()
  const currentAccount = useCurrentAccount()
  const { state, setView } = useSwipeBook()
  const allPools = getSwipeBookPools()
  const defaultPool = allPools[0]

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
          <h1 className="text-white font-bold text-lg">DCA Orders</h1>
          <ConnectButton />
        </div>
        <p className="text-white/30 text-xs mt-1">Dollar Cost Averaging powered by Cetus SDK</p>
      </div>

      {/* Main content */}
      <div className="absolute top-[80px] bottom-[72px] left-0 right-0 overflow-y-auto px-3">
        {!currentAccount ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center text-white/50">
              <p className="text-sm mb-2">Connect wallet to use DCA</p>
              <p className="text-xs text-white/30">Automated recurring swaps on Cetus</p>
            </div>
          </div>
        ) : (
          <DCAPanel
            defaultInCoinType={defaultPool.quoteType}
            defaultOutCoinType={defaultPool.baseType}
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

export default function DCAPage() {
  return (
    <SwipeBookProvider>
      <DCAContent />
    </SwipeBookProvider>
  )
}
