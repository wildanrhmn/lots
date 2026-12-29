<p align="center">
  <img src="app/public/favicon.svg" width="72" height="72" alt="Lots" />
</p>

<h1 align="center">Lots</h1>

<p align="center"><b>Draws nobody can rig.</b></p>

<p align="center">
  Every draw names a drand round that hasn't happened yet. When it lands, the contract checks drand's signature on Stellar<br/>
  and picks the winners from it, so <b>nobody knows the result before entries close</b>, the organizer included.
</p>

<p align="center">
  <code>0</code> admin keys · <code>0</code> servers · <code>27.5M</code> instructions per check, under 7% of a transaction · <code>60 s</code> minimum before the round · live on testnet
</p>

<p align="center">
  <a href="https://lots-xlm.vercel.app">Live app</a> ·
  <a href="https://lots-xlm.vercel.app/new">Start a draw</a> ·
  <a href="https://lots-xlm.vercel.app/d/17">Check a draw</a> ·
  <a href="https://lots-xlm.vercel.app/d/18">Join the open giveaway</a> ·
  <a href="docs/testnet-runs.md">Testnet run log</a> ·
  <a href="#proven-on-testnet">Testnet draws</a> ·
  <a href="#use-the-beacon-from-your-contract">Use the beacon</a> ·
  <a href="#how-to-run">How to run</a>
</p>

---

Most draws ask you to trust the person running them. A giveaway picks its winners in a screen
recording, a spreadsheet or a script nobody else can run, and if the organizer wanted a friend to
win, nothing in the result would show it. Running it on a blockchain doesn't fix that by itself:
Soroban's built-in PRNG isn't meant for outcomes someone would pay to steer, and Stellar has no
randomness oracle.

Lots uses [drand](https://drand.love), a public randomness beacon run by the League of Entropy.
Every 3 seconds its members sign the next round number with a threshold BLS key. The signature is
the random value, and it can't exist until enough members have signed. A Lots draw fixes its round
when it's created, at least 60 seconds after entries close. The contract checks the round's
signature with Soroban's BLS12-381 host functions before it uses it, and anyone can re-run the
selection in their browser.

| | What the organizer can't do | Why |
| --- | --- | --- |
| **Pick the number** | choose or swap the round | it's fixed at `create` and checked against drand's public key |
| **See it early** | know the winners while people can still join | the round lands at least 60 s after entries close |
| **Change the field** | add or drop entrants after seeing the result | entries close before the round exists, and there's no edit after |
| **Walk away** | cancel once entries close, or not run the draw | `cancel` only works while entries are open, and anyone can call `draw` |
| **Keep the prize** | skip paying | the prize is escrowed at `create` and paid inside `draw` |

## Who it's for

- **Communities and companies running giveaways.** Winners can join with a Stellar account and get
  XLM or any Stellar token paid in the draw itself, up to 25 winners.
- **Anyone splitting something scarce.** Oversubscribed places, savings circle order, a jury or a
  review panel, audit samples, who demos first. Names draws need no wallet from entrants: the
  organizer pastes the list.
- **Soroban developers.** The beacon is a separate contract any contract can call for a verified
  drand round. Lots is one user of it.

## What's new here

- **drand checked on Stellar.** The beacon runs the BLS pairing check on-chain with the BLS12-381
  host functions that came with Protocol 22 (CAP-0059). A relayer can hand in a round, but it can't
  hand in a fake one.
- **The round is committed before anyone can know it.** `create` refuses a round that lands less
  than 60 seconds after entries close, or more than 24 hours after.
- **No operator.** Neither contract has an admin key or an upgrade path. Anyone can run a draw once
  its round is out, and the result is the same whoever sends it.
- **Checkable by anyone.** The SDK verifies drand's signature in the browser, compares it with the
  randomness the contract stored, and re-runs the selection. The same test vectors run in Rust and
  TypeScript.

## How it works

```mermaid
sequenceDiagram
  autonumber
  participant O as Organizer
  participant E as Entrants
  participant L as Lots contract
  participant B as Beacon contract
  participant D as drand
  O->>L: create(title, winners, closes_at, round, prize)
  Note over L: round must land 60 s – 24 h after closes_at, prize escrowed
  E->>L: join (or the organizer adds names)
  Note over L: entries close at closes_at
  D-->>D: round is signed and published
  E->>D: fetch the round's signature (anyone can)
  E->>L: draw(id, signature)
  L->>B: publish(round, signature)
  Note over B: BLS pairing check against drand's public key
  B-->>L: randomness = sha256(signature)
  L->>L: pick winners from sha256(randomness ‖ draw id)
  L->>E: prizes paid in the same transaction
```

**Choosing the round.** `roundFor(closesAt)` is the first round drand publishes at least
`MIN_GAP` (60 s) after entries close. drand quicknet's round *r* lands at
`genesis + (r − 1) × 3 s`, so anyone can work out when a draw will be decided.

**Picking winners.** The seed is `sha256(randomness ‖ draw id)`, so two draws on the same round
get different results. Winners are the first *k* steps of a Fisher–Yates shuffle over the entrants,
in draw order. Each step takes a uniform number from `sha256(seed ‖ counter)` with rejection
sampling, so no entrant is favoured by modulo bias. `k = n` draws everyone, in order.

**When a payout fails.** A winner who can't receive the token (no trustline, frozen) doesn't
block the others. Their share goes on an unpaid list, and anyone can send it with `claim` once
they can receive it. After 30 days the organizer can `reclaim` what is still unpaid.

## What the contracts guarantee

- **A fixed round:** set at `create`, landing 60 s to 24 h after entries close.
- **A real round:** the beacon accepts a signature only if it passes the pairing check against
  drand quicknet's public key, which is fixed at deploy.
- **A fixed field:** `join` and `add_names` stop when entries close. `close` can only move the
  close earlier, never the round.
- **No take-backs:** `cancel` works only while entries are open and refunds the whole prize.
- **No gatekeeper:** `draw` and `claim` can be sent by anyone.
- **Paid in the draw:** prizes are escrowed at `create` and sent to each winner inside `draw`.
  Unused shares (fewer entrants than prizes) go back to the organizer.
- **Limits:** 10,000 entrants, 100 winners, 25 paid winners, entries open up to 60 days, titles up
  to 80 bytes and names up to 64.

## Proven on testnet

| | |
| --- | --- |
| Network | Stellar testnet |
| Beacon | [`CAXN7O5CH2WSZKOXA46KITD2PO4JGMNRQDINKVD6CYIXKKTVBLUHWE7V`](https://stellar.expert/explorer/testnet/contract/CAXN7O5CH2WSZKOXA46KITD2PO4JGMNRQDINKVD6CYIXKKTVBLUHWE7V) |
| Lots | [`CCDJG2SJRBFQWRRCYC3CY2JM6Z4QNDCBCX3KKSZSKUUWJQ7D4AA3AJ6F`](https://stellar.expert/explorer/testnet/contract/CCDJG2SJRBFQWRRCYC3CY2JM6Z4QNDCBCX3KKSZSKUUWJQ7D4AA3AJ6F) |
| Beacon WASM | `258cbbd4aa3ff5594af273fce22df9af97b53857c4373056e24f22d795e397a4` |
| Lots WASM | `2f746977a61bbea97a9b51699b4ab7d3e253c06750bb15de300106218c648ffc` |
| App | [lots-xlm.vercel.app](https://lots-xlm.vercel.app) |
| drand chain | quicknet, `52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971` |

Rebuilding with the pinned toolchain (`stellar contract build`) gives the same two WASM hashes as
the deployed contracts.

From `npm run e2e:testnet` on 29 Dec 2026, decided by drand round 35,247,366. Both draws then
passed `verifyDraw`. The full log, with the keeper, failed payouts, claims and a cancel, is in
[`docs/testnet-runs.md`](docs/testnet-runs.md).

| What happened | Transaction |
| --- | --- |
| Create a names draw, 3 winners | [`791ff6ec…cc7b`](https://stellar.expert/explorer/testnet/tx/791ff6ec9b144d25c2a81779081dda1d4e125b286c2a53a3a4920dc02cbacc7b) |
| Create a wallets draw, 2 × 1 XLM escrowed | [`c7b81bdc…e9fc`](https://stellar.expert/explorer/testnet/tx/c7b81bdcc42a8c56881cb48440a25c0d00077ce2c5dda4088e4d61292d03e9fc) |
| Draw 1 with drand's signature: Person 7, Person 4, Person 1 | [`959cb368…d725`](https://stellar.expert/explorer/testnet/tx/959cb368f16bdc7096174010ff99df210ff51d9943fc892c190b049255ebd725) |
| Draw 2 from the stored round, both winners paid 1 XLM in the same transaction | [`69726664…94f8`](https://stellar.expert/explorer/testnet/tx/697266647d1b9a0b0daac0e3997b122111bdc91e971205011a864e7f93bc94f8) |
| A winner without a trustline goes on the unpaid list instead of sinking the draw | [`7aedf560…9723`](https://stellar.expert/explorer/testnet/tx/7aedf560d7c7836bac6a1b3c158d287501b089c79f0525df1215df13c5079723) |
| Anyone sends the prize with `claim` once the trustline exists | [`3e74d33d…c850`](https://stellar.expert/explorer/testnet/tx/3e74d33d09efdce46bd912f0b3fbf93b79b0b58e3d4195b9791797612607c850) |
| Cancelling before entries close refunds the 10 XLM escrow | [`42a8c3f0…a37b`](https://stellar.expert/explorer/testnet/tx/42a8c3f05487252d87378c3757c5f46c682b240808fd924388e8f639f1f1a37b) |

The contract holds 19 draws, made through the app and the SDK. On 30 Dec 2026, draws 13 to 17
were run and each passed all three checks; draws 18 and 19 stay open until January:

| Draw | Entries | Result |
| --- | --- | --- |
| 13 · Stand-up order this week | 7 names | everyone, in order |
| 14 · Weekly community raffle: 3 × 25 XLM | 6 wallets | 3 winners, paid in the draw |
| 15 · Who reviews the release PRs | 9 names | 3 picked |
| 16 · Lisbon meetup: 2 free tickets | 6 wallets | 2 winners |
| 17 · New Year's Eve door prize | 48 tickets | Ticket 006 |
| 18 · January builders giveaway: 5 × 20 XLM | wallets, open to anyone | closes 20 Jan 2027, 100 XLM escrowed |
| 19 · Demo day running order | 10 teams | closes 6 Jan 2027 |

## Use the beacon from your contract

The beacon stores each round once, and any contract can read it or publish a new one:

```rust
#[contractclient(name = "BeaconClient")]
pub trait Beacon {
    fn publish(env: Env, round: u64, signature: BytesN<96>) -> BytesN<32>;
    fn round_at(env: Env, timestamp: u64) -> u64;
}

// When your inputs are final, commit to a round that hasn't happened yet.
let round = beacon.round_at(&(env.ledger().timestamp() + 60)) + 1;

// Later, anyone hands in drand's signature for that round. The beacon
// checks it against drand's public key and returns the randomness.
let randomness: BytesN<32> = beacon.publish(&round, &signature);
```

| Function | What it does |
| --- | --- |
| `publish(round, signature) → BytesN<32>` | checks drand's signature, stores the randomness and returns it. A stored round just returns it |
| `verify(round, signature) → BytesN<32>` | the same check, without storing anything |
| `randomness(round) → Option<BytesN<32>>` | a round's randomness, if someone has published it here |
| `latest() → u64` | the highest round published here, or 0 |
| `round_at(timestamp) → u64` | the last round drand had published at that time |
| `time_of(round) → u64` | when drand publishes that round |
| `chain() → Chain` | drand's public key, genesis time and period |

Errors: `BadSignature` (1), `RoundZero` (2), `BadChain` (3). The signature is the uncompressed
96-byte G1 point; `uncompressed()` in the SDK converts drand's 48-byte form.

From TypeScript, checked against draw 9 on testnet:

```ts
import { fetchRound, uncompressed, verifyDraw, lots, TESTNET } from '@lots/sdk';

const round = await fetchRound(35247366);         // checked against drand's key
const sig = uncompressed(round.signature);         // the 96-byte form the beacon takes

const client = lots(TESTNET);
const draw = (await client.get({ id: 9n })).result.unwrap();
const winners = (await client.winners({ id: 9n })).result;
const check = await verifyDraw(draw, [...winners]); // { signature, randomness, winners }
```

## What's real, and what isn't yet

- **The randomness is real.** Draws use live drand quicknet rounds from `api.drand.sh` and
  `drand.cloudflare.com`, the same rounds any other drand user sees.
- **Draws run on testnet only.** The contracts aren't deployed to mainnet. The code is the same.
- **You trust drand's threshold.** If enough League of Entropy members colluded, they could know a
  round early. Lots adds no trust of its own on top of that.
- **If drand stops, draws wait.** There's no fallback to a weaker source. A draw is decided by its
  round whenever that round is published.
- **Someone has to send the draw.** Anyone can, from the draw's page or with the keeper script, but
  nothing runs it on its own unless a keeper is running.
- **The demo wallet is a burner.** It's a testnet key kept in your browser and funded by
  friendbot. Freighter and other Stellar wallets work through Stellar Wallets Kit.
- **Rent.** Draws, entrants and stored rounds live 30 to 90 days after their last change, then
  get archived (restorable). Reading them doesn't extend them.

## Where to look in the code

| What | Where |
| --- | --- |
| Creating a draw: round window, limits, prize escrow | [`lots/src/lib.rs#L64-L148`](contracts/lots/src/lib.rs#L64-L148), `create` |
| Running a draw: check the round, pick, pay | [`lots/src/lib.rs#L233-L296`](contracts/lots/src/lib.rs#L233-L296), `draw` |
| Entries close for good | [`lots/src/lib.rs#L416-L425`](contracts/lots/src/lib.rs#L416-L425), `open_draw` |
| Cancel only while open, claim, reclaim after 30 days | [`lots/src/lib.rs#L219-L348`](contracts/lots/src/lib.rs#L219-L348) |
| Seed and winner selection | [`lots/src/pick.rs`](contracts/lots/src/pick.rs), `seed`, `pick` |
| The BLS pairing check | [`beacon/src/lib.rs#L90-L116`](contracts/beacon/src/lib.rs#L90-L116), `verify` |
| Storing a round once | [`beacon/src/lib.rs#L119-L141`](contracts/beacon/src/lib.rs#L119-L141), `publish` |
| drand in the browser: fetch, verify, convert | [`sdk/src/drand.ts`](sdk/src/drand.ts) |
| The same selection in TypeScript | [`sdk/src/pick.ts`](sdk/src/pick.ts) |
| The independent check | [`sdk/src/draws.ts#L68-L79`](sdk/src/draws.ts#L68-L79), `verifyDraw` |
| Keeper | [`sdk/scripts/keeper.ts`](sdk/scripts/keeper.ts) |

## Architecture

A static React app, a TypeScript SDK and two Soroban contracts. The app talks to Soroban RPC and
drand directly, with no backend, and signs through Stellar Wallets Kit.

```mermaid
flowchart TB
  user([Any Stellar wallet])
  drand[("drand quicknet<br/>api.drand.sh · drand.cloudflare.com")]

  subgraph app ["Lots app · your browser"]
    ui["pages/<br/>landing · new draw · draw · draws · developers"] --> sdk["@lots/sdk<br/>drand · pick · verifyDraw · clients"]
  end

  subgraph testnet ["Stellar testnet"]
    lots["Lots contract<br/>draws · entries · prizes"]
    beacon["Beacon contract<br/>BLS check · rounds"]
    lots --> beacon
  end

  keeper["keeper script<br/>runs ready draws"]

  ui <--> user
  sdk <--> lots
  sdk -- fetch and verify rounds --> drand
  keeper --> lots
  keeper --> drand
```

## How to run

**Try it live**

1. Open [lots-xlm.vercel.app/d/17](https://lots-xlm.vercel.app/d/17). The page fetches drand round
   35,254,806, checks its signature in your browser and re-runs the pick: three green checks.
2. Press **Start a draw**, choose **Use a demo wallet**, and make a draw that closes in a couple of
   minutes. Its page counts down to the round, lets you run it, and checks the result.
3. Or join [draw 18](https://lots-xlm.vercel.app/d/18), a giveaway open until 20 Jan 2027.

**Run it yourself.** You need:

- Rust. [`rust-toolchain.toml`](rust-toolchain.toml) pins 1.98.0 and the `wasm32v1-none` target,
  and rustup installs them for you.
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30.x.
- Node 22.18 or later.
- `jq`, used by the deploy script.

No keys or environment variables are needed to run the app against the deployed contracts:

```bash
npm ci
npm run dev -w app      # then open http://localhost:5193
```

In the app, press **Start a draw**, choose **Use a demo wallet**, and make a draw that closes in a
couple of minutes. Its page counts down to the round, lets you run it, and checks the result.

Checks:

```bash
cargo test                  # contracts: 8 beacon tests, 16 Lots tests
npm test -w sdk             # SDK: 9 tests, real drand rounds and shared pick vectors
npm run typecheck -w sdk
npm run lint -w app
npm run build -w app
```

**On testnet**

```bash
npm run e2e:testnet -w sdk          # two real draws, then verifies them (uses the lots-deployer identity)
npm run keeper -w sdk               # runs every draw whose round is out, every 15 s
npm run keeper -w sdk -- --once     # one pass
```

The keeper signs with the `lots-deployer` identity, or with `LOTS_KEEPER_SECRET` if it's set.
Any funded testnet account works.

**Deploy your own**

```bash
scripts/deploy.sh             # builds, deploys the beacon and Lots, writes deployments/testnet.json
scripts/bindings.sh           # regenerate the SDK's typed clients after changing a contract
```

The deploy script writes the new IDs to [`deployments/testnet.json`](deployments/testnet.json),
which the SDK and the app read. drand's chain parameters are in
[`deployments/quicknet.json`](deployments/quicknet.json).

## Layout

| | |
| --- | --- |
| `contracts/beacon/` | drand round verification and storage |
| `contracts/lots/src/lib.rs` | draws: create, enter, close, cancel, draw, claim, reclaim |
| `contracts/lots/src/pick.rs` | seed and winner selection |
| `contracts/lots/src/types.rs`, `events.rs` | records, errors and events |
| `contracts/*/src/test.rs` | tests, with real quicknet rounds and the shared selection vectors |
| `sdk/src/` | drand, selection, draw helpers, generated contract clients |
| `sdk/scripts/` | testnet end-to-end, keeper, test vector generator |
| `fixtures/` | real drand rounds and the shared selection vectors |
| `app/src/pages/` | landing, new draw, draw, draws list, developers |
| `deployments/` | contract IDs and drand chain parameters |
| `scripts/` | deploy, regenerate bindings |

## Licence

MIT. See [LICENSE](LICENSE).

---

<p align="center">
  <sub>Built for Stellar Hacks: Full Orbit with Soroban, drand and Stellar Wallets Kit.</sub><br/>
  <sub><b>Let the lots fall where they may.</b></sub>
</p>
