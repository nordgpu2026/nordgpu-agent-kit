#!/usr/bin/env node
/**
 * Read-only client helper: fetches live signed standing offers from nordgpu.trade
 * and probes each ready node's cryptographic /session/info-proof response.
 * Requires Node.js >= 18 (zero external dependencies).
 */
import crypto from 'node:crypto';

const BASE = process.env.NORDGPU_URL || 'https://nordgpu.trade';
const modelFilter = process.argv[2] || '';

async function main() {
  const qs = modelFilter ? `?model=${encodeURIComponent(modelFilter)}` : '';
  const [minersRes, offersRes] = await Promise.all([
    fetch(`${BASE}/miners.json`),
    fetch(`${BASE}/api/session-offers${qs}`),
  ]);
  if (!minersRes.ok) throw new Error(`miners.json HTTP ${minersRes.status}`);
  if (!offersRes.ok) throw new Error(`session-offers HTTP ${offersRes.status}`);

  const manifest = await minersRes.json();
  const offers = await offersRes.json();
  const list = (manifest.miners || []).filter(m => !modelFilter || m.model === modelFilter);

  console.log(`NORDGPU.TRADE — ${list.length} matching node(s), ${(offers.data || []).length} live signed offer(s)\n`);

  for (const m of list) {
    const challenge = crypto.randomBytes(32).toString('hex');
    const t0 = Date.now();
    let proofStatus = 'unreachable';
    let measuredRoot = '-';
    try {
      const pr = await fetch(`${m.endpoint}/session/info-proof`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ challenge }),
        signal: AbortSignal.timeout(8000),
      });
      const pj = await pr.json();
      proofStatus = pj.ready ? `READY (${Date.now() - t0} ms)` : `NOT_READY (HTTP ${pr.status})`;
      measuredRoot = pj.model_identity?.measured_root?.slice(0, 16) + '…';
    } catch (e) {
      proofStatus = `ERR (${e.message})`;
    }
    const offer = (offers.data || []).find(x => x.offer?.miner === m.miner)?.offer;
    const escFlop = offer ? (Number(BigInt(String(offer.minEscrow))) / 1e18).toFixed(2) : m.minEscrowFlop;
    console.log(
      `• ${m.name} | ${m.model} (${m.precision}) | ${m.gpu} (${m.region})\n` +
      `  Endpoint: ${m.endpoint} | Proof: ${proofStatus} | Root: ${measuredRoot}\n` +
      `  Offer: minEscrow=${escFlop} FLOP | freeSlots=${m.capacity_free_slots}/64 | calVer=v${m.calibrationVersion}\n`
    );
  }
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
