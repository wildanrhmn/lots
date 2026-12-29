#![no_std]
//! Verifies drand randomness on Stellar.
//!
//! drand's quicknet chain publishes a BLS signature over every round number
//! every 3 seconds. A round's randomness is sha256 of that signature, so
//! anyone holding the signature can publish the round here; the contract
//! checks it against the chain's public key and keeps the result.
//! There is no admin: the chain is fixed when the contract is deployed.

mod consts;

use consts::{HALF_P, NEG_G2};
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::bls12_381::{Bls12381G1Affine as G1, Bls12381G2Affine as G2},
    panic_with_error, vec, Bytes, BytesN, Env,
};

// drand's domain separation tag for signatures on G1 (RFC 9380 hash-to-curve).
const DST: &[u8] = b"BLS_SIG_BLS12381G1_XMD:SHA-256_SSWU_RO_NUL_";

const DAY: u32 = 17_280;
const ROUND_THRESHOLD: u32 = 30 * DAY;
const ROUND_TTL: u32 = 90 * DAY;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadSignature = 1,
    RoundZero = 2,
    BadChain = 3,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Chain {
    /// The chain's public key on G2, uncompressed.
    pub public_key: BytesN<192>,
    /// Unix time of round 1.
    pub genesis: u64,
    /// Seconds between rounds.
    pub period: u64,
}

#[contracttype]
enum Key {
    Chain,
    Round(u64),
    Latest,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Published {
    #[topic]
    pub round: u64,
    pub randomness: BytesN<32>,
}

#[contract]
pub struct Beacon;

#[contractimpl]
impl Beacon {
    pub fn __constructor(env: Env, public_key: BytesN<192>, genesis: u64, period: u64) {
        if period == 0
            || !env
                .crypto()
                .bls12_381()
                .g2_is_in_subgroup(&G2::from_bytes(public_key.clone()))
        {
            panic_with_error!(&env, Error::BadChain);
        }
        env.storage().instance().set(
            &Key::Chain,
            &Chain {
                public_key,
                genesis,
                period,
            },
        );
    }

    pub fn chain(env: Env) -> Chain {
        env.storage().instance().get(&Key::Chain).unwrap()
    }

    /// Checks a round's signature and returns its randomness, without storing it.
    pub fn verify(env: Env, round: u64, signature: BytesN<96>) -> Result<BytesN<32>, Error> {
        if round == 0 {
            return Err(Error::RoundZero);
        }
        let chain = Self::chain(env.clone());
        let bls = env.crypto().bls12_381();
        let sig = G1::from_bytes(signature.clone());
        if !bls.g1_is_in_subgroup(&sig) {
            return Err(Error::BadSignature);
        }
        let msg = env
            .crypto()
            .sha256(&Bytes::from_array(&env, &round.to_be_bytes()));
        let point = bls.hash_to_g1(&msg.into(), &Bytes::from_slice(&env, DST));
        let ok = bls.pairing_check(
            vec![&env, sig, point],
            vec![
                &env,
                G2::from_bytes(BytesN::from_array(&env, &NEG_G2)),
                G2::from_bytes(chain.public_key),
            ],
        );
        if !ok {
            return Err(Error::BadSignature);
        }
        Ok(env.crypto().sha256(&compress(&env, &signature)).into())
    }

    /// Verifies and stores a round. Publishing a stored round again is a no-op.
    pub fn publish(env: Env, round: u64, signature: BytesN<96>) -> Result<BytesN<32>, Error> {
        let key = Key::Round(round);
        if let Some(randomness) = env.storage().persistent().get::<_, BytesN<32>>(&key) {
            return Ok(randomness);
        }
        let randomness = Self::verify(env.clone(), round, signature)?;
        env.storage().persistent().set(&key, &randomness);
        env.storage()
            .persistent()
            .extend_ttl(&key, ROUND_THRESHOLD, ROUND_TTL);
        if round > Self::latest(env.clone()) {
            env.storage().instance().set(&Key::Latest, &round);
        }
        env.storage()
            .instance()
            .extend_ttl(ROUND_THRESHOLD, ROUND_TTL);
        Published {
            round,
            randomness: randomness.clone(),
        }
        .publish(&env);
        Ok(randomness)
    }

    pub fn randomness(env: Env, round: u64) -> Option<BytesN<32>> {
        env.storage().persistent().get(&Key::Round(round))
    }

    /// The highest round published here, or 0.
    pub fn latest(env: Env) -> u64 {
        env.storage().instance().get(&Key::Latest).unwrap_or(0)
    }

    /// The last round drand had published at `timestamp`, or 0 before genesis.
    pub fn round_at(env: Env, timestamp: u64) -> u64 {
        let c = Self::chain(env);
        if timestamp < c.genesis {
            return 0;
        }
        (timestamp - c.genesis) / c.period + 1
    }

    /// When drand publishes `round`.
    pub fn time_of(env: Env, round: u64) -> u64 {
        let c = Self::chain(env);
        c.genesis + round.saturating_sub(1) * c.period
    }
}

// drand hashes the 48-byte compressed signature, so rebuild it from the
// uncompressed point: x with the compression flag and y's sign bit set.
fn compress(env: &Env, signature: &BytesN<96>) -> Bytes {
    let raw = signature.to_array();
    let mut out = [0u8; 48];
    out.copy_from_slice(&raw[..48]);
    out[0] |= 0x80;
    if raw[48..] > HALF_P[..] {
        out[0] |= 0x20;
    }
    Bytes::from_array(env, &out)
}

#[cfg(test)]
mod test;
