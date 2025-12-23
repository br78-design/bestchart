const API_BASE = '';

const form = document.getElementById('filter-form');
const marketSelect = document.getElementById('market-select');
const sectorSelect = document.getElementById('sector-select');
const resultHint = document.getElementById('result-hint');
const stocksContainer = document.getElementById('stocks');
const activeFilters = document.getElementById('active-filters');
const heroTopCount = document.getElementById('hero-top-count');
const heroPe = document.getElementById('hero-pe');
const metricCount = document.getElementById('metric-count');
const metricPe = document.getElementById('metric-pe');
const metricYield = document.getElementById('metric-yield');
const metricCap = document.getElementById('metric-cap');
const highlightDividend = document.getElementById('highlight-dividend').querySelector('ul');
const highlightUndervalued = document.getElementById('highlight-undervalued').querySelector('ul');
const highlightMomentum = document.getElementById('highlight-momentum').querySelector('ul');

async function fetchJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('خطا در دریافت اطلاعات');
  return response.json();
}

function buildQuery() {
  const params = new URLSearchParams();
  const data = new FormData(form);
  data.forEach((value, key) => {
    if (value !== '' && value !== null) params.append(key, value);
  });
  return params;
}

function formatNumber(num) {
  return num.toLocaleString('fa-IR');
}

function renderFiltersOptions({ markets, sectors }) {
  marketSelect.innerHTML = '<option value="">همه بازارها</option>' +
    markets.map((m) => `<option value="${m}">${m}</option>`).join('');
  sectorSelect.innerHTML = '<option value="">همه صنایع</option>' +
    sectors.map((s) => `<option value="${s}">${s}</option>`).join('');
}

function renderSummary(summary) {
  metricCount.textContent = summary.count;
  metricPe.textContent = summary.averagePE || '-';
  heroPe.textContent = summary.averagePE || '-';
  metricYield.textContent = summary.averageYield ? `${summary.averageYield}%` : '-';
  metricCap.textContent = summary.totalMarketCap ? `${formatNumber(summary.totalMarketCap)} میلیارد` : '-';
}

function renderHighlights(highlights) {
  const renderList = (container, list) => {
    container.innerHTML = '';
    if (!list.length) {
      container.innerHTML = '<li>موردی یافت نشد</li>';
      return;
    }
    list.slice(0, 4).forEach((item) => {
      const li = document.createElement('li');
      li.textContent = `${item.symbol} · ${item.name}`;
      container.appendChild(li);
    });
  };

  renderList(highlightDividend, highlights.strongDividend || []);
  renderList(highlightUndervalued, highlights.undervalued || []);
  renderList(highlightMomentum, highlights.momentum || []);
}

function renderChips(filters) {
  activeFilters.innerHTML = '';
  const entries = Object.entries(filters).filter(([, value]) => value);
  if (!entries.length) {
    activeFilters.innerHTML = '<span class="chip">هیچ فیلتری اعمال نشده است</span>';
    return;
  }
  entries.forEach(([key, value]) => {
    const span = document.createElement('span');
    span.className = 'chip';
    span.textContent = `${key}: ${value}`;
    activeFilters.appendChild(span);
  });
}

function createStockCard(stock) {
  const template = document.getElementById('stock-card-template');
  const node = template.content.cloneNode(true);
  node.querySelector('.symbol').textContent = stock.symbol;
  node.querySelector('.name').textContent = stock.name;
  node.querySelector('.chip').textContent = stock.market;
  node.querySelector('.price').textContent = `${formatNumber(stock.price)} تومان`;
  node.querySelector('.pe').textContent = stock.pe;
  node.querySelector('.yield').textContent = `${stock.dividendYield}%`;
  node.querySelector('.cap').textContent = `${formatNumber(stock.marketCap)} میلیارد`;
  node.querySelector('.volume').textContent = formatNumber(stock.volume);
  node.querySelector('.change').textContent = `${stock.change > 0 ? '+' : ''}${stock.change}%`;
  const changeNode = node.querySelector('.change');
  changeNode.style.color = stock.change >= 0 ? '#00e0a3' : '#ff6b6b';

  const tags = node.querySelector('.tags');
  const tagItems = [
    { label: stock.sector },
    stock.dividendYield >= 6 ? { label: 'بازده نقدی جذاب' } : null,
    stock.pe <= 7 ? { label: 'P/E پایین' } : null,
  ].filter(Boolean);

  tagItems.forEach((tag) => {
    const span = document.createElement('span');
    span.className = 'chip';
    span.textContent = tag.label;
    tags.appendChild(span);
  });

  return node;
}

function renderStocks(items) {
  stocksContainer.innerHTML = '';
  heroTopCount.textContent = items.length;
  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'هیچ نمادی با فیلتر فعلی یافت نشد.';
    stocksContainer.appendChild(empty);
    return;
  }

  items.forEach((stock) => {
    stocksContainer.appendChild(createStockCard(stock));
  });
}

async function fetchAndRender() {
  resultHint.textContent = 'در حال دریافت اطلاعات...';
  const query = buildQuery();
  const url = `${API_BASE}/api/stocks?${query.toString()}`;
  try {
    const data = await fetchJSON(url);
    renderSummary(data.summary);
    renderHighlights(data.highlights);
    renderStocks(data.items);
    renderChips(data.appliedFilters);
    resultHint.textContent = `${data.items.length} نماد`;
  } catch (error) {
    resultHint.textContent = 'خطا در دریافت اطلاعات';
    stocksContainer.innerHTML = '<div class="empty">امکان دریافت داده نیست. لطفاً بعداً تلاش کنید.</div>';
  }
}

async function init() {
  try {
    const filterData = await fetchJSON(`${API_BASE}/api/filters`);
    renderFiltersOptions(filterData);
  } catch (error) {
    marketSelect.innerHTML = '<option>خطا</option>';
    sectorSelect.innerHTML = '<option>خطا</option>';
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    fetchAndRender();
  });

  document.getElementById('clear-button').addEventListener('click', () => {
    form.reset();
    fetchAndRender();
  });

  document.getElementById('primary-filter').addEventListener('click', fetchAndRender);
  document.getElementById('reset-filters').addEventListener('click', () => {
    form.reset();
    fetchAndRender();
  });

  fetchAndRender();
}

init();
