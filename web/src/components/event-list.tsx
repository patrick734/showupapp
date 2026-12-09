"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { lastIds, useNames } from "@/lib/coins";
import { short } from "@/lib/format";
import { useMounted, useNow } from "@/lib/hooks";
import { dayText, eventStatus, hype, same, timeText, toneClass, useEventCount, useEvents, useWalletEvents, type Event } from "@/lib/showup";
import { EventForm } from "./event-form";
import { Section } from "./ui";

/** Events as cards: name, when, deposit, seats taken, and where it stands. */
export function EventCards({ list, me }: { list: Event[]; me?: Address }) {
  const names = useNames(list.map((e) => e.host));
  const now = useNow();
  const mounted = useMounted();
  const t = mounted ? now : 0;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((e) => {
        const st = eventStatus(e, t);
        return (
          <Link key={e.id.toString()} href={`/e/${e.id}`} className="block min-w-0 border border-line bg-panel-2 p-3.5 hover:border-gold/50">
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-text">{e.name}</span>
                <span className="num block truncate text-[11px] text-muted">
                  #{e.id.toString()} · by {same(e.host, me) ? "you" : (names(e.host) ?? short(e.host))}
                </span>
              </span>
              <span className={`chip flex-none ${toneClass[st.tone]}`}>{st.text}</span>
            </span>
            <span className="num mt-2.5 block text-[12.5px] text-soft">{mounted ? `${dayText(e.startsAt)} · ${timeText(e.startsAt)}` : "…"}</span>
            <span className="num mt-1 block text-[12px] text-gold">
              {hype(e.deposit)} <span className="text-muted">deposit · {e.going}/{e.capacity} going</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** The newest events. */
export function Latest({ index }: { index: string }) {
  const { count, loading } = useEventCount();
  const { list, loading: listLoading } = useEvents(lastIds(count, SITE.showup.latest));
  return (
    <Section id="events" index={index} title="Latest events" right={count ? <span className="num text-[11.5px] text-muted">{count.toString()} in all</span> : undefined}>
      {!IS_LIVE ? (
        <p className="text-[13px] text-muted">Events appear here once the contract is live.</p>
      ) : loading || listLoading ? (
        <p className="text-[13px] text-muted">Loading…</p>
      ) : list.length ? (
        <EventCards list={list} />
      ) : (
        <p className="text-[13px] text-muted">No events yet. Make the first one below.</p>
      )}
      <p className="mt-2 text-[12px] text-muted">Anyone can make an event. A name and details here are whatever the host typed: check who&apos;s hosting before you RSVP.</p>
    </Section>
  );
}

/** Make an event, and the connected wallet's events. */
export function Mine({ index }: { index: string }) {
  const { address } = useAccount();
  return (
    <Section id="host" index={index} title="Make an event">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <EventForm />
        </div>
        <div className="min-w-0 space-y-2.5">
          <span className="label block">Your events</span>
          {IS_LIVE && address ? <WalletEvents wallet={address} you /> : <p className="text-[13px] text-muted">Events you host or RSVP to show here once you connect.</p>}
        </div>
      </div>
    </Section>
  );
}

/** Events a wallet hosted or saved a seat at, newest first. */
export function WalletEvents({ wallet, you = false }: { wallet: Address; you?: boolean }) {
  const { ids, loading } = useWalletEvents(wallet);
  const { list, loading: l2 } = useEvents(ids);
  if (loading || l2) return <p className="text-[13px] text-muted">Loading…</p>;
  if (!list.length) return <p className="text-[13px] text-muted">{you ? "You haven't hosted or RSVPed to an event yet." : "No events yet."}</p>;
  return (
    <div className="divide-y divide-line border border-line">
      {list.map((e) => (
        <WalletEventRow key={e.id.toString()} e={e} wallet={wallet} you={you} />
      ))}
    </div>
  );
}

function WalletEventRow({ e, wallet, you }: { e: Event; wallet: Address; you: boolean }) {
  const now = useNow();
  const mounted = useMounted();
  const st = eventStatus(e, mounted ? now : 0);
  const hosting = same(e.host, wallet);
  return (
    <Link href={`/e/${e.id}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-3 hover:bg-panel-2">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] text-text">
          <span className="num text-[12px] text-dim">#{e.id.toString()} </span>
          {e.name}
        </span>
        <span className="num block truncate text-[11.5px] text-muted">
          {hosting ? (you ? "You're hosting" : "Hosting") : "Guest"} · {mounted ? dayText(e.startsAt) : "…"} · {hype(e.deposit)}
        </span>
      </span>
      <span className={`chip ${toneClass[st.tone]}`}>{st.text}</span>
    </Link>
  );
}
