# Testnet runs

Beacon `CAXN7O5CH2WSZKOXA46KITD2PO4JGMNRQDINKVD6CYIXKKTVBLUHWE7V`, Lots `CCDJG2SJRBFQWRRCYC3CY2JM6Z4QNDCBCX3KKSZSKUUWJQ7D4AA3AJ6F`.

## Beacon publishes a live drand round (2026-12-29)

Round 35247253 published with `stellar contract invoke … publish`. The stored randomness, `5c50a620…99a9`, is the value api.drand.sh reports for that round.

## `npm run e2e:testnet` (2026-12-29)

Two draws decided by drand round 35247366. Entries closed at 11:56:40 UTC.

| Step | Transaction |
|---|---|
| Create a names draw (3 winners) | [791ff6ec…cc7b](https://stellar.expert/explorer/testnet/tx/791ff6ec9b144d25c2a81779081dda1d4e125b286c2a53a3a4920dc02cbacc7b) |
| Add 20 names | [542de11d…a2c8](https://stellar.expert/explorer/testnet/tx/542de11d186370e77a974aace2101a819e0660dc456cae315747f920220ca2c8) |
| Create a wallets draw, 2 × 1 XLM escrowed | [c7b81bdc…e9fc](https://stellar.expert/explorer/testnet/tx/c7b81bdcc42a8c56881cb48440a25c0d00077ce2c5dda4088e4d61292d03e9fc) |
| Five fresh accounts join | [6e41b8ce…b943](https://stellar.expert/explorer/testnet/tx/6e41b8cec1b1189993dcea08efbf8944dac05c16e2faeca00e8b59bb9fb5b943), [b82a792f…91ee5](https://stellar.expert/explorer/testnet/tx/b82a792f54ca8fd8a3806b80b51a9dfc55718b47337432438e99458da1d91ee5), [01804391…d0e7](https://stellar.expert/explorer/testnet/tx/018043912f966dc3319457ec20951c73417cc52d1e16db297ce1df5160b6d0e7), [fdb40a1b…1443](https://stellar.expert/explorer/testnet/tx/fdb40a1be1db082de0857715433db41e690db78a7b5ec74d7ac278c7a4241443), [05935578…25a9](https://stellar.expert/explorer/testnet/tx/059355780edd88c4bfee99fd9e0e91304872d75fc1cc62c8f7836f35313325a9) |
| Draw 1 with drand's signature: Person 7, Person 4, Person 1 | [959cb368…d725](https://stellar.expert/explorer/testnet/tx/959cb368f16bdc7096174010ff99df210ff51d9943fc892c190b049255ebd725) |
| Draw 2 from the stored round, both winners paid 1 XLM in the same transaction | [69726664…94f8](https://stellar.expert/explorer/testnet/tx/697266647d1b9a0b0daac0e3997b122111bdc91e971205011a864e7f93bc94f8) |

Both draws then passed the SDK's independent check (`verifyDraw`): drand's signature verified in JavaScript, the contract's stored randomness equals drand's, and re-running the selection locally gives the same winners. Horizon shows each winner received 1.0000000 XLM in the draw transaction.

## Keeper (2026-12-29)

`npm run keeper -- --once` found draw 3 ready and ran it: [27d14a99…1263](https://stellar.expert/explorer/testnet/tx/27d14a990e22cd8998c07d456c625d4d8bdf2e2ca1fe7a6a98b10e6c4b0b1263).

## Failed payouts and claims (2026-12-29)

Draw 7 used a custom asset, PRIZE, as the prize. The only entrant had no PRIZE trustline when the draw ran.

| Step | Transaction |
|---|---|
| Winner joins without a trustline | [2a02e40b…7d10](https://stellar.expert/explorer/testnet/tx/2a02e40bfebb25591337f0d2068bcc850f5ca9c0cf57176f0f15b8ad16d37d10) |
| First draw attempt fails: simulation under-counted writes after the rolled-back transfer (1,592 bytes used, 1,484 declared) | [987b12ec…36b4](https://stellar.expert/explorer/testnet/tx/987b12ecaa1b6b033db7920aef67f2efe645074f8e53eef7f39974bc99b536b4) |
| Keeper runs it with write headroom; the transfer fails inside, the winner goes on the unpaid list | [7aedf560…9723](https://stellar.expert/explorer/testnet/tx/7aedf560d7c7836bac6a1b3c158d287501b089c79f0525df1215df13c5079723) |
| Winner adds the trustline | [c3c05e52…9205](https://stellar.expert/explorer/testnet/tx/c3c05e5260e65a5537b7e7b215b5e50ba1ab6d27161aecac0cdd3c2447c69205) |
| A different account sends the prize with `claim`; the winner's balance goes 0 → 5 PRIZE | [3e74d33d…c850](https://stellar.expert/explorer/testnet/tx/3e74d33d09efdce46bd912f0b3fbf93b79b0b58e3d4195b9791797612607c850) |

XLM prizes don't hit this path. In draw 5 one entrant merged their account away before the draw; the native transfer recreated it and paid 2 XLM ([b79228f7…40a7](https://stellar.expert/explorer/testnet/tx/b79228f77e53b283c8e7910720d7d63848b45bb32fab2fd36458471195dc40a7), `account_created` in its effects).

Cancelling draw 6 before entries closed refunded its 10 XLM escrow to the creator: [42a8c3f0…a37b](https://stellar.expert/explorer/testnet/tx/42a8c3f05487252d87378c3757c5f46c682b240808fd924388e8f639f1f1a37b).
