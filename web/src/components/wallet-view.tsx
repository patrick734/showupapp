"use client";

import type { Address } from "viem";
import { useAccount } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { useNames } from "@/lib/coins";
import { same } from "@/lib/showup";
import { WalletEvents } from "./event-list";
import { OwedBox } from "./event-view";

/** A wallet's events: the ones it hosted and the ones it RSVPed to. */
export function WalletView({ wallet }: { wallet: Address }) {
  const { address } = useAccount();
  const names = useNames([wallet]);
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Events appear here once the contract is live.</p>;
  const mine = same(address, wallet);
  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <span className="label">Wallet</span>
        <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{names(wallet) ?? (mine ? "You" : "Events")}</h1>
        <p className="num mt-1 break-all text-[12px] text-muted">
          {wallet}
          {mine ? " · you" : ""}
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="panel min-w-0 space-y-2.5 p-4 sm:p-5">
          <span className="label block">Hosted and RSVPed</span>
          <WalletEvents wallet={wallet} you={mine} />
        </div>
        <div className="min-w-0 self-start">{mine && <OwedBox />}</div>
      </div>
    </div>
  );
}
