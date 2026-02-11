"use client"

import dynamic from "next/dynamic"

const PoolsPage = dynamic(() => import("@/components/pools-page"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-screen bg-slate-950">
      <p className="text-white/60 text-sm">Loading Pool Analytics...</p>
    </div>
  ),
})

export default function Page() {
  return <PoolsPage />
}
