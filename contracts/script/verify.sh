#!/usr/bin/env bash
# Verifies the Showup contracts on the Elysium explorer (Blockscout).
#
#   OWNER=0x… ./script/verify.sh <vault> <showup>
# The other constructor values default to what the deploy script used.
set -euo pipefail
cd "$(dirname "$0")/.."
VAULT=${1:?Usage: OWNER=0x… ./script/verify.sh <vault> <showup>}
SHOWUP=${2:?}
OWNER=${OWNER:?Set OWNER to the owner (the deployer by default)}
TREASURY=${TREASURY:-$OWNER}
V=(--chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --watch)
forge verify-contract "$VAULT" src/ShowupFeeVault.sol:ShowupFeeVault "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address)' "$OWNER" "$TREASURY")"
forge verify-contract "$SHOWUP" src/Showup.sol:Showup "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address,uint16)' "$OWNER" "$VAULT" "${FEE_BPS:-100}")"
