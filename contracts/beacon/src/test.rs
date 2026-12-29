extern crate std;

use super::*;
use soroban_sdk::{testutils::Events as _, Address, Event};
use std::vec::Vec as StdVec;

pub const PUBLIC_KEY: &str = "83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a";
pub const GENESIS: u64 = 1_692_803_367;

pub struct Round {
    pub round: u64,
    pub randomness: [u8; 32],
    pub signature: [u8; 96],
}

fn field<'a>(line: &'a str, name: &str) -> &'a str {
    let start = line.find(&std::format!("\"{name}\":")).unwrap() + name.len() + 3;
    line[start..]
        .split([',', '}'])
        .next()
        .unwrap()
        .trim_matches('"')
}

/// Real quicknet rounds from api.drand.sh, with signatures uncompressed.
pub fn rounds() -> StdVec<Round> {
    include_str!("../../../fixtures/rounds.jsonl")
        .lines()
        .filter(|l| !l.is_empty())
        .map(|l| {
            let sig: [u8; 48] = hex::decode(field(l, "signature"))
                .unwrap()
                .try_into()
                .unwrap();
            Round {
                round: field(l, "round").parse().unwrap(),
                randomness: hex::decode(field(l, "randomness"))
                    .unwrap()
                    .try_into()
                    .unwrap(),
                signature: bls12_381::G1Affine::from_compressed(&sig)
                    .unwrap()
                    .to_uncompressed(),
            }
        })
        .collect()
}

pub fn public_key(env: &Env) -> BytesN<192> {
    let pk: [u8; 96] = hex::decode(PUBLIC_KEY).unwrap().try_into().unwrap();
    BytesN::from_array(
        env,
        &bls12_381::G2Affine::from_compressed(&pk)
            .unwrap()
            .to_uncompressed(),
    )
}

fn setup(env: &Env) -> (Address, BeaconClient<'_>) {
    let id = env.register(Beacon, (public_key(env), GENESIS, 3u64));
    (id.clone(), BeaconClient::new(env, &id))
}

#[test]
fn real_rounds_match_drand() {
    let env = Env::default();
    let (_, beacon) = setup(&env);
    for r in rounds() {
        let sig = BytesN::from_array(&env, &r.signature);
        assert_eq!(
            beacon.verify(&r.round, &sig).to_array(),
            r.randomness,
            "round {}",
            r.round
        );
    }
}

#[test]
fn signature_for_another_round_is_rejected() {
    let env = Env::default();
    let (_, beacon) = setup(&env);
    let rs = rounds();
    let sig = BytesN::from_array(&env, &rs[0].signature);
    assert_eq!(
        beacon.try_verify(&rs[1].round, &sig),
        Err(Ok(Error::BadSignature))
    );
    assert_eq!(
        beacon.try_publish(&(rs[0].round + 1), &sig),
        Err(Ok(Error::BadSignature))
    );
    assert_eq!(beacon.randomness(&(rs[0].round + 1)), None);
}

#[test]
fn round_zero_is_rejected() {
    let env = Env::default();
    let (_, beacon) = setup(&env);
    let sig = BytesN::from_array(&env, &rounds()[0].signature);
    assert_eq!(beacon.try_verify(&0, &sig), Err(Ok(Error::RoundZero)));
}

#[test]
fn tampered_signature_fails() {
    let env = Env::default();
    let (_, beacon) = setup(&env);
    let r = &rounds()[3];
    let mut bad = r.signature;
    bad[95] ^= 1; // off the curve
    assert!(beacon
        .try_verify(&r.round, &BytesN::from_array(&env, &bad))
        .is_err());
    // a valid point that isn't drand's signature
    let other = bls12_381::G1Affine::generator().to_uncompressed();
    assert_eq!(
        beacon.try_verify(&r.round, &BytesN::from_array(&env, &other)),
        Err(Ok(Error::BadSignature))
    );
}

#[test]
fn publish_stores_once_and_tracks_latest() {
    let env = Env::default();
    let (id, beacon) = setup(&env);
    let rs = rounds();
    let high = &rs[3];
    let sig = BytesN::from_array(&env, &high.signature);
    let got = beacon.publish(&high.round, &sig);
    assert_eq!(got.to_array(), high.randomness);
    assert_eq!(
        env.events().all(),
        std::vec![Published {
            round: high.round,
            randomness: got.clone()
        }
        .to_xdr(&env, &id)]
    );
    // again: same answer, no new event
    assert_eq!(beacon.publish(&high.round, &sig), got);
    assert_eq!(env.events().all().events().len(), 0);

    let low = &rs[0];
    beacon.publish(&low.round, &BytesN::from_array(&env, &low.signature));
    assert_eq!(beacon.latest(), high.round);
    assert_eq!(
        beacon.randomness(&low.round).unwrap().to_array(),
        low.randomness
    );
}

#[test]
fn round_timing() {
    let env = Env::default();
    let (_, beacon) = setup(&env);
    assert_eq!(beacon.round_at(&(GENESIS - 1)), 0);
    assert_eq!(beacon.round_at(&GENESIS), 1);
    assert_eq!(beacon.round_at(&(GENESIS + 2)), 1);
    assert_eq!(beacon.round_at(&(GENESIS + 3)), 2);
    assert_eq!(beacon.time_of(&1), GENESIS);
    assert_eq!(beacon.time_of(&35_246_491), GENESIS + 35_246_490 * 3);
    assert_eq!(beacon.round_at(&beacon.time_of(&35_246_491)), 35_246_491);
}

#[test]
fn rejects_a_bad_chain_key() {
    let env = Env::default();
    let not_a_point = BytesN::from_array(&env, &[1u8; 192]);
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        env.register(Beacon, (not_a_point, GENESIS, 3u64))
    }));
    assert!(r.is_err());
}

#[test]
fn verify_fits_the_budget() {
    let env = Env::default();
    let (_, beacon) = setup(&env);
    let r = &rounds()[3];
    env.cost_estimate().budget().reset_default();
    beacon.verify(&r.round, &BytesN::from_array(&env, &r.signature));
    let cpu = env.cost_estimate().budget().cpu_instruction_cost();
    std::println!("verify cpu: {cpu}");
    assert!(cpu < 40_000_000);
}
