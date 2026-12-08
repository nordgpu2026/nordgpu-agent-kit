#!/usr/bin/env node
/**
 * NORDGPU FLOP Discovery MCP Server (Zero-Dependency Model Context Protocol over stdio)
 *
 * Lets Claude Code, Cursor, Windsurf, and MCP-compatible AI agents natively discover,
 * pick, and cryptographically verify BF16 FLOP Testnet inference nodes.
 *
 * Protocol: MCP 2024-11-05 (JSON-RPC 2.0 newline-delimited over stdin/stdout)
 * Requires: Node.js >= 18 (zero external packages)
 */
import crypto from 'node:crypto';
import readline from 'node:readline';

const BASE_URL = (process.env.NORDGPU_URL || 'https://nordgpu.trade').replace(/\/+$/, '');
const SERVER_INFO = { name: 'nordgpu-flop-discovery', version: '1.0.0' };

const TOOLS = [
  {
    name: 'flop_list_miners',
    description: 'List live calibrated BF16 GPU nodes on FLOP Testnet with free slot counts, standing minEscrow, calibration version, and endpoints.',
    inputSchema: {
      type: 'object',
      properties: {
        model: { type: 'string', description: 'Optional model slug filter, e.g. qwen/qwen3-4b' },
      },
    },
  },
  {
    name: 'flop_pick_best_miner',
    description: 'Select the least-loaded ready BF16 miner and return its endpoint, SS58 address, live standing offer, and ready-to-run CLI command.',
    inputSchema: {
      type: 'object',
      properties: {
        model: { type: 'string', description: 'Optional model slug, e.g. qwen/qwen3-4b' },
      },
    },
  },
  {
    name: 'flop_verify_miner_proof',
    description: 'Run a live cryptographic /session/info-proof challenge against a FLOP miner HTTPS endpoint and verify readiness, BF16 precision, and measured checkpoint root.',
    inputSchema: {
      type: 'object',
      required: ['endpoint'],
      properties: {
        endpoint: { type: 'string', description: 'Miner HTTPS endpoint, e.g. https://m03.nordgpu.trade' },
      },
    },
  },
];

async function handleToolCall(name, args = {}) {
  if (name === 'flop_list_miners') {
    const r = await fetch(`${BASE_URL}/miners.json`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Manifest HTTP ${r.status}`);
    const data = await r.json();
    const model = args.model ? String(args.model).trim().toLowerCase() : '';
    const miners = (data.miners || []).filter(m => !model || String(m.model || '').toLowerCase() === model);
    return {
      indexerUrl: BASE_URL,
      updatedAt: data.updatedAt,
      count: miners.length,
      miners: miners.map(m => ({
        name: m.name,
        miner: m.miner,
        endpoint: m.endpoint,
        model: m.model,
        precision: m.precision,
        ready: m.ready,
        calibrationVersion: m.calibrationVersion,
        freeSlots: m.capacity_free_slots,
        minEscrowFlop: m.minEscrowFlop,
        recommendedEscrowFlop: m.recommendedEscrowFlop,
        gpu: m.gpu,
        region: m.region,
      })),
    };
  }

  if (name === 'flop_pick_best_miner') {
    const qs = args.model ? `?model=${encodeURIComponent(String(args.model))}` : '';
    const [pickRes, cmdRes] = await Promise.all([
      fetch(`${BASE_URL}/pick${qs}`, { signal: AbortSignal.timeout(8000) }),
      fetch(`${BASE_URL}/pick${qs}${qs ? '&' : '?'}format=cmd`, { signal: AbortSignal.timeout(8000) }),
    ]);
    if (!pickRes.ok) throw new Error(`Smart picker HTTP ${pickRes.status}`);
    const pick = await pickRes.json();
    const cliCommand = cmdRes.ok ? (await cmdRes.text()).trim() : null;
    return { indexerUrl: BASE_URL, picked: pick, cliCommand };
  }

  if (name === 'flop_verify_miner_proof') {
    const ep = String(args.endpoint || '').replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(ep)) {
      throw new Error('Endpoint must be a valid https:// host URL');
    }
    const challenge = crypto.randomBytes(32).toString('hex');
    const t0 = Date.now();
    const r = await fetch(`${ep}/session/info-proof`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ challenge }),
      signal: AbortSignal.timeout(10000),
    });
    const rttMs = Date.now() - t0;
    const j = await r.json();
    const id = j.model_identity || {};
    const rootMatchesHash = Boolean(id.measured_root && id.model_hash && id.measured_root.toLowerCase() === id.model_hash.toLowerCase());
    return {
      endpoint: ep,
      httpStatus: r.status,
      rttMs,
      challenge,
      ready: Boolean(j.ready),
      bf16Precision: id.precision === 2,
      rootMatchesModelHash: rootMatchesHash,
      modelSlug: id.requested_slug || null,
      registryModel: id.registry_model || null,
      measuredRoot: id.measured_root || null,
      enclaveKey: j.enclave_key || null,
      signaturePresent: typeof j.signature === 'string' && j.signature.length >= 128,
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}

process.stdout.on('error', () => process.exit(0));

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try { req = JSON.parse(trimmed); } catch { return; }
  const { id, method, params } = req;

  if (method === 'notifications/initialized') return;
  try {
    if (method === 'initialize') {
      return send({
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
    }
    if (method === 'tools/list') {
      return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    }
    if (method === 'tools/call') {
      const out = await handleToolCall(params?.name, params?.arguments || {});
      return send({
        jsonrpc: '2.0', id,
        result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
      });
    }
    if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0', id,
        result: { isError: true, content: [{ type: 'text', text: `Error: ${err.message}` }] },
      });
    }
  }
});
