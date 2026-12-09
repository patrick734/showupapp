"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWalletInput } from "@/lib/showup";
import { Section } from "./ui";

/** Open an event by its number or link, or a wallet's events by its address or .ely name. */
export function Lookup({ index }: { index: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const t = q.replace(/^#/, "");
  const isId = /^\d{1,12}$/.test(t);
  const link = t.match(/\/e\/(\d{1,12})\/?$/);
  const wallet = t.match(/\/w\/(0x[0-9a-fA-F]{40})\/?$/);
  const w = useWalletInput(isId || link || wallet ? "" : t);
  const go = () => {
    if (link) return router.push(`/e/${link[1]}`);
    if (wallet) return router.push(`/w/${wallet[1]}`);
    if (isId) return router.push(`/e/${t}`);
    if (w.address) router.push(`/w/${w.address}`);
  };
  const ok = isId || !!link || !!wallet || !!w.address;
  return (
    <Section id="find" index={index} title="Find">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value.trim())}
          onKeyDown={(e) => e.key === "Enter" && ok && go()}
          placeholder="Event number or link, 0x… wallet or name.ely"
          aria-label="find"
          spellCheck={false}
          className="num h-12 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
        />
        <button onClick={go} disabled={!ok} className="btn btn-gold h-12 sm:w-48">
          {w.looking ? "Looking up…" : "Open"}
        </button>
      </div>
      <p className="mt-1.5 text-[12.5px] text-muted">A wallet&apos;s page lists the events it hosted and the ones it RSVPed to.</p>
    </Section>
  );
}
