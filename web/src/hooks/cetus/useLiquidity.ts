"use client"

// React hook for Cetus CLMM liquidity operations.
// Wraps the SDK functions with wallet signing and on-chain execution.

import { useState, useCallback, useEffect } from 'react';
import { useCurrentAccount, useCurrentClient, useDAppKit } from '@mysten/dapp-kit-react';
import type { SuiJsonRpcClient } from '@mysten/sui/jsonRpc';
import {
    openPositionWithLiquidity,
    closePosition,
    addLiquidity,
    removeLiquidity,
    collectFees,
    getUserPositions,
    fetchPool,
} from '@/lib/cetus/liquidity';
import type {
    OpenPositionWithLiquidityParams,
    AddLiquidityParams,
    RemoveLiquidityParams,
    Position,
} from '@/lib/cetus/liquidity';
import type { Pool as CetusPool } from '@cetusprotocol/cetus-sui-clmm-sdk';

// ---------------------------------------------------------------------------
// Hook return type
// ---------------------------------------------------------------------------

interface UseLiquidityReturn {
    /** User's CLMM positions */
    positions: Position[];
    /** Whether any async operation is in progress */
    isLoading: boolean;
    /** Last error message */
    error: string | null;
    /** Open a new CLMM position with initial liquidity */
    open: (params: Omit<OpenPositionWithLiquidityParams, 'sender'>) => Promise<string | null>;
    /** Close an existing position (remove all liquidity + burn NFT) */
    close: (poolAddress: string, positionId: string) => Promise<string | null>;
    /** Add liquidity to an existing position */
    add: (params: Omit<AddLiquidityParams, 'sender'>) => Promise<string | null>;
    /** Remove liquidity from a position */
    remove: (params: Omit<RemoveLiquidityParams, 'sender'>) => Promise<string | null>;
    /** Collect accrued fees from a position */
    collect: (poolAddress: string, positionId: string) => Promise<string | null>;
    /** Fetch a Cetus CLMM pool by address */
    getPool: (address: string) => Promise<CetusPool | null>;
    /** Re-fetch positions from on-chain */
    refreshPositions: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Helper: sign and execute a transaction via wallet
// ---------------------------------------------------------------------------

async function signAndExecute(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tx: any,
    address: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    dAppKit: any,
    suiClient: SuiJsonRpcClient,
): Promise<string> {
    if (typeof tx.setSenderIfNotSet === 'function') {
        tx.setSenderIfNotSet(address);
    }

    const signed = await dAppKit.signTransaction({ transaction: tx });
    const result = await suiClient.executeTransactionBlock({
        transactionBlock: signed.bytes,
        signature: signed.signature,
        options: { showEffects: true },
    });

    if (!result.digest) {
        throw new Error('Transaction submitted but no digest returned');
    }

    const effects = result.effects;
    if (effects?.status?.status === 'failure') {
        throw new Error(effects.status.error || 'Transaction failed on-chain');
    }

    return result.digest;
}

// ---------------------------------------------------------------------------
// Helper: format errors
// ---------------------------------------------------------------------------

function formatError(err: unknown): string {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Rejected') || msg.includes('rejected')) {
        return 'Transaction was rejected in your wallet.';
    }
    if (msg.includes('Insufficient') || msg.includes('insufficient')) {
        return 'Insufficient balance for this operation.';
    }
    return msg.length > 150 ? msg.slice(0, 150) + '...' : msg;
}

// ---------------------------------------------------------------------------
// useLiquidity hook
// ---------------------------------------------------------------------------

export function useLiquidity(): UseLiquidityReturn {
    const currentAccount = useCurrentAccount();
    const dAppKit = useDAppKit();
    const suiClient = useCurrentClient() as SuiJsonRpcClient;

    const [positions, setPositions] = useState<Position[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const address = currentAccount?.address;

    // ── Fetch positions when wallet connects ─────────────────────────────
    const refreshPositions = useCallback(async () => {
        if (!address) {
            setPositions([]);
            return;
        }

        try {
            const result = await getUserPositions(address);
            setPositions(result);
        } catch (err) {
            console.error('[useLiquidity] Failed to fetch positions:', err);
        }
    }, [address]);

    useEffect(() => {
        refreshPositions();
    }, [refreshPositions]);

    // ── Fetch pool ──────────────────────────────────────────────────────
    const getPool = useCallback(async (poolAddress: string): Promise<CetusPool | null> => {
        try {
            return await fetchPool(poolAddress);
        } catch (err) {
            console.error('[useLiquidity] Failed to fetch pool:', err);
            return null;
        }
    }, []);

    // ── Open position ──────────────────────────────────────────────────
    const open = useCallback(async (
        params: Omit<OpenPositionWithLiquidityParams, 'sender'>,
    ): Promise<string | null> => {
        if (!address) {
            setError('Wallet not connected');
            return null;
        }

        setIsLoading(true);
        setError(null);

        try {
            const tx = await openPositionWithLiquidity({ ...params, sender: address });
            const digest = await signAndExecute(tx, address, dAppKit, suiClient);
            await refreshPositions();
            return digest;
        } catch (err) {
            console.error('[useLiquidity] Open failed:', err);
            setError(formatError(err));
            return null;
        } finally {
            setIsLoading(false);
        }
    }, [address, dAppKit, suiClient, refreshPositions]);

    // ── Close position ─────────────────────────────────────────────────
    const close = useCallback(async (
        poolAddress: string,
        positionId: string,
    ): Promise<string | null> => {
        if (!address) {
            setError('Wallet not connected');
            return null;
        }

        setIsLoading(true);
        setError(null);

        try {
            const tx = await closePosition({
                poolAddress,
                positionId,

                sender: address,
            });
            const digest = await signAndExecute(tx, address, dAppKit, suiClient);
            await refreshPositions();
            return digest;
        } catch (err) {
            console.error('[useLiquidity] Close failed:', err);
            setError(formatError(err));
            return null;
        } finally {
            setIsLoading(false);
        }
    }, [address, dAppKit, suiClient, refreshPositions]);

    // ── Add liquidity ──────────────────────────────────────────────────
    const add = useCallback(async (
        params: Omit<AddLiquidityParams, 'sender'>,
    ): Promise<string | null> => {
        if (!address) {
            setError('Wallet not connected');
            return null;
        }

        setIsLoading(true);
        setError(null);

        try {
            const tx = await addLiquidity({ ...params, sender: address });
            const digest = await signAndExecute(tx, address, dAppKit, suiClient);
            await refreshPositions();
            return digest;
        } catch (err) {
            console.error('[useLiquidity] Add liquidity failed:', err);
            setError(formatError(err));
            return null;
        } finally {
            setIsLoading(false);
        }
    }, [address, dAppKit, suiClient, refreshPositions]);

    // ── Remove liquidity ───────────────────────────────────────────────
    const remove = useCallback(async (
        params: Omit<RemoveLiquidityParams, 'sender'>,
    ): Promise<string | null> => {
        if (!address) {
            setError('Wallet not connected');
            return null;
        }

        setIsLoading(true);
        setError(null);

        try {
            const tx = await removeLiquidity({ ...params, sender: address });
            const digest = await signAndExecute(tx, address, dAppKit, suiClient);
            await refreshPositions();
            return digest;
        } catch (err) {
            console.error('[useLiquidity] Remove liquidity failed:', err);
            setError(formatError(err));
            return null;
        } finally {
            setIsLoading(false);
        }
    }, [address, dAppKit, suiClient, refreshPositions]);

    // ── Collect fees ───────────────────────────────────────────────────
    const collect = useCallback(async (
        poolAddress: string,
        positionId: string,
    ): Promise<string | null> => {
        if (!address) {
            setError('Wallet not connected');
            return null;
        }

        setIsLoading(true);
        setError(null);

        try {
            const tx = await collectFees({
                poolAddress,
                positionId,
                sender: address,
            });
            const digest = await signAndExecute(tx, address, dAppKit, suiClient);
            await refreshPositions();
            return digest;
        } catch (err) {
            console.error('[useLiquidity] Collect fees failed:', err);
            setError(formatError(err));
            return null;
        } finally {
            setIsLoading(false);
        }
    }, [address, dAppKit, suiClient, refreshPositions]);

    return {
        positions,
        isLoading,
        error,
        open,
        close,
        add,
        remove,
        collect,
        getPool,
        refreshPositions,
    };
}
