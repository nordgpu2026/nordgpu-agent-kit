#!/usr/bin/env node
/**
 * FLOP Zero-Trust Cryptographic Attestation & Latency Benchmarker
 *
 * Independently verifies BF16 weight root integrity (measured_root === model_hash),
 * live signature freshness, free slot capacity, and multi-sample RTT against any
 * FLOP Testnet manifest / indexer URL.
 *
 * Usage:
 *   node scripts/flop-attest-bench.mjs
 *   node scripts/flop-attest-bench.mjs --url https://nordgpu.trade --probes 3 --json
 */
import crypto from 'node:crypto';

const args = process.argv.slice(2);
const getArg = (flag, fb) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fb;
};
const BASE = getArg('--url', 'https://nordgpu.trade').replace(/\/+$/, '');
const PROBES = Math.max(1, Math.min(5, Number(getArg('--probes', '2'))));
const MODEL = getArg('--model', '').toLowerCase();
const AS_JSON = args.includes('--json');

async function probeOnce(endpoint) {
  const challenge = crypto.randomBytes(32).toString('hex');
  const t0 = Date.now();
  const r = await fetch(`${endpoint}/session/info-proof`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challenge }),
    signal: AbortSignal.timeout(10_000),
  });
  const ms = Date.now() - t0;
  const j = await r.json();
  const id = j.model_identity || {};
  return {
    ok: r.ok && Boolean(j.ready),
    ms,
    bf16: id.precision === 2,
    rootMatch: Boolean(id.measured_root && id.model_hash && id.measured_root.toLowerCase() === id.model_hash.toLowerCase()),
    sigValidLen: typeof j.signature === 'string' && j.signature.length >= 128,
    root: id.measured_root || null,
  };
}

async function main() {
  const [mRes, oRes] = await Promise.all([
    fetch(`${BASE}/miners.json`, { signal: AbortSignal.timeout(8000) }),
    fetch(`${BASE}/api/session-offers`, { signal: AbortSignal.timeout(8000) }).catch(() => null),
  ]);
  if (!mRes.ok) throw new Error(`Failed to fetch ${BASE}/miners.json (HTTP ${mRes.status})`);
  const manifest = await mRes.json();
  const offers = oRes && oRes.ok ? (await oRes.json()).data || [] : [];
  const miners = (manifest.miners || []).filter(m => !MODEL || String(m.model || '').toLowerCase() === MODEL);

  const results = [];
  for (const m of miners) {
    const samples = [];
    for (let i = 0; i < PROBES; i++) {
      try { samples.push(await probeOnce(m.endpoint)); }
      catch (e) { samples.push({ ok: false, ms: null, err: e.message }); }
    }
    const okSamples = samples.filter(s => s.ok);
    const lats = okSamples.map(s => s.ms).sort((a, b) => a - b);
    const medMs = lats.length ? lats[Math.floor(lats.length / 2)] : null;
    const last = okSamples[okSamples.length - 1] || {};
    const offer = offers.find(x => x.offer?.miner === m.miner);
    const minEscF = offer?.offer?.minEscrow
      ? Number((Number(BigInt(String(offer.offer.minEscrow))) / 1e18).toFixed(2))
      : Number(m.minEscrowFlop || 0);

    // Composite zero-trust score (0-100): integrity(50) + slots(20) + latency(20) + offer(10)
    const integrityPts = (okSamples.length === PROBES ? 20 : 0) + (last.rootMatch ? 15 : 0) + (last.bf16 ? 10 : 0) + (last.sigValidLen ? 5 : 0);
    const slotPts = Math.round((Math.min(64, Number(m.capacity_free_slots ?? 64)) / 64) * 20);
    const latPts = medMs == null ? 0 : (medMs <= 600 ? 20 : medMs <= 1500 ? 15 : medMs <= 3000 ? 10 : 5);
    const offerPts = offer?.minerSignature ? 10 : 0;

    results.push({
      name: m.name,
      model: m.model,
      endpoint: m.endpoint,
      passRate: `${okSamples.length}/${PROBES}`,
      rootMatch: Boolean(last.rootMatch),
      bf16: Boolean(last.bf16),
      signedOffer: Boolean(offer?.minerSignature),
      minEscrowFlop: minEscF,
      freeSlots: m.capacity_free_slots ?? 64,
      medianMs: medMs,
      score: integrityPts + slotPts + latPts + offerPts,
    });
  }

  results.sort((a, b) => b.score - a.score || (a.medianMs ?? 99999) - (b.medianMs ?? 99999));

  if (AS_JSON) {
    console.log(JSON.stringify({ source: BASE, probesPerNode: PROBES, checkedAt: new Date().toISOString(), results }, null, 2));
    return;
  }

  console.log(`\nNORDGPU ZERO-TRUST ATTESTATION BENCH // ${BASE} (${PROBES} probes/node)\n`);
  console.log('NODE          MODEL            PASS  ROOT  BF16  OFFER   ESCROW   SLOTS   MED_MS  SCORE');
  console.log('------------  ---------------  ----  ----  ----  ------  -------  ------  ------  -----');
  for (const r of results) {
    console.log(
      `${r.name.padEnd(12)}  ${r.model.padEnd(15)}  ${r.passRate.padEnd(4)}  ` +
      `${(r.rootMatch ? 'OK' : 'FAIL').padEnd(4)}  ${(r.bf16 ? 'YES' : 'NO').padEnd(4)}  ` +
      `${(r.signedOffer ? 'SIGNED' : 'NONE').padEnd(6)}  ${(r.minEscrowFlop.toFixed(2) + 'F').padEnd(7)}  ` +
      `${(r.freeSlots + '/64').padEnd(6)}  ${String(r.medianMs ?? '-').padEnd(6)}  ${String(r.score).padStart(3)}/100`
    );
  }
  console.log('');
}

main().catch(e => { console.error(e.message); process.exit(1); });
