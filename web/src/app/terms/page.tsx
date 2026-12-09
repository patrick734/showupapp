import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";

export const metadata: Metadata = { title: `Terms · ${SITE.brand.name}` };

const UPDATED = "9 December 2026";

export default function Terms() {
  const n = SITE.brand.name;
  const who = `the team behind ${n} (“${n}”, “we”, “us”)`;
  const contact = SITE.links.x ? (
    <a href={SITE.links.x} target="_blank" rel="noreferrer" className="text-sea hover:underline">
      our X account
    </a>
  ) : (
    <>our official channels</>
  );

  const sections: DocSection[] = [
    {
      id: "agreement",
      title: "These terms",
      body: (
        <p>
          These terms are an agreement between you and {who}. They cover this website and its tools: making events, RSVPing with deposits, backing out, checking guests in and paying out on the Showup contract (the
          &ldquo;Site&rdquo;). By using the Site you accept them. How we handle data is in the{" "}
          <Link href="/privacy" className="text-sea hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      ),
    },
    {
      id: "eligibility",
      title: "Who can use it",
      body: (
        <p>
          You must be at least 18 and able to enter a binding agreement where you live. Don&apos;t use the Site if you&apos;re on a sanctions list, act for someone who is, or are
          in a place where using it would break the law.
        </p>
      ),
    },
    {
      id: "service",
      title: "What the Site is",
      body: (
        <>
          <p>
            The Site is an interface to the Showup contract, public smart contracts on Elysium (chain {ELYSIUM.id}). It is non-custodial: we never hold your funds or keys, and every
            transaction is signed by you in your own wallet. Transactions on Elysium are final once confirmed.
          </p>
          <p>
            We don&apos;t check or endorse events, their hosts, the names or details they use, or whether an event takes place. Anyone can make an event under any name and write anything. Nothing anyone writes on the Site is advice from us.
          </p>
        </>
      ),
    },
    {
      id: "events",
      title: "Events, deposits and payouts",
      body: (
        <Bullets
          items={[
            <>A deposit is held by the contract and moves only by its rules: back to the guest if they back out before the leave-by time, if the host cancels, or if nobody is checked in; back to each checked-in guest with an equal share of the no-shows&apos; deposits (less the fee) when check-in closes. We can&apos;t change an event, check anyone in, reverse a payment or move anyone&apos;s HYPE.</>,
            <>The contract can&apos;t see who is at an event. The host alone decides who is checked in, and a guest who isn&apos;t checked in before check-in closes loses their deposit to the guests who were. RSVP only to hosts you trust.</>,
            <>Event names and details are public and permanent on-chain. Don&apos;t include personal data, secrets or anything you wouldn&apos;t publish, and don&apos;t use events for anything illegal or to harass anyone.</>,
            <>Showup is for real events people attend. It isn&apos;t a game of chance or an investment: the share a guest may receive depends only on who shows up, and there may be none.</>,
            <>You are responsible for any tax or legal obligations on what you pay or receive.</>,
            <>Smart contracts can have bugs. The contracts are public and verified, but use them at your own risk.</>,
          ]}
        />
      ),
    },
    {
      id: "conduct",
      title: "Fair use",
      body: (
        <Bullets
          items={[
            <>Don&apos;t attack, overload or try to disrupt the Site or its contracts.</>,
            <>Don&apos;t use the Site to mislead others or break the law.</>,
            <>If you find a security issue, tell us through {contact} rather than exploiting it.</>,
          ]}
        />
      ),
    },
    {
      id: "changes",
      title: "Changes",
      body: (
        <p>
          We may update these terms; the date at the top shows the latest version, and we&apos;ll announce significant changes on our channels. Continuing to use the Site means you
          accept the updated terms. If any part can&apos;t be enforced, the rest still applies.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      body: <p>Questions about these terms: {contact}.</p>,
    },
  ];

  return (
    <DocLayout
      label="Legal"
      title="Terms of use"
      sub={`LAST UPDATED ${UPDATED.toUpperCase()}`}
      summary={
        <Bullets
          items={[
            <>The Site is a non-custodial interface: you keep your own wallet, and we never hold your funds.</>,
            <>Nothing on the Site is financial advice. Do your own research.</>,
            <>The only fee is a small share of no-shows&apos; deposits, and it isn&apos;t refundable. Backing out, cancellations and refunds are free.</>,
          ]}
        />
      }
      sections={sections}
    />
  );
}
