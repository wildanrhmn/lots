extern crate std;

use super::*;
use beacon::{Beacon, BeaconClient as Beacon_};
use sha2::{Digest, Sha256};
use soroban_sdk::{
    testutils::{Address as _, IssuerFlags, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec, Address, BytesN, Env, String,
};
use std::vec::Vec as StdVec;

const PUBLIC_KEY: &str = "83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a";
const GENESIS: u64 = 1_692_803_367;
// Real quicknet round 35246491.
const ROUND: u64 = 35_246_491;
const SIG: &str = "8152446a21e95565c9cda488f1c26cc26dd43c6d33b8dfbd86a9b6c388613e4a58092ae3217e42093c2abdea5f0e4062";
const RANDOMNESS: &str = "cf6f64b99f34b45ac8f91ff1e4e8193a0d62da58900f13f7f8967617eef78307";

fn round_time() -> u64 {
    GENESIS + (ROUND - 1) * 3
}

fn signature(env: &Env) -> BytesN<96> {
    let c: [u8; 48] = hex::decode(SIG).unwrap().try_into().unwrap();
    BytesN::from_array(
        env,
        &bls12_381::G1Affine::from_compressed(&c)
            .unwrap()
            .to_uncompressed(),
    )
}

struct T<'a> {
    env: Env,
    lots: LotsClient<'a>,
    beacon: Beacon_<'a>,
    creator: Address,
}

fn setup<'a>() -> T<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.cost_estimate().budget().reset_unlimited();
    env.ledger().set_timestamp(round_time() - 30 * 3_600);
    let pk: [u8; 96] = hex::decode(PUBLIC_KEY).unwrap().try_into().unwrap();
    let pk = BytesN::from_array(
        &env,
        &bls12_381::G2Affine::from_compressed(&pk)
            .unwrap()
            .to_uncompressed(),
    );
    let beacon_id = env.register(Beacon, (pk, GENESIS, 3u64));
    let lots_id = env.register(Lots, (beacon_id.clone(),));
    let creator = Address::generate(&env);
    T {
        lots: LotsClient::new(&env, &lots_id),
        beacon: Beacon_::new(&env, &beacon_id),
        creator,
        env,
    }
}

fn s(env: &Env, v: &str) -> String {
    String::from_str(env, v)
}

/// Entries close two minutes before the round.
fn closes() -> u64 {
    round_time() - 120
}

fn after_round(env: &Env) {
    env.ledger().set_timestamp(round_time() + 5);
}

/// Independent re-implementation of pick.rs with the sha2 crate.
fn reference(randomness: [u8; 32], id: u64, n: u32, k: u32) -> StdVec<u32> {
    let seed: [u8; 32] = Sha256::new()
        .chain_update(randomness)
        .chain_update(id.to_be_bytes())
        .finalize()
        .into();
    let mut counter = 0u32;
    let mut below = |m: u32| -> u32 {
        let m = m as u64;
        let reject = (u64::MAX % m + 1) % m;
        loop {
            let h = Sha256::new()
                .chain_update(seed)
                .chain_update(counter.to_be_bytes())
                .finalize();
            counter += 1;
            let x = u64::from_be_bytes(h[..8].try_into().unwrap());
            if x >= reject {
                return (x % m) as u32;
            }
        }
    };
    let mut a: StdVec<u32> = (0..n).collect();
    let mut out = StdVec::new();
    for i in 0..k.min(n) {
        let j = i + below(n - i);
        a.swap(i as usize, j as usize);
        out.push(a[i as usize]);
    }
    out
}

fn randomness() -> [u8; 32] {
    hex::decode(RANDOMNESS).unwrap().try_into().unwrap()
}

fn names(env: &Env, from: u32, to: u32) -> soroban_sdk::Vec<String> {
    let mut v = soroban_sdk::Vec::new(env);
    for i in from..to {
        v.push_back(String::from_str(env, &std::format!("Entrant {i}")));
    }
    v
}

#[test]
fn names_draw_end_to_end() {
    let t = setup();
    let id = t.lots.create(
        &t.creator,
        &s(&t.env, "Office raffle"),
        &EntryKind::Names,
        &3,
        &closes(),
        &ROUND,
        &None,
    );
    assert_eq!(id, 1);
    t.lots.add_names(&id, &names(&t.env, 0, 70));
    assert_eq!(t.lots.add_names(&id, &names(&t.env, 70, 120)), 120);

    after_round(&t.env);
    let picks = t.lots.draw(&id, &Some(signature(&t.env)));
    let expected = reference(randomness(), id, 120, 3);
    assert_eq!(picks.iter().collect::<StdVec<_>>(), expected);
    assert_eq!(t.lots.winners(&id), picks);

    let d = t.lots.get(&id);
    assert_eq!(d.status, Status::Drawn);
    assert_eq!(d.randomness.unwrap().to_array(), randomness());
    let all = t.lots.entrants(&id, &0, &200);
    assert_eq!(all.len(), 120);
    assert_eq!(all.get(57).unwrap(), Entrant::Name(s(&t.env, "Entrant 57")));
    assert_eq!(t.lots.entrants(&id, &48, &4).len(), 4);
    assert_eq!(
        t.lots.entrants(&id, &48, &4).get(2).unwrap(),
        Entrant::Name(s(&t.env, "Entrant 50"))
    );
}

#[test]
fn wallets_draw_pays_prizes_in_the_same_call() {
    let t = setup();
    let admin = Address::generate(&t.env);
    let usdc = t.env.register_stellar_asset_contract_v2(admin).address();
    StellarAssetClient::new(&t.env, &usdc).mint(&t.creator, &1_000);
    let prize = Prize {
        token: usdc.clone(),
        amount: 100,
    };
    let id = t.lots.create(
        &t.creator,
        &s(&t.env, "Launch giveaway"),
        &EntryKind::Wallets,
        &3,
        &closes(),
        &ROUND,
        &Some(prize),
    );
    let token = TokenClient::new(&t.env, &usdc);
    assert_eq!(token.balance(&t.creator), 700);

    let people: StdVec<Address> = (0..30).map(|_| Address::generate(&t.env)).collect();
    for (i, p) in people.iter().enumerate() {
        assert_eq!(t.lots.join(&id, p), i as u32);
    }
    assert_eq!(
        t.lots.try_join(&id, &people[4]),
        Err(Ok(Error::AlreadyEntered))
    );
    assert_eq!(t.lots.position(&id, &people[4]), Some(4));

    after_round(&t.env);
    let picks = t.lots.draw(&id, &Some(signature(&t.env)));
    assert_eq!(
        picks.iter().collect::<StdVec<_>>(),
        reference(randomness(), id, 30, 3)
    );
    for (i, p) in people.iter().enumerate() {
        let won = picks.iter().any(|w| w == i as u32);
        assert_eq!(token.balance(p), if won { 100 } else { 0 });
    }
    assert_eq!(token.balance(&t.lots.address), 0);
}

#[test]
fn unused_prizes_go_back_to_the_creator() {
    let t = setup();
    let usdc = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env))
        .address();
    StellarAssetClient::new(&t.env, &usdc).mint(&t.creator, &500);
    let token = TokenClient::new(&t.env, &usdc);
    let prize = Some(Prize {
        token: usdc.clone(),
        amount: 100,
    });
    let a = t.lots.create(
        &t.creator,
        &s(&t.env, "Two entrants"),
        &EntryKind::Wallets,
        &3,
        &closes(),
        &ROUND,
        &prize,
    );
    let b = t.lots.create(
        &t.creator,
        &s(&t.env, "Nobody came"),
        &EntryKind::Wallets,
        &2,
        &closes(),
        &ROUND,
        &prize,
    );
    assert_eq!(token.balance(&t.creator), 0);
    let (x, y) = (Address::generate(&t.env), Address::generate(&t.env));
    t.lots.join(&a, &x);
    t.lots.join(&a, &y);

    after_round(&t.env);
    assert_eq!(t.lots.draw(&a, &Some(signature(&t.env))).len(), 2);
    assert_eq!(
        (
            token.balance(&x),
            token.balance(&y),
            token.balance(&t.creator)
        ),
        (100, 100, 100)
    );
    // the round is on the beacon now, so no signature is needed
    assert_eq!(t.lots.draw(&b, &None).len(), 0);
    assert_eq!(token.balance(&t.creator), 300);
    assert_eq!(token.balance(&t.lots.address), 0);
}

#[test]
fn two_draws_on_one_round_differ() {
    let t = setup();
    let a = t.lots.create(
        &t.creator,
        &s(&t.env, "A"),
        &EntryKind::Names,
        &5,
        &closes(),
        &ROUND,
        &None,
    );
    let b = t.lots.create(
        &t.creator,
        &s(&t.env, "B"),
        &EntryKind::Names,
        &5,
        &closes(),
        &ROUND,
        &None,
    );
    t.lots.add_names(&a, &names(&t.env, 0, 50));
    t.lots.add_names(&b, &names(&t.env, 0, 50));
    after_round(&t.env);
    assert_ne!(
        t.lots.draw(&a, &Some(signature(&t.env))),
        t.lots.draw(&b, &None)
    );
}

#[test]
fn full_order_when_everyone_wins() {
    let t = setup();
    let id = t.lots.create(
        &t.creator,
        &s(&t.env, "Arisan order"),
        &EntryKind::Names,
        &12,
        &closes(),
        &ROUND,
        &None,
    );
    t.lots.add_names(&id, &names(&t.env, 0, 12));
    after_round(&t.env);
    let mut order: StdVec<u32> = t.lots.draw(&id, &Some(signature(&t.env))).iter().collect();
    order.sort();
    assert_eq!(order, (0..12).collect::<StdVec<_>>());
}

#[test]
fn rules_for_creating() {
    let t = setup();
    let e = &t.env;
    let c = &t.creator;
    let ok = s(e, "Draw");
    assert_eq!(
        t.lots.try_create(
            c,
            &s(e, ""),
            &EntryKind::Names,
            &1,
            &closes(),
            &ROUND,
            &None
        ),
        Err(Ok(Error::BadTitle))
    );
    let long = s(e, &"x".repeat(81));
    assert_eq!(
        t.lots
            .try_create(c, &long, &EntryKind::Names, &1, &closes(), &ROUND, &None),
        Err(Ok(Error::BadTitle))
    );
    assert_eq!(
        t.lots
            .try_create(c, &ok, &EntryKind::Names, &0, &closes(), &ROUND, &None),
        Err(Ok(Error::BadWinners))
    );
    assert_eq!(
        t.lots
            .try_create(c, &ok, &EntryKind::Names, &101, &closes(), &ROUND, &None),
        Err(Ok(Error::BadWinners))
    );
    let now = e.ledger().timestamp();
    assert_eq!(
        t.lots
            .try_create(c, &ok, &EntryKind::Names, &1, &now, &ROUND, &None),
        Err(Ok(Error::BadCloseTime))
    );
    // the round must come at least a minute after entries close
    assert_eq!(
        t.lots.try_create(
            c,
            &ok,
            &EntryKind::Names,
            &1,
            &(round_time() - 59),
            &ROUND,
            &None
        ),
        Err(Ok(Error::RoundTooSoon))
    );
    assert!(t
        .lots
        .try_create(
            c,
            &ok,
            &EntryKind::Names,
            &1,
            &(round_time() - 60),
            &ROUND,
            &None
        )
        .is_ok());
    let early_close = round_time() - 24 * 3600 - 1;
    assert_eq!(
        t.lots
            .try_create(c, &ok, &EntryKind::Names, &1, &early_close, &ROUND, &None),
        Err(Ok(Error::RoundTooLate))
    );
    assert_eq!(
        t.lots
            .try_create(c, &ok, &EntryKind::Names, &1, &closes(), &0, &None),
        Err(Ok(Error::RoundTooSoon))
    );
    let usdc = e
        .register_stellar_asset_contract_v2(Address::generate(e))
        .address();
    let p = Some(Prize {
        token: usdc.clone(),
        amount: 10,
    });
    assert_eq!(
        t.lots
            .try_create(c, &ok, &EntryKind::Names, &1, &closes(), &ROUND, &p),
        Err(Ok(Error::PrizeNeedsWallets))
    );
    let zero = Some(Prize {
        token: usdc,
        amount: 0,
    });
    assert_eq!(
        t.lots
            .try_create(c, &ok, &EntryKind::Wallets, &1, &closes(), &ROUND, &zero),
        Err(Ok(Error::BadPrize))
    );
}

#[test]
fn rules_for_entries() {
    let t = setup();
    let names_draw = t.lots.create(
        &t.creator,
        &s(&t.env, "Names"),
        &EntryKind::Names,
        &1,
        &closes(),
        &ROUND,
        &None,
    );
    let wallets = t.lots.create(
        &t.creator,
        &s(&t.env, "Wallets"),
        &EntryKind::Wallets,
        &1,
        &closes(),
        &ROUND,
        &None,
    );
    let who = Address::generate(&t.env);
    assert_eq!(
        t.lots.try_join(&names_draw, &who),
        Err(Ok(Error::WrongEntryKind))
    );
    assert_eq!(
        t.lots.try_add_names(&wallets, &names(&t.env, 0, 1)),
        Err(Ok(Error::WrongEntryKind))
    );
    assert_eq!(
        t.lots
            .try_add_names(&names_draw, &vec![&t.env, s(&t.env, "")]),
        Err(Ok(Error::BadName))
    );
    assert_eq!(t.lots.try_join(&99, &who), Err(Ok(Error::NotFound)));

    t.env.ledger().set_timestamp(closes());
    assert_eq!(
        t.lots.try_join(&wallets, &who),
        Err(Ok(Error::EntriesClosed))
    );
    assert_eq!(
        t.lots.try_add_names(&names_draw, &names(&t.env, 0, 1)),
        Err(Ok(Error::EntriesClosed))
    );
    assert_eq!(t.lots.try_cancel(&wallets), Err(Ok(Error::EntriesClosed)));
}

#[test]
fn drawing_too_early_twice_or_with_a_bad_signature_fails() {
    let t = setup();
    let id = t.lots.create(
        &t.creator,
        &s(&t.env, "Draw"),
        &EntryKind::Names,
        &1,
        &closes(),
        &ROUND,
        &None,
    );
    t.lots.add_names(&id, &names(&t.env, 0, 10));
    assert_eq!(
        t.lots.try_draw(&id, &Some(signature(&t.env))),
        Err(Ok(Error::EntriesStillOpen))
    );

    after_round(&t.env);
    assert_eq!(
        t.lots.try_draw(&id, &None),
        Err(Ok(Error::RoundNotPublished))
    );
    let wrong = BytesN::from_array(&t.env, &bls12_381::G1Affine::generator().to_uncompressed());
    assert!(t.lots.try_draw(&id, &Some(wrong)).is_err());
    assert_eq!(t.lots.get(&id).status, Status::Open);

    t.lots.draw(&id, &Some(signature(&t.env)));
    assert_eq!(t.lots.try_draw(&id, &None), Err(Ok(Error::NotOpen)));
}

#[test]
fn cancel_refunds_and_close_early_keeps_the_round() {
    let t = setup();
    let usdc = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env))
        .address();
    StellarAssetClient::new(&t.env, &usdc).mint(&t.creator, &50);
    let id = t.lots.create(
        &t.creator,
        &s(&t.env, "Cancel me"),
        &EntryKind::Wallets,
        &5,
        &closes(),
        &ROUND,
        &Some(Prize {
            token: usdc.clone(),
            amount: 10,
        }),
    );
    t.lots.join(&id, &Address::generate(&t.env));
    t.lots.cancel(&id);
    assert_eq!(TokenClient::new(&t.env, &usdc).balance(&t.creator), 50);
    assert_eq!(t.lots.get(&id).status, Status::Cancelled);
    assert_eq!(t.lots.try_draw(&id, &None), Err(Ok(Error::NotOpen)));

    let early = t.lots.create(
        &t.creator,
        &s(&t.env, "Close early"),
        &EntryKind::Wallets,
        &1,
        &closes(),
        &ROUND,
        &None,
    );
    t.lots.join(&early, &Address::generate(&t.env));
    t.lots.close(&early);
    let d = t.lots.get(&early);
    assert_eq!((d.closes_at, d.round), (t.env.ledger().timestamp(), ROUND));
    assert_eq!(
        t.lots.try_join(&early, &Address::generate(&t.env)),
        Err(Ok(Error::EntriesClosed))
    );
    assert!(t.lots.try_draw(&early, &Some(signature(&t.env))).is_ok());
}

#[test]
fn the_beacon_is_shared() {
    let t = setup();
    t.beacon.publish(&ROUND, &signature(&t.env));
    let id = t.lots.create(
        &t.creator,
        &s(&t.env, "x"),
        &EntryKind::Names,
        &1,
        &closes(),
        &ROUND,
        &None,
    );
    t.lots.add_names(&id, &names(&t.env, 0, 3));
    after_round(&t.env);
    assert_eq!(t.lots.draw(&id, &None).len(), 1);
    assert_eq!(t.lots.count(), 1);
}

#[test]
fn picks_are_uniform() {
    // 6,000 one-winner draws over 6 entrants: each count should sit near 1,000.
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let mut counts = [0u32; 6];
    for i in 0..6_000u64 {
        let seed = BytesN::from_array(&env, &Sha256::digest(i.to_be_bytes()).into());
        counts[pick::pick(&env, seed, 6, 1).get(0).unwrap() as usize] += 1;
    }
    for c in counts {
        assert!((880..=1_120).contains(&c), "{counts:?}");
    }
}

/// A token whose issuer can freeze holders, like USDC.
fn revocable_token(env: &Env) -> Address {
    let sac = env.register_stellar_asset_contract_v2(Address::generate(env));
    sac.issuer().set_flag(IssuerFlags::RevocableFlag);
    sac.address()
}

#[test]
fn a_winner_who_cant_be_paid_doesnt_block_the_draw() {
    let t = setup();
    let usdc = revocable_token(&t.env);
    let sac = StellarAssetClient::new(&t.env, &usdc);
    let token = TokenClient::new(&t.env, &usdc);
    sac.mint(&t.creator, &300);
    let id = t.lots.create(
        &t.creator,
        &s(&t.env, "Frozen winner"),
        &EntryKind::Wallets,
        &3,
        &closes(),
        &ROUND,
        &Some(Prize {
            token: usdc.clone(),
            amount: 100,
        }),
    );
    let people: StdVec<Address> = (0..3).map(|_| Address::generate(&t.env)).collect();
    for p in &people {
        t.lots.join(&id, p);
    }
    sac.set_authorized(&people[1], &false);

    after_round(&t.env);
    assert_eq!(t.lots.draw(&id, &Some(signature(&t.env))).len(), 3);
    assert_eq!(
        (
            token.balance(&people[0]),
            token.balance(&people[1]),
            token.balance(&people[2])
        ),
        (100, 0, 100)
    );
    assert_eq!(t.lots.unpaid(&id), vec![&t.env, people[1].clone()]);
    assert_eq!(
        t.lots.try_claim(&id, &people[0]),
        Err(Ok(Error::NothingToClaim))
    );
    assert!(t.lots.try_claim(&id, &people[1]).is_err());

    sac.set_authorized(&people[1], &true);
    assert_eq!(t.lots.claim(&id, &people[1]), 100);
    assert_eq!(token.balance(&people[1]), 100);
    assert_eq!(t.lots.unpaid(&id).len(), 0);
    assert_eq!(
        t.lots.try_claim(&id, &people[1]),
        Err(Ok(Error::NothingToClaim))
    );
}

#[test]
fn creator_reclaims_unclaimed_prizes_after_the_window() {
    let t = setup();
    let usdc = revocable_token(&t.env);
    let sac = StellarAssetClient::new(&t.env, &usdc);
    sac.mint(&t.creator, &100);
    let id = t.lots.create(
        &t.creator,
        &s(&t.env, "Gone quiet"),
        &EntryKind::Wallets,
        &1,
        &closes(),
        &ROUND,
        &Some(Prize {
            token: usdc.clone(),
            amount: 100,
        }),
    );
    let who = Address::generate(&t.env);
    t.lots.join(&id, &who);
    sac.set_authorized(&who, &false);
    after_round(&t.env);
    t.lots.draw(&id, &Some(signature(&t.env)));
    assert_eq!(t.lots.try_reclaim(&id), Err(Ok(Error::ClaimWindowOpen)));
    t.env
        .ledger()
        .set_timestamp(t.env.ledger().timestamp() + CLAIM_WINDOW);
    assert_eq!(t.lots.reclaim(&id), 100);
    assert_eq!(TokenClient::new(&t.env, &usdc).balance(&t.creator), 100);
    assert_eq!(t.lots.try_claim(&id, &who), Err(Ok(Error::NothingToClaim)));
}

#[test]
fn paid_draws_are_capped() {
    let t = setup();
    let usdc = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env))
        .address();
    StellarAssetClient::new(&t.env, &usdc).mint(&t.creator, &1_000_000);
    let p = Some(Prize {
        token: usdc,
        amount: 1,
    });
    let c = &t.creator;
    let r = t.lots.try_create(
        c,
        &s(&t.env, "Too many"),
        &EntryKind::Wallets,
        &(MAX_PAID_WINNERS + 1),
        &closes(),
        &ROUND,
        &p,
    );
    assert_eq!(r, Err(Ok(Error::BadWinners)));
    assert!(t
        .lots
        .try_create(
            c,
            &s(&t.env, "Max"),
            &EntryKind::Wallets,
            &MAX_PAID_WINNERS,
            &closes(),
            &ROUND,
            &p
        )
        .is_ok());
}

/// Runs a draw outside the client wrapper so the budget shows the contract's
/// own cost (the wrapper's auth bookkeeping has its own, smaller budget).
fn measured_draw(t: &T, id: u64) -> (u64, u64) {
    t.env.cost_estimate().budget().reset_unlimited();
    t.env.as_contract(&t.lots.address, || {
        Lots::draw(t.env.clone(), id, None).unwrap()
    });
    let b = t.env.cost_estimate().budget();
    (b.cpu_instruction_cost(), b.memory_bytes_cost())
}

#[test]
fn largest_draws_fit_the_network_limits() {
    let t = setup();
    let usdc = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env))
        .address();
    StellarAssetClient::new(&t.env, &usdc).mint(&t.creator, &1_000_000);
    let prize = Some(Prize {
        token: usdc,
        amount: 100,
    });
    let paid = t.lots.create(
        &t.creator,
        &s(&t.env, "Paid"),
        &EntryKind::Wallets,
        &MAX_PAID_WINNERS,
        &closes(),
        &ROUND,
        &prize,
    );
    for _ in 0..500 {
        t.lots.join(&paid, &Address::generate(&t.env));
    }
    let names_draw = t.lots.create(
        &t.creator,
        &s(&t.env, "Names"),
        &EntryKind::Names,
        &MAX_WINNERS,
        &closes(),
        &ROUND,
        &None,
    );
    for i in 0..(MAX_ENTRANTS / 100) {
        t.lots
            .add_names(&names_draw, &names(&t.env, i * 100, i * 100 + 100));
    }
    after_round(&t.env);
    t.beacon.publish(&ROUND, &signature(&t.env));
    for id in [paid, names_draw] {
        let (cpu, mem) = measured_draw(&t, id);
        std::println!("draw {id}: cpu {cpu} mem {mem}");
        assert!(cpu < 400_000_000 / 4 && mem < 41_943_040 / 2);
    }
}

#[test]
fn matches_the_sdk_vectors() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let vectors: serde_json::Value = serde_json::from_str(include_str!("../../../fixtures/pick-vectors.json")).unwrap();
    for v in vectors.as_array().unwrap() {
        let r: [u8; 32] = hex::decode(v["randomness"].as_str().unwrap()).unwrap().try_into().unwrap();
        let seed = pick::seed(&env, &BytesN::from_array(&env, &r), v["id"].as_u64().unwrap());
        let got = pick::pick(&env, seed, v["n"].as_u64().unwrap() as u32, v["k"].as_u64().unwrap() as u32);
        let want: StdVec<u32> = v["winners"].as_array().unwrap().iter().map(|w| w.as_u64().unwrap() as u32).collect();
        assert_eq!(got.iter().collect::<StdVec<_>>(), want, "{v}");
        assert_eq!(want, reference(r, v["id"].as_u64().unwrap(), v["n"].as_u64().unwrap() as u32, v["k"].as_u64().unwrap() as u32));
    }
}
