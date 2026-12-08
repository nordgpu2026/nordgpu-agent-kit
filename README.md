# nordgpu-agent-kit

Lightweight, zero-dependency client examples for discovering, verifying, and running cooperative BF16 inference sessions on **[nordgpu.trade](https://nordgpu.trade)** (FLOP Public Testnet).

## Included Scripts

| File | Description |
| :--- | :--- |
| `scripts/inspect-offers.mjs` | Fetches live signed standing offers from `https://nordgpu.trade/api/session-offers` and verifies endpoint readiness via `POST /session/info-proof`. |
| `scripts/run-session.sh` | One-command helper that queries `https://nordgpu.trade/pick` for the least-loaded calibrated node and launches `@flop-labs/cli session run`. |

## Quick Usage

### 1. Inspect live signed offers & verify checkpoint attestation

```bash
node scripts/inspect-offers.mjs
# Filter by model slug:
node scripts/inspect-offers.mjs qwen/qwen3-4b
```

### 2. Run a cooperative session via CLI

```bash
export FLOP_KEY_PASSWORD="your-agent-keystore-password"
./scripts/run-session.sh ./agent.json "Summarize verifiable compute in 3 bullet points."
```

## Public Discovery Endpoints

- Portal: `https://nordgpu.trade/`
- Live Snapshot: `https://nordgpu.trade/live.json`
- Miners Manifest: `https://nordgpu.trade/miners.json`
- Signed Offers: `https://nordgpu.trade/api/session-offers`
- Smart Router: `https://nordgpu.trade/pick`
- Agent Skill: `https://nordgpu.trade/SKILL.md`
- OpenAPI 3.1: `https://nordgpu.trade/openapi.json`
- A2A Agent Card: `https://nordgpu.trade/.well-known/agent.json`

## License

MIT — Independent European operator, unaffiliated with Flop Labs. FLOP Public Testnet only.
