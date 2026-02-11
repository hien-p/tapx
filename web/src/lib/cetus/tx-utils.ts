const TRANSIENT_STATUS_CODES = [502, 503, 504];

export function getUserFriendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);

  // Network / RPC transient errors
  if (TRANSIENT_STATUS_CODES.some((code) => msg.includes(`status code: ${code}`))) {
    return 'Network is busy. Please try again in a few seconds.';
  }
  if (msg.includes('Failed to fetch') || msg.includes('network error')) {
    return 'Network connection lost. Check your internet and try again.';
  }

  // Wallet rejection
  if (msg.includes('Rejected') || msg.includes('rejected') || msg.includes('User rejected')) {
    return 'Transaction was rejected in your wallet.';
  }

  // Insufficient balance
  if (msg.includes('Insufficient') || msg.includes('insufficient')) {
    return 'Insufficient balance for this trade.';
  }

  // Cetus slippage exceeded
  if (
    msg.includes('OVER_SLIPPAGE') ||
    msg.includes('amount_out_below_minimum') ||
    msg.includes('AmountOutBelowMinimum')
  ) {
    return 'Slippage exceeded. The price moved too much. Try increasing slippage tolerance or reducing trade size.';
  }

  // Cetus insufficient liquidity / swap errors
  if (msg.includes('LiquidityInsufficient') || msg.includes('liquidity_insufficient')) {
    return 'Not enough liquidity in the pool. Try a smaller amount or different pair.';
  }
  if (
    msg.includes('swap') &&
    (msg.includes('exceed') || msg.includes('isExceed'))
  ) {
    return 'Not enough liquidity in the pool. Try a smaller amount or different pair.';
  }

  // Generic swap failure
  if (msg.includes('SwapError') || msg.includes('swap_error')) {
    return 'Swap failed. Try a smaller amount or different pair.';
  }

  // Amount too small
  if (msg.includes('AmountTooSmall') || msg.includes('amount_too_small')) {
    return 'Trade amount is too small. Increase the amount and try again.';
  }

  // Pyth oracle stale price
  if (msg.includes('check_price_is_fresh') || (msg.includes('pyth') && msg.includes(', 3)'))) {
    return 'Oracle price is stale. Please try again in a few seconds.';
  }

  // Coin balance / object resolution errors
  if (msg.includes('CoinNotFound') || msg.includes('coin_not_found')) {
    return 'Required coin not found in your wallet. Make sure you have the token.';
  }

  return msg;
}
