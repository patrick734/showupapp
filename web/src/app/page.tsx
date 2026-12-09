import { Contracts } from "@/components/contracts";
import { Latest, Mine } from "@/components/event-list";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Lookup } from "@/components/lookup";

const STEPS = [
  ["RSVP with a deposit", "Save a seat by putting down the event's deposit in HYPE. The contract holds it, not the host."],
  ["Change of plans?", "Back out before the leave-by time and get all of it back, so your seat goes to someone who'll come."],
  ["Show up", "The host checks you in. When check-in closes you get your deposit back, plus a share of the no-shows' deposits."],
] as const;

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="grid gap-6 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end">
          <div>
            <span className="label !text-sea">RSVPs with a deposit on Elysium mainnet</span>
            <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
              Say you&apos;ll come. <span className="text-gold">Get paid for showing up.</span>
            </h1>
            <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
              Meetups, dinners, workshops, calls. Half the people who RSVP to a free event don&apos;t come. With Showup, guests put down a small deposit; the ones
              who show up get it back and split the deposits of the ones who didn&apos;t. The host never touches the money.
            </p>
          </div>
          <ol className="space-y-4 border border-line bg-panel-2 p-4">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="num text-[12px] text-sea">{String(i + 1).padStart(2, "0")}</span>
                <span>
                  <span className="block text-[14px] font-semibold text-text">{t}</span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-soft">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <Latest index="01" />
        <Mine index="02" />
        <Lookup index="03" />
        <Contracts index="04" />
      </main>
      <Footer />
    </div>
  );
}
