"use client"

import { createContext, useContext, useReducer, useEffect, useMemo, type ReactNode } from 'react';
import type {
  SwipeBookState,
  SwipeBookAction,
  SwipeBookView,
  TradeIntent,
  TradePreview,
  PoolWithMarketData,
} from '@/lib/swipebook/types';
import type { TradingSignal, RiskScore } from '@/lib/signals/types';
import type { SocialSignals } from '@/lib/social/types';
import type { UserProgress } from '@/lib/gamification/types';
import type { LeverageValue, TimeframeValue, TargetPercentValue } from '@/lib/cetus/trade-config';

// ── localStorage persistence for active positions ──
const POSITION_STORAGE_PREFIX = 'tapx_active_position';

function getPositionStorageKey(): string {
  // Include wallet address if available from margin manager storage
  // This prevents cross-wallet position restoration
  if (typeof window === 'undefined') return POSITION_STORAGE_PREFIX;
  try {
    const addr = localStorage.getItem('tapx_active_wallet');
    return addr ? `${POSITION_STORAGE_PREFIX}_${addr}` : POSITION_STORAGE_PREFIX;
  } catch {
    return POSITION_STORAGE_PREFIX;
  }
}

function saveActivePosition(prediction: PredictionRound | null, tradeState: QuickTradeState, walletAddress?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (walletAddress) {
      localStorage.setItem('tapx_active_wallet', walletAddress);
    }
    const key = walletAddress ? `${POSITION_STORAGE_PREFIX}_${walletAddress}` : getPositionStorageKey();
    if (prediction && ['watching', 'triggered', 'settling', 'closing'].includes(tradeState)) {
      localStorage.setItem(key, JSON.stringify({ prediction, tradeState }));
    } else {
      localStorage.removeItem(key);
    }
  } catch { /* ignore */ }
}

function loadActivePosition(): { prediction: PredictionRound; tradeState: QuickTradeState } | null {
  if (typeof window === 'undefined') return null;
  try {
    const key = getPositionStorageKey();
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Validate critical numeric fields to prevent NaN in PnL calculations
    const p = parsed?.prediction;
    if (!p || !parsed?.tradeState) return null;
    if (!Number.isFinite(p.entryPrice) || !Number.isFinite(p.collateral) ||
        !Number.isFinite(p.leverage) || !Number.isFinite(p.baseQuantity)) {
      return null;
    }
    // Map non-resumable states to their retry states
    if (parsed.tradeState === 'settling') parsed.tradeState = 'triggered';
    if (parsed.tradeState === 'closing') parsed.tradeState = 'watching';
    return parsed;
  } catch {
    return null;
  }
}

// Prediction round types
export type PredictionDirection = 'long' | 'short';
export type QuickTradeState = 'idle' | 'opening' | 'watching' | 'triggered' | 'settling' | 'closing' | 'result';
export type PredictionMode = 'quick' | 'grid';

export interface PredictionRound {
  id: string;
  poolKey: string;
  direction: PredictionDirection;
  leverage: LeverageValue;
  collateral: number;
  entryPrice: number;
  baseQuantity: number; // position size in base units (needed for closing)
  exitPrice?: number;
  timeframe: TimeframeValue;
  startedAt: number;
  closedAt?: number;
  pnl?: number;
  pnlPercent?: number;
  txDigestOpen?: string;
  txDigestClose?: string;
  result?: 'win' | 'loss' | 'liquidated';
  // TPSL fields
  tpPrice?: number;
  slPrice?: number;
  tpOrderId?: string;
  slOrderId?: string;
  targetPercent?: TargetPercentValue;
  triggeredSide?: 'tp' | 'sl';
}

// Extended state interface with margin/prediction features
interface ExtendedSwipeBookState extends SwipeBookState {
  signals: Map<string, TradingSignal>;
  risks: Map<string, RiskScore>;
  social: Map<string, SocialSignals>;
  userProgress: UserProgress | null;
  watchlist: string[];
  // Margin/prediction state
  quickTradeState: QuickTradeState;
  activePrediction: PredictionRound | null;
  selectedTimeframe: TimeframeValue;
  selectedLeverage: LeverageValue;
  predictionMode: PredictionMode;
  selectedTargetPercent: TargetPercentValue;
  roundHistory: PredictionRound[];
  marginManagerId: string | null;
  // Grid mode
  activeGridOrderId: string | null;
  // Simulation mode
  simulationMode: boolean;
}

// Extended action types
type ExtendedSwipeBookAction =
  | SwipeBookAction
  | { type: 'SET_SIGNALS'; payload: Map<string, TradingSignal> }
  | { type: 'SET_SIGNAL'; payload: { poolAddress: string; signal: TradingSignal } }
  | { type: 'SET_RISKS'; payload: Map<string, RiskScore> }
  | { type: 'SET_RISK'; payload: { poolAddress: string; risk: RiskScore } }
  | { type: 'SET_SOCIAL'; payload: Map<string, SocialSignals> }
  | { type: 'SET_SOCIAL_SIGNALS'; payload: { poolAddress: string; social: SocialSignals } }
  | { type: 'SET_USER_PROGRESS'; payload: UserProgress | null }
  | { type: 'SET_WATCHLIST'; payload: string[] }
  | { type: 'ADD_TO_WATCHLIST'; payload: string }
  | { type: 'REMOVE_FROM_WATCHLIST'; payload: string }
  // Margin/prediction actions
  | { type: 'SET_QUICK_TRADE_STATE'; payload: QuickTradeState }
  | { type: 'SET_ACTIVE_PREDICTION'; payload: PredictionRound | null }
  | { type: 'SET_TIMEFRAME'; payload: TimeframeValue }
  | { type: 'SET_LEVERAGE'; payload: LeverageValue }
  | { type: 'SET_PREDICTION_MODE'; payload: PredictionMode }
  | { type: 'ADD_ROUND'; payload: PredictionRound }
  | { type: 'SET_MARGIN_MANAGER'; payload: string | null }
  | { type: 'SET_TARGET_PERCENT'; payload: TargetPercentValue }
  | { type: 'SET_GRID_ORDER_ID'; payload: string | null }
  | { type: 'SET_SIMULATION_MODE'; payload: boolean }
  | { type: 'RESTORE_POSITION'; payload: { prediction: PredictionRound; tradeState: QuickTradeState } };

const initialState: ExtendedSwipeBookState = {
  currentView: 'swipe',
  currentPoolIndex: 0,
  pools: [],
  pendingTrade: null,
  tradePreview: null,
  isConfirming: false,
  isExecuting: false,
  error: null,
  signals: new Map(),
  risks: new Map(),
  social: new Map(),
  userProgress: null,
  watchlist: [],
  // Margin/prediction defaults
  quickTradeState: 'idle',
  activePrediction: null,
  selectedTimeframe: 30,
  selectedLeverage: 2,
  predictionMode: 'quick',
  selectedTargetPercent: 10,
  roundHistory: [],
  marginManagerId: null,
  activeGridOrderId: null,
  simulationMode: false, // Live testnet mode
};

function swipeBookReducer(state: ExtendedSwipeBookState, action: ExtendedSwipeBookAction): ExtendedSwipeBookState {
  switch (action.type) {
    case 'SET_VIEW':
      return { ...state, currentView: action.payload };
    case 'SET_POOLS':
      return { ...state, pools: action.payload };
    case 'NEXT_POOL':
      return {
        ...state,
        currentPoolIndex: Math.min(state.currentPoolIndex + 1, state.pools.length - 1),
      };
    case 'PREV_POOL':
      return {
        ...state,
        currentPoolIndex: Math.max(state.currentPoolIndex - 1, 0),
      };
    case 'INITIATE_TRADE':
      return { ...state, pendingTrade: action.payload, isConfirming: true };
    case 'SET_PREVIEW':
      return { ...state, tradePreview: action.payload };
    case 'START_CONFIRMING':
      return { ...state, isConfirming: true };
    case 'START_EXECUTING':
      return { ...state, isExecuting: true, isConfirming: false };
    case 'TRADE_SUCCESS':
      return {
        ...state,
        pendingTrade: null,
        tradePreview: null,
        isConfirming: false,
        isExecuting: false,
        currentPoolIndex: Math.min(state.currentPoolIndex + 1, state.pools.length - 1),
      };
    case 'TRADE_ERROR':
      return {
        ...state,
        isExecuting: false,
        error: action.payload,
      };
    case 'CANCEL_TRADE':
      return {
        ...state,
        pendingTrade: null,
        tradePreview: null,
        isConfirming: false,
        isExecuting: false,
      };
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    case 'SET_SIGNALS':
      return { ...state, signals: action.payload };
    case 'SET_SIGNAL': {
      const newSignals = new Map(state.signals);
      newSignals.set(action.payload.poolAddress, action.payload.signal);
      return { ...state, signals: newSignals };
    }
    case 'SET_RISKS':
      return { ...state, risks: action.payload };
    case 'SET_RISK': {
      const newRisks = new Map(state.risks);
      newRisks.set(action.payload.poolAddress, action.payload.risk);
      return { ...state, risks: newRisks };
    }
    case 'SET_SOCIAL':
      return { ...state, social: action.payload };
    case 'SET_SOCIAL_SIGNALS': {
      const newSocial = new Map(state.social);
      newSocial.set(action.payload.poolAddress, action.payload.social);
      return { ...state, social: newSocial };
    }
    case 'SET_USER_PROGRESS':
      return { ...state, userProgress: action.payload };
    case 'SET_WATCHLIST':
      return { ...state, watchlist: action.payload };
    case 'ADD_TO_WATCHLIST':
      if (state.watchlist.includes(action.payload)) {
        return state;
      }
      return { ...state, watchlist: [...state.watchlist, action.payload] };
    case 'REMOVE_FROM_WATCHLIST':
      return {
        ...state,
        watchlist: state.watchlist.filter((addr) => addr !== action.payload),
      };
    // Margin/prediction reducers
    case 'SET_QUICK_TRADE_STATE':
      if (state.quickTradeState === action.payload) return state;
      return { ...state, quickTradeState: action.payload };
    case 'SET_ACTIVE_PREDICTION':
      if (state.activePrediction === action.payload) return state;
      return { ...state, activePrediction: action.payload };
    case 'SET_TIMEFRAME':
      return { ...state, selectedTimeframe: action.payload };
    case 'SET_LEVERAGE':
      return { ...state, selectedLeverage: action.payload };
    case 'SET_PREDICTION_MODE':
      if (state.predictionMode === action.payload) return state;
      return { ...state, predictionMode: action.payload };
    case 'ADD_ROUND': {
      const history = [action.payload, ...state.roundHistory].slice(0, 50);
      return { ...state, roundHistory: history };
    }
    case 'SET_MARGIN_MANAGER':
      return { ...state, marginManagerId: action.payload };
    case 'SET_TARGET_PERCENT':
      return { ...state, selectedTargetPercent: action.payload };
    case 'SET_GRID_ORDER_ID':
      return { ...state, activeGridOrderId: action.payload };
    case 'SET_SIMULATION_MODE':
      return { ...state, simulationMode: action.payload };
    case 'RESTORE_POSITION':
      return {
        ...state,
        activePrediction: action.payload.prediction,
        quickTradeState: action.payload.tradeState,
      };
    default:
      return state;
  }
}

interface SwipeBookContextValue {
  state: ExtendedSwipeBookState;
  dispatch: React.Dispatch<ExtendedSwipeBookAction>;
  // Convenience actions
  setView: (view: SwipeBookView) => void;
  setPools: (pools: PoolWithMarketData[]) => void;
  nextPool: () => void;
  prevPool: () => void;
  initiateTrade: (intent: TradeIntent) => void;
  setPreview: (preview: TradePreview) => void;
  cancelTrade: () => void;
  startExecuting: () => void;
  tradeSuccess: (digest: string) => void;
  tradeError: (error: string) => void;
  clearError: () => void;
  setSignals: (signals: Map<string, TradingSignal>) => void;
  setSignal: (poolAddress: string, signal: TradingSignal) => void;
  setRisks: (risks: Map<string, RiskScore>) => void;
  setRisk: (poolAddress: string, risk: RiskScore) => void;
  setSocial: (social: Map<string, SocialSignals>) => void;
  setSocialSignals: (poolAddress: string, social: SocialSignals) => void;
  setUserProgress: (progress: UserProgress | null) => void;
  setWatchlist: (watchlist: string[]) => void;
  addToWatchlist: (poolAddress: string) => void;
  removeFromWatchlist: (poolAddress: string) => void;
  // Margin/prediction convenience actions
  setQuickTradeState: (state: QuickTradeState) => void;
  setActivePrediction: (prediction: PredictionRound | null) => void;
  setTimeframe: (tf: TimeframeValue) => void;
  setLeverage: (lev: LeverageValue) => void;
  setPredictionMode: (mode: PredictionMode) => void;
  addRound: (round: PredictionRound) => void;
  setMarginManager: (id: string | null) => void;
  setTargetPercent: (tp: TargetPercentValue) => void;
  setGridOrderId: (id: string | null) => void;
  setSimulationMode: (mode: boolean) => void;
  // Computed values
  currentPool: PoolWithMarketData | null;
  currentSignal: TradingSignal | null;
  currentRisk: RiskScore | null;
  currentSocial: SocialSignals | null;
}

const SwipeBookContext = createContext<SwipeBookContextValue | null>(null);

export function SwipeBookProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(swipeBookReducer, initialState);

  // Restore active position from localStorage on mount
  useEffect(() => {
    const saved = loadActivePosition();
    if (saved) {
      dispatch({ type: 'RESTORE_POSITION', payload: saved });
    }
  }, []);

  // Persist active position to localStorage when it changes
  useEffect(() => {
    saveActivePosition(state.activePrediction, state.quickTradeState);
  }, [state.activePrediction, state.quickTradeState]);

  // Compute current pool's data
  const currentPool = state.pools[state.currentPoolIndex] || null;

  const currentSignal = useMemo(() => {
    if (!currentPool) return null;
    return state.signals.get(currentPool.address) || null;
  }, [currentPool, state.signals]);

  const currentRisk = useMemo(() => {
    if (!currentPool) return null;
    return state.risks.get(currentPool.address) || null;
  }, [currentPool, state.risks]);

  const currentSocial = useMemo(() => {
    if (!currentPool) return null;
    return state.social.get(currentPool.address) || null;
  }, [currentPool, state.social]);

  // Stable action creators — dispatch from useReducer never changes
  const actions = useMemo(() => ({
    setView: (view: SwipeBookView) => dispatch({ type: 'SET_VIEW', payload: view }),
    setPools: (pools: PoolWithMarketData[]) => dispatch({ type: 'SET_POOLS', payload: pools }),
    nextPool: () => dispatch({ type: 'NEXT_POOL' }),
    prevPool: () => dispatch({ type: 'PREV_POOL' }),
    initiateTrade: (intent: TradeIntent) => dispatch({ type: 'INITIATE_TRADE', payload: intent }),
    setPreview: (preview: TradePreview) => dispatch({ type: 'SET_PREVIEW', payload: preview }),
    cancelTrade: () => dispatch({ type: 'CANCEL_TRADE' }),
    startExecuting: () => dispatch({ type: 'START_EXECUTING' }),
    tradeSuccess: (digest: string) => dispatch({ type: 'TRADE_SUCCESS', payload: digest }),
    tradeError: (error: string) => dispatch({ type: 'TRADE_ERROR', payload: error }),
    clearError: () => dispatch({ type: 'CLEAR_ERROR' }),
    setSignals: (signals: Map<string, TradingSignal>) => dispatch({ type: 'SET_SIGNALS', payload: signals }),
    setSignal: (poolAddress: string, signal: TradingSignal) =>
      dispatch({ type: 'SET_SIGNAL', payload: { poolAddress, signal } }),
    setRisks: (risks: Map<string, RiskScore>) => dispatch({ type: 'SET_RISKS', payload: risks }),
    setRisk: (poolAddress: string, risk: RiskScore) =>
      dispatch({ type: 'SET_RISK', payload: { poolAddress, risk } }),
    setSocial: (social: Map<string, SocialSignals>) => dispatch({ type: 'SET_SOCIAL', payload: social }),
    setSocialSignals: (poolAddress: string, social: SocialSignals) =>
      dispatch({ type: 'SET_SOCIAL_SIGNALS', payload: { poolAddress, social } }),
    setUserProgress: (progress: UserProgress | null) => dispatch({ type: 'SET_USER_PROGRESS', payload: progress }),
    setWatchlist: (watchlist: string[]) => dispatch({ type: 'SET_WATCHLIST', payload: watchlist }),
    addToWatchlist: (poolAddress: string) => dispatch({ type: 'ADD_TO_WATCHLIST', payload: poolAddress }),
    removeFromWatchlist: (poolAddress: string) =>
      dispatch({ type: 'REMOVE_FROM_WATCHLIST', payload: poolAddress }),
    setQuickTradeState: (s: QuickTradeState) => dispatch({ type: 'SET_QUICK_TRADE_STATE', payload: s }),
    setActivePrediction: (p: PredictionRound | null) => dispatch({ type: 'SET_ACTIVE_PREDICTION', payload: p }),
    setTimeframe: (tf: TimeframeValue) => dispatch({ type: 'SET_TIMEFRAME', payload: tf }),
    setLeverage: (lev: LeverageValue) => dispatch({ type: 'SET_LEVERAGE', payload: lev }),
    setPredictionMode: (mode: PredictionMode) => dispatch({ type: 'SET_PREDICTION_MODE', payload: mode }),
    addRound: (round: PredictionRound) => dispatch({ type: 'ADD_ROUND', payload: round }),
    setMarginManager: (id: string | null) => dispatch({ type: 'SET_MARGIN_MANAGER', payload: id }),
    setTargetPercent: (tp: TargetPercentValue) => dispatch({ type: 'SET_TARGET_PERCENT', payload: tp }),
    setGridOrderId: (id: string | null) => dispatch({ type: 'SET_GRID_ORDER_ID', payload: id }),
    setSimulationMode: (mode: boolean) => dispatch({ type: 'SET_SIMULATION_MODE', payload: mode }),
  }), [dispatch]);

  const value: SwipeBookContextValue = useMemo(() => ({
    state,
    dispatch,
    ...actions,
    // Computed values
    currentPool,
    currentSignal,
    currentRisk,
    currentSocial,
  }), [state, dispatch, actions, currentPool, currentSignal, currentRisk, currentSocial]);

  return (
    <SwipeBookContext.Provider value={value}>
      {children}
    </SwipeBookContext.Provider>
  );
}

export function useSwipeBook() {
  const context = useContext(SwipeBookContext);
  if (!context) {
    throw new Error('useSwipeBook must be used within a SwipeBookProvider');
  }
  return context;
}
