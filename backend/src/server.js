import { createServer } from 'http';
import { readFile, stat } from 'fs/promises';
import { readFileSync } from 'fs';
import { dirname, extname, join, normalize, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = resolve(__dirname, '../../frontend');
const PORT = process.env.PORT || 3000;
const stocks = JSON.parse(readFileSync(new URL('./data/stocks.json', import.meta.url)));

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function parseNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function filterStocks(query) {
  const {
    search,
    market,
    sector,
    peMin,
    peMax,
    yieldMin,
    yieldMax,
    capMin,
    capMax,
    volumeMin,
    changeMin,
    changeMax,
  } = Object.fromEntries(query.entries());

  return stocks.filter((stock) => {
    if (search) {
      const term = search.toLowerCase();
      const text = `${stock.symbol} ${stock.name}`.toLowerCase();
      if (!text.includes(term)) return false;
    }
    if (market && stock.market !== market) return false;
    if (sector && stock.sector !== sector) return false;

    const numericChecks = [
      [peMin, stock.pe, (limit, value) => value >= limit],
      [peMax, stock.pe, (limit, value) => value <= limit],
      [yieldMin, stock.dividendYield, (limit, value) => value >= limit],
      [yieldMax, stock.dividendYield, (limit, value) => value <= limit],
      [capMin, stock.marketCap, (limit, value) => value >= limit],
      [capMax, stock.marketCap, (limit, value) => value <= limit],
      [volumeMin, stock.volume, (limit, value) => value >= limit],
      [changeMin, stock.change, (limit, value) => value >= limit],
      [changeMax, stock.change, (limit, value) => value <= limit],
    ];

    return numericChecks.every(([raw, value, comparator]) => {
      if (raw === undefined || raw === null || raw === '') return true;
      const limit = parseNumber(raw);
      if (limit === undefined) return true;
      return comparator(limit, value);
    });
  });
}

function buildSummary(list) {
  if (!list.length) {
    return { count: 0, averagePE: 0, averageYield: 0, totalMarketCap: 0, gainers: 0 };
  }
  const totals = list.reduce(
    (acc, item) => {
      acc.pe += item.pe;
      acc.yield += item.dividendYield;
      acc.marketCap += item.marketCap;
      acc.gainers += item.change > 0 ? 1 : 0;
      return acc;
    },
    { pe: 0, yield: 0, marketCap: 0, gainers: 0 }
  );

  return {
    count: list.length,
    averagePE: +(totals.pe / list.length).toFixed(2),
    averageYield: +(totals.yield / list.length).toFixed(2),
    totalMarketCap: totals.marketCap,
    gainers: totals.gainers,
  };
}

async function handleStocks(res, query) {
  const filtered = filterStocks(query);
  const summary = buildSummary(filtered);

  const highlights = {
    strongDividend: filtered.filter((item) => item.dividendYield >= 6),
    undervalued: filtered.filter((item) => item.pe && item.pe <= 7),
    momentum: filtered.filter((item) => item.change >= 1),
  };

  const payload = {
    appliedFilters: Object.fromEntries(query.entries()),
    summary,
    highlights,
    items: filtered,
  };

  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function handleFilters(res) {
  const markets = Array.from(new Set(stocks.map((s) => s.market)));
  const sectors = Array.from(new Set(stocks.map((s) => s.sector))).sort();
  const ranges = {
    pe: { min: Math.min(...stocks.map((s) => s.pe)), max: Math.max(...stocks.map((s) => s.pe)) },
    dividendYield: {
      min: Math.min(...stocks.map((s) => s.dividendYield)),
      max: Math.max(...stocks.map((s) => s.dividendYield)),
    },
    marketCap: { min: Math.min(...stocks.map((s) => s.marketCap)), max: Math.max(...stocks.map((s) => s.marketCap)) },
    change: { min: Math.min(...stocks.map((s) => s.change)), max: Math.max(...stocks.map((s) => s.change)) },
  };

  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ markets, sectors, ranges }));
}

async function serveStatic(pathname, res) {
  const decoded = decodeURI(pathname);
  const safePath = normalize(decoded).replace(/^\.\.+/, '');
  const filePath = safePath === '/' ? 'index.html' : safePath.slice(1);
  const absolutePath = join(FRONTEND_DIR, filePath);

  try {
    const fileStat = await stat(absolutePath);
    if (fileStat.isDirectory()) {
      return serveStatic(join(decoded, 'index.html'), res);
    }

    const ext = extname(absolutePath);
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    const content = await readFile(absolutePath);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch (error) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = createServer(async (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/stocks') {
    return handleStocks(res, url.searchParams);
  }

  if (url.pathname === '/api/filters') {
    return handleFilters(res);
  }

  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  return serveStatic(url.pathname, res);
});

server.listen(PORT, () => {
  console.log(`Bestchart server running at http://localhost:${PORT}`);
});
