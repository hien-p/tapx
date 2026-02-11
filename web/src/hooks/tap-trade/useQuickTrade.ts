/**
 * Hook encapsulating Quick Trade business logic.
 *
 * Manages state for the quick trade flow (leveraged mode).
 * Actual trade execution is handled by useQuickTradeExecution in QuickTradeControls.
 * This hook handles pool support checks, state management, and result tracking.
 */
import { useEffect, useCallback } from 'react'
import { useCurrentAccount } from '@mysten/dapp-kit-react'
import { useSwipeBook } from '@/context/SwipeBookContext'
import { QUICK_TRADE_POOL_KEYS, type QuickTradePoolKey, getMaxLeverage } from '@/lib/cetus/trade-config'
import type { Pool } from '@/lib/swipebook/types'
import type { ToastType } from './useToast'

interface UseQuickTradeParams {
  selectedPool: Pool
  currentPrice: number | null
  showToast: (message: string, type: ToastType) => void
}

export function useQuickTrade({
  selectedPool,
  currentPrice,
  showToast,
}: UseQuickTradeParams) {
  const currentAccount = useCurrentAccount()
  const {
    state,
    setQuickTradeState,
    setActivePrediction,
    setLeverage,
    addRound
  } = useSwipeBook()

  // Check if pool supports quick trade
  const poolSupportsQuickTrade = QUICK_TRADE_POOL_KEYS.includes(
    selectedPool.poolKey as QuickTradePoolKey
  )

  const hasActivePosition =
    state.quickTradeState === 'watching' || state.quickTradeState === 'closing'

  // Clear state on pool change
  useEffect(() => {
    setActivePrediction(null)
    setQuickTradeState('idle')

    if (poolSupportsQuickTrade) {
      const maxLeverage = getMaxLeverage(selectedPool.poolKey as QuickTradePoolKey)
      if (state.selectedLeverage > maxLeverage) {
        setLeverage(maxLeverage)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPool.poolKey, poolSupportsQuickTrade, setActivePrediction, setQuickTradeState, setLeverage])

  // Handle opening a new position (state management only — execution is in QuickTradeControls)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleOpenPosition = useCallback(async (direction: 'long' | 'short', ...args: unknown[]) => {
    if (!currentAccount) {
      showToast('Please connect wallet', 'error')
      return
    }
    if (!currentPrice) {
      showToast('Waiting for price data...', 'info')
      return
    }
    if (state.activePrediction) {
      showToast('You already have an active position', 'error')
      return
    }

    // Actual swap execution is handled by QuickTradeControls.handleDirection()
    // via useQuickTradeExecution (Cetus Aggregator).
    showToast(`Tap LONG or SHORT to open a ${direction} position`, 'info')
  }, [
    currentAccount,
    currentPrice,
    state.activePrediction,
    showToast
  ])

  // Handle result reveal completion
  const handleResultComplete = useCallback(() => {
    if (state.activePrediction) {
      addRound(state.activePrediction)
    }
    setActivePrediction(null)
    setQuickTradeState('idle')
  }, [state.activePrediction, addRound, setActivePrediction, setQuickTradeState])

  return {
    poolSupportsQuickTrade,
    hasActivePosition,
    quickTradeState: state.quickTradeState,
    activePrediction: state.activePrediction,
    selectedLeverage: state.selectedLeverage,
    roundHistory: state.roundHistory,
    handleOpenPosition,
    handleResultComplete,
  }
}
