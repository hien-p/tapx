import type { Pool } from '@/lib/swipebook/types';
import { SUI_NETWORK } from '@/lib/cetus/config';

// Coin type addresses for mainnet
export const COIN_TYPES = {
  SUI: '0x2::sui::SUI',
  USDC: '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC',
  DEEP: '0xdeeb7a4662eec9f2f3def03fb937a663dddaa2e215b8078a284d026b7946c270::deep::DEEP',
  WUSDT: '0xc060006111016b8a020ad5b33834984a437aaa7d3c74c18e09a95d48aceab08c::coin::COIN',
  WUSDC: '0x5d4b302506645c37ff133b98c4b50a5ae14841659738d6d733d59d0d217a93bf::coin::COIN',
  BETH: '0xd0e89b2af5e4910726fbcd8b8dd37bb79b29e5f83f7491bca830e94f7f226d29::eth::ETH',
  NS: '0x5145494a5f5100e645e4b0aa950fa6b68f614e8c59e17bc5ded3495123a79178::ns::NS',
  TYPUS: '0xf82dc05634970553615eef6112a1ac4fb7bf10272bf6cbe0f80ef44a6c489385::typus::TYPUS',
  AUSD: '0x2053d08c1e2bd02791056171aab0fd12bd7cd7efad2ab8f6b9c8902f14df2ff2::ausd::AUSD',
  DRF: '0x294de7579d55c110a00a7c4946e09a1b5cbeca2592fbb83fd7bfacba3cfeaf0e::drf::DRF',
  SEND: '0xb45fcfcc2cc07ce0702cc2d229621e046c906ef14d9b25e8e4d25f6e8763fef7::send::SEND',
  WAL: '0x356a26eb9e012a68958082340d4c4116e7f55615cf27affcff209cf0ae544f59::wal::WAL',
  XBTC: '0x876a4b7bce8aeaef60464c11f4026903e9afacab79b9b142686158aa86560b50::xbtc::XBTC',
} as const;

// Testnet coin types
export const TESTNET_COIN_TYPES = {
  SUI: '0x2::sui::SUI',
  DEEP: '0x36dbef866a1d62bf7328989a10fb2f07d769f4ee587c0de4a0a256e57e0a58a8::deep::DEEP',
  DBUSDC: '0xf7152c05930480cd740d7311b5b8b45c6f488e3a53a11c3f74a6fac36a52e0d7::DBUSDC::DBUSDC',
  DBUSDT: '0xf7152c05930480cd740d7311b5b8b45c6f488e3a53a11c3f74a6fac36a52e0d7::DBUSDT::DBUSDT',
  WAL: '0x9ef7676a9f81937a52ae4b2af8d511a28a0b080477c0c2db40b0ab8882240d76::wal::WAL',
  DBTC: '0x6502dae813dbe5e42643c119a6450a518481f03063febc7e20238e43b6ea9e86::dbtc::DBTC',
} as const;

export type CoinKey = keyof typeof COIN_TYPES;

// Coin decimals
export const COIN_DECIMALS: Record<CoinKey, number> = {
  SUI: 9,
  USDC: 6,
  DEEP: 6,
  WUSDT: 6,
  WUSDC: 6,
  BETH: 8,
  NS: 6,
  TYPUS: 9,
  AUSD: 6,
  DRF: 6,
  SEND: 6,
  WAL: 9,
  XBTC: 8,
};

// Pool configurations for mainnet — Cetus CLMM pool addresses
export const MAINNET_POOLS: Record<string, Pool> = {
  SUI_USDC: {
    poolKey: 'SUI_USDC',
    address: '0xcf994611fd4c48e277ce3ffd4d4364c914af2c3cbb05f7bf6facd371de688571',
    baseCoin: 'SUI',
    quoteCoin: 'USDC',
    baseType: COIN_TYPES.SUI,
    quoteType: COIN_TYPES.USDC,
    baseDecimals: COIN_DECIMALS.SUI,
    quoteDecimals: COIN_DECIMALS.USDC,
  },
  DEEP_USDC: {
    poolKey: 'DEEP_USDC',
    address: '0xe01243f37f712ef87e556afb9b1d03d0fae13f96d324ec912daffc339dfdcbd2',
    baseCoin: 'DEEP',
    quoteCoin: 'USDC',
    baseType: COIN_TYPES.DEEP,
    quoteType: COIN_TYPES.USDC,
    baseDecimals: COIN_DECIMALS.DEEP,
    quoteDecimals: COIN_DECIMALS.USDC,
  },
  DEEP_SUI: {
    poolKey: 'DEEP_SUI',
    address: '0x7b24a6a5c4b67f2dc4e32033160e9db12bded99f20e92ae05073cae30e88b483',
    baseCoin: 'DEEP',
    quoteCoin: 'SUI',
    baseType: COIN_TYPES.DEEP,
    quoteType: COIN_TYPES.SUI,
    baseDecimals: COIN_DECIMALS.DEEP,
    quoteDecimals: COIN_DECIMALS.SUI,
  },
  WUSDT_USDC: {
    poolKey: 'WUSDT_USDC',
    address: '0xc8d7a1503dc2f9f5b05449a87d8733593e2f0f3e7bffd90541252782e4d2ca20',
    baseCoin: 'WUSDT',
    quoteCoin: 'USDC',
    baseType: COIN_TYPES.WUSDT,
    quoteType: COIN_TYPES.USDC,
    baseDecimals: COIN_DECIMALS.WUSDT,
    quoteDecimals: COIN_DECIMALS.USDC,
  },
  BETH_USDC: {
    poolKey: 'BETH_USDC',
    address: '0x0771b42c67b4e8bf44bc08a08db158e5020dfa60f80b4f69e05b1fe13a4aa75d',
    baseCoin: 'BETH',
    quoteCoin: 'USDC',
    baseType: COIN_TYPES.BETH,
    quoteType: COIN_TYPES.USDC,
    baseDecimals: COIN_DECIMALS.BETH,
    quoteDecimals: COIN_DECIMALS.USDC,
  },
  WAL_USDC: {
    poolKey: 'WAL_USDC',
    address: '0x37a35eee13e02e7bd0d07f3e78f5fc0cf7aa40bb3a2e3a6e9fffa8bff9f9ef16',
    baseCoin: 'WAL',
    quoteCoin: 'USDC',
    baseType: COIN_TYPES.WAL,
    quoteType: COIN_TYPES.USDC,
    baseDecimals: COIN_DECIMALS.WAL,
    quoteDecimals: COIN_DECIMALS.USDC,
  },
  WAL_SUI: {
    poolKey: 'WAL_SUI',
    address: '0x63e1fcef3aab2f90c9d96d4501fc348c39f8dfc058e8072a1c839fc573ffc5f3',
    baseCoin: 'WAL',
    quoteCoin: 'SUI',
    baseType: COIN_TYPES.WAL,
    quoteType: COIN_TYPES.SUI,
    baseDecimals: COIN_DECIMALS.WAL,
    quoteDecimals: COIN_DECIMALS.SUI,
  },
  NS_USDC: {
    poolKey: 'NS_USDC',
    address: '0x4a02a5b0c3a70f6be02d09d3b1b8aa77e86da30fa1c5c75e4ed8ea28a9e1e0df',
    baseCoin: 'NS',
    quoteCoin: 'USDC',
    baseType: COIN_TYPES.NS,
    quoteType: COIN_TYPES.USDC,
    baseDecimals: COIN_DECIMALS.NS,
    quoteDecimals: COIN_DECIMALS.USDC,
  },
};

// Testnet pools — Cetus CLMM testnet pool addresses
export const TESTNET_POOLS: Record<string, Pool> = {
  DEEP_SUI: {
    poolKey: 'DEEP_SUI',
    address: '0x0e0d29b0a1e529d42cc4ae57819c8dae5f679ac8ded647dfb316f024b7e1139f',
    baseCoin: 'DEEP',
    quoteCoin: 'SUI',
    baseType: TESTNET_COIN_TYPES.DEEP,
    quoteType: TESTNET_COIN_TYPES.SUI,
    baseDecimals: 6,
    quoteDecimals: 9,
  },
  SUI_DBUSDC: {
    poolKey: 'SUI_DBUSDC',
    address: '0x6bd72c38a4af0d3f1e1e7345efcb745b8e0041d549c0d018f149f17846e009e0',
    baseCoin: 'SUI',
    quoteCoin: 'DBUSDC',
    baseType: TESTNET_COIN_TYPES.SUI,
    quoteType: TESTNET_COIN_TYPES.DBUSDC,
    baseDecimals: 9,
    quoteDecimals: 6,
  },
};

// SwipeBook pools — curated list for the swipe interface (most liquid pairs)
export const SWIPEBOOK_POOL_KEYS = [
  'SUI_USDC',
  'DEEP_USDC',
  'WAL_USDC',
  'NS_USDC',
  'DEEP_SUI',
  'WAL_SUI',
  'BETH_USDC',
  'WUSDT_USDC',
] as const;

export const TESTNET_SWIPEBOOK_POOL_KEYS = [
  'DEEP_SUI',
  'SUI_DBUSDC',
] as const;

export type SwipeBookPoolKey = (typeof SWIPEBOOK_POOL_KEYS)[number];

export function getPool(key: string): Pool | undefined {
  const pools = SUI_NETWORK === 'testnet' ? TESTNET_POOLS : MAINNET_POOLS;
  return pools[key];
}

export function getSwipeBookPools(): Pool[] {
  if (SUI_NETWORK === 'testnet') {
    return TESTNET_SWIPEBOOK_POOL_KEYS.map((key) => TESTNET_POOLS[key]).filter(Boolean);
  }
  return SWIPEBOOK_POOL_KEYS.map((key) => MAINNET_POOLS[key]).filter(Boolean);
}

export function getPoolByAddress(address: string): Pool | undefined {
  const pools = SUI_NETWORK === 'testnet' ? TESTNET_POOLS : MAINNET_POOLS;
  return Object.values(pools).find((pool) => pool.address === address);
}

/**
 * Map any pool key (including testnet) to its mainnet equivalent.
 * Used by the price streamer to always fetch live prices from mainnet pools.
 */
const TESTNET_TO_MAINNET_KEY: Record<string, string> = {
  DEEP_SUI: 'DEEP_SUI',
  SUI_DBUSDC: 'SUI_USDC',
};

export function getMainnetPool(poolKey: string): Pool | undefined {
  const mainnetKey = TESTNET_TO_MAINNET_KEY[poolKey] ?? poolKey;
  return MAINNET_POOLS[mainnetKey];
}

/**
 * Find all pools where a given coin type is the base token.
 * Used to find alternative swap routes when the primary pool lacks liquidity.
 */
export function findPoolsWithBase(baseType: string): Pool[] {
  const pools = SUI_NETWORK === 'testnet' ? TESTNET_POOLS : MAINNET_POOLS;
  return Object.values(pools).filter((p) => p.baseType === baseType);
}

/**
 * Find all pools where a given coin type is the quote token.
 */
export function findPoolsWithQuote(quoteType: string): Pool[] {
  const pools = SUI_NETWORK === 'testnet' ? TESTNET_POOLS : MAINNET_POOLS;
  return Object.values(pools).filter((p) => p.quoteType === quoteType);
}
