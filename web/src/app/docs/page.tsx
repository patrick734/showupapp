import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

const N = ({ children }: { children: React.ReactNode }) => <span className="num">{children}</span>;

export default function Docs() {
  const t = SITE.brand.ticker;
  const C = SITE.showup;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Showup does",
      body: (
        <p>
          Showup runs RSVPs with a deposit on Elysium (chain {ELYSIUM.id}). A host makes an event with a deposit in HYPE. To save a seat, a guest puts the deposit down;
          the contract holds it, not the host. Guests who are checked in at the event get their deposit back plus an equal share of the deposits of guests who
          didn&apos;t come. Guests who back out in time, or whose event is cancelled, get all of it back.
        </p>
      ),
    },
    {
      id: "host",
      title: "Making an event",
      body: (
        <Bullets
          items={[
            <>
              <b>Name</b> (up to {C.maxName} characters) and optional <b>details</b> (up to {C.maxDetails}): where, when, what to bring. Both are public and can&apos;t be
              changed, so double-check them.
            </>,
            <>
              <b>Deposit</b> in HYPE, the same for every guest, and <b>seats</b> (1 to {C.maxCapacity.toLocaleString("en-US")}). The host doesn&apos;t take a seat.
            </>,
            <>
              <b>Start</b>, up to {C.maxAheadDays} days ahead. <b>Backing out</b> closes up to {C.maxLeaveHours / 24} days before the start (or at the start), and{" "}
              <b>check-in</b> stays open 1 hour to {C.maxCheckInHours / 24} days after it.
            </>,
            <>The host can cancel before the start. Every guest can then take their deposit back in full.</>,
          ]}
        />
      ),
    },
    {
      id: "guest",
      title: "RSVPing and backing out",
      body: (
        <Bullets
          items={[
            <>RSVP by sending exactly the deposit, until the start, while seats are left. A wallet holds one seat per event.</>,
            <>Until the leave-by time you can back out and get the whole deposit back at once. Your seat goes back to the pool. After that, your seat is locked in.</>,
            <>Your wallet appears on the event&apos;s public guest list, with whether you were checked in.</>,
          ]}
        />
      ),
    },
    {
      id: "checkin",
      title: "Check-in and payouts",
      body: (
        <Bullets
          items={[
            <>
              The host checks guests in on the event page, from {C.checkInEarlyHours} hours before the start until check-in closes, several at a time, and can undo a
              mistake until then. Show the host your wallet address or .ely name.
            </>,
            <>
              When check-in closes, the no-shows&apos; deposits, less the fee, are split equally between the guests who were checked in. Each of them gets their deposit
              back plus that share. What doesn&apos;t split evenly goes to the fee vault with the fee.
            </>,
            <>If nobody was checked in, every guest gets their deposit back in full. No-shows get nothing back when anyone was checked in.</>,
            <>Anyone can trigger any guest&apos;s payout, and it always goes to that guest. A payment a wallet won&apos;t accept waits in the contract for that wallet.</>,
            <>The contract can&apos;t see who is in the room: the host decides who is checked in. RSVP to hosts you trust.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          The fee is taken only from no-shows&apos; deposits: 1% at launch, never above 2%, and fixed for each event when it&apos;s made. Backing out, cancellations and
          refunds are free, and the host never receives deposits. The fee goes to the fee vault, which sends it only to the treasury. The owner of the contracts can
          change the fee for events made later, and nothing else. ${t} is Showup&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Showup", SITE.addresses.showup],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <N>create((name, details, deposit, capacity, startsAt, leaveHours, checkInHours))</N> (returns the event&apos;s id), <N>join(id)</N> (payable, exactly the
          deposit), <N>leave(id)</N>, <N>checkIn(id, wallets, checkedIn)</N>, <N>cancel(id)</N>, <N>claim(id, guest)</N>, <N>settle(id)</N>,{" "}
          <N>withdraw(wallet)</N>. Reads: <N>getEvent(s)</N> (with its phase and guest count), <N>eventCount</N>, <N>guests(id, start, count)</N>,{" "}
          <N>seatOf(id, wallet)</N>, <N>due(id, guest)</N>, <N>eventsOf(wallet)</N>, <N>owed</N>. Events: <N>Created</N>, <N>Joined</N>, <N>Left</N>,{" "}
          <N>CheckedIn</N>, <N>Cancelled</N>, <N>Settled</N>, <N>Claimed</N>, <N>Paid</N>, <N>Withdrawn</N>. Event pages are <N>/e/&lt;id&gt;</N> and wallets{" "}
          <N>/w/&lt;wallet&gt;</N>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>RSVPs with a deposit: held by a contract, returned to guests who show up with a share of the no-shows&apos; deposits, and refunded if plans change in time.</p>}
      sections={sections}
    />
  );
}
