# nordgpu-agent-kit

Open-source, **zero-dependency** client tooling for discovering, cryptographically verifying, and calling BF16 GPU nodes on the **FLOP Public Testnet** — built by **[NORDGPU.TRADE](https://nordgpu.trade)**.

Works with `https://nordgpu.trade` out of the box and supports any standard FLOP Testnet manifest/indexer URL.

---

## What's Inside

| Tool | What It Solves |
| :--- | :--- |
| **`scripts/mcp-discovery-server.mjs`** | **Zero-dependency MCP (Model Context Protocol) Server** over stdio — lets Claude Code, Cursor, Windsurf, and MCP agents natively list FLOP GPUs, smart-pick least-loaded nodes, and run live cryptographic `/session/info-proof` checks. |
| **`scripts/flop-attest-bench.mjs`** | **Zero-Trust Attestation & Latency Benchmarker** — sends fresh 32-byte random challenges to verify `measured_root === model_hash`, BF16 precision, signed standing offers, slot availability, and multi-sample RTT, outputting an integrity-weighted score (`0–100`). |
| **`scripts/inspect-offers.mjs`** | Quick one-shot live standing offer & `/session/info-proof` inspector. |
| **`scripts/run-session.sh`** | One-command helper combining `https://nordgpu.trade/pick` with `@flop-labs/cli session run`. |

---

## 1. Plug Into Any MCP Agent (Claude Code / Cursor / Windsurf)

Zero `npm install` needed — requires only Node.js >= 18:

```json
{
  "mcpServers": {
    "flop-nordgpu": {
      "command": "node",
      "args": ["/path/to/nordgpu-agent-kit/scripts/mcp-discovery-server.mjs"],
      "env": {
        "NORDGPU_URL": "https://nordgpu.trade"
      }
    }
  }
}
```

**Exposed MCP Tools:**
- `flop_list_miners(model?)` — live calibrated nodes, free slots, minEscrow, calibration version
- `flop_pick_best_miner(model?)` — least-loaded ready node + ready-to-run `@flop-labs/cli` command
- `flop_verify_miner_proof(endpoint)` — live cryptographic challenge-response check (`ready`, `bf16Precision`, `rootMatchesModelHash`, `enclaveKey`, `rttMs`)

---

## 2. Run the Zero-Trust Cryptographic Attestation Benchmarker

```bash
node scripts/flop-attest-bench.mjs --url https://nordgpu.trade --probes 2
# Machine-readable JSON output for CI or autonomous routers:
node scripts/flop-attest-bench.mjs --url https://nordgpu.trade --json
```

Example output:

```text
NORDGPU ZERO-TRUST ATTESTATION BENCH // https://nordgpu.trade (2 probes/node)

NODE          MODEL            PASS  ROOT  BF16  OFFER   ESCROW   SLOTS   MED_MS  SCORE
------------  ---------------  ----  ----  ----  ------  -------  ------  ------  -----
nordgpu-m03   qwen/qwen3-4b    2/2   OK    YES   SIGNED  4.39F    63/64   1848     90/100
```

---

## 3. One-Command Cooperative Session

```bash
export FLOP_KEY_PASSWORD="your-agent-keystore-password"
./scripts/run-session.sh ./agent.json "Summarize verifiable compute in 3 bullet points."
```

---

## Open Machine-Readable Discovery (`nordgpu.trade`)

`https://nordgpu.trade` exposes open-CORS discovery endpoints with zero bot challenges:
- [`/live.json`](https://nordgpu.trade/live.json) · [`/miners.json`](https://nordgpu.trade/miners.json) · [`/api/session-offers`](https://nordgpu.trade/api/session-offers) · [`/pick`](https://nordgpu.trade/pick) · [`/SKILL.md`](https://nordgpu.trade/SKILL.md) · [`/openapi.json`](https://nordgpu.trade/openapi.json) · [`/.well-known/agent.json`](https://nordgpu.trade/.well-known/agent.json)

## License

MIT — Independent European operator, unaffiliated with Flop Labs. FLOP Public Testnet only.
