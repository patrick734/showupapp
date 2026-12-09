"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { parseEventLogs } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { showupAbi } from "@/lib/abis";
import { showup } from "@/lib/coins";
import { explain, useReadyWallet } from "@/lib/hooks";
import { HOUR, hoursText, hype, pct, textBytes, toUnits, whenText } from "@/lib/showup";
import { Count, Note, area, chip, field, useSend } from "./send";

/** A datetime-local value (the viewer's time zone) for a unix time. */
const localInput = (t: number) => {
  const d = new Date(t * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Make an event: a name, details, a deposit, seats, when it starts, until when guests can back out, and check-in. */
export function EventForm() {
  const router = useRouter();
  const { address } = useAccount();
  const C = SITE.showup;
  const feeBps = Number((useReadContract({ ...showup, functionName: "feeBps", query: { enabled: IS_LIVE } }).data as number | undefined) ?? 0);
  const [name, setName] = useState("");
  const [details, setDetails] = useState("");
  const [depositIn, setDepositIn] = useState<string>(C.defaultDeposit);
  const [capIn, setCapIn] = useState<string>(C.defaultCapacity);
  const [startIn, setStartIn] = useState("");
  const [leave, setLeave] = useState<number>(C.defaultLeaveHours);
  const [checkIn, setCheckIn] = useState<number>(C.defaultCheckInHours);
  const send = useSend();
  const { ensure } = useReadyWallet();
  const [connectErr, setConnectErr] = useState<string | null>(null);

  // Tomorrow at 7 pm in the viewer's time zone, set in the browser so the server and the page agree.
  useEffect(() => {
    if (startIn) return;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(19, 0, 0, 0);
    setStartIn(localInput(Math.floor(d.getTime() / 1000)));
  }, [startIn]);

  if (!IS_LIVE) return <p className="text-[13px] text-muted">You can make an event once the contract is live.</p>;
  if (!address)
    return (
      <div className="space-y-2">
        <p className="text-[13px] text-soft">Connect your wallet to make an event, or to see the ones you&apos;re going to.</p>
        <button
          type="button"
          onClick={() => {
            setConnectErr(null);
            ensure().catch((e) => setConnectErr(explain(e)));
          }}
          className="btn btn-gold"
        >
          Connect wallet
        </button>
        {connectErr && <p className="num text-[12px] text-amber">{connectErr}</p>}
      </div>
    );

  const deposit = toUnits(depositIn);
  const cap = /^\d{1,4}$/.test(capIn.trim()) ? Number(capIn.trim()) : 0;
  const startMs = startIn ? new Date(startIn).getTime() : NaN;
  const startsAt = Number.isFinite(startMs) ? Math.floor(startMs / 1000) : 0;
  const now = Math.floor(Date.now() / 1000);
  const nameLen = textBytes(name.trim());
  const detailsLen = textBytes(details.trim());
  const problem =
    nameLen === 0
      ? "Give the event a name."
      : nameLen > C.maxName
        ? `Keep the name to ${C.maxName} characters.`
        : detailsLen > C.maxDetails
          ? `Keep the details to ${C.maxDetails} characters.`
          : deposit === undefined
            ? "Set a deposit above 0."
            : cap < 1 || cap > C.maxCapacity
              ? `Seats: 1 to ${C.maxCapacity.toLocaleString("en-US")}.`
              : !startsAt || startsAt <= now + 60
                ? "Pick a start time in the future."
                : startsAt > now + C.maxAheadDays * 86_400
                  ? "Pick a start within a year."
                  : null;
  const leaveBy = startsAt ? Math.max(now, startsAt - leave * HOUR) : 0;
  const leaveClosed = !!startsAt && leave > 0 && startsAt - leave * HOUR <= now;

  const make = async () => {
    const r = await send.run(
      (w) =>
        w({
          ...showup,
          functionName: "create",
          args: [{ name: name.trim(), details: details.trim(), deposit: deposit!, capacity: cap, startsAt, leaveHours: leave, checkInHours: checkIn }],
        }),
      "Your event is up. Opening its page…",
    );
    const made = r && parseEventLogs({ abi: showupAbi, logs: r.logs, eventName: "Created" })[0];
    if (made) router.push(`/e/${made.args.id}`);
  };

  return (
    <div className="space-y-4">
      <label className="block space-y-1.5">
        <span className="label block">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Builders meetup, dinner, a workshop…" aria-label="event name" className={field} />
        <Count used={nameLen} max={C.maxName} />
      </label>
      <label className="block space-y-1.5">
        <span className="label block">Details</span>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={3} placeholder="Where, what to bring, how check-in works (optional). Everyone can read this." aria-label="event details" className={area} />
        <Count used={detailsLen} max={C.maxDetails} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <span className="label block">Deposit (HYPE)</span>
          <div className="flex flex-wrap gap-2">
            {C.deposits.map((v) => (
              <button key={v} type="button" onClick={() => setDepositIn(v)} className={chip(depositIn === v)}>
                {v}
              </button>
            ))}
          </div>
          <input value={depositIn} onChange={(e) => setDepositIn(e.target.value)} inputMode="decimal" aria-label="deposit" className={field} />
        </div>
        <label className="block min-w-0 space-y-1.5">
          <span className="label block">Seats</span>
          <input value={capIn} onChange={(e) => setCapIn(e.target.value)} inputMode="numeric" aria-label="seats" className={field} />
          <span className="block text-[12px] text-muted">Up to {C.maxCapacity.toLocaleString("en-US")}. You don&apos;t take a seat yourself.</span>
        </label>
      </div>
      <label className="block space-y-1.5">
        <span className="label block">Starts (your time zone)</span>
        <input type="datetime-local" value={startIn} onChange={(e) => setStartIn(e.target.value)} aria-label="start time" className={`${field} [color-scheme:dark]`} />
      </label>
      <div className="space-y-1.5">
        <span className="label block">Guests can back out</span>
        <div className="flex flex-wrap gap-2">
          {C.leaveHours.map((h) => (
            <button key={h} type="button" onClick={() => setLeave(h)} className={chip(leave === h)}>
              {h === 0 ? "Until the start" : `Until ${hoursText(h)} before`}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-muted">
          {leaveClosed
            ? "That's already past, so guests won't be able to back out once they RSVP."
            : leaveBy
              ? `Until ${whenText(leaveBy)}, with their deposit back in full. After that a seat is locked in.`
              : "Until then, with their deposit back in full."}
        </p>
      </div>
      <div className="space-y-1.5">
        <span className="label block">Check-in stays open</span>
        <div className="flex flex-wrap gap-2">
          {C.checkInHours.map((h) => (
            <button key={h} type="button" onClick={() => setCheckIn(h)} className={chip(checkIn === h)}>
              {hoursText(h)} after the start
            </button>
          ))}
        </div>
        <p className="text-[12px] text-muted">
          You check guests in from {C.checkInEarlyHours} hours before the start. When check-in closes, everyone checked in gets their deposit back plus an equal share
          of the no-shows&apos; deposits{feeBps ? `, less ${pct(feeBps)}` : ""}. You never receive deposits.
        </p>
      </div>
      <button type="button" onClick={() => void make()} disabled={!!problem || !!send.busy} className="btn btn-gold h-12 w-full">
        {send.busy ?? `Make the event${deposit ? ` · ${hype(deposit)} deposit` : ""}`}
      </button>
      {problem && <p className="text-[12px] text-muted">{problem}</p>}
      <Note msg={send.msg} />
    </div>
  );
}
