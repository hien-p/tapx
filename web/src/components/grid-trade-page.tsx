"use client"

// Grid Trade Page — Real grid bot using Cetus Limit Orders.
// Replaced the client-side demo prediction game with an on-chain grid bot
// that places multiple limit orders across a price range.

import { useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useCurrentAccount } from "@mysten/dapp-kit-react"
import { SwipeBookProvider, useSwipeBook } from "@/context/SwipeBookContext"
import { ViewLayout } from "@/components/tap-trade/shared/ViewLayout"
import { TradingLayout } from "@/components/tap-trade/shared/TradingLayout"
import { PositionsDashboard } from "@/components/swipebook/PositionsDashboard"
import { UnifiedChart } from "@/components/tap-trade/unified-chart"
import { Toast } from "@/components/tap-trade/toast"
import { GridBotPanel } from "@/components/cetus/GridBotPanel"
import { usePythPriceStream } from "@/hooks/tap-trade/usePythPriceStream"
import { useToast } from "@/hooks/tap-trade/useToast"
import { getSwipeBookPools } from "@/lib/cetus/pools"
import { TRADING_CONSTANTS } from "@/lib/tap-trade/constants"
import { calculatePriceStep } from "@/lib/tap-trade/formatters"
import type { Pool } from "@/lib/swipebook/types"
import type { SwipeBookView } from "@/lib/swipebook/types"

function GridTradeContent() {
  const router = useRouter()
  const currentAccount = useCurrentAccount()
  const { state, setView } = useSwipeBook()
  const { toast, hideToast } = useToast()

  // Pool selection
  const allPools = getSwipeBookPools()
  const [selectedPool, setSelectedPool] = useState<Pool>(allPools[0])

  // Price stream
  const { priceHistory, currentPrice, isConnected } = usePythPriceStream(selectedPool)

  // Price step for chart
  const priceStep = calculatePriceStep(currentPrice, TRADING_CONSTANTS.GRID_MODE.DEFAULT_ZOOM)

  // View change handler
  const handleViewChange = useCallback(
    (view: SwipeBookView) => {
      if (view === "leaderboard") {
        router.push("/swipebook/leaderboard")
        return
      }
      if (view === "profile") {
        router.push("/swipebook/profile")
        return
      }
      setView(view)
    },
    [router, setView]
  )

  // Render portfolio/positions view
  if (state.currentView === "portfolio" || state.currentView === "history") {
    return (
      <ViewLayout
        title="Positions"
        currentView={state.currentView}
        onViewChange={handleViewChange}
        isAuthenticated={!!currentAccount}
      >
        <PositionsDashboard />
      </ViewLayout>
    )
  }

  // Main grid trading view
  return (
    <>
      <TradingLayout
        selectedPool={selectedPool}
        allPools={allPools}
        onPoolChange={setSelectedPool}
        currentPrice={currentPrice}
        isConnected={isConnected}
        currentView={state.currentView}
        onViewChange={handleViewChange}
        isAuthenticated={!!currentAccount}
        bottomControls={
          <div className="bg-black/40 backdrop-blur-sm border-t border-white/5 p-3">
            <GridBotPanel pool={selectedPool} currentPrice={currentPrice} />
          </div>
        }
        chartArea={
          <UnifiedChart
            priceHistory={priceHistory}
            currentPrice={currentPrice}
            rows={TRADING_CONSTANTS.GRID.ROWS}
            cols={TRADING_CONSTANTS.GRID.COLS}
            priceStep={priceStep}
            timeStepMs={TRADING_CONSTANTS.TIME.STEP_MS}
            historyWindowMs={TRADING_CONSTANTS.TIME.HISTORY_WINDOW_MS}
            bets={[]}
            canBuy={false}
            canSell={false}
            onCellClick={() => {}}
            predictionMode="grid"
          />
        }
      />

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={hideToast}
        />
      )}
    </>
  )
}

export default function GridTradePage() {
  return (
    <SwipeBookProvider>
      <GridTradeContent />
    </SwipeBookProvider>
  )
}
