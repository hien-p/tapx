"use client"

import dynamic from "next/dynamic"

const PositionsPage = dynamic(() => import("@/components/positions-page"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-screen bg-slate-950">
      <p className="text-white/60 text-sm">Loading LP Positions...</p>
    </div>
  ),
})

export default function Page() {
  return <PositionsPage />
}
