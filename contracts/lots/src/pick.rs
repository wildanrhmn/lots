//! Winner selection. The app re-runs this in the browser, so any change here
//! must be mirrored in sdk/src/pick.ts.

use soroban_sdk::{Bytes, BytesN, Env, Map, Vec};

/// Per-draw seed, so two draws on the same round get different results.
pub fn seed(env: &Env, randomness: &BytesN<32>, id: u64) -> BytesN<32> {
    let mut b = Bytes::from_array(env, &randomness.to_array());
    b.extend_from_array(&id.to_be_bytes());
    env.crypto().sha256(&b).into()
}

struct Stream<'a> {
    env: &'a Env,
    seed: BytesN<32>,
    counter: u32,
}

impl Stream<'_> {
    /// Uniform integer in [0, m). Rejects the lowest 2^64 mod m values so
    /// every residue is equally likely.
    fn below(&mut self, m: u32) -> u32 {
        let m = m as u64;
        let reject = (u64::MAX % m + 1) % m;
        loop {
            let mut b = Bytes::from_array(self.env, &self.seed.to_array());
            b.extend_from_array(&self.counter.to_be_bytes());
            self.counter += 1;
            let h = self.env.crypto().sha256(&b).to_array();
            let x = u64::from_be_bytes(h[..8].try_into().unwrap());
            if x >= reject {
                return (x % m) as u32;
            }
        }
    }
}

/// Picks `k` distinct indices out of `n`, in draw order: the first `k` steps
/// of a Fisher-Yates shuffle, kept in a sparse map.
pub fn pick(env: &Env, seed: BytesN<32>, n: u32, k: u32) -> Vec<u32> {
    let mut stream = Stream {
        env,
        seed,
        counter: 0,
    };
    let mut moved: Map<u32, u32> = Map::new(env);
    let mut out = Vec::new(env);
    for i in 0..k.min(n) {
        let j = i + stream.below(n - i);
        let at_j = moved.get(j).unwrap_or(j);
        let at_i = moved.get(i).unwrap_or(i);
        moved.set(j, at_i);
        out.push_back(at_j);
    }
    out
}
