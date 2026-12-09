/**
 * Every setting for the Showup site lives here. Until the Showup contract's address is set, the site shows its
 * pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Showup",
    ticker: "SHOWUP",
    tagline: "RSVPs with a deposit on Elysium. Show up and get it back, plus a share of the no-shows' deposits.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    showup: "0xbDBa88076a33a7d2574Ba6f3fd3a2CA9aD725738" as `0x${string}` | "",
    feeVault: "0x3d4DaAcBFD40793f0a632b81EFbD46291927cA71" as `0x${string}` | "",
    /** The $SHOWUP token, once launched on Montra. */
    token: "0x99d70057Bd4Ce137f2eDB8Da18E76106eE415E0E" as `0x${string}` | "",
  },
  /** Block Showup was deployed at. */
  deployBlock: 21116324,

  /** ElyNames on Elysium, for typing wallets as name.ely and showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  showup: {
    /** Must match the contract's limits. */
    maxName: 60,
    maxDetails: 500,
    maxCapacity: 1000,
    maxLeaveHours: 168,
    maxCheckInHours: 168,
    maxAheadDays: 365,
    /** Check-in opens this many hours before the start. */
    checkInEarlyHours: 3,
    /** How long before the start backing out closes, offered on the form (hours; 0 = until the start). */
    leaveHours: [0, 6, 24, 48, 168],
    defaultLeaveHours: 24,
    /** How long check-in stays open after the start, offered on the form (hours). */
    checkInHours: [2, 4, 8, 24],
    defaultCheckInHours: 4,
    /** Deposits suggested on the form, in HYPE. */
    deposits: ["0.05", "0.1", "0.5", "1"],
    defaultDeposit: "0.1",
    defaultCapacity: "50",
    /** Newest events shown on the home page. */
    latest: 12,
    /** Events listed per wallet. */
    listed: 50,
    /** Guests read per page of an event's guest list. */
    guestPage: 200,
  },

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://showup.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once the Showup contract's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.showup);
