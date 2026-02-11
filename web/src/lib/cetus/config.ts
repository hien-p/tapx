export type SuiNetwork = "testnet" | "mainnet"

export const SUI_NETWORK: SuiNetwork =
  (process.env.NEXT_PUBLIC_SUI_NETWORK as SuiNetwork) || "testnet"

export const DUMMY_SENDER =
  "0x44e12ed495a913b594b5b73c5358b6a6516d4e3742f7a0dcdec12053b6b0aced"

export const FLOAT_SCALAR = 1_000_000_000n
