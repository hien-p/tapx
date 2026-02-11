// Client-side position manager for virtual leveraged trading.
// Replaces the engine's in-memory position tracking with localStorage persistence.
// Positions survive browser refresh but are per-wallet.

const STORAGE_KEY_PREFIX = 'tapx_positions_';

export interface ClientPosition {
  id: string;
  walletAddress: string;
  poolKey: string;
  direction: 'long' | 'short';
  collateral: number;
  leverage: number;
  entryPrice: number;
  tpPrice: number;
  slPrice: number;
  swapDigest: string;
  swapOutputAmount: number;
  openedAt: number;
}

export interface PnLResult {
  pnl: number;
  pnlPercent: number;
  exitPrice: number;
}

function getStorageKey(walletAddress: string): string {
  return `${STORAGE_KEY_PREFIX}${walletAddress}`;
}

function loadPositions(walletAddress: string): ClientPosition[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getStorageKey(walletAddress));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function savePositions(walletAddress: string, positions: ClientPosition[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(walletAddress), JSON.stringify(positions));
  } catch {
    // localStorage full or unavailable
  }
}

/**
 * Open a new virtual position. Saves to localStorage.
 */
export function openPosition(params: Omit<ClientPosition, 'id'>): ClientPosition {
  const position: ClientPosition = {
    ...params,
    id: `pos_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  };

  const positions = loadPositions(params.walletAddress);
  positions.push(position);
  savePositions(params.walletAddress, positions);

  return position;
}

/**
 * Close a position and calculate leveraged PnL.
 */
export function closePosition(
  walletAddress: string,
  positionId: string,
  exitPrice: number,
): PnLResult | null {
  const positions = loadPositions(walletAddress);
  const idx = positions.findIndex((p) => p.id === positionId);
  if (idx === -1) return null;

  const position = positions[idx];
  const pnl = calculatePnL(position, exitPrice);

  // Remove from storage
  positions.splice(idx, 1);
  savePositions(walletAddress, positions);

  return { ...pnl, exitPrice };
}

/**
 * Calculate leveraged PnL for a position at a given price.
 */
export function calculatePnL(
  position: ClientPosition,
  currentPrice: number,
): { pnl: number; pnlPercent: number } {
  const priceChange = (currentPrice - position.entryPrice) / position.entryPrice;

  let pnl: number;
  if (position.direction === 'long') {
    pnl = position.collateral * position.leverage * priceChange;
  } else {
    pnl = position.collateral * position.leverage * -priceChange;
  }

  // Cap loss at collateral (can't lose more than you put in)
  pnl = Math.max(pnl, -position.collateral);

  const pnlPercent = (pnl / position.collateral) * 100;
  return { pnl, pnlPercent };
}

/**
 * Check if a position's TP or SL has been triggered.
 */
export function checkTPSL(
  position: ClientPosition,
  currentPrice: number,
): 'tp' | 'sl' | null {
  if (position.direction === 'long') {
    if (currentPrice >= position.tpPrice) return 'tp';
    if (currentPrice <= position.slPrice) return 'sl';
  } else {
    if (currentPrice <= position.tpPrice) return 'tp';
    if (currentPrice >= position.slPrice) return 'sl';
  }
  return null;
}

/**
 * Get all active positions for a wallet.
 */
export function getActivePositions(walletAddress: string): ClientPosition[] {
  return loadPositions(walletAddress);
}

/**
 * Get a single position by ID.
 */
export function getPosition(walletAddress: string, positionId: string): ClientPosition | null {
  const positions = loadPositions(walletAddress);
  return positions.find((p) => p.id === positionId) ?? null;
}

/**
 * Clear all positions for a wallet (used for testing/reset).
 */
export function clearAllPositions(walletAddress: string): void {
  savePositions(walletAddress, []);
}
