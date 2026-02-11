"use client"

import { useCallback } from "react"
import { useRouter } from "next/navigation"
import { useCurrentAccount, ConnectButton } from "@mysten/dapp-kit-react"
import { SwipeBookProvider, useSwipeBook } from "@/context/SwipeBookContext"
import { BottomNav } from "@/components/swipebook/BottomNav"
import { PoolAnalyticsPanel } from "@/components/cetus/PoolAnalyticsPanel"
import type { SwipeBookView } from "@/lib/swipebook/types"
import { SUI_NETWORK } from "@/lib/cetus/config"

function PoolsContent() {
  const router = useRouter()
  const currentAccount = useCurrentAccount()
  const { state, setView } = useSwipeBook()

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
          <h1 className="text-white font-bold text-lg">Pool Analytics</h1>
          <ConnectButton />
        </div>
        <p className="text-white/30 text-xs mt-1">Cetus CLMM pool data and metrics</p>
      </div>

      {/* Main content */}
      <div className="absolute top-[80px] bottom-[72px] left-0 right-0 overflow-y-auto px-3">
        <PoolAnalyticsPanel />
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

export default function PoolsPage() {
  return (
    <SwipeBookProvider>
      <PoolsContent />
    </SwipeBookProvider>
  )
}
