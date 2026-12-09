"use client";

import { formatUnits, parseUnits, type Address } from "viem";
import { useReadContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { elyResolverAbi } from "./abis";
import { showup, ZERO } from "./coins";

export const HOUR = 3_600;

/** A guest's seat on the contract. */
export const SEAT = { None: 0, Going: 1, CheckedIn: 2, Paid: 3 } as const;
/** Where an event stands by the contract's clock. */
export const PHASE = { Open: 0, Started: 1, Ended: 2, Cancelled: 3 } as const;

export type Event = {
  id: bigint;
  host: Address;
  deposit: bigint;
  /** Each checked-in guest's share of the no-shows' deposits (shown once check-in has closed). */
  share: bigint;
  startsAt: number;
  leaveBy: number;
  checkInEnds: number;
  capacity: number;
  going: number;
  checkedIn: number;
  paid: number;
  feeBps: number;
  cancelled: boolean;
  settled: boolean;
  name: string;
  details: string;
  phase: number;
  /** Everyone who ever saved a seat, including those who backed out. */
  guests: number;
};

export type Guest = { wallet: Address; seat: number };

type RawGathering = {
  host: Address;
  deposit: bigint;
  share: bigint;
  startsAt: number;
  leaveBy: number;
  checkInEnds: number;
  capacity: number;
  going: number;
  checkedIn: number;
  paid: number;
  feeBps: number;
  cancelled: boolean;
  settled: boolean;
  name: string;
  details: string;
};
type RawView = { gathering: RawGathering; id: bigint; phase: number; guests: bigint };

export const toEvent = (v: RawView): Event => ({
  id: v.id,
  host: v.gathering.host,
  deposit: v.gathering.deposit,
  share: v.gathering.share,
  startsAt: Number(v.gathering.startsAt),
  leaveBy: Number(v.gathering.leaveBy),
  checkInEnds: Number(v.gathering.checkInEnds),
  capacity: Number(v.gathering.capacity),
  going: Number(v.gathering.going),
  checkedIn: Number(v.gathering.checkedIn),
  paid: Number(v.gathering.paid),
  feeBps: Number(v.gathering.feeBps),
  cancelled: v.gathering.cancelled,
  settled: v.gathering.settled,
  name: v.gathering.name,
  details: v.gathering.details,
  phase: Number(v.phase),
  guests: Number(v.guests),
});

// --------------------------------------------------------------- the rules

/** The phase by the viewer's clock (the contract decides; this keeps the page right between reads). */
export function phaseAt(e: Event, now: number) {
  if (e.cancelled) return PHASE.Cancelled;
  if (!now) return e.phase;
  if (now > e.checkInEnds) return PHASE.Ended;
  if (now >= e.startsAt) return PHASE.Started;
  return PHASE.Open;
}
export const canLeave = (e: Event, now: number) => !e.cancelled && !!now && now < e.leaveBy;
export const checkInOpen = (e: Event, now: number) => !e.cancelled && !!now && now + SITE.showup.checkInEarlyHours * HOUR >= e.startsAt && now <= e.checkInEnds;
export const noShows = (e: Event) => e.going - e.checkedIn;
/** What each checked-in guest would get on top of their deposit if check-in closed now. */
export function shareNow(e: Event) {
  if (e.settled || e.phase === PHASE.Ended) return e.share;
  if (!e.checkedIn) return 0n;
  const pool = BigInt(noShows(e)) * e.deposit;
  return (pool - (pool * BigInt(e.feeBps)) / 10_000n) / BigInt(e.checkedIn);
}
/** What a seat is paid once it can be claimed. */
export function payoutFor(e: Event, seat: number) {
  if (e.cancelled) return seat === SEAT.Going || seat === SEAT.CheckedIn ? e.deposit : 0n;
  if (e.checkedIn === 0) return seat === SEAT.Going ? e.deposit : 0n;
  return seat === SEAT.CheckedIn ? e.deposit + shareNow(e) : 0n;
}
export const pct = (bps: number) => `${bps / 100}%`;

export type Tone = "gold" | "sea" | "amber" | "dim";
export const toneClass = { gold: "border-gold/60 text-gold", sea: "border-sea/50 text-sea", amber: "border-amber/60 text-amber", dim: "text-muted" } as const;

export function eventStatus(e: Event, now: number): { text: string; tone: Tone } {
  const p = phaseAt(e, now);
  if (p === PHASE.Cancelled) return { text: "Cancelled · refunded", tone: "dim" };
  if (p === PHASE.Ended) return { text: e.checkedIn ? "Ended · payouts open" : "Ended · nobody checked in", tone: "gold" };
  if (p === PHASE.Started) return { text: "Happening · check-in open", tone: "amber" };
  if (checkInOpen(e, now)) return { text: "Starting soon · check-in open", tone: "amber" };
  if (e.going >= e.capacity) return { text: "Full", tone: "dim" };
  return { text: "Taking RSVPs", tone: "sea" };
}

export const seatText = (seat: number, e: Event) =>
  seat === SEAT.Going ? (phaseAt(e, 0) === PHASE.Ended && e.checkedIn ? "Didn't show" : "Going") : seat === SEAT.CheckedIn ? "Checked in" : seat === SEAT.Paid ? "Paid out" : "Backed out";

// -------------------------------------------------------------------- reads

const fast = { refetchInterval: 8_000 } as const;

export function useEvent(id: bigint) {
  const r = useReadContract({ ...showup, functionName: "getEvent", args: [id], query: { enabled: IS_LIVE, retry: 1, ...fast } });
  return { e: r.data ? toEvent(r.data as RawView) : undefined, loading: r.isLoading && IS_LIVE };
}

export function useEvents(ids: readonly bigint[]) {
  const r = useReadContract({ ...showup, functionName: "getEvents", args: [ids], query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 15_000 } });
  const list = ((r.data as readonly RawView[] | undefined) ?? []).map(toEvent);
  return { list, loading: r.isLoading && ids.length > 0 };
}

export function useEventCount() {
  const r = useReadContract({ ...showup, functionName: "eventCount", query: { enabled: IS_LIVE, refetchInterval: 15_000 } });
  return { count: r.data as bigint | undefined, loading: r.isLoading && IS_LIVE };
}

/** An event's guest list, from `start`, a page at a time. */
export function useGuests(id: bigint, start: number) {
  const n = SITE.showup.guestPage;
  const r = useReadContract({ ...showup, functionName: "guests", args: [id, BigInt(start), BigInt(n)], query: { enabled: IS_LIVE, ...fast } });
  const list = ((r.data as readonly Guest[] | undefined) ?? []).map((g) => ({ wallet: g.wallet, seat: Number(g.seat) }));
  return { list, loading: r.isLoading && IS_LIVE };
}

export function useSeat(id: bigint, wallet?: Address) {
  const r = useReadContract({ ...showup, functionName: "seatOf", args: [id, wallet ?? ZERO], query: { enabled: IS_LIVE && !!wallet, ...fast } });
  return Number((r.data as number | undefined) ?? 0);
}

/** Events a wallet hosted or saved a seat at, newest first, up to `listed`. */
export function useWalletEvents(wallet?: Address) {
  const r = useReadContract({ ...showup, functionName: "eventsOf", args: [wallet ?? ZERO], query: { enabled: IS_LIVE && !!wallet, refetchInterval: 15_000 } });
  const all = (r.data as readonly bigint[] | undefined) ?? [];
  const ids = [...all].slice(-SITE.showup.listed).reverse();
  return { ids, count: all.length, loading: r.isLoading && IS_LIVE && !!wallet };
}

/** HYPE waiting for a wallet (a payment its wallet didn't accept). */
export function useOwed(wallet?: Address) {
  const r = useReadContract({ ...showup, functionName: "owed", args: [wallet ?? ZERO], query: { enabled: IS_LIVE && !!wallet, refetchInterval: 15_000 } });
  return (r.data as bigint | undefined) ?? 0n;
}

// ---------------------------------------------------------------- formatting

export const hoursText = (h: number) => (h === 0 ? "until the start" : h % 24 === 0 ? (h === 24 ? "1 day" : h === 168 ? "1 week" : `${h / 24} days`) : h === 1 ? "1 hour" : `${h} hours`);

/** An amount of HYPE, kept short. */
export function amountText(v: bigint) {
  const x = Number(formatUnits(v, 18));
  return x.toLocaleString("en-US", { maximumFractionDigits: x >= 1000 ? 2 : x >= 1 ? 4 : 6 });
}
export const hype = (v: bigint) => `${amountText(v)} HYPE`;

/** Parses a typed HYPE amount; undefined if it isn't a number above 0 that fits. */
export function toUnits(text: string) {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  try {
    const v = parseUnits(t, 18);
    return v > 0n && v < 2n ** 128n ? v : undefined;
  } catch {
    return undefined;
  }
}

const ELY = /^[a-z0-9-]+\.ely$/i;
const HEX = /^0x[0-9a-fA-F]{40}$/;

/** A wallet typed as 0x… or name.ely. Undefined until it resolves. */
export function useWalletInput(text: string) {
  const t = text.trim();
  const label = ELY.test(t) ? t.slice(0, -4).toLowerCase() : null;
  const r = useReadContract({
    address: SITE.elyNames.resolver,
    abi: elyResolverAbi,
    functionName: "resolve",
    args: [label ?? ""],
    chainId: ELYSIUM.id,
    query: { enabled: !!label, staleTime: 60_000 },
  });
  const res = r.data as Address | undefined;
  const address = HEX.test(t) ? (t as Address) : label && res && res !== ZERO ? res : undefined;
  const looking = !!label && r.isLoading;
  return { address, looking, unknown: !!t && !looking && !address };
}

export const textBytes = (s: string) => new TextEncoder().encode(s).length;
export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** A date and time in the viewer's time zone. */
export const whenText = (t: number) =>
  new Date(t * 1000).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const dayText = (t: number) => new Date(t * 1000).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
export const timeText = (t: number) => new Date(t * 1000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
