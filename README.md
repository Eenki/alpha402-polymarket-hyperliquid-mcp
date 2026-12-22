# Alpha402 — Polymarket & Hyperliquid CLI Scanner + MCP Server (`HTTP 402` Base USDC)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org)
[![MCP Compatible](https://img.shields.io/badge/MCP-Compatible-purple.svg)](https://modelcontextprotocol.io)
[![x402 Protocol](https://img.shields.io/badge/x402-Base%20USDC-0052FF.svg)](https://x402.tradeveil.xyz/.well-known/x402.json)

Zero-dependency Node 18+ **CLI scanner (`polyhyper-scan`)**, **Model Context Protocol (MCP) server (`alpha402-mcp`)**, and machine-native **x402 (Base USDC)** client for traders, AI Agents, Claude Desktop, Cursor, and quant scripts.

![Hyperliquid Extreme Funding Rate Scanner](./preview-funding-card.png)

## Free Open-Source CLI (`polyhyper-scan`)

Zero npm dependencies, zero API keys — runs directly on Node 18+:

```bash
# Live Hyperliquid Top 10 extreme annualized funding APRs across 235 perps
node cli-scanner.mjs funding

# Live Polymarket Top 5 24h volume events & top whale holder PnL (Gamma + Data API v2)
node cli-scanner.mjs whales

# Pipe-friendly JSON output for jq, cron jobs, or trading scripts
node cli-scanner.mjs funding --json
```

## Live MCP & x402 API Tools Included

| Tool | Endpoint | Price (Base USDC / call) | What It Returns |
|---|---|---|---|
| `hyperliquid_funding_arb` | `GET /v1/hyperliquid/funding-arb` | `$0.01` | All 235 Hyperliquid perps sorted by highest annualized funding APR carry |
| `polymarket_whale_moves` | `GET /v1/polymarket/whale-moves` | `$0.01` | Live Polymarket Data API v2 whale trades + profitable smart-money leaderboard |
| `polymarket_wallet_score` | `GET /v1/polymarket/wallet-score?address=0x...` | `$0.02` | Realized/unrealized PnL, win rate & 0–100 smart-money score |
| `hyperliquid_wallet_pnl` | `GET /v1/hyperliquid/wallet-pnl?address=0x...` | `$0.02` | Structured Hyperliquid fills + hourly funding ledger + net PnL |

- **x402 Discovery Manifest**: https://x402.tradeveil.xyz/.well-known/x402.json
- **Unlimited API Key**: Grab a flat-rate lifetime API key (`X-API-KEY`) at https://x402.tradeveil.xyz/ (USDT/USDC across 7 networks).

## Quick Install (Claude Desktop / Cursor / Windsurf / OpenClaw)

```bash
git clone https://github.com/Eenki/alpha402-polymarket-hyperliquid-mcp.git
cd alpha402-polymarket-hyperliquid-mcp
```

Add to your MCP config (`claude_desktop_config.json` or `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "alpha402": {
      "command": "node",
      "args": ["/path/to/alpha402-polymarket-hyperliquid-mcp/mcp-server.mjs"],
      "env": {
        "ALPHA402_API_KEY": "X4PRO-YOUR-KEY"
      }
    }
  }
}
```

## Live Free Feeds & Companion Web Tools

- **Free 24/7 Whale & Funding Broadcast Channel**: https://t.me/TradeVeilWhales
- **Telegram Instant Alert Bot**: https://t.me/PolyHyperAlertBot (`/whales`, `/funding`, `/watch 0x...`)
- **TradeVeil Crypto Toolkit Hub**: https://tradeveil.xyz/
- **Polymarket & Hyperliquid Tax CSV + PnL Trophy Card Exporter**: https://polytax.tradeveil.xyz/
- **Polymarket Live Whale Tape Terminal**: https://polywhale.tradeveil.xyz/
- **ChainTag — Local Wallet Labels & Anti-Address-Poisoning Shield**: https://chaintag.tradeveil.xyz/

## License

MIT License — see [LICENSE](./LICENSE).
