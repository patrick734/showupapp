"use client";

import Link from "next/link";
import { useState } from "react";
import type { Address } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { showup, useNames, ZERO } from "@/lib/coins";
import { short } from "@/lib/format";
import { useMounted, useNow } from "@/lib/hooks";
import {
  PHASE,
  SEAT,
  canLeave,
  checkInOpen,
  eventStatus,
  hype,
  noShows,
  payoutFor,
  pct,
  phaseAt,
  same,
  seatText,
  shareNow,
  toneClass,
  useEvent,
  useGuests,
  useOwed,
  useSeat,
  whenText,
  type Event,
  type Guest,
} from "@/lib/showup";
import { Note, chip, until, useSend } from "./send";

type Send = ReturnType<typeof useSend>;

export function Box({ title, tone, children }: { title: string; tone?: "gold" | "amber"; children: React.ReactNode }) {
  const border = tone === "gold" ? "border-gold/40" : tone === "amber" ? "border-amber/50" : "";
  const text = tone === "gold" ? "!text-gold" : tone === "amber" ? "!text-amber" : "";
  return (
    <div className={`panel space-y-2.5 p-4 sm:p-5 ${border}`}>
      <span className={`label block ${text}`}>{title}</span>
      {children}
    </div>
  );
}

export function Fact({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="min-w-0 border border-line bg-panel-2 px-3 py-2.5" title={title ?? value}>
      <span className="label block truncate">{label}</span>
      <span className="num mt-1 block break-words text-[13.5px] text-soft">{value}</span>
    </div>
  );
}

const seatTone = (seat: number, e: Event, t: number) =>
  seat === SEAT.CheckedIn || seat === SEAT.Paid ? toneClass.gold : seat === SEAT.Going ? (phaseAt(e, t) === PHASE.Ended && e.checkedIn ? toneClass.amber : toneClass.sea) : toneClass.dim;

/** One event: what and when, the deposit and seats, the guest list, and what the connected wallet can do. */
export function EventView({ id }: { id: bigint }) {
  const { address } = useAccount();
  const now = useNow();
  const mounted = useMounted();
  const { e, loading } = useEvent(id);
  const seat = useSeat(id, address);
  const names = useNames(e ? [e.host] : []);
  // Kept above the boxes so their messages stay on screen after the box they came from goes away.
  const joinS = useSend();
  const leaveS = useSend();
  const claimS = useSend();
  const cancelS = useSend();
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Events appear here once the contract is live.</p>;
  if (loading) return <p className="panel p-5 text-[14px] text-muted">Loading event #{id.toString()}…</p>;
  if (!e) return <p className="panel p-5 text-[14px] text-soft">There&apos;s no event #{id.toString()}.</p>;

  const t = mounted ? now : 0;
  const st = eventStatus(e, t);
  const phase = phaseAt(e, t);
  const isHost = same(address, e.host);
  const ended = phase === PHASE.Ended;
  const hostName = (names(e.host) ?? short(e.host)) + (isHost ? " (you)" : "");
  const share = shareNow(e);

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <span className="label">Event #{e.id.toString()}</span>
          <span className={`chip ${toneClass[st.tone]}`}>
            <span className="dot !h-1.5 !w-1.5" />
            {st.text}
          </span>
        </div>
        <h1 className="mt-2 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{e.name}</h1>
        <p className="num mt-1 text-[12.5px] text-muted">
          {mounted ? whenText(e.startsAt) : "…"}
          {mounted && phase === PHASE.Open ? ` · starts ${until(e.startsAt, t)}` : ""} · hosted by{" "}
          <Link href={`/w/${e.host}`} className="text-soft hover:text-sea">
            {hostName}
          </Link>
        </p>
        {e.details && <p className="mt-3 whitespace-pre-wrap break-words text-[14.5px] leading-relaxed text-soft">{e.details}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Fact label="Deposit" value={hype(e.deposit)} />
          <Fact label="Going" value={`${e.going} of ${e.capacity}`} />
          {ended || e.cancelled ? (
            <>
              <Fact label="Checked in" value={e.cancelled ? "Cancelled" : `${e.checkedIn} · ${noShows(e)} didn't show`} />
              <Fact label="Each paid" value={e.cancelled || !e.checkedIn ? `${hype(e.deposit)} back` : hype(e.deposit + share)} />
            </>
          ) : (
            <>
              <Fact
                label="Back out until"
                value={mounted ? (e.leaveBy > t ? until(e.leaveBy, t).replace(/^in /, "") + " left" : "Closed") : "…"}
                title={mounted ? whenText(e.leaveBy) : undefined}
              />
              <Fact label="Check-in closes" value={mounted ? whenText(e.checkInEnds) : "…"} />
            </>
          )}
        </div>
        {phase === PHASE.Started && (
          <p className="num mt-2 text-[11.5px] text-muted">
            {e.checkedIn} checked in so far. If check-in closed now, each would get {hype(e.deposit + share)} (their deposit plus {hype(share)}).
          </p>
        )}
        {ended && e.checkedIn > 0 && noShows(e) > 0 && (
          <p className="num mt-2 text-[11.5px] text-muted">
            {noShows(e)} no-show deposit{noShows(e) === 1 ? "" : "s"} ({hype(BigInt(noShows(e)) * e.deposit)}) split between {e.checkedIn}, less the {pct(e.feeBps)} fee. {e.paid} paid
            out so far.
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-4">
          {isHost && !e.cancelled && checkInOpen(e, t) && <CheckInBox e={e} />}
          <GuestList e={e} t={t} me={address} />
        </div>
        <div className="min-w-0 space-y-4 self-start">
          {address && !isHost && <SeatBox e={e} seat={seat} t={t} wallet={address} join={joinS} leave={leaveS} claim={claimS} />}
          {!address && phase === PHASE.Open && (
            <Box title="Save a seat" tone="gold">
              <p className="text-[13px] text-soft">Connect your wallet (top right) to RSVP with a {hype(e.deposit)} deposit.</p>
            </Box>
          )}
          {isHost && <HostBox e={e} t={t} send={cancelS} />}
          <Note msg={joinS.msg} />
          <Note msg={leaveS.msg} />
          <Note msg={claimS.msg} />
          <Note msg={cancelS.msg} />
          <OwedBox />
        </div>
      </div>
    </div>
  );
}

/** The connected guest's seat: RSVP, back out, or take what's due. */
function SeatBox({ e, seat, t, wallet, join, leave, claim }: { e: Event; seat: number; t: number; wallet: Address; join: Send; leave: Send; claim: Send }) {
  const phase = phaseAt(e, t);
  const due = useReadContract({ ...showup, functionName: "due", args: [e.id, wallet], query: { enabled: phase === PHASE.Ended || e.cancelled, refetchInterval: 8_000 } });
  const dueNow = (due.data as bigint | undefined) ?? 0n;

  if (e.cancelled) {
    if (seat === SEAT.Going || seat === SEAT.CheckedIn)
      return (
        <Box title="Cancelled" tone="amber">
          <p className="text-[13px] text-soft">The host cancelled this event. Take your {hype(e.deposit)} deposit back.</p>
          <button type="button" onClick={() => void claim.run((w) => w({ ...showup, functionName: "claim", args: [e.id, wallet] }), "Your deposit is back.")} disabled={!!claim.busy} className="btn btn-gold h-11 w-full">
            {claim.busy ?? `Take back ${hype(e.deposit)}`}
          </button>
        </Box>
      );
    return seat === SEAT.Paid ? <Box title="Your seat"><p className="text-[13px] text-soft">Cancelled. Your deposit was returned.</p></Box> : null;
  }

  if (seat === SEAT.None) {
    if (phase !== PHASE.Open) return null;
    if (e.going >= e.capacity)
      return (
        <Box title="Save a seat">
          <p className="text-[13px] text-soft">Every seat is taken. One may open up if a guest backs out{e.leaveBy > t ? ` before ${whenText(e.leaveBy)}` : ""}.</p>
        </Box>
      );
    const leaveClosed = e.leaveBy <= t;
    return (
      <Box title="Save a seat" tone="gold">
        <p className="text-[13px] text-soft">
          Put down {hype(e.deposit)}. The contract holds it, not the host.{" "}
          {leaveClosed ? "Backing out has closed, so your seat is locked in once you RSVP." : `You can back out for all of it until ${whenText(e.leaveBy)}.`} Get checked in at the
          event and you get it back, plus an equal share of the no-shows&apos; deposits. Don&apos;t show up and it goes to the guests who did.
        </p>
        <button type="button" onClick={() => void join.run((w) => w({ ...showup, functionName: "join", args: [e.id], value: e.deposit }), "You're going. See you there.")} disabled={!!join.busy} className="btn btn-gold h-11 w-full">
          {join.busy ?? `RSVP · ${hype(e.deposit)}`}
        </button>
      </Box>
    );
  }

  if (seat === SEAT.Paid) {
    return (
      <Box title="Your seat" tone="gold">
        <p className="text-[13px] text-soft">You were paid out: {e.checkedIn ? hype(e.deposit + e.share) : hype(e.deposit)}. Thanks for showing up.</p>
      </Box>
    );
  }

  if (phase === PHASE.Ended) {
    return dueNow > 0n ? (
      <Box title="Your payout" tone="gold">
        <p className="text-[13px] text-soft">{e.checkedIn ? "You were checked in." : "Nobody was checked in, so every guest gets their deposit back."} Take {hype(dueNow)}.</p>
        <button type="button" onClick={() => void claim.run((w) => w({ ...showup, functionName: "claim", args: [e.id, wallet] }), "Paid out.")} disabled={!!claim.busy} className="btn btn-gold h-11 w-full">
          {claim.busy ?? `Take ${hype(dueNow)}`}
        </button>
      </Box>
    ) : (
      <Box title="Your seat">
        <p className="text-[13px] text-soft">You weren&apos;t checked in, so your deposit went to the guests who were.</p>
      </Box>
    );
  }

  if (seat === SEAT.CheckedIn) {
    return (
      <Box title="Your seat" tone="gold">
        <p className="text-[13px] text-soft">
          You&apos;re checked in. When check-in closes ({whenText(e.checkInEnds)}) you can take {hype(payoutFor(e, SEAT.CheckedIn))} or more, if more people don&apos;t show.
        </p>
      </Box>
    );
  }

  // Going.
  const mayLeave = canLeave(e, t);
  return (
    <Box title="You're going" tone="gold">
      <p className="text-[13px] text-soft">
        Your {hype(e.deposit)} is held for this event. At the event, ask the host to check in your wallet ({short(wallet)}).{" "}
        {mayLeave ? `You can still back out for all of it, until ${whenText(e.leaveBy)}.` : "Backing out has closed."}
      </p>
      {mayLeave && (
        <button type="button" onClick={() => void leave.run((w) => w({ ...showup, functionName: "leave", args: [e.id] }), "You backed out. Your deposit is back.")} disabled={!!leave.busy} className="btn h-10 w-full">
          {leave.busy ?? `Back out · get ${hype(e.deposit)} back`}
        </button>
      )}
    </Box>
  );
}

/** The host's controls: cancel before the start; what happens next. */
function HostBox({ e, t, send }: { e: Event; t: number; send: Send }) {
  const [sure, setSure] = useState(false);
  const phase = phaseAt(e, t);
  if (e.cancelled) return <Box title="You're hosting"><p className="text-[13px] text-soft">You cancelled this event. Every guest can take their deposit back.</p></Box>;
  return (
    <Box title="You're hosting" tone="gold">
      <p className="text-[13px] text-soft">
        {phase === PHASE.Open
          ? checkInOpen(e, t)
            ? "Check-in is open: check guests in as they arrive."
            : `Check-in opens ${SITE.showup.checkInEarlyHours} hours before the start (${whenText(e.startsAt - SITE.showup.checkInEarlyHours * 3600)}).`
          : phase === PHASE.Started
            ? `Check guests in as they arrive. Check-in closes ${whenText(e.checkInEnds)}.`
            : "Check-in has closed. Guests take their payouts here, and anyone can pay a guest out from the list."}{" "}
        Deposits never go to you. Share this page&apos;s link so people can RSVP.
      </p>
      {phase === PHASE.Open && (
        <>
          <label className="flex items-center gap-2.5 text-[12.5px] text-muted">
            <input type="checkbox" checked={sure} onChange={(x) => setSure(x.target.checked)} aria-label="confirm cancel" className="h-4 w-4 accent-[var(--color-gold)]" />
            Cancel the event: every guest can take their deposit back. This can&apos;t be undone.
          </label>
          <button type="button" onClick={() => void send.run((w) => w({ ...showup, functionName: "cancel", args: [e.id] }), "Cancelled. Guests can take their deposits back.")} disabled={!sure || !!send.busy} className="btn h-10 w-full">
            {send.busy ?? "Cancel the event"}
          </button>
        </>
      )}
    </Box>
  );
}

/** Pages through the guest list. */
function useAllGuests(e: Event) {
  const [page, setPage] = useState(0);
  const n = SITE.showup.guestPage;
  const { list, loading } = useGuests(e.id, page * n);
  const pages = Math.max(1, Math.ceil(e.guests / n));
  return { list, loading, page, pages, setPage };
}

function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (p: number) => void }) {
  if (pages < 2) return null;
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => setPage(page - 1)} disabled={page === 0} className="btn h-8 !px-3">
        ←
      </button>
      <span className="num text-[11.5px] text-muted">
        {page + 1}/{pages}
      </span>
      <button type="button" onClick={() => setPage(page + 1)} disabled={page + 1 >= pages} className="btn h-8 !px-3">
        →
      </button>
    </div>
  );
}

/** The host checks guests in (or undoes a mistake), several at a time. */
function CheckInBox({ e }: { e: Event }) {
  const g = useAllGuests(e);
  const names = useNames(g.list.map((x) => x.wallet));
  const [find, setFind] = useState("");
  const [picked, setPicked] = useState<Address[]>([]);
  const send = useSend();
  const f = find.trim().toLowerCase();
  const rows = g.list.filter((x) => (x.seat === SEAT.Going || x.seat === SEAT.CheckedIn) && (!f || x.wallet.toLowerCase().includes(f) || (names(x.wallet) ?? "").toLowerCase().includes(f)));
  const toggle = (w: Address) => setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : [...p, w]));
  const seatOf = (w: Address) => g.list.find((x) => x.wallet === w)?.seat;
  const toIn = picked.filter((w) => seatOf(w) === SEAT.Going);
  const toOut = picked.filter((w) => seatOf(w) === SEAT.CheckedIn);
  const run = (ws: Address[], on: boolean) =>
    void send.run((w) => w({ ...showup, functionName: "checkIn", args: [e.id, ws, on] }), on ? `Checked in ${ws.length}.` : `Undid ${ws.length}.`).then((r) => r && setPicked([]));

  return (
    <Box title={`Check-in · ${e.checkedIn} of ${e.going}`} tone="gold">
      <p className="text-[12.5px] text-muted">Pick the guests who are here, then check them in in one transaction. Ask a guest to show their wallet address or .ely name.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input value={find} onChange={(x) => setFind(x.target.value)} placeholder="Find by 0x… or name.ely" aria-label="find guest" spellCheck={false} className="num h-10 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13px] outline-none focus:border-gold/60" />
        <Pager {...g} />
      </div>
      {g.loading ? (
        <p className="text-[13px] text-muted">Loading guests…</p>
      ) : rows.length ? (
        <div className="max-h-[420px] divide-y divide-line overflow-y-auto border border-line">
          {rows.map((x) => (
            <label key={x.wallet} className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 hover:bg-panel-2">
              <span className="flex min-w-0 items-center gap-2.5">
                <input type="checkbox" checked={picked.includes(x.wallet)} onChange={() => toggle(x.wallet)} aria-label={`pick ${x.wallet}`} className="h-4 w-4 flex-none accent-[var(--color-gold)]" />
                <span className="num min-w-0 truncate text-[12.5px] text-soft">{names(x.wallet) ? `${names(x.wallet)} · ${short(x.wallet)}` : x.wallet}</span>
              </span>
              <span className={`chip flex-none ${x.seat === SEAT.CheckedIn ? toneClass.gold : toneClass.sea}`}>{x.seat === SEAT.CheckedIn ? "Checked in" : "Going"}</span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-muted">{f ? "No guest matches that." : "Nobody is going yet."}</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={() => run(toIn, true)} disabled={!toIn.length || !!send.busy} className="btn btn-gold h-11">
          {send.busy ?? `Check in ${toIn.length || ""}`.trim()}
        </button>
        <button type="button" onClick={() => run(toOut, false)} disabled={!toOut.length || !!send.busy} className="btn h-11">
          Undo {toOut.length || ""}
        </button>
      </div>
      <Note msg={send.msg} />
    </Box>
  );
}

/** Everyone who saved a seat, where they stand, and (once check-in closes) a way to pay any of them out. */
function GuestList({ e, t, me }: { e: Event; t: number; me?: Address }) {
  const g = useAllGuests(e);
  const names = useNames(g.list.map((x) => x.wallet));
  const [show, setShow] = useState<"all" | "in">("all");
  const send = useSend();
  const phase = phaseAt(e, t);
  const payable = (x: Guest) => (phase === PHASE.Ended || e.cancelled) && payoutFor(e, x.seat) > 0n;
  const list = g.list.filter((x) => (show === "all" ? x.seat !== SEAT.None : x.seat === SEAT.CheckedIn || (x.seat === SEAT.Paid && e.checkedIn > 0 && !e.cancelled)));
  const left = g.list.filter((x) => x.seat === SEAT.None).length;
  return (
    <div className="panel min-w-0 space-y-2.5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShow("all")} className={chip(show === "all")}>
            Guests · {e.going}
          </button>
          <button type="button" onClick={() => setShow("in")} className={chip(show === "in")}>
            Checked in · {e.checkedIn}
          </button>
        </div>
        <Pager {...g} />
      </div>
      {g.loading ? (
        <p className="text-[13px] text-muted">Loading…</p>
      ) : list.length ? (
        <div className="divide-y divide-line border border-line">
          {list.map((x) => (
            <div key={x.wallet} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 py-2.5">
              <Link href={`/w/${x.wallet}`} className="num min-w-0 flex-1 truncate text-[12.5px] text-soft hover:text-sea">
                {(names(x.wallet) ?? short(x.wallet)) + (same(x.wallet, me) ? " (you)" : "")}
              </Link>
              <span className="flex flex-none items-center gap-2">
                {payable(x) && (
                  <button
                    type="button"
                    onClick={() => void send.run((w) => w({ ...showup, functionName: "claim", args: [e.id, x.wallet] }), `Paid ${short(x.wallet)} out.`)}
                    disabled={!!send.busy}
                    className="btn h-7 !px-2.5 !text-[10.5px]"
                    title="Anyone can send a guest their payout; it always goes to the guest."
                  >
                    Pay {hype(payoutFor(e, x.seat))}
                  </button>
                )}
                <span className={`chip ${seatTone(x.seat, e, t)}`}>{seatText(x.seat, { ...e, phase })}</span>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-muted">{show === "in" ? "Nobody is checked in yet." : "Nobody has RSVPed yet."}</p>
      )}
      {left > 0 && show === "all" && <p className="text-[12px] text-muted">{left} backed out in time and got their deposit back.</p>}
      <Note msg={send.msg} />
    </div>
  );
}

/** HYPE the connected wallet couldn't be sent, kept for it. */
export function OwedBox() {
  const { address } = useAccount();
  const owed = useOwed(address);
  const w = useSend();
  if (!address || !owed) return w.msg ? <Note msg={w.msg} /> : null;
  return (
    <Box title="Waiting for you" tone="amber">
      <p className="text-[12.5px] text-muted">{hype(owed)} couldn&apos;t be pushed to your wallet, so it&apos;s kept for you here.</p>
      <button type="button" onClick={() => void w.run((x) => x({ ...showup, functionName: "withdraw", args: [address ?? ZERO] }), "Withdrawn.")} disabled={!!w.busy} className="btn h-10 w-full">
        {w.busy ?? "Withdraw"}
      </button>
      <Note msg={w.msg} />
    </Box>
  );
}
