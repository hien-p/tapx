"use client"

// Quick Trade Page — Three modes: Spot Swap, Leveraged (with on-chain TP), Auto-Buy (DCA)
// All powered by Cetus SDKs (Aggregator + Limit Orders + DCA).

import { useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useCurrentAccount } from "@mysten/dapp-kit-react"
import { SwipeBookProvider, useSwipeBook } from "@/context/SwipeBookContext"
import { ViewLayout } from "@/components/tap-trade/shared/ViewLayout"
import { TradingLayout } from "@/components/tap-trade/shared/TradingLayout"
import { PositionsDashboard } from "@/components/swipebook/PositionsDashboard"
import { UnifiedChart } from "@/components/tap-trade/unified-chart"
import { Toast } from "@/components/tap-trade/toast"
import { QuickTradeControls } from "@/components/tap-trade/QuickTradeControls"
import { QuickTradeTabBar, DCAQuickForm } from "@/components/tap-trade/QuickTradeTabs"
import type { QuickTradeTab } from "@/components/tap-trade/QuickTradeTabs"
import { RoundHistory } from "@/components/tap-trade/RoundHistory"
import { ResultReveal } from "@/components/tap-trade/ResultReveal"
import { PredictionOverlay } from "@/components/tap-trade/PredictionOverlay"
import { SpotSwapForm } from "@/components/tap-trade/SpotSwapForm"
import { usePythPriceStream } from "@/hooks/tap-trade/usePythPriceStream"
import { useTokenBalances } from "@/hooks/tap-trade/useTokenBalances"
import { useQuickTrade } from "@/hooks/tap-trade/useQuickTrade"
import { useToast } from "@/hooks/tap-trade/useToast"
import { getSwipeBookPools } from "@/lib/cetus/pools"
import { TRADING_CONSTANTS } from "@/lib/tap-trade/constants"
import { calculatePriceStep } from "@/lib/tap-trade/formatters"
import type { Pool } from "@/lib/swipebook/types"
import type { SwipeBookView } from "@/lib/swipebook/types"

function QuickTradeContent() {
  const router = useRouter()
  const currentAccount = useCurrentAccount()
  const { state, setView } = useSwipeBook()
  const { toast, showToast, hideToast } = useToast()

  // Pool selection
  const allPools = getSwipeBookPools()
  const [selectedPool, setSelectedPool] = useState<Pool>(allPools[0])

  // Active tab
  const [activeTab, setActiveTab] = useState<QuickTradeTab>('leveraged')

  // Price stream
  const { priceHistory, currentPrice, isConnected } = usePythPriceStream(selectedPool)

  // Token balances (available for future use in deposit/withdraw flows)
  useTokenBalances(selectedPool)

  // Quick trade business logic (session-based, no margin accounts needed)
  const {
    quickTradeState,
    activePrediction,
    selectedLeverage,
    roundHistory,
    handleResultComplete,
    handleOpenPosition,
  } = useQuickTrade({
    selectedPool,
    currentPrice,
    showToast,
  })

  // UI state
  const [stake, setStake] = useState(1)

  // Price step calculation
  const priceStep = calculatePriceStep(
    currentPrice,
    1,
    TRADING_CONSTANTS.QUICK_MODE.PRICE_STEP_MULTIPLIER
  )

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

  // Handle grid cell click (leveraged mode only)
  const handleCellClick = useCallback((
    row: number,
    col: number,
    priceMin: number,
    priceMax: number,
    expiresAt: number,
    betStartTime: number,
    multiplier: number,
    absolutePrice: number
  ) => {
    if (!currentPrice || activeTab !== 'leveraged') return;

    const direction = absolutePrice >= currentPrice ? 'long' : 'short';
    const tpPrice = absolutePrice;
    const dist = Math.abs(tpPrice - currentPrice);
    const slDist = dist / 2;
    const slPrice = direction === 'long'
      ? currentPrice - slDist
      : currentPrice + slDist;

    handleOpenPosition(direction, stake, tpPrice, slPrice);
  }, [currentPrice, handleOpenPosition, stake, activeTab]);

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

  // Render bottom controls based on active tab
  const renderBottomControls = () => {
    if (!currentAccount) {
      return (
        <div className="p-4 text-center text-white/50 text-sm">
          Connect wallet to trade
        </div>
      );
    }

    switch (activeTab) {
      case 'spot':
        return (
          <SpotSwapForm
            pool={selectedPool}
            currentPrice={currentPrice}
          />
        );
      case 'leveraged':
        return (
          <QuickTradeControls
            currentPrice={currentPrice}
            poolKey={selectedPool.poolKey}
            stake={stake}
            stakes={TRADING_CONSTANTS.STAKES}
            onStakeChange={setStake}
          />
        );
      case 'dca':
        return (
          <DCAQuickForm
            pool={selectedPool}
            currentPrice={currentPrice}
          />
        );
    }
  };

  // Main quick trade view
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
        secondRow={
          activeTab === 'leveraged'
            ? <RoundHistory rounds={roundHistory} />
            : undefined
        }
        bottomControls={
          <div className="bg-black/40 backdrop-blur-sm border-t border-white/5">
            <QuickTradeTabBar activeTab={activeTab} onTabChange={setActiveTab} />
            {renderBottomControls()}
          </div>
        }
        chartArea={
          <>
            <UnifiedChart
              priceHistory={priceHistory}
              currentPrice={currentPrice}
              rows={TRADING_CONSTANTS.GRID.ROWS}
              cols={TRADING_CONSTANTS.GRID.COLS}
              priceStep={priceStep}
              timeStepMs={TRADING_CONSTANTS.TIME.STEP_MS}
              historyWindowMs={TRADING_CONSTANTS.TIME.HISTORY_WINDOW_MS}
              bets={[]}
              canBuy={activeTab === 'leveraged'}
              canSell={activeTab === 'leveraged'}
              onCellClick={handleCellClick}
              activePrediction={activeTab === 'leveraged' ? activePrediction : undefined}
              quickTradeState={activeTab === 'leveraged' ? quickTradeState : undefined}
              predictionMode="quick"
              selectedLeverage={activeTab === 'leveraged' ? selectedLeverage : undefined}
            />
            {activeTab === 'leveraged' && activePrediction && ['watching', 'triggered', 'closing', 'settling'].includes(quickTradeState) && (
              <PredictionOverlay
                entryPrice={activePrediction.entryPrice}
                currentPrice={currentPrice}
                direction={activePrediction.direction}
                tpPrice={activePrediction.tpPrice}
                slPrice={activePrediction.slPrice}
                triggeredSide={activePrediction.triggeredSide}
                timeframe={activePrediction.timeframe}
                startedAt={activePrediction.startedAt}
              />
            )}
            {activeTab === 'leveraged' && quickTradeState === 'result' && activePrediction && (
              <PredictionOverlay
                entryPrice={activePrediction.entryPrice}
                currentPrice={currentPrice}
                direction={activePrediction.direction}
                isResult={true}
                isWin={activePrediction.result === 'win'}
                triggeredSide={activePrediction.triggeredSide}
              />
            )}
          </>
        }
        overlay={
          activeTab === 'leveraged' && quickTradeState === 'result' && activePrediction ? (
            <ResultReveal
              round={activePrediction}
              xpEarned={0}
              onComplete={handleResultComplete}
            />
          ) : null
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

export default function QuickTradePage() {
  return (
    <SwipeBookProvider>
      <QuickTradeContent />
    </SwipeBookProvider>
  )
}
