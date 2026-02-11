// Cetus Limit Order SDK wrapper.
// Provides a singleton SDK instance and convenience functions for placing,
// cancelling, and claiming limit orders.
//
// IMPORTANT: The limit-sdk bundles @mysten/sui v1.x Transaction types, but our
// project uses @mysten/sui v2.x. The Transaction objects returned from the SDK
// are structurally identical at runtime, so they work fine when passed to
// dapp-kit's signTransaction(). We type returns as `any` here and let the
// consuming hook cast them to the project's Transaction type.

import {
  CetusLimitOrderSDK,
  limitMainnet,
  limitTestnet,
  LimitOrderUtils,
  LimitOrderStatus,
} from '@cetusprotocol/limit-sdk';
import type {
  PlaceLimitOrderParams,
  LimitOrder,
  CancelOrderByOwnerParams,
  ClaimTargetCoinParams,
  LimitOrderToken,
} from '@cetusprotocol/limit-sdk';
import { SUI_NETWORK } from './config';

// Re-export types and utilities for consumers
export { LimitOrderStatus, LimitOrderUtils };
export type { LimitOrder, PlaceLimitOrderParams, LimitOrderToken };

// ---------------------------------------------------------------------------
// Singleton SDK
// ---------------------------------------------------------------------------

let _sdk: CetusLimitOrderSDK | null = null;

/**
 * Returns the singleton CetusLimitOrderSDK instance, initialised for the
 * current network (`testnet` or `mainnet`).
 */
export function getLimitOrderSDK(): CetusLimitOrderSDK {
  if (!_sdk) {
    const config = SUI_NETWORK === 'mainnet' ? limitMainnet : limitTestnet;
    _sdk = CetusLimitOrderSDK.createSDK(config);
  }
  return _sdk;
}

// ---------------------------------------------------------------------------
// Place a limit order
// ---------------------------------------------------------------------------

/**
 * Build an unsigned transaction for placing a limit order.
 *
 * @param params - The PlaceLimitOrderParams expected by the SDK:
 *   - pay_coin_type: full coin type of the token being paid
 *   - target_coin_type: full coin type of the token being received
 *   - pay_coin_amount: amount in smallest units (raw, NOT human-readable)
 *   - price: human-readable target price (pay per target)
 *   - expired_ts: expiration timestamp in milliseconds
 *   - pay_decimal: decimals of the pay coin
 *   - target_decimal: decimals of the target coin
 *
 * @returns An unsigned Transaction (typed as `any` due to SDK v1/v2 mismatch).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function placeLimitOrder(params: PlaceLimitOrderParams): Promise<any> {
  const sdk = getLimitOrderSDK();
  const tx = await sdk.LimitOrder.placeLimitOrder(params);
  return tx;
}

// ---------------------------------------------------------------------------
// Cancel limit orders
// ---------------------------------------------------------------------------

/**
 * Build an unsigned transaction to cancel one or more limit orders owned by
 * the current user.
 *
 * @param orders - Array of CancelOrderByOwnerParams, each containing:
 *   - order_id: the on-chain object ID of the order
 *   - pay_coin_type: full coin type of the pay token
 *   - target_coin_type: full coin type of the target token
 *
 * @returns An unsigned Transaction (typed as `any`).
 */
export async function cancelLimitOrders(
  orders: CancelOrderByOwnerParams[],
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  const sdk = getLimitOrderSDK();
  const tx = await sdk.LimitOrder.cancelOrdersByOwner(orders);
  return tx;
}

// ---------------------------------------------------------------------------
// Claim target coin from a completed order
// ---------------------------------------------------------------------------

/**
 * Build an unsigned transaction to claim the target coin from a completed
 * (or partially completed) limit order.
 *
 * @param params - ClaimTargetCoinParams:
 *   - order_id: the on-chain object ID of the order
 *   - pay_coin_type: full coin type of the pay token
 *   - target_coin_type: full coin type of the target token
 *
 * @returns An unsigned Transaction (typed as `any`).
 */
export async function claimLimitOrder(
  params: ClaimTargetCoinParams,
// eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  const sdk = getLimitOrderSDK();
  const tx = await sdk.LimitOrder.claimTargetCoin(params);
  return tx;
}

// ---------------------------------------------------------------------------
// Query user's limit orders
// ---------------------------------------------------------------------------

/**
 * Fetch all limit orders owned by the given address.
 *
 * @param address - The Sui wallet address (0x...)
 * @returns Array of LimitOrder objects.
 */
export async function getUserLimitOrders(
  address: string,
): Promise<LimitOrder[]> {
  const sdk = getLimitOrderSDK();
  const page = await sdk.LimitOrder.getOwnerLimitOrderList(address);
  return page.data ?? [];
}

// ---------------------------------------------------------------------------
// Supported tokens
// ---------------------------------------------------------------------------

/**
 * Fetch the list of tokens supported by Cetus limit orders.
 */
export async function getSupportedTokens(): Promise<LimitOrderToken[]> {
  const sdk = getLimitOrderSDK();
  return sdk.LimitOrder.getLimitOrderTokenList();
}
