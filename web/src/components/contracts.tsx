"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts({ index }: { index: string }) {
  const a = SITE.addresses;
  const C = SITE.showup;
  const rows: [string, string][] = [
    ["Showup", a.showup],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "When you RSVP, your deposit is held by the Showup contract, not by the host or the Showup team. It moves only by the rules below.",
    "Before the event's leave-by time you can back out and get all of it back. After that your seat is locked in.",
    `Only the host can check guests in, from ${C.checkInEarlyHours} hours before the start until check-in closes, and can undo a mistake until then.`,
    "When check-in closes, every guest who was checked in gets their deposit back plus an equal share of the no-shows' deposits, less the fee. Anyone can trigger a guest's payout, and it always goes to that guest.",
    "If the host cancels before the start, or checks in nobody, every guest gets their deposit back in full, with no fee.",
    "The host never receives deposits. The fee is set when an event is made (1% now, never above 2%) and is taken only from no-shows' deposits.",
    "The team can change only the fee for events made later. Nobody can take a deposit any other way.",
  ];
  return (
    <Section id="contracts" index={index} title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="space-y-3 self-start">
          <div className="divide-y divide-line border border-line">
            {rows.map(([label, addr]) => (
              <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
                <span className="text-[13px] text-soft">{label}</span>
                {addr ? (
                  <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                    {addr} ↗
                  </a>
                ) : (
                  <span className="num text-[11.5px] text-dim">at launch</span>
                )}
              </div>
            ))}
          </div>
          <p className="text-[12px] leading-relaxed text-muted">
            The contract makes sure HYPE only moves by the rules above. It can&apos;t see who is in the room: the host decides who gets checked in. RSVP to hosts you
            trust, and make sure they check you in before check-in closes.
          </p>
        </div>
      </div>
    </Section>
  );
}
