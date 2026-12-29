use soroban_sdk::{contracterror, contracttype, Address, BytesN, String};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotFound = 1,
    NotOpen = 2,
    EntriesClosed = 3,
    EntriesStillOpen = 4,
    BadTitle = 5,
    BadWinners = 6,
    BadCloseTime = 7,
    RoundTooSoon = 8,
    BadPrize = 9,
    PrizeNeedsWallets = 10,
    WrongEntryKind = 11,
    AlreadyEntered = 12,
    TooManyEntrants = 13,
    BadName = 14,
    RoundNotPublished = 15,
    RoundTooLate = 16,
    NothingToClaim = 17,
    ClaimWindowOpen = 18,
}

/// Who fills the list: the creator with names, or people joining with their own account.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum EntryKind {
    Names,
    Wallets,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Entrant {
    Name(String),
    Account(Address),
}

/// Paid to each winner, escrowed when the draw is created.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Prize {
    pub token: Address,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    Open,
    Drawn,
    Cancelled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Draw {
    pub id: u64,
    pub creator: Address,
    pub title: String,
    pub kind: EntryKind,
    pub winners: u32,
    /// Entries are accepted until this time.
    pub closes_at: u64,
    /// The drand round that decides the draw, published after `closes_at`.
    pub round: u64,
    /// Token paid to each winner, if the draw has a prize.
    pub prize_token: Option<Address>,
    /// Paid to each winner; 0 without a prize.
    pub prize_amount: i128,
    pub entrants: u32,
    pub status: Status,
    pub randomness: Option<BytesN<32>>,
    /// Ledger time of the draw, 0 until drawn.
    pub drawn_at: u64,
}

#[contracttype]
pub enum Key {
    Beacon,
    NextId,
    Draw(u64),
    Chunk(u64, u32),
    Entered(u64, Address),
    Winners(u64),
    Unpaid(u64),
}

impl Draw {
    pub fn prize(&self) -> Option<Prize> {
        self.prize_token.clone().map(|token| Prize {
            token,
            amount: self.prize_amount,
        })
    }
}
