#!/usr/bin/env bash
# Builds and deploys the beacon and Lots, then writes their IDs to deployments/<network>.json.
# Usage: scripts/deploy.sh [testnet|mainnet] [identity]
set -euo pipefail
cd "$(dirname "$0")/.."
NETWORK="${1:-testnet}"
SOURCE="${2:-lots-deployer}"
CHAIN=deployments/quicknet.json
OUT="deployments/$NETWORK.json"

if ! stellar keys address "$SOURCE" >/dev/null 2>&1; then
  if [ "$NETWORK" != testnet ]; then
    echo "No identity named $SOURCE. Add one with: stellar keys add $SOURCE --secret-key" >&2
    exit 1
  fi
  stellar keys generate "$SOURCE" --network testnet --fund
fi

stellar contract build
BEACON=$(stellar contract deploy --wasm target/wasm32v1-none/release/beacon.wasm \
  --source "$SOURCE" --network "$NETWORK" -- \
  --public_key "$(jq -r .publicKeyUncompressed "$CHAIN")" \
  --genesis "$(jq -r .genesis "$CHAIN")" --period "$(jq -r .period "$CHAIN")")
echo "Beacon: $BEACON"
LOTS=$(stellar contract deploy --wasm target/wasm32v1-none/release/lots.wasm \
  --source "$SOURCE" --network "$NETWORK" -- --beacon "$BEACON")
echo "Lots: $LOTS"

jq -n --arg network "$NETWORK" --arg beacon "$BEACON" --arg lots "$LOTS" \
  '{network: $network, beacon: $beacon, lots: $lots}' > "$OUT"
echo "Wrote $OUT"
