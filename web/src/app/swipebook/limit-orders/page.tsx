"use client"

import dynamic from "next/dynamic"

const LimitOrdersPage = dynamic(() => import("@/components/limit-orders-page"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-screen bg-slate-950">
      <p className="text-white/60 text-sm">Loading Limit Orders...</p>
    </div>
  ),
})

export default function Page() {
  return <LimitOrdersPage />
}
