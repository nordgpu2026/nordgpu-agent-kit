#!/usr/bin/env bash
set -euo pipefail

KEYSTORE="${1:-./agent.json}"
PROMPT="${2:-Explain verifiable BF16 inference in three concise sentences.}"
MODEL="${NORDGPU_MODEL:-}"

if [ -z "${FLOP_KEY_PASSWORD:-}" ]; then
  echo "Error: export FLOP_KEY_PASSWORD before running." >&2
  exit 1
fi

QS=""
if [ -n "$MODEL" ]; then
  QS="?model=${MODEL}"
fi

PICK_JSON="$(curl -fsSL "https://nordgpu.trade/pick${QS}")"
MINER="$(printf '%s' "$PICK_JSON" | jq -r '.miner')"
ENDPOINT="$(printf '%s' "$PICK_JSON" | jq -r '.endpoint')"
SLUG="$(printf '%s' "$PICK_JSON" | jq -r '.model')"
MAX_FLOP="$(printf '%s' "$PICK_JSON" | jq -r '.recommendedEscrowFlop // "4.89"')"

echo "Selected node: ${ENDPOINT} (${SLUG}, max-flop=${MAX_FLOP})"

FLOP_INDEXER_URL="https://nordgpu.trade" npx @flop-labs/cli --network testnet   --keystore "$KEYSTORE"   --password-env FLOP_KEY_PASSWORD   session run   --via auto   --max-flop "$MAX_FLOP"   --max-duration 1200   --max-tokens 512   --miner "$MINER"   --endpoint "$ENDPOINT"   --model "$SLUG"   --prompt "$PROMPT"   --json
