#!/usr/bin/env node
// Alpha402 Zero-Dependency MCP Server (stdio JSON-RPC 2.0)
// Lets Claude Desktop, Cursor, and OpenClaw Agents call Polymarket & Hyperliquid alpha endpoints.
// Set ALPHA402_API_KEY=X4PRO-... (or pay per call via ALPHA402_PAYMENT_TX=0x...)

import readline from 'node:readline';

const BASE = process.env.ALPHA402_BASE_URL || 'https://x402.tradeveil.xyz';
const API_KEY = process.env.ALPHA402_API_KEY || '';

const TOOLS = [
  {
    name: 'hyperliquid_funding_arb',
    description: 'Fetch live Hyperliquid hourly & annualized funding-rate arbitrage opportunities across 235 perp markets.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'polymarket_whale_moves',
    description: 'Fetch live Polymarket Data API v2 whale trades and top profitable smart-money leaderboard.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'polymarket_wallet_score',
    description: 'Analyze any Polymarket Polygon proxy wallet for realized/unrealized PnL and smart-money score.',
    inputSchema: {
      type: 'object',
      properties: { address: { type: 'string', description: '0x... Polygon proxy wallet address' } },
      required: ['address']
    }
  },
  {
    name: 'hyperliquid_wallet_pnl',
    description: 'Analyze any Hyperliquid 0x wallet for fills, funding payments, and closed PnL.',
    inputSchema: {
      type: 'object',
      properties: { address: { type: 'string', description: '0x... Hyperliquid wallet address' } },
      required: ['address']
    }
  }
];

async function callEndpoint(path) {
  const headers = {};
  if (API_KEY) headers['X-API-KEY'] = API_KEY;
  const r = await fetch(`${BASE}${path}`, { headers });
  const text = await r.text();
  return { status: r.status, body: text };
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let req;
  try { req = JSON.parse(line); } catch { return; }
  const { id, method, params } = req;

  if (method === 'initialize') {
    return send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'alpha402-mcp', version: '1.0.0' }
      }
    });
  }
  if (method === 'tools/list') {
    return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
  }
  if (method === 'tools/call') {
    const name = params?.name;
    const args = params?.arguments || {};
    let endpoint = '/v1/hyperliquid/funding-arb';
    if (name === 'polymarket_whale_moves') endpoint = '/v1/polymarket/whale-moves';
    else if (name === 'polymarket_wallet_score') endpoint = `/v1/polymarket/wallet-score?address=${encodeURIComponent(args.address || '')}`;
    else if (name === 'hyperliquid_wallet_pnl') endpoint = `/v1/hyperliquid/wallet-pnl?address=${encodeURIComponent(args.address || '')}`;

    const res = await callEndpoint(endpoint);
    return send({
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: res.body }], isError: res.status >= 400 }
    });
  }
});

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}
