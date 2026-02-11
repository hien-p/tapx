// Cetus CLMM Liquidity Management SDK wrapper.
// Provides functions to open/close positions, add/remove liquidity,
// and collect fees using @cetusprotocol/cetus-sui-clmm-sdk v5.4+.

import { initCetusSDK, d } from '@cetusprotocol/cetus-sui-clmm-sdk';
import type {
    CetusClmmSDK,
    Pool as CetusPool,
    Position,
} from '@cetusprotocol/cetus-sui-clmm-sdk';
import BN from 'bn.js';
import { SUI_NETWORK, DUMMY_SENDER } from './config';

// ---------------------------------------------------------------------------
// Re-export types for consumers
// ---------------------------------------------------------------------------

export type { Position };

// ---------------------------------------------------------------------------
// SDK singleton
// ---------------------------------------------------------------------------

let _sdk: CetusClmmSDK | null = null;

export function getClmmSDK(): CetusClmmSDK {
    if (!_sdk) {
        _sdk = initCetusSDK({ network: SUI_NETWORK, wallet: DUMMY_SENDER });
    }
    return _sdk;
}

// ---------------------------------------------------------------------------
// Fetch pool data
// ---------------------------------------------------------------------------

export async function fetchPool(poolAddress: string): Promise<CetusPool> {
    const sdk = getClmmSDK();
    return sdk.Pool.getPool(poolAddress);
}

export async function fetchPools(): Promise<CetusPool[]> {
    const sdk = getClmmSDK();
    const result = await sdk.Pool.getPoolsWithPage([]);
    return result ?? [];
}

// ---------------------------------------------------------------------------
// Fetch user positions
// ---------------------------------------------------------------------------

export async function getUserPositions(address: string): Promise<Position[]> {
    const sdk = getClmmSDK();
    const positions = await sdk.Position.getPositionList(address, []);
    return positions ?? [];
}

export async function getPosition(positionId: string): Promise<Position> {
    const sdk = getClmmSDK();
    return sdk.Position.getPositionById(positionId);
}

// ---------------------------------------------------------------------------
// Open position + add initial liquidity
// ---------------------------------------------------------------------------

export interface OpenPositionWithLiquidityParams {
    poolAddress: string;
    tickLower: number;
    tickUpper: number;
    /** Human-readable amount of coin A */
    amountA: number;
    /** Human-readable amount of coin B */
    amountB: number;
    /** Which coin amount is fixed: true = fix A, false = fix B */
    fixAmountA: boolean;
    slippage: number;
    decimalsA: number;
    decimalsB: number;
    sender: string;
}

/**
 * Build an unsigned Transaction to open a new CLMM position and add initial
 * liquidity in a single call.
 *
 * Uses the SDK's AddLiquidityFixTokenParams with is_open=true, which internally
 * opens the position and adds liquidity in one transaction.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function openPositionWithLiquidity(params: OpenPositionWithLiquidityParams): Promise<any> {
    const sdk = getClmmSDK();
    sdk.senderAddress = params.sender;

    const pool = await sdk.Pool.getPool(params.poolAddress);

    const rawA = d(params.amountA).mul(d(10).pow(d(params.decimalsA))).toFixed(0);
    const rawB = d(params.amountB).mul(d(10).pow(d(params.decimalsB))).toFixed(0);

    const tx = await sdk.Position.createAddLiquidityFixTokenPayload(
        {
            pool_id: pool.poolAddress,
            coinTypeA: pool.coinTypeA,
            coinTypeB: pool.coinTypeB,
            pos_id: '',  // empty string = create new position
            tick_lower: params.tickLower.toString(),
            tick_upper: params.tickUpper.toString(),
            amount_a: rawA,
            amount_b: rawB,
            fix_amount_a: params.fixAmountA,
            is_open: true,
            slippage: params.slippage,
            collect_fee: false,
            rewarder_coin_types: [],
        },
        {
            slippage: params.slippage,
            curSqrtPrice: new BN(pool.current_sqrt_price.toString()),
        },
    );

    return tx;
}

// ---------------------------------------------------------------------------
// Add liquidity to an existing position
// ---------------------------------------------------------------------------

export interface AddLiquidityParams {
    poolAddress: string;
    positionId: string;
    amountA: number;
    amountB: number;
    fixAmountA: boolean;
    decimalsA: number;
    decimalsB: number;
    slippage: number;
    sender: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function addLiquidity(params: AddLiquidityParams): Promise<any> {
    const sdk = getClmmSDK();
    sdk.senderAddress = params.sender;

    const pool = await sdk.Pool.getPool(params.poolAddress);
    const position = await sdk.Position.getPositionById(params.positionId);

    const rawA = d(params.amountA).mul(d(10).pow(d(params.decimalsA))).toFixed(0);
    const rawB = d(params.amountB).mul(d(10).pow(d(params.decimalsB))).toFixed(0);

    const tx = await sdk.Position.createAddLiquidityFixTokenPayload(
        {
            pool_id: pool.poolAddress,
            coinTypeA: pool.coinTypeA,
            coinTypeB: pool.coinTypeB,
            pos_id: params.positionId,
            tick_lower: position.tick_lower_index.toString(),
            tick_upper: position.tick_upper_index.toString(),
            amount_a: rawA,
            amount_b: rawB,
            fix_amount_a: params.fixAmountA,
            is_open: false,
            slippage: params.slippage,
            collect_fee: true,
            rewarder_coin_types: [],
        },
        {
            slippage: params.slippage,
            curSqrtPrice: new BN(pool.current_sqrt_price.toString()),
        },
    );

    return tx;
}

// ---------------------------------------------------------------------------
// Remove liquidity from a position
// ---------------------------------------------------------------------------

export interface RemoveLiquidityParams {
    poolAddress: string;
    positionId: string;
    /** Delta liquidity to remove (raw string from position.liquidity * percentage) */
    deltaLiquidity: string;
    sender: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function removeLiquidity(params: RemoveLiquidityParams): Promise<any> {
    const sdk = getClmmSDK();
    sdk.senderAddress = params.sender;

    const pool = await sdk.Pool.getPool(params.poolAddress);

    const tx = await sdk.Position.removeLiquidityTransactionPayload({
        pool_id: pool.poolAddress,
        coinTypeA: pool.coinTypeA,
        coinTypeB: pool.coinTypeB,
        pos_id: params.positionId,
        delta_liquidity: params.deltaLiquidity,
        min_amount_a: '0',
        min_amount_b: '0',
        collect_fee: true,
        rewarder_coin_types: [],
    });

    return tx;
}

// ---------------------------------------------------------------------------
// Close position (remove all liquidity + collect fees + burn NFT)
// ---------------------------------------------------------------------------

export async function closePosition(params: {
    poolAddress: string;
    positionId: string;
    sender: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
}): Promise<any> {
    const sdk = getClmmSDK();
    sdk.senderAddress = params.sender;

    const pool = await sdk.Pool.getPool(params.poolAddress);

    const tx = await sdk.Position.closePositionTransactionPayload({
        pool_id: pool.poolAddress,
        coinTypeA: pool.coinTypeA,
        coinTypeB: pool.coinTypeB,
        pos_id: params.positionId,
        min_amount_a: '0',
        min_amount_b: '0',
        collect_fee: true,
        rewarder_coin_types: [],
    });

    return tx;
}

// ---------------------------------------------------------------------------
// Collect fees from a position
// ---------------------------------------------------------------------------

export async function collectFees(params: {
    poolAddress: string;
    positionId: string;
    sender: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
}): Promise<any> {
    const sdk = getClmmSDK();
    sdk.senderAddress = params.sender;

    const pool = await sdk.Pool.getPool(params.poolAddress);

    const tx = await sdk.Position.collectFeeTransactionPayload({
        pool_id: pool.poolAddress,
        coinTypeA: pool.coinTypeA,
        coinTypeB: pool.coinTypeB,
        pos_id: params.positionId,
    });

    return tx;
}

// ---------------------------------------------------------------------------
// Tick / Price helpers
// ---------------------------------------------------------------------------

/**
 * Convert a human-readable price to a tick index.
 * tick = log1.0001(price * 10^(decimalsB - decimalsA))
 */
export function priceToTick(price: number, decimalsA: number, decimalsB: number): number {
    const adjustedPrice = price * Math.pow(10, decimalsB - decimalsA);
    return Math.round(Math.log(adjustedPrice) / Math.log(1.0001));
}

/**
 * Convert a tick index back to a human-readable price.
 */
export function tickToPrice(tick: number, decimalsA: number, decimalsB: number): number {
    const sqrtPrice = Math.pow(1.0001, tick);
    return sqrtPrice / Math.pow(10, decimalsB - decimalsA);
}
