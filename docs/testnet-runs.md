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
