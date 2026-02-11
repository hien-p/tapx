// Cetus DCA (Dollar Cost Averaging) SDK wrapper.
// Provides functions to create, close, withdraw, and query DCA orders
// using @cetusprotocol/dca-sdk.

import { CetusDcaSDK, dcaMainnet, dcaTestnet } from '@cetusprotocol/dca-sdk';
import type {
  OpenDcaOrderParams,
  CloseDcaOrderParams,
  WithdrawDcaParams,
  DcaOrder,
  DcaCoinWhiteList,
} from '@cetusprotocol/dca-sdk';
import { SUI_NETWORK } from './config';

// ---------------------------------------------------------------------------
// Re-export types for consumers
// ---------------------------------------------------------------------------

export type { DcaOrder, DcaCoinWhiteList, OpenDcaOrderParams };

// ---------------------------------------------------------------------------
// SDK singleton
// ---------------------------------------------------------------------------

let _dcaSDK: CetusDcaSDK | null = null;

/**
 * Returns a singleton CetusDcaSDK instance configured for the current network.
 * Uses the pre-built config objects from the SDK (dcaMainnet / dcaTestnet).
 */
export function getDcaSDK(): CetusDcaSDK {
  if (!_dcaSDK) {
    const config = SUI_NETWORK === 'mainnet' ? dcaMainnet : dcaTestnet;
    _dcaSDK = CetusDcaSDK.createSDK(config);
  }
  return _dcaSDK;
}

// ---------------------------------------------------------------------------
// Create DCA order
// ---------------------------------------------------------------------------

export interface CreateDCAOrderParams {
  /** Full coin type for the input token (e.g. 0x2::sui::SUI) */
  inCoinType: string;
  /** Full coin type for the output token */
  outCoinType: string;
  /** Total amount to invest (raw u64 as string or number) */
  inAmountTotal: string | number;
  /** Amount per cycle (raw u64 as string or number) */
  inAmountPerCycle: string | number;
  /** Number of cycles */
  cycleCount: number;
  /** Cycle frequency in seconds */
  cycleFrequency: number;
  /** Minimum output per cycle (raw u64), defaults to "0" */
  minOutAmountPerCycle?: string | number;
  /** Maximum output per cycle (raw u64), defaults to max u64 */
  maxOutAmountPerCycle?: string | number;
  /** Wallet address of the sender */
  sender: string;
}

/**
 * Build an unsigned Transaction to open a new DCA order.
 *
 * NOTE: The SDK's Transaction type comes from @mysten/sui v1.x but our project
 * uses @mysten/sui v2.x. We return `any` to avoid version conflicts at the
 * type level. The runtime Transaction object is compatible.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function createDCAOrder(params: CreateDCAOrderParams): Promise<any> {
  const sdk = getDcaSDK();

  // TODO: The OpenDcaOrderParams requires `timestamp` and `signature` fields
  // as anti-abuse measures from Cetus. For the hackathon demo we pass placeholder
  // values. If the SDK rejects these, we need to call a Cetus API endpoint to
  // obtain a valid timestamp+signature pair.
  const openParams: OpenDcaOrderParams = {
    in_coin_type: params.inCoinType,
    out_coin_type: params.outCoinType,
    in_coin_amount: String(params.inAmountTotal),
    cycle_frequency: params.cycleFrequency,
    cycle_count: params.cycleCount,
    per_cycle_min_out_amount: String(params.minOutAmountPerCycle ?? '0'),
    per_cycle_max_out_amount: String(
      params.maxOutAmountPerCycle ?? '18446744073709551615', // u64 max
    ),
    per_cycle_in_amount_limit: String(params.inAmountPerCycle),
    timestamp: Date.now(),
    signature: '',
    fee_rate: 0,
  };

  const tx = await sdk.Dca.dcaOpenOrderPayload(openParams);
  return tx;
}

// ---------------------------------------------------------------------------
// Close DCA order
// ---------------------------------------------------------------------------

/**
 * Build an unsigned Transaction to close (cancel) a DCA order.
 * Returns remaining unswapped funds to the user.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function closeDCAOrder(orderId: string, inCoinType: string, outCoinType: string): any {
  const sdk = getDcaSDK();

  const closeParams: CloseDcaOrderParams[] = [
    {
      order_id: orderId,
      in_coin_type: inCoinType,
      out_coin_type: outCoinType,
    },
  ];

  const tx = sdk.Dca.dcaCloseOrderPayload(closeParams);
  return tx;
}

// ---------------------------------------------------------------------------
// Withdraw accumulated output from DCA order
// ---------------------------------------------------------------------------

/**
 * Build an unsigned Transaction to withdraw accumulated output tokens
 * from a DCA order without closing it.
 */
export async function withdrawDCAOrder(params: {
  orderId: string;
  inCoinType: string;
  outCoinType: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
}): Promise<any> {
  const sdk = getDcaSDK();

  const withdrawParams: WithdrawDcaParams = {
    order_id: params.orderId,
    in_coin_type: params.inCoinType,
    out_coin_type: params.outCoinType,
  };

  const tx = await sdk.Dca.withdrawPayload(withdrawParams);
  return tx;
}

// ---------------------------------------------------------------------------
// Query DCA orders for a wallet
// ---------------------------------------------------------------------------

/**
 * Fetch all DCA orders belonging to a given wallet address.
 */
export async function getUserDCAOrders(walletAddress: string): Promise<DcaOrder[]> {
  const sdk = getDcaSDK();
  const result = await sdk.Dca.getDcaOrders(walletAddress);

  // DataPage has a `data` array property
  return result?.data ?? [];
}

// ---------------------------------------------------------------------------
// Query DCA whitelist (supported coin pairs)
// ---------------------------------------------------------------------------

/**
 * Fetch the whitelist of coins supported for DCA orders.
 * The whitelistMode parameter selects which whitelist to query.
 * Pass 0 for the default/primary whitelist.
 */
export async function getDCAWhitelist(whitelistMode: number = 0): Promise<DcaCoinWhiteList> {
  const sdk = getDcaSDK();
  return sdk.Dca.getDcaCoinWhiteList(whitelistMode);
}

// ---------------------------------------------------------------------------
// Query DCA global config
// ---------------------------------------------------------------------------

export interface DCAGlobalConfig {
  min_cycle_count: number;
  min_cycle_frequency: number;
  whitelist_mode: number;
  [key: string]: unknown;
}

/**
 * Fetch the global DCA configuration (min/max cycle count, frequency, etc.).
 */
export async function getDCAGlobalConfig(): Promise<DCAGlobalConfig | null> {
  const sdk = getDcaSDK();
  const config = await sdk.Dca.getDcaGlobalConfig();
  if (!config) return null;
  return config as DCAGlobalConfig;
}
