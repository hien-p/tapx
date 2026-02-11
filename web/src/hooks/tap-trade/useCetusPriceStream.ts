"use client"

import { useState, useEffect, useRef, useCallback, useMemo } from "react"
import type { Pool } from "@/lib/swipebook/types"
import type { PriceTick } from "@/lib/tap-trade/binance"
import { getCetusSDK } from "@/lib/cetus/transactions"
import { getMainnetPool } from "@/lib/cetus/pools"

const POLL_INTERVAL_MS = 800
const MAX_HISTORY = 600
const HISTORY_WINDOW_MS = 65000

/**
 * Convert Cetus CLMM sqrt_price (X64 fixed-point) to a human-readable price.
 *
 * Cetus stores prices as sqrt(price) * 2^64. To recover price:
 *   price = (sqrtPrice / 2^64)^2 * 10^(decimalsA - decimalsB)
 *
 * Note: In Cetus pools, coinTypeA is always the "smaller" address lexicographically.
 * The returned price is denominated in coinTypeB per coinTypeA. We then need to map
 * this back to our pool's base/quote convention.
 */
function sqrtPriceX64ToPrice(
  sqrtPriceStr: string,
  decimalsA: number,
  decimalsB: number,
): number {
  const sqrtPrice = BigInt(sqrtPriceStr)
  const Q64 = BigInt(1) << BigInt(64)
  const priceNum = Number(sqrtPrice) / Number(Q64)
  return priceNum * priceNum * Math.pow(10, decimalsA - decimalsB)
}

/**
 * Fetch the current pool price from Cetus CLMM on-chain data.
 * Uses sdk.Pool.getPool() to read the current_sqrt_price.
 */
async function fetchCetusPoolPrice(pool: Pool): Promise<number> {
  const sdk = getCetusSDK()
  const cetusPool = await sdk.Pool.getPool(pool.address)

  if (!cetusPool?.current_sqrt_price) return 0

  // Cetus pool coinTypeA/B are ordered lexicographically.
  // We need to figure out which one is base and which is quote.
  const coinTypeA = cetusPool.coinTypeA.toLowerCase()
  const baseTypeLower = pool.baseType.toLowerCase()

  // Get decimals in the pool's A/B order
  const decimalsA = coinTypeA.includes(baseTypeLower.split("::").pop() ?? "___NOMATCH")
    ? pool.baseDecimals
    : pool.quoteDecimals
  const decimalsB = decimalsA === pool.baseDecimals ? pool.quoteDecimals : pool.baseDecimals

  // sqrtPriceX64ToPrice returns price of A in terms of B
  const priceAinB = sqrtPriceX64ToPrice(
    cetusPool.current_sqrt_price.toString(),
    decimalsA,
    decimalsB,
  )

  // If coinTypeA == baseType, price is base/quote (what we want)
  // If coinTypeA == quoteType, price is quote/base (need to invert)
  const baseIsCoinA = coinTypeA.endsWith(baseTypeLower.split("::").slice(-2).join("::"))

  return baseIsCoinA ? priceAinB : (priceAinB > 0 ? 1 / priceAinB : 0)
}

interface UseCetusPriceStreamReturn {
  priceHistory: PriceTick[]
  currentPrice: number | null
  isConnected: boolean
}

/**
 * Real-time Cetus pool price stream via polling.
 * Polls the on-chain sqrt_price from Cetus CLMM pools every 800ms.
 *
 * Falls back to mainnet pools for testnet pool keys (using the same
 * TESTNET_TO_MAINNET_KEY mapping from pools.ts).
 */
export function useCetusPriceStream(
  pool: Pool | null
): UseCetusPriceStreamReturn {
  const [priceHistory, setPriceHistory] = useState<PriceTick[]>([])
  const [currentPrice, setCurrentPrice] = useState<number | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const poolKeyRef = useRef<string | null>(null)
  const inflightRef = useRef(false)

  // Resolve to mainnet pool for price data
  const mainnetPool = useMemo(
    () => (pool ? getMainnetPool(pool.poolKey) : null),
    [pool?.poolKey],
  )

  const poll = useCallback(async () => {
    if (!mainnetPool) return
    if (inflightRef.current) return
    inflightRef.current = true
    try {
      const price = await fetchCetusPoolPrice(mainnetPool)

      if (price > 0) {
        const tick: PriceTick = { price, timestamp: Date.now() }
        setCurrentPrice(price)
        setPriceHistory((prev) => {
          const cutoff = Date.now() - HISTORY_WINDOW_MS
          const updated = [...prev.filter((t) => t.timestamp > cutoff), tick]
          if (updated.length > MAX_HISTORY) {
            return updated.slice(-MAX_HISTORY)
          }
          return updated
        })
        setIsConnected(true)
      }
    } catch (err) {
      console.error("[CetusPriceStream] poll error:", err)
    } finally {
      inflightRef.current = false
    }
  }, [mainnetPool])

  useEffect(() => {
    if (pool?.poolKey !== poolKeyRef.current) {
      poolKeyRef.current = pool?.poolKey ?? null
      setPriceHistory([])
      setCurrentPrice(null)
      setIsConnected(false)
    }

    if (!mainnetPool) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
      return
    }

    poll()
    intervalRef.current = setInterval(poll, POLL_INTERVAL_MS)

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [mainnetPool, poll])

  return { priceHistory, currentPrice, isConnected }
}
