# Showup ($SHOWUP)

RSVPs with a deposit on **Elysium mainnet** (chain 99901). A host makes an event with a deposit in HYPE. To save a
seat, a guest puts the deposit down, and the contract holds it, not the host. Guests can back out before the leave-by
time and get all of it back. At the event the host checks guests in. When check-in closes, everyone checked in gets
their deposit back plus an equal share of the no-shows' deposits, less a small fee. If the host cancels, or checks in
nobody, every guest gets their deposit back. The host never receives deposits.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Showup`, `ShowupFeeVault`, tests (incl. a fuzz test and a fork test), deploy and verify scripts |
| `web/` | Next.js site: the latest events, making an event, each event's page (RSVP, back out, the host's check-in list with undo, cancel, payouts for yourself or any guest, withdraw), each wallet's events, find, docs, terms, privacy |
| `brand/` | Token image, X profile picture and banner, and the script that renders them |

## How it works

- **Making an event.** `create((name, details, deposit, capacity, startsAt, leaveHours, checkInHours))`: a name of 1–60
  bytes, details up to 500, a deposit above 0, 1–1,000 seats, a start in the future and within a year. Backing out
  closes `leaveHours` (0–168) before the start; check-in stays open `checkInHours` (1–168) after it. Nothing can be
  edited afterwards.
- **RSVP.** `join(id)` with exactly the deposit, until the start, while seats are left. The host can't RSVP to their
  own event. `leave(id)` before the leave-by time refunds it in full and frees the seat.
- **Check-in.** `checkIn(id, wallets, true)`, host only, from 3 hours before the start until check-in closes. Many
  wallets at once; wallets without a seat are skipped. `checkIn(id, wallets, false)` undoes a mistake until then.
- **Payouts.** After check-in closes, `claim(id, guest)` (anyone can call it; it always pays the guest) pays each
  checked-in guest their deposit plus `share` = (no-shows' deposits − fee) / checked-in. The first claim (or
  `settle(id)`) fixes the share and sends the fee, plus whatever doesn't split evenly, to the vault. If nobody was
  checked in, every guest gets their deposit back and there's no fee.
- **Cancel.** `cancel(id)`, host only, before the start. Every guest can then take their deposit back (`claim` or
  `leave`), with no fee.
- **Payments a wallet won't take** wait in `owed` for it; `withdraw(wallet)` sends them. HYPE is pushed with limited gas,
  so no wallet can block anyone else's payout.
- **Fees.** `feeBps` (1% at launch, capped at 2%) is fixed per event when it's made and taken only from no-shows'
  deposits. Fees go to `ShowupFeeVault`, which sends only to the treasury.
- **Owner:** can change only the fee for events made later. It can't touch an event or move anyone's HYPE.

The contract can't see who is in the room: the host decides who is checked in. The site and docs say so, and tell
guests to RSVP to hosts they trust.

## Tests

```bash
cd contracts && npm install && forge test        # 11 tests incl. a fuzz test: the contract always holds exactly seats × deposit, and in the end every deposit went back to its guest, to guests who showed up, or to the vault, with nothing left over
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract ShowupFork -vv
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, five guests put down 0.5 HYPE for a meetup; one backed out in time and got it all back, three were checked
in and one didn't show. The three each got their deposit back plus 0.165 HYPE, the vault got the fee and then sent it
to the treasury, and one guest spent their share asking the host a question on the live Ask contract.

The site was also tested end to end on a fork with browser wallets:
- a host made a 3-seat event with a 0.1 HYPE deposit and landed on its page;
- three guests RSVPed (0.3 HYPE held), and a fourth saw it was full; one guest backed out and got 0.1 back, and the
  fourth took the seat;
- an hour before the start backing out had closed; the host checked in three guests at once, then undid one;
- after check-in closed, a guest took 0.1495 HYPE (0.1 back plus half of the no-show's 0.1, less 1%), the vault got
  0.001, the no-show saw they weren't checked in, and a stranger paid the other guest out from the guest list; the
  contract was empty;
- a second event was cancelled (only after ticking the confirm box), and its guest took the deposit back;
- the home list, Find with `#1`, and a wallet's page; no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `FEE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <showup>`.
3. **Fill in `web/src/config/site.ts`** (`showup`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $SHOWUP**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $SHOWUP launches**: set `addresses.token`.
