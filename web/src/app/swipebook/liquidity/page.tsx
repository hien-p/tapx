"use client"

import dynamic from "next/dynamic"

const LiquidityPage = dynamic(() => import("@/components/liquidity-page"), {
    ssr: false,
    loading: () => (
        <div className="flex items-center justify-center h-screen bg-slate-950">
            <p className="text-white/60 text-sm">Loading Liquidity...</p>
        </div>
    ),
})

export default function Page() {
    return <LiquidityPage />
}
