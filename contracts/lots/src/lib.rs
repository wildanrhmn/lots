#![no_std]
//! Lots: draws whose winners come from a drand round chosen in advance.
//!
//! A draw fixes its entry deadline and its drand round when it is created,
//! and the round is always published after entries close. Nobody, creator
//! included, knows the result while entries can still change, and anyone can
//! run the draw once the round is out.

mod events;
mod pick;
mod types;

use events::{Cancelled, Claimed, Closed, Created, Drawn, Joined, NamesAdded, Reclaimed};
use types::Key;
pub use types::{Draw, Entrant, EntryKind, Error, Prize, Status};

use soroban_sdk::{
    contract, contractclient, contractimpl, token, Address, BytesN, Env, String, Vec,
};

/// Seconds between the entry deadline and the round that decides the draw,
/// so ledger clock drift can't put a known round inside the entry window.
pub const MIN_GAP: u64 = 60;
pub const MAX_OPEN: u64 = 60 * 24 * 3600;
/// Longest wait between the entry deadline and the round, so prizes can't be
/// locked behind a round years away.
pub const MAX_GAP: u64 = 24 * 3600;
pub const MAX_WINNERS: u32 = 100;
/// Each payout emits a transfer event, and a transaction carries 16 KB of events.
pub const MAX_PAID_WINNERS: u32 = 25;
/// How long winners who couldn't be paid at the draw have to claim.
pub const CLAIM_WINDOW: u64 = 30 * 24 * 3600;
pub const MAX_ENTRANTS: u32 = 10_000;
pub const MAX_TITLE: u32 = 80;
pub const MAX_NAME: u32 = 64;
const CHUNK: u32 = 50;

const DAY: u32 = 17_280;
const THRESHOLD: u32 = 30 * DAY;
const TTL: u32 = 90 * DAY;

#[allow(dead_code)]
#[contractclient(name = "BeaconClient")]
trait BeaconApi {
    fn publish(env: Env, round: u64, signature: BytesN<96>) -> BytesN<32>;
    fn randomness(env: Env, round: u64) -> Option<BytesN<32>>;
    fn time_of(env: Env, round: u64) -> u64;
}

#[contract]
pub struct Lots;

#[contractimpl]
impl Lots {
    pub fn __constructor(env: Env, beacon: Address) {
        env.storage().instance().set(&Key::Beacon, &beacon);
    }

    pub fn beacon(env: Env) -> Address {
        env.storage().instance().get(&Key::Beacon).unwrap()
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create(
        env: Env,
        creator: Address,
        title: String,
        kind: EntryKind,
        winners: u32,
        closes_at: u64,
        round: u64,
        prize: Option<Prize>,
    ) -> Result<u64, Error> {
        creator.require_auth();
        let now = env.ledger().timestamp();
        if title.is_empty() || title.len() > MAX_TITLE {
            return Err(Error::BadTitle);
        }
        if winners == 0 || winners > MAX_WINNERS {
            return Err(Error::BadWinners);
        }
        if closes_at <= now || closes_at > now + MAX_OPEN {
            return Err(Error::BadCloseTime);
        }
        let beacon = BeaconClient::new(&env, &Self::beacon(env.clone()));
        let at = if round == 0 {
            0
        } else {
            beacon.time_of(&round)
        };
        if at < closes_at + MIN_GAP {
            return Err(Error::RoundTooSoon);
        }
        if at > closes_at + MAX_GAP {
            return Err(Error::RoundTooLate);
        }
        if let Some(p) = &prize {
            if winners > MAX_PAID_WINNERS {
                return Err(Error::BadWinners);
            }
            if kind != EntryKind::Wallets {
                return Err(Error::PrizeNeedsWallets);
            }
            if p.amount <= 0 {
                return Err(Error::BadPrize);
            }
            let total = p
                .amount
                .checked_mul(winners as i128)
                .ok_or(Error::BadPrize)?;
            token::Client::new(&env, &p.token).transfer(
                &creator,
                env.current_contract_address(),
                &total,
            );
        }

        let id: u64 = env.storage().instance().get(&Key::NextId).unwrap_or(1);
        env.storage().instance().set(&Key::NextId, &(id + 1));
        env.storage().instance().extend_ttl(THRESHOLD, TTL);
        let draw = Draw {
            id,
            creator: creator.clone(),
            title: title.clone(),
            kind,
            winners,
            closes_at,
            round,
            prize_token: prize.as_ref().map(|p| p.token.clone()),
            prize_amount: prize.as_ref().map(|p| p.amount).unwrap_or(0),
            entrants: 0,
            status: Status::Open,
            randomness: None,
            drawn_at: 0,
        };
        save(&env, &draw);
        Created {
            id,
            creator,
            title,
            winners,
            closes_at,
            round,
        }
        .publish(&env);
        Ok(id)
    }

    /// Adds names to a names draw. Only the creator, only while entries are open.
    pub fn add_names(env: Env, id: u64, names: Vec<String>) -> Result<u32, Error> {
        let mut draw = open_draw(&env, id)?;
        draw.creator.require_auth();
        if draw.kind != EntryKind::Names {
            return Err(Error::WrongEntryKind);
        }
        if draw.entrants + names.len() > MAX_ENTRANTS {
            return Err(Error::TooManyEntrants);
        }
        for name in names.iter() {
            if name.is_empty() || name.len() > MAX_NAME {
                return Err(Error::BadName);
            }
            append(&env, &mut draw, Entrant::Name(name));
        }
        save(&env, &draw);
        NamesAdded {
            id,
            count: names.len(),
            total: draw.entrants,
        }
        .publish(&env);
        Ok(draw.entrants)
    }

    /// Enters an account into a wallets draw, once.
    pub fn join(env: Env, id: u64, entrant: Address) -> Result<u32, Error> {
        entrant.require_auth();
        let mut draw = open_draw(&env, id)?;
        if draw.kind != EntryKind::Wallets {
            return Err(Error::WrongEntryKind);
        }
        let key = Key::Entered(id, entrant.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyEntered);
        }
        if draw.entrants >= MAX_ENTRANTS {
            return Err(Error::TooManyEntrants);
        }
        env.storage().persistent().set(&key, &draw.entrants);
        env.storage().persistent().extend_ttl(&key, THRESHOLD, TTL);
        let position = draw.entrants;
        append(&env, &mut draw, Entrant::Account(entrant.clone()));
        save(&env, &draw);
        Joined {
            id,
            entrant,
            position,
        }
        .publish(&env);
        Ok(position)
    }

    /// Stops entries early. The round stays the same, so it only moves the
    /// deadline further from the result.
    pub fn close(env: Env, id: u64) -> Result<(), Error> {
        let mut draw = open_draw(&env, id)?;
        draw.creator.require_auth();
        draw.closes_at = env.ledger().timestamp();
        save(&env, &draw);
        Closed {
            id,
            closes_at: draw.closes_at,
        }
        .publish(&env);
        Ok(())
    }

    /// Cancels a draw and refunds its prize. Only before entries close.
    pub fn cancel(env: Env, id: u64) -> Result<(), Error> {
        let mut draw = open_draw(&env, id)?;
        draw.creator.require_auth();
        if let Some(p) = draw.prize() {
            pay(&env, &p, &draw.creator, p.amount * draw.winners as i128);
        }
        draw.status = Status::Cancelled;
        save(&env, &draw);
        Cancelled { id }.publish(&env);
        Ok(())
    }

    /// Runs the draw. Anyone can call it once the round is out: pass drand's
    /// signature, or None if the round is already on the beacon.
    pub fn draw(env: Env, id: u64, signature: Option<BytesN<96>>) -> Result<Vec<u32>, Error> {
        let mut draw = load(&env, id)?;
        if draw.status != Status::Open {
            return Err(Error::NotOpen);
        }
        if env.ledger().timestamp() < draw.closes_at {
            return Err(Error::EntriesStillOpen);
        }
        let beacon = BeaconClient::new(&env, &Self::beacon(env.clone()));
        let randomness = match signature {
            Some(sig) => beacon.publish(&draw.round, &sig),
            None => beacon
                .randomness(&draw.round)
                .ok_or(Error::RoundNotPublished)?,
        };

        let picks = pick::pick(
            &env,
            pick::seed(&env, &randomness, id),
            draw.entrants,
            draw.winners,
        );
        if let Some(p) = draw.prize() {
            // A winner who can't receive the token (no trustline, frozen) must
            // not block everyone else, so failed payouts stay claimable.
            let token = token::Client::new(&env, &p.token);
            let mut unpaid: Vec<Address> = Vec::new(&env);
            for i in picks.iter() {
                if let Entrant::Account(winner) = entrant_at(&env, id, i) {
                    let paid =
                        token.try_transfer(&env.current_contract_address(), &winner, &p.amount);
                    if !matches!(paid, Ok(Ok(()))) {
                        unpaid.push_back(winner);
                    }
                }
            }
            if !unpaid.is_empty() {
                let key = Key::Unpaid(id);
                env.storage().persistent().set(&key, &unpaid);
                env.storage().persistent().extend_ttl(&key, THRESHOLD, TTL);
            }
            let unused = draw.winners - picks.len();
            if unused > 0 {
                pay(&env, &p, &draw.creator, p.amount * unused as i128);
            }
        }

        draw.status = Status::Drawn;
        draw.randomness = Some(randomness.clone());
        draw.drawn_at = env.ledger().timestamp();
        save(&env, &draw);
        let key = Key::Winners(id);
        env.storage().persistent().set(&key, &picks);
        env.storage().persistent().extend_ttl(&key, THRESHOLD, TTL);
        Drawn {
            id,
            round: draw.round,
            randomness,
            winners: picks.clone(),
        }
        .publish(&env);
        Ok(picks)
    }

    /// Pays a winner whose payout failed at the draw. Anyone can call it.
    pub fn claim(env: Env, id: u64, winner: Address) -> Result<i128, Error> {
        let draw = load(&env, id)?;
        let p = draw.prize().ok_or(Error::NothingToClaim)?;
        let key = Key::Unpaid(id);
        let mut unpaid: Vec<Address> = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or(Vec::new(&env));
        let at = unpaid
            .first_index_of(&winner)
            .ok_or(Error::NothingToClaim)?;
        unpaid.remove(at);
        env.storage().persistent().set(&key, &unpaid);
        pay(&env, &p, &winner, p.amount);
        Claimed {
            id,
            winner,
            amount: p.amount,
        }
        .publish(&env);
        Ok(p.amount)
    }

    /// Returns prizes nobody claimed to the creator, 30 days after the draw.
    pub fn reclaim(env: Env, id: u64) -> Result<i128, Error> {
        let draw = load(&env, id)?;
        draw.creator.require_auth();
        let p = draw.prize().ok_or(Error::NothingToClaim)?;
        if draw.status != Status::Drawn {
            return Err(Error::NothingToClaim);
        }
        if env.ledger().timestamp() < draw.drawn_at + CLAIM_WINDOW {
            return Err(Error::ClaimWindowOpen);
        }
        let key = Key::Unpaid(id);
        let unpaid: Vec<Address> = env
            .storage()
            .persistent()
            .get(&key)
            .unwrap_or(Vec::new(&env));
        if unpaid.is_empty() {
            return Err(Error::NothingToClaim);
        }
        let amount = p.amount * unpaid.len() as i128;
        env.storage().persistent().remove(&key);
        pay(&env, &p, &draw.creator, amount);
        Reclaimed { id, amount }.publish(&env);
        Ok(amount)
    }

    /// Winners still owed their prize.
    pub fn unpaid(env: Env, id: u64) -> Vec<Address> {
        env.storage()
            .persistent()
            .get(&Key::Unpaid(id))
            .unwrap_or(Vec::new(&env))
    }

    pub fn get(env: Env, id: u64) -> Result<Draw, Error> {
        load(&env, id)
    }

    /// Number of draws created so far.
    pub fn count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get::<_, u64>(&Key::NextId)
            .unwrap_or(1)
            - 1
    }

    /// Entrants in entry order, `limit` at most from `start`.
    pub fn entrants(env: Env, id: u64, start: u32, limit: u32) -> Result<Vec<Entrant>, Error> {
        let draw = load(&env, id)?;
        let mut out = Vec::new(&env);
        let end = draw.entrants.min(start.saturating_add(limit));
        let mut i = start;
        while i < end {
            let chunk: Vec<Entrant> = env
                .storage()
                .persistent()
                .get(&Key::Chunk(id, i / CHUNK))
                .unwrap();
            let from = i % CHUNK;
            let to = chunk.len().min(from + (end - i));
            if to <= from {
                break;
            }
            for j in from..to {
                out.push_back(chunk.get_unchecked(j));
            }
            i += to - from;
        }
        Ok(out)
    }

    /// Winning positions in draw order (empty until drawn).
    pub fn winners(env: Env, id: u64) -> Vec<u32> {
        env.storage()
            .persistent()
            .get(&Key::Winners(id))
            .unwrap_or(Vec::new(&env))
    }

    /// Position of an account in a wallets draw, if it entered.
    pub fn position(env: Env, id: u64, entrant: Address) -> Option<u32> {
        env.storage().persistent().get(&Key::Entered(id, entrant))
    }
}

fn load(env: &Env, id: u64) -> Result<Draw, Error> {
    env.storage()
        .persistent()
        .get(&Key::Draw(id))
        .ok_or(Error::NotFound)
}

fn open_draw(env: &Env, id: u64) -> Result<Draw, Error> {
    let draw = load(env, id)?;
    if draw.status != Status::Open {
        return Err(Error::NotOpen);
    }
    if env.ledger().timestamp() >= draw.closes_at {
        return Err(Error::EntriesClosed);
    }
    Ok(draw)
}

fn save(env: &Env, draw: &Draw) {
    let key = Key::Draw(draw.id);
    env.storage().persistent().set(&key, draw);
    env.storage().persistent().extend_ttl(&key, THRESHOLD, TTL);
}

fn append(env: &Env, draw: &mut Draw, entrant: Entrant) {
    let key = Key::Chunk(draw.id, draw.entrants / CHUNK);
    let mut chunk: Vec<Entrant> = env
        .storage()
        .persistent()
        .get(&key)
        .unwrap_or(Vec::new(env));
    chunk.push_back(entrant);
    env.storage().persistent().set(&key, &chunk);
    env.storage().persistent().extend_ttl(&key, THRESHOLD, TTL);
    draw.entrants += 1;
}

fn entrant_at(env: &Env, id: u64, i: u32) -> Entrant {
    let chunk: Vec<Entrant> = env
        .storage()
        .persistent()
        .get(&Key::Chunk(id, i / CHUNK))
        .unwrap();
    chunk.get_unchecked(i % CHUNK)
}

fn pay(env: &Env, prize: &Prize, to: &Address, amount: i128) {
    if amount > 0 {
        token::Client::new(env, &prize.token).transfer(
            &env.current_contract_address(),
            to,
            &amount,
        );
    }
}

#[cfg(test)]
mod test;
