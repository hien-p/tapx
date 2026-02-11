// Grid Bot logic powered by Cetus Limit Orders.
// Calculates grid levels, places batch limit orders, and detects fills
// for automatic rebalancing (placing opposite orders).

import {
  placeLimitOrder,
  cancelLimitOrders,
  getUserLimitOrders,
  LimitOrderStatus,
} from './limit-orders';
import type { LimitOrder } from './limit-orders';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GridConfig {
  /** Token pair info */
  pair: {
    baseType: string;
    quoteType: string;
    baseSymbol: string;
    quoteSymbol: string;
    baseDecimals: number;
    quoteDecimals: number;
  };
  /** Lower bound of the grid range */
  lowerPrice: number;
  /** Upper bound of the grid range */
  upperPrice: number;
  /** Number of grid levels (buy + sell combined) */
  gridCount: number;
  /** Total investment in quote token (e.g. USDC) */
  totalInvestment: number;
  /** Order expiry in milliseconds from now */
  expiryMs: number;
}

export type GridLevelSide = 'buy' | 'sell';

export interface GridLevel {
  /** Grid level index (0 = lowest price) */
  index: number;
  /** Target price at this grid level */
  price: number;
  /** Buy (below current price) or sell (above current price) */
  side: GridLevelSide;
  /** Amount to trade at this level (in quote for buy, in base for sell) */
  quoteAmount: number;
  /** On-chain limit order ID, if placed */
  orderId?: string;
  /** Current status */
  status: 'pending' | 'placed' | 'filled' | 'cancelled';
}

export interface GridState {
  config: GridConfig;
  levels: GridLevel[];
  /** Number of completed round-trips (buy→sell or sell→buy) */
  roundTrips: number;
  /** Total realized profit in quote token */
  realizedProfit: number;
  /** Grid is actively running */
  isActive: boolean;
  /** Timestamp when grid was created */
  createdAt: number;
}

// ---------------------------------------------------------------------------
// Grid calculation
// ---------------------------------------------------------------------------

/**
 * Calculate grid levels given a config and current market price.
 * Levels below current price are BUY orders, above are SELL orders.
 */
export function calculateGridLevels(
  config: GridConfig,
  currentPrice: number,
): GridLevel[] {
  const { lowerPrice, upperPrice, gridCount, totalInvestment } = config;

  if (gridCount < 2) throw new Error('Grid count must be at least 2');
  if (lowerPrice >= upperPrice) throw new Error('Lower price must be less than upper price');
  if (currentPrice < lowerPrice || currentPrice > upperPrice) {
    throw new Error('Current price must be within the grid range');
  }

  const spacing = (upperPrice - lowerPrice) / gridCount;
  const levels: GridLevel[] = [];

  // Amount per grid level (equal distribution in quote terms)
  const amountPerLevel = totalInvestment / gridCount;

  for (let i = 0; i < gridCount; i++) {
    const price = lowerPrice + spacing * (i + 0.5); // center of each grid cell
    const side: GridLevelSide = price < currentPrice ? 'buy' : 'sell';

    levels.push({
      index: i,
      price: Number(price.toFixed(6)),
      side,
      quoteAmount: Number(amountPerLevel.toFixed(4)),
      status: 'pending',
    });
  }

  return levels;
}

/**
 * Get the grid spacing (price difference between adjacent levels).
 */
export function getGridSpacing(config: GridConfig): number {
  return (config.upperPrice - config.lowerPrice) / config.gridCount;
}

/**
 * Estimate profit per round-trip (buy at one level, sell at next level above).
 */
export function estimateProfitPerRoundTrip(config: GridConfig): number {
  const spacing = getGridSpacing(config);
  const amountPerLevel = config.totalInvestment / config.gridCount;
  // Rough estimate: buy at price P, sell at P+spacing
  // Profit ≈ (spacing / midPrice) * amountPerLevel
  const midPrice = (config.lowerPrice + config.upperPrice) / 2;
  return (spacing / midPrice) * amountPerLevel;
}

// ---------------------------------------------------------------------------
// Batch order placement
// ---------------------------------------------------------------------------

/**
 * Build an unsigned transaction that places all grid limit orders in a batch.
 * Returns the transaction and updates level statuses to 'placed'.
 *
 * NOTE: Cetus limit order SDK builds one transaction per order. We place them
 * sequentially and return the last digest. In future, we could merge into a
 * single PTB (Programmable Transaction Block).
 */
export async function placeGridOrders(
  levels: GridLevel[],
  config: GridConfig,
): Promise<{ transactions: Array<{ level: GridLevel; tx: unknown }> }> {
  const pending = levels.filter((l) => l.status === 'pending');
  const txs: Array<{ level: GridLevel; tx: unknown }> = [];
  const expiryTs = Date.now() + config.expiryMs;

  for (const level of pending) {
    // For BUY: pay quote (USDC) to get base (SUI) at target price
    // For SELL: pay base (SUI) to get quote (USDC) at target price
    const isBuy = level.side === 'buy';

    const payCoinType = isBuy ? config.pair.quoteType : config.pair.baseType;
    const targetCoinType = isBuy ? config.pair.baseType : config.pair.quoteType;
    const payDecimals = isBuy ? config.pair.quoteDecimals : config.pair.baseDecimals;
    const targetDecimals = isBuy ? config.pair.baseDecimals : config.pair.quoteDecimals;

    // Calculate raw pay amount
    let payAmount: number;
    if (isBuy) {
      // Pay USDC to buy base at this price level
      payAmount = level.quoteAmount;
    } else {
      // Pay base (convert from quote amount using price)
      payAmount = level.quoteAmount / level.price;
    }

    const rawPayAmount = Math.floor(payAmount * 10 ** payDecimals);

    // Price for limit SDK: how much target you get per pay unit
    // For buy: price = 1/level.price (paying quote, getting base)
    // For sell: price = level.price (paying base, getting quote)
    const limitPrice = isBuy ? 1 / level.price : level.price;

    const tx = await placeLimitOrder({
      pay_coin_type: payCoinType,
      target_coin_type: targetCoinType,
      pay_coin_amount: rawPayAmount,
      price: limitPrice,
      expired_ts: expiryTs,
      pay_decimal: payDecimals,
      target_decimal: targetDecimals,
    });

    txs.push({ level, tx });
  }

  return { transactions: txs };
}

// ---------------------------------------------------------------------------
// Order matching and rebalancing
// ---------------------------------------------------------------------------

/**
 * Match on-chain limit orders to grid levels by comparing coin types and prices.
 * Returns updated grid levels with orderId and status synced from chain.
 */
export function matchOrdersToLevels(
  levels: GridLevel[],
  onChainOrders: LimitOrder[],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  config: GridConfig,
): GridLevel[] {
  return levels.map((level) => {
    // Find matching on-chain order for this level
    if (level.orderId) {
      const order = onChainOrders.find((o) => o.id === level.orderId);
      if (order) {
        if (order.status === LimitOrderStatus.Completed) {
          return { ...level, status: 'filled' as const };
        }
        if (order.status === LimitOrderStatus.Cancelled) {
          return { ...level, status: 'cancelled' as const };
        }
        return { ...level, status: 'placed' as const };
      }
    }
    return level;
  });
}

/**
 * Determine which levels need rebalancing (opposite order placement).
 * When a BUY fills, we need a SELL at the next level above.
 * When a SELL fills, we need a BUY at the next level below.
 */
export function getRebalanceLevels(levels: GridLevel[]): GridLevel[] {
  const rebalanceNeeded: GridLevel[] = [];

  for (const level of levels) {
    if (level.status !== 'filled') continue;

    // Find the opposite level
    if (level.side === 'buy') {
      // Buy filled → place sell at next level above
      const nextAbove = levels.find(
        (l) => l.index === level.index + 1 && l.status !== 'placed',
      );
      if (nextAbove) {
        rebalanceNeeded.push({
          ...nextAbove,
          side: 'sell',
          status: 'pending',
        });
      }
    } else {
      // Sell filled → place buy at next level below
      const nextBelow = levels.find(
        (l) => l.index === level.index - 1 && l.status !== 'placed',
      );
      if (nextBelow) {
        rebalanceNeeded.push({
          ...nextBelow,
          side: 'buy',
          status: 'pending',
        });
      }
    }
  }

  return rebalanceNeeded;
}

// ---------------------------------------------------------------------------
// Cancel all grid orders
// ---------------------------------------------------------------------------

/**
 * Build transactions to cancel all active grid orders.
 */
export async function cancelAllGridOrders(
  levels: GridLevel[],
  config: GridConfig,
): Promise<unknown | null> {
  const activeOrders = levels
    .filter((l) => l.status === 'placed' && l.orderId)
    .map((l) => {
      const isBuy = l.side === 'buy';
      return {
        order_id: l.orderId!,
        pay_coin_type: isBuy ? config.pair.quoteType : config.pair.baseType,
        target_coin_type: isBuy ? config.pair.baseType : config.pair.quoteType,
      };
    });

  if (activeOrders.length === 0) return null;

  return cancelLimitOrders(activeOrders);
}

// ---------------------------------------------------------------------------
// Fetch user's orders (for grid matching)
// ---------------------------------------------------------------------------

export { getUserLimitOrders };

// ---------------------------------------------------------------------------
// localStorage persistence for grid state
// ---------------------------------------------------------------------------

const GRID_STATE_KEY = 'tapx_grid_bot_';

export function saveGridState(walletAddress: string, state: GridState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      GRID_STATE_KEY + walletAddress,
      JSON.stringify(state),
    );
  } catch {}
}

export function loadGridState(walletAddress: string): GridState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(GRID_STATE_KEY + walletAddress);
    if (!raw) return null;
    return JSON.parse(raw) as GridState;
  } catch {
    return null;
  }
}

export function clearGridState(walletAddress: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(GRID_STATE_KEY + walletAddress);
  } catch {}
}
