#!/usr/bin/env node
// polyhyper-scan — Zero-dependency Node 18+ CLI Scanner
// Live Hyperliquid extreme funding-rate arbitrage & Polymarket whale holder radar.
// MIT License · Part of Alpha402 Open-Core Kit (https://x402.tradeveil.xyz/)

const HYPERLIQUID_INFO_URL = 'https://api.hyperliquid.xyz/info';
const POLYMARKET_GAMMA_URL =
  'https://gamma-api.polymarket.com/events?limit=5&active=true&closed=false&order=volume24hr&ascending=false';
const POLYMARKET_HOLDERS_URL = 'https://data-api.polymarket.com/v2/holders';
const RELAY_RADAR_URL = 'https://polyedge.tradeveil.xyz/api/live-radar';
const RELAY_WHALE_URL = 'https://polywhale.tradeveil.xyz/api/whale-feed';
const RELAY_FUNDING_URL = 'https://x402.tradeveil.xyz/api/x402/funding-preview';

const LINKS = {
  tgBot: 'https://t.me/PolyHyperAlertBot',
  x402Api: 'https://x402.tradeveil.xyz/',
  polyWhale: 'https://polywhale.tradeveil.xyz/',
  polyTax: 'https://polytax.tradeveil.xyz/'
};

const rawArgs = process.argv.slice(2);
const flags = new Set(rawArgs.filter((a) => a.startsWith('-')));
const positional = rawArgs.filter((a) => !a.startsWith('-'));

const useJson = flags.has('--json');
const useColor =
  !useJson &&
  !flags.has('--no-color') &&
  !process.env.NO_COLOR &&
  (flags.has('--color') || Boolean(process.stdout.isTTY));

const C = {
  reset: useColor ? '\x1b[0m' : '',
  bold: useColor ? '\x1b[1m' : '',
  dim: useColor ? '\x1b[2m' : '',
  cyan: useColor ? '\x1b[36m' : '',
  green: useColor ? '\x1b[32m' : '',
  red: useColor ? '\x1b[31m' : '',
  yellow: useColor ? '\x1b[33m' : '',
  magenta: useColor ? '\x1b[35m' : '',
  white: useColor ? '\x1b[97m' : '',
  gray: useColor ? '\x1b[90m' : ''
};

function paint(color, text) {
  return `${color}${text}${C.reset}`;
}

function stripAnsi(str) {
  return String(str).replace(/\x1b\[[0-9;]*m/g, '');
}

function padCell(str, width, align = 'left') {
  const s = String(str);
  const visLen = stripAnsi(s).length;
  if (visLen >= width) return s;
  const pad = ' '.repeat(width - visLen);
  return align === 'right' ? pad + s : s + pad;
}

function truncate(str, max) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return s.slice(0, Math.max(1, max - 1)) + '…';
}

function shortWallet(w) {
  if (!w || w.length < 10) return w || '—';
  return `${w.slice(0, 6)}..${w.slice(-4)}`;
}

function fmtUsd(n) {
  const v = Number(n || 0);
  const abs = Math.abs(v);
  if (abs >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  return `$${v.toFixed(0)}`;
}

function fmtSignedUsd(n) {
  const v = Number(n || 0);
  if (Math.abs(v) < 0.5) return '$0';
  const sign = v > 0 ? '+' : '-';
  return `${sign}${fmtUsd(Math.abs(v))}`;
}

function fmtPrice(p) {
  const v = Number(p || 0);
  if (v >= 1000) return `$${v.toLocaleString('en-US', { maximumFractionDigits: 1 })}`;
  if (v >= 1) return `$${v.toFixed(3)}`;
  if (v >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(6)}`;
}

function renderTable(columns, rows) {
  const widths = columns.map((col, idx) => {
    const headerW = stripAnsi(col.label).length;
    const maxRowW = rows.reduce((m, r) => Math.max(m, stripAnsi(r[idx] ?? '').length), 0);
    return Math.max(headerW, maxRowW, col.minWidth || 0);
  });

  const top = `┌${widths.map((w) => '─'.repeat(w + 2)).join('┬')}┐`;
  const mid = `├${widths.map((w) => '─'.repeat(w + 2)).join('┼')}┤`;
  const bot = `└${widths.map((w) => '─'.repeat(w + 2)).join('┴')}┘`;

  const headerLine =
    '│' +
    columns
      .map((col, i) => ` ${paint(C.bold + C.cyan, padCell(col.label, widths[i], col.align))} `)
      .join('│') +
    '│';

  const bodyLines = rows.map(
    (r) =>
      '│' +
      columns
        .map((col, i) => ` ${padCell(r[i] ?? '', widths[i], col.align)} `)
        .join('│') +
      '│'
  );

  return [
    paint(C.gray, top),
    headerLine,
    paint(C.gray, mid),
    ...bodyLines,
    paint(C.gray, bot)
  ].join('\n');
}

function renderBanner(title, lines) {
  const plainLines = [title, ...lines];
  const innerWidth = Math.max(...plainLines.map((l) => stripAnsi(l).length), 62);
  const top = `╭${'─'.repeat(innerWidth + 2)}╮`;
  const sep = `├${'─'.repeat(innerWidth + 2)}┤`;
  const bot = `╰${'─'.repeat(innerWidth + 2)}╯`;

  const out = [
    paint(C.gray, top),
    `${paint(C.gray, '│')} ${padCell(paint(C.bold + C.yellow, title), innerWidth)} ${paint(C.gray, '│')}`,
    paint(C.gray, sep)
  ];
  for (const line of lines) {
    out.push(`${paint(C.gray, '│')} ${padCell(line, innerWidth)} ${paint(C.gray, '│')}`);
  }
  out.push(paint(C.gray, bot));
  return out.join('\n');
}

async function fetchJson(url, opts = {}, timeoutMs = 8000, retries = 1) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...opts,
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          'User-Agent': 'polyhyper-scan/1.0 (+https://x402.tradeveil.xyz/)',
          ...(opts.headers || {})
        }
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastErr;
}

// =========================================================================
// Command 1: Hyperliquid Extreme Funding APR Scanner
// =========================================================================
async function fetchHyperliquidFunding() {
  try {
    const data = await fetchJson(
      HYPERLIQUID_INFO_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'metaAndAssetCtxs' })
      },
      9000,
      1
    );

    const [meta, ctxs] = Array.isArray(data) ? data : [];
    if (!meta?.universe || !Array.isArray(ctxs)) {
      throw new Error('Unexpected Hyperliquid response payload.');
    }

    const markets = [];
    for (let i = 0; i < meta.universe.length; i++) {
      const coin = meta.universe[i]?.name;
      const c = ctxs[i];
      if (!coin || !c) continue;
      const markPx = Number(c.markPx || 0);
      const funding = Number(c.funding || 0);
      const openInterestUsd = Number(c.openInterest || 0) * markPx;
      const volume24h = Number(c.dayNtlVlm || 0);
      const apr = funding * 24 * 365 * 100;
      if (!Number.isFinite(apr) || markPx <= 0) continue;
      markets.push({
        coin,
        markPx,
        funding1hPct: funding * 100,
        apr,
        carrySide: apr > 0 ? 'SHORT earns' : apr < 0 ? 'LONG earns' : 'Neutral',
        openInterestUsd,
        volume24h
      });
    }

    markets.sort((a, b) => Math.abs(b.apr) - Math.abs(a.apr));
    return {
      source: 'hyperliquid-direct',
      totalMarkets: markets.length,
      updatedAt: new Date().toISOString(),
      top: markets.slice(0, 10)
    };
  } catch {
    const fallback = await fetchJson(RELAY_FUNDING_URL, {}, 8000, 1);
    const top = (fallback?.top || []).map((m) => {
      const apr = Number(m.apr || 0);
      return {
        coin: m.coin,
        markPx: Number(m.markPx || 0),
        funding1hPct: Number(m.funding || 0) * 100,
        apr,
        carrySide: apr > 0 ? 'SHORT earns' : apr < 0 ? 'LONG earns' : 'Neutral',
        openInterestUsd: Number(m.openInterestUsd || 0),
        volume24h: Number(m.volume24h || 0)
      };
    });
    if (!top.length) throw new Error('Unable to fetch Hyperliquid funding rates.');
    return {
      source: 'public-relay-fallback',
      totalMarkets: 235,
      updatedAt: fallback?.updatedAt || new Date().toISOString(),
      top
    };
  }
}

async function runFunding() {
  const result = await fetchHyperliquidFunding();

  if (useJson) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log('');
  console.log(
    `${paint(C.bold + C.white, '⚡ HYPERLIQUID EXTREME FUNDING SCANNER')}  ${paint(
      C.dim,
      `Top ${result.top.length} of ${result.totalMarkets} live perps · ${result.updatedAt.replace('T', ' ').slice(0, 19)} UTC`
    )}`
  );
  console.log('');

  const columns = [
    { label: '#', align: 'right' },
    { label: 'ASSET', align: 'left' },
    { label: 'MARK PX', align: 'right' },
    { label: '1H RATE', align: 'right' },
    { label: 'ANNUAL APR', align: 'right' },
    { label: 'CARRY BIAS', align: 'left' },
    { label: 'OPEN INT', align: 'right' },
    { label: '24H VOL', align: 'right' }
  ];

  const rows = result.top.map((m, idx) => {
    const isPos = m.apr >= 0;
    const aprColor = Math.abs(m.apr) >= 100 ? (isPos ? C.bold + C.green : C.bold + C.red) : isPos ? C.green : C.red;
    const sign = isPos ? '+' : '';
    return [
      paint(C.dim, String(idx + 1)),
      paint(C.bold + C.white, m.coin),
      fmtPrice(m.markPx),
      paint(isPos ? C.green : C.red, `${sign}${m.funding1hPct.toFixed(4)}%`),
      paint(aprColor, `${sign}${m.apr.toFixed(1)}%`),
      paint(isPos ? C.cyan : C.magenta, m.carrySide),
      fmtUsd(m.openInterestUsd),
      fmtUsd(m.volume24h)
    ];
  });

  console.log(renderTable(columns, rows));
  console.log('');
  console.log(
    renderBanner('PRO UPGRADE · ZERO-DELAY ALERTS & FULL 235-ASSET FEED', [
      `${paint(C.bold + C.cyan, 'Telegram Instant Alerts')}  ±100% APR spikes + custom wallet watches → ${paint(C.white, '@PolyHyperAlertBot')}`,
      `${' '.repeat(25)}${paint(C.cyan, LINKS.tgBot)}`,
      `${paint(C.bold + C.green, 'Alpha402 x402 API      ')}  Full ${result.totalMarkets}-asset JSON ($0.01 Base USDC/call or unlimited key)`,
      `${' '.repeat(25)}${paint(C.cyan, LINKS.x402Api)}`
    ])
  );
  console.log('');
}

// =========================================================================
// Command 2: Polymarket Top 5 Volume Events & Top Whale Holders
// =========================================================================
function parseYesCents(market) {
  try {
    const prices = JSON.parse(market?.outcomePrices || '[]').map(Number);
    if (Number.isFinite(prices[0])) return Math.round(prices[0] * 100);
  } catch {}
  return null;
}

function pickPrimaryMarket(event) {
  const list = Array.isArray(event?.markets) ? event.markets.filter((m) => m?.conditionId) : [];
  if (!list.length) return null;
  list.sort((a, b) => Number(b.volume24hr || 0) - Number(a.volume24hr || 0));
  return list[0];
}

async function fetchPolymarketDirect() {
  const events = await fetchJson(POLYMARKET_GAMMA_URL, {}, 4500, 0);
  if (!Array.isArray(events) || !events.length) {
    throw new Error('No active Polymarket events returned.');
  }

  const top5 = events.slice(0, 5);
  const rows = await Promise.all(
    top5.map(async (ev) => {
      const m = pickPrimaryMarket(ev);
      const title = m?.question || ev.title || 'Polymarket Event';
      const yesCents = parseYesCents(m);
      const volume24hr = Number(ev.volume24hr || m?.volume24hr || 0);
      let topWhale = null;

      if (m?.conditionId) {
        try {
          const hJson = await fetchJson(
            `${POLYMARKET_HOLDERS_URL}?condition=${encodeURIComponent(m.conditionId)}&include_pnl=true&limit=5`,
            {},
            4500,
            0
          );
          const allHolders = [];
          for (const bucket of hJson?.data || []) {
            for (const h of bucket?.holders || []) {
              allHolders.push(h);
            }
          }
          allHolders.sort((a, b) => Number(b.current_value || 0) - Number(a.current_value || 0));
          const h = allHolders[0];
          if (h) {
            topWhale = {
              name: h.name || h.pseudonym || shortWallet(h.proxy_wallet),
              wallet: h.proxy_wallet || '',
              value: Number(h.current_value || 0),
              pnl: Number(h.total_pnl || 0),
              avgPrice: Number(h.avg_price || 0)
            };
          }
        } catch {
          // Non-fatal: still display the live Gamma event row
        }
      }

      return {
        slug: ev.slug || '',
        title,
        yesCents,
        volume24hr,
        topWhale
      };
    })
  );

  return {
    source: 'polymarket-gamma-data-v2',
    updatedAt: new Date().toISOString(),
    events: rows
  };
}

async function fetchPolymarketRelayFallback() {
  const [radar, whaleFeed] = await Promise.all([
    fetchJson(RELAY_RADAR_URL, {}, 8000).catch(() => ({ markets: [] })),
    fetchJson(RELAY_WHALE_URL, {}, 8000).catch(() => ({ trades: [], whales: [] }))
  ]);

  const seen = new Set();
  const events = [];

  for (const m of radar?.markets || []) {
    const key = m.slug || m.title;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    events.push({
      slug: m.slug || '',
      title: m.title || 'Polymarket Event',
      yesCents: Number.isFinite(Number(m.yesCents)) ? Number(m.yesCents) : null,
      volume24hr: Number(m.volume24hr || 0),
      topWhale: m.topWhale
        ? {
            name: m.topWhale.name || shortWallet(m.topWhale.wallet),
            wallet: m.topWhale.wallet || '',
            value: Number(m.topWhale.value || 0),
            pnl: Number(m.topWhale.pnl || 0),
            avgPrice: Number(m.topWhale.avgPrice || 0)
          }
        : null
    });
  }

  for (const w of whaleFeed?.whales || []) {
    if (events.length >= 5) break;
    const key = w.eventSlug || w.title;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    events.push({
      slug: w.eventSlug || '',
      title: w.title || 'Polymarket Event',
      yesCents: null,
      volume24hr: 0,
      topWhale: {
        name: w.label === 'PRO_LOCKED' ? 'Top Whale (Pro)' : w.label || shortWallet(w.wallet),
        wallet: w.wallet || '',
        value: Number(w.value || 0),
        pnl: Number(w.pnl || 0),
        avgPrice: 0
      }
    });
  }

  if (!events.length) {
    throw new Error('Both direct Polymarket API and public relay fallback failed.');
  }

  events.sort((a, b) => b.volume24hr - a.volume24hr);

  return {
    source: 'public-relay-fallback',
    updatedAt: radar?.updatedAt || whaleFeed?.updatedAt || new Date().toISOString(),
    events: events.slice(0, 5)
  };
}

async function runWhales() {
  let result;
  try {
    result = await fetchPolymarketDirect();
  } catch {
    result = await fetchPolymarketRelayFallback();
  }

  if (useJson) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const sourceTag =
    result.source === 'polymarket-gamma-data-v2'
      ? 'Gamma + Data API v2 (direct)'
      : 'Public Relay (direct Polymarket unreachable from this network)';

  console.log('');
  console.log(
    `${paint(C.bold + C.white, '🐋 POLYMARKET TOP 5 VOLUME EVENTS & WHALE HOLDERS')}  ${paint(
      C.dim,
      `${sourceTag} · ${result.updatedAt.replace('T', ' ').slice(0, 19)} UTC`
    )}`
  );
  console.log('');

  const columns = [
    { label: '#', align: 'right' },
    { label: 'MARKET', align: 'left' },
    { label: 'YES', align: 'right' },
    { label: '24H VOL', align: 'right' },
    { label: 'TOP WHALE', align: 'left' },
    { label: 'POSITION', align: 'right' },
    { label: 'WHALE PNL', align: 'right' }
  ];

  const rows = result.events.map((ev, idx) => {
    const yesStr = ev.yesCents === null ? paint(C.dim, '—') : paint(C.cyan, `${ev.yesCents}¢`);
    const volStr = ev.volume24hr > 0 ? fmtUsd(ev.volume24hr) : paint(C.dim, '—');
    const whale = ev.topWhale;
    const whaleName = whale ? paint(C.bold + C.white, truncate(whale.name, 18)) : paint(C.dim, 'No holder data');
    const posStr = whale && whale.value > 0 ? fmtUsd(whale.value) : paint(C.dim, '—');
    const pnlStr = whale
      ? paint(whale.pnl >= 0 ? C.green : C.red, fmtSignedUsd(whale.pnl))
      : paint(C.dim, '—');

    return [
      paint(C.dim, String(idx + 1)),
      truncate(ev.title, 44),
      yesStr,
      volStr,
      whaleName,
      posStr,
      pnlStr
    ];
  });

  console.log(renderTable(columns, rows));
  console.log('');
  console.log(
    renderBanner('COMPANION TOOLS · LIVE TAPE, TAX CSV & PNL CARDS', [
      `${paint(C.bold + C.cyan, 'PolyWhale Live     ')}  Real-time whale tape & unmasked smart-money wallets`,
      `${' '.repeat(21)}${paint(C.cyan, LINKS.polyWhale)}`,
      `${paint(C.bold + C.green, 'PolyTax & HyperPnL ')}  Free PnL Trophy Card + 1-click Koinly Tax CSV (zero wallet connect)`,
      `${' '.repeat(21)}${paint(C.cyan, LINKS.polyTax)}`,
      `${paint(C.bold + C.yellow, 'Telegram Alerts    ')}  0-delay whale prints & wallet watches → ${paint(C.white, '@PolyHyperAlertBot')}`,
      `${' '.repeat(21)}${paint(C.cyan, LINKS.tgBot)}`
    ])
  );
  console.log('');
}

function printHelp() {
  console.log(`
${paint(C.bold + C.white, 'polyhyper-scan')} ${paint(C.dim, '— Zero-dependency Hyperliquid Funding & Polymarket Whale CLI (Node 18+)')}

${paint(C.bold + C.cyan, 'USAGE')}
  node cli-scanner.mjs <command> [flags]
  npx polyhyper-scan <command> [flags]

${paint(C.bold + C.cyan, 'COMMANDS')}
  ${paint(C.bold, 'funding')}   Live Hyperliquid Top 10 extreme annualized funding APRs (235 perps)
  ${paint(C.bold, 'whales')}    Live Polymarket Top 5 24h volume events & top whale holders
  ${paint(C.bold, 'all')}       Run both Hyperliquid funding and Polymarket whales scans

${paint(C.bold + C.cyan, 'FLAGS')}
  --json      Output structured JSON (pipe-friendly for jq / cron / bots)
  --no-color  Disable ANSI terminal colors (also honors NO_COLOR=1)
  --help, -h  Show this help menu

${paint(C.bold + C.cyan, 'COMPANION SUITE')}
  • Telegram Bot : ${LINKS.tgBot} (@PolyHyperAlertBot)
  • x402 API     : ${LINKS.x402Api}
  • PolyWhale    : ${LINKS.polyWhale}
  • PolyTax      : ${LINKS.polyTax}
`);
}

async function main() {
  const cmd = (positional[0] || '').toLowerCase();
  if (flags.has('--help') || flags.has('-h') || !cmd || cmd === 'help') {
    printHelp();
    return;
  }

  if (cmd === 'funding' || cmd === 'hl' || cmd === 'arb') {
    await runFunding();
    return;
  }
  if (cmd === 'whales' || cmd === 'pm' || cmd === 'poly') {
    await runWhales();
    return;
  }
  if (cmd === 'all') {
    await runFunding();
    await runWhales();
    return;
  }

  console.error(paint(C.red, `Unknown command: "${cmd}". Run with --help for usage.`));
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(paint(C.red, `\nError: ${err?.message || err}\n`));
  process.exitCode = 1;
});
