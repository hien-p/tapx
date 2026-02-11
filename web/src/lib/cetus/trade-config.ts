// Quick trade configuration for Cetus CLMM swaps
// Virtual leverage is handled client-side — no on-chain margin accounts needed.

import { SUI_NETWORK } from './config';

// Leverage options with risk indicators
export const LEVERAGE_OPTIONS = [
  { value: 2 as const, label: '2x', riskRatio: 2.0, liquidationBuffer: '~50%' },
  { value: 3 as const, label: '3x', riskRatio: 1.5, liquidationBuffer: '~33%' },
  { value: 5 as const, label: '5x', riskRatio: 1.25, liquidationBuffer: '~20%' },
] as const;

export type LeverageValue = (typeof LEVERAGE_OPTIONS)[number]['value'];

// Timeframe options for quick trade countdown
export const TIMEFRAME_OPTIONS = [
  { value: 15 as const, label: '15s' },
  { value: 30 as const, label: '30s' },
  { value: 60 as const, label: '1m' },
] as const;

export type TimeframeValue = (typeof TIMEFRAME_OPTIONS)[number]['value'];

// Target percent options for TPSL Quick Trade
export const TARGET_PERCENT_OPTIONS = [
  { value: 2 as const, label: '+2%', slPercent: 2 },
  { value: 3 as const, label: '+3%', slPercent: 3 },
  { value: 5 as const, label: '+5%', slPercent: 5 },
  { value: 10 as const, label: '+10%', slPercent: 5 },
  { value: 20 as const, label: '+20%', slPercent: 10 },
] as const;

export type TargetPercentValue = (typeof TARGET_PERCENT_OPTIONS)[number]['value'];

// ---------------------------------------------------------------------------
// Quick Trade pools — pools that support quick trade with virtual leverage
// ---------------------------------------------------------------------------

const TESTNET_QUICK_TRADE_POOLS = {
  SUI_DBUSDC: {
    poolKey: 'SUI_DBUSDC',
    baseCoin: 'SUI',
    quoteCoin: 'DBUSDC',
    baseDecimals: 9,
    quoteDecimals: 6,
    maxLeverage: 5,
  },
  DEEP_SUI: {
    poolKey: 'DEEP_SUI',
    baseCoin: 'DEEP',
    quoteCoin: 'SUI',
    baseDecimals: 6,
    quoteDecimals: 9,
    maxLeverage: 5,
  },
} as const;

const MAINNET_QUICK_TRADE_POOLS = {
  SUI_USDC: {
    poolKey: 'SUI_USDC',
    baseCoin: 'SUI',
    quoteCoin: 'USDC',
    baseDecimals: 9,
    quoteDecimals: 6,
    maxLeverage: 5,
  },
  DEEP_USDC: {
    poolKey: 'DEEP_USDC',
    baseCoin: 'DEEP',
    quoteCoin: 'USDC',
    baseDecimals: 6,
    quoteDecimals: 6,
    maxLeverage: 5,
  },
  DEEP_SUI: {
    poolKey: 'DEEP_SUI',
    baseCoin: 'DEEP',
    quoteCoin: 'SUI',
    baseDecimals: 6,
    quoteDecimals: 9,
    maxLeverage: 5,
  },
  WAL_USDC: {
    poolKey: 'WAL_USDC',
    baseCoin: 'WAL',
    quoteCoin: 'USDC',
    baseDecimals: 9,
    quoteDecimals: 6,
    maxLeverage: 5,
  },
  WAL_SUI: {
    poolKey: 'WAL_SUI',
    baseCoin: 'WAL',
    quoteCoin: 'SUI',
    baseDecimals: 9,
    quoteDecimals: 9,
    maxLeverage: 5,
  },
  BETH_USDC: {
    poolKey: 'BETH_USDC',
    baseCoin: 'BETH',
    quoteCoin: 'USDC',
    baseDecimals: 8,
    quoteDecimals: 6,
    maxLeverage: 5,
  },
  NS_USDC: {
    poolKey: 'NS_USDC',
    baseCoin: 'NS',
    quoteCoin: 'USDC',
    baseDecimals: 6,
    quoteDecimals: 6,
    maxLeverage: 5,
  },
  WUSDT_USDC: {
    poolKey: 'WUSDT_USDC',
    baseCoin: 'WUSDT',
    quoteCoin: 'USDC',
    baseDecimals: 6,
    quoteDecimals: 6,
    maxLeverage: 5,
  },
} as const;

export const QUICK_TRADE_POOLS =
  SUI_NETWORK === 'testnet' ? TESTNET_QUICK_TRADE_POOLS : MAINNET_QUICK_TRADE_POOLS;

export type QuickTradePoolKey =
  | keyof typeof TESTNET_QUICK_TRADE_POOLS
  | keyof typeof MAINNET_QUICK_TRADE_POOLS;

export const QUICK_TRADE_POOL_KEYS = Object.keys(QUICK_TRADE_POOLS) as QuickTradePoolKey[];

// ---------------------------------------------------------------------------
// TP / SL price calculations
// ---------------------------------------------------------------------------

/**
 * Calculate TP and SL prices from entry price, direction, and target percent.
 */
export function calculateTPSLPrices(
  entryPrice: number,
  direction: 'long' | 'short',
  targetPercent: number,
  slPercent: number,
): { tpPrice: number; slPrice: number } {
  if (direction === 'long') {
    return {
      tpPrice: entryPrice * (1 + targetPercent / 100),
      slPrice: entryPrice * (1 - slPercent / 100),
    };
  }
  // Short: TP when price drops, SL when price rises
  return {
    tpPrice: entryPrice * (1 - targetPercent / 100),
    slPrice: entryPrice * (1 + slPercent / 100),
  };
}

// ---------------------------------------------------------------------------
// Leverage helpers
// ---------------------------------------------------------------------------

/**
 * Get max leverage for a given pool.
 * With virtual leverage all pools currently support up to 5x.
 */
export function getMaxLeverage(poolKey: QuickTradePoolKey): LeverageValue {
  const pool = (QUICK_TRADE_POOLS as Record<string, { maxLeverage: number }>)[poolKey];
  return (pool?.maxLeverage ?? 5) as LeverageValue;
}

/**
 * Get available leverage options for a pool (all options up to max).
 */
export function getAvailableLeverages(poolKey: QuickTradePoolKey): typeof LEVERAGE_OPTIONS[number][] {
  const max = getMaxLeverage(poolKey);
  return LEVERAGE_OPTIONS.filter((opt) => opt.value <= max);
}

// ---------------------------------------------------------------------------
// Liquidation price (virtual leverage)
// ---------------------------------------------------------------------------

/**
 * Calculate the virtual liquidation price.
 * With virtual leverage the liquidation boundary is simply
 * entryPrice +/- (entryPrice / leverage).
 *
 * Long liquidation: entryPrice - (entryPrice / leverage)
 * Short liquidation: entryPrice + (entryPrice / leverage)
 */
export function calculateLiquidationPrice(
  entryPrice: number,
  leverage: number,
  isLong: boolean,
): number {
  if (isLong) {
    return entryPrice - entryPrice / leverage;
  }
  return entryPrice + entryPrice / leverage;
}
