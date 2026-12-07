'use strict';

/*
 * Token Launch Radar — the dashboard for the board in data.js.
 *
 * Everything on this page comes from the snapshot the model already scored:
 * the rows, their implied values, the category multiples and the live-token
 * list. Nothing is fetched, nothing is recomputed from anywhere else, and
 * the page works from disk with no network at all.
 *
 * The one number the page does recompute is the detail view's implied value,
 * from the row's own TVL, multiple and multipliers, so a reader can check the
 * board's arithmetic instead of taking it on trust.
 */

const DATA = window.RADAR;

const byId = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

/* ---------- formatting ---------- */

function money(n) {
  if (n == null) return '—';
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
}

function growth(n) {
  if (n == null) return '—';
  return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}

function ageLabel(days) {
  if (days == null) return '—';
  if (days >= 365) return (days / 365).toFixed(1) + 'y';
  return days + 'd';
}

function chainLabel(chains) {
  return (chains || []).slice(0, 2).join(', ');
}

/* ---------- the model, run again in the browser ---------- */

function recompute(row) {
  const m = DATA.model;
  const g = Math.min(
    m.growth_cap,
    Math.max(m.growth_floor, row.change_7d == null ? 0 : row.change_7d),
  );
  const gm = 1 + (g / 100) * m.growth_weight;
  const age = row.age_days == null ? m.unknown_age_days : row.age_days;
  const mat =
    m.maturity_floor +
    (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) *
      m.maturity_range;
  return Math.max(1, Math.round(row.tvl_usd * row.multiple * gm * mat));
}

/* ---------- the farm plan, derived from the row the same way the model does ---------- */

function capitalFor(row) {
  if (row.tvl_usd >= 5000000000) return 250;
  if (row.tvl_usd >= 1000000000) return 150;
  if (row.tvl_usd >= 100000000) return 100;
  return 50;
}

function holdFor(row) {
  if (row.age_days == null) return 30;
  if (row.age_days < 180) return 60;
  if (row.age_days < 365) return 45;
  return 30;
}

function actionFor(row, capital) {
  const c = (row.category || '').toLowerCase();
  const chain = row.chains && row.chains.length ? row.chains[0] : 'its main chain';
  const n = row.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${n} on ${chain} and keep the position open.`;
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) {
    return `Provide $${capital} of liquidity to ${n}'s main pool on ${chain} and keep the position open.`;
  }
  if (c.includes('bridge')) {
    return `Bridge $${capital} of USDC to ${chain} through ${n} and use the bridged funds in its app.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${n} and keep the receipt.`;
  }
  if (c.includes('perpetual') || c.includes('derivative')) {
    return `Deposit $${capital} of USDC as margin on ${n} and open one small hedge.`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} and place one market position on ${n}.`;
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} into a ${n} vault on ${chain} and keep the shares.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${n} on ${chain}.`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${n} on ${chain} and keep the policy.`;
  }
  return `Deposit $${capital} of USDC into ${n} on ${chain} and keep the position open.`;
}

function planFor(row) {
  const capital = capitalFor(row);
  const hold = holdFor(row);
  const action = actionFor(row, capital);
  return [
    {
      text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.',
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.',
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
    {
      text: `Once a month, open the protocol's points page and check the wallet still qualifies; snapshot dates are announced on the protocol's own channels, never by a link in a message.`,
      cost: 'no fee to check',
      time: '10 minutes a month',
    },
  ];
}

/* ---------- state, filters and sorting ---------- */

const state = {
  q: '',
  category: '',
  status: 'pre', // 'pre' or 'live'
  watchlist: false,
  sort: 'rank',
  dir: 1,
  open: null, // slug of the protocol in the detail sheet, or null
};

function visibleRows() {
  const q = state.q.trim().toLowerCase();
  let rows = DATA.rows.filter((r) => {
    if (state.watchlist && !r.watchlist) return false;
    if (state.category && r.category !== state.category) return false;
    if (!q) return true;
    const hay = [r.name, r.category, r.slug, (r.chains || []).join(' ')].join(' ').toLowerCase();
    return hay.includes(q);
  });
  const key = state.sort;
  const dir = state.dir;
  const val = (r) => {
    if (key === 'rank') return r.rank;
    if (key === 'tvl') return r.tvl_usd;
    if (key === 'growth') return r.change_7d == null ? -Infinity : r.change_7d;
    if (key === 'age') return r.age_days == null ? -Infinity : r.age_days;
    return r.implied_value_usd;
  };
  rows = rows.slice().sort((a, b) => {
    const d = (val(a) - val(b)) * dir;
    return d !== 0 ? d : a.rank - b.rank;
  });
  return rows;
}

function liveRows() {
  return (DATA.live || []).slice().sort((a, b) => (b.mcap_usd || 0) - (a.mcap_usd || 0));
}

/* ---------- rendering ---------- */

function sortMark(key) {
  if (state.sort !== key) return '';
  return state.dir === 1 ? ' ▲' : ' ▼';
}

function boardRowsHtml(rows) {
  const top = Math.max.apply(
    null,
    DATA.rows.map((r) => r.implied_value_usd),
  );
  return rows
    .map((r) => {
      const pct = Math.max(2, Math.round((r.implied_value_usd / top) * 100));
      const g = r.change_7d;
      const cls = g == null ? '' : g >= 0 ? 'up' : 'down';
      return (
        `<tr data-slug="${esc(r.slug)}">` +
        `<td class="num">${r.rank}</td>` +
        `<td><b>${esc(r.name)}</b><span class="sub">${esc(r.category || 'Other')} on ${esc(chainLabel(r.chains))}</span></td>` +
        `<td class="num">${money(r.tvl_usd)}</td>` +
        `<td class="num ${cls}">${growth(g)}</td>` +
        `<td class="num">${ageLabel(r.age_days)}</td>` +
        `<td><span class="bar"><i style="width:${pct}%"></i></span><span class="num">${money(r.implied_value_usd)}</span></td>` +
        `<td><span class="dot"></span> no token</td>` +
        `</tr>`
      );
    })
    .join('');
}

function liveRowsHtml(rows) {
  return rows
    .map((r) => {
      const g = r.change_7d;
      const cls = g == null ? '' : g >= 0 ? 'up' : 'down';
      return (
        `<tr>` +
        `<td><b>${esc(r.name)}</b><span class="sub">${esc(r.category || 'Other')} on ${esc(chainLabel(r.chains))}</span></td>` +
        `<td class="num">${money(r.tvl_usd)}</td>` +
        `<td class="num ${cls}">${growth(g)}</td>` +
        `<td class="num">${money(r.mcap_usd)}</td>` +
        `</tr>`
      );
    })
    .join('');
}

function multiplesHtml() {
  const entries = Object.entries(DATA.multiples).sort((a, b) => b[1] - a[1]);
  return (
    `<table class="multiples"><thead><tr><th>Category</th><th class="num">Multiple</th></tr></thead><tbody>` +
    entries.map(([c, m]) => `<tr><td>${esc(c)}</td><td class="num">${m.toFixed(4)}</td></tr>`).join('') +
    `</tbody></table>`
  );
}

function render() {
  const covered = DATA.rows.filter((r) => r.watchlist).length;
  const cats = Array.from(new Set(DATA.rows.map((r) => r.category || 'Other'))).sort();
  const isLive = state.status === 'live';
  const rows = isLive ? liveRows() : visibleRows();
  const m = DATA.model;

  byId('app').innerHTML =
    `<header class="top"><span class="mark"></span><span>Token Radar</span>` +
    `<span class="meta">Snapshot ${esc(DATA.as_of)} &nbsp;·&nbsp; DefiLlama protocol index &nbsp;·&nbsp; ${esc(DATA.model_version)} model</span></header>` +
    `<section class="hero"><div>` +
    `<h1>${DATA.watchlist_size} watchlist protocols, ranked by implied value</h1>` +
    `<p class="lede">The watchlist is the floor: every protocol with at least $50M of TVL and no token on record. ` +
    `The early radar adds ${DATA.early_size} pre-token protocols below that floor. ` +
    `Implied value is a model, not a promise.</p></div>` +
    `<dl class="stats">` +
    `<div><dt>Watchlist covered</dt><dd>${covered} / ${DATA.watchlist_size}</dd></div>` +
    `<div><dt>Pre-token rows scored</dt><dd>${DATA.board_size}</dd></div>` +
    `<div><dt>Early rows below the floor</dt><dd>${DATA.early_size}</dd></div>` +
    `<div><dt>Live-token protocols set aside</dt><dd>${DATA.live_size}</dd></div>` +
    `</dl></section>` +
    `<section class="controls">` +
    `<label>Search<input id="q" type="search" placeholder="Search name, category or chain" value="${esc(state.q)}"></label>` +
    `<label>Category<select id="cat"><option value="">All categories</option>` +
    cats.map((c) => `<option value="${esc(c)}"${c === state.category ? ' selected' : ''}>${esc(c)}</option>`).join('') +
    `</select></label>` +
    `<label>Token status<span class="seg">` +
    `<button type="button" data-status="pre"${state.status === 'pre' ? ' class="on"' : ''}>Pre-token</button>` +
    `<button type="button" data-status="live"${state.status === 'live' ? ' class="on"' : ''}>Live token</button>` +
    `</span></label>` +
    `<label>Scope<button type="button" id="wl"${state.watchlist ? ' class="on"' : ''}>Watchlist only</button></label>` +
    `<span class="count">${rows.length} rows shown</span>` +
    `</section>` +
    `<section class="card">` +
    (isLive
      ? `<p class="caption">Live-token protocols, set aside: their market caps are real, so they are not ranked by implied value.</p>` +
        `<table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Market cap</th></tr></thead>` +
        `<tbody>${liveRowsHtml(rows)}</tbody></table>`
      : `<p class="caption">Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.</p>` +
        `<table><thead><tr>` +
        `<th class="num sortable" data-sort="rank">Rank${sortMark('rank')}</th>` +
        `<th>Protocol</th>` +
        `<th class="num sortable" data-sort="tvl">TVL${sortMark('tvl')}</th>` +
        `<th class="num sortable" data-sort="growth">7d${sortMark('growth')}</th>` +
        `<th class="num sortable" data-sort="age">Age${sortMark('age')}</th>` +
        `<th class="num sortable" data-sort="implied">Implied value${sortMark('implied')}</th>` +
        `<th>Token</th></tr></thead>` +
        `<tbody>${boardRowsHtml(rows)}</tbody></table>`) +
    `</section>` +
    (isLive
      ? ''
      : `<section class="card model"><h2>How the ranking works</h2>` +
        `<p>Implied value = TVL × comparable multiple × (1 + 7-day growth × ${m.growth_weight}) × maturity. ` +
        `The comparable multiple is the median market-cap / TVL of the tokenized protocols in the same category, ` +
        `computed from this snapshot (clamped to ${m.multiple_floor}–${m.multiple_cap}). A category with fewer than 3 tokenized peers ` +
        `uses the global median of ${DATA.global_multiple.toFixed(4)}. A lending protocol is worth a different share of its TVL than a DEX, ` +
        `and the snapshot itself says by how much.</p>` +
        multiplesHtml() +
        `</section>`);

  wire();
}

function wire() {
  const q = byId('q');
  q.addEventListener('input', () => {
    state.q = q.value;
    render();
    const again = byId('q');
    again.focus();
    again.setSelectionRange(again.value.length, again.value.length);
  });
  byId('cat').addEventListener('change', (e) => {
    state.category = e.target.value;
    syncHash();
    render();
  });
  document.querySelectorAll('[data-status]').forEach((b) => {
    b.addEventListener('click', () => {
      state.status = b.getAttribute('data-status');
      render();
    });
  });
  byId('wl').addEventListener('click', () => {
    state.watchlist = !state.watchlist;
    render();
  });
  document.querySelectorAll('th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.getAttribute('data-sort');
      if (state.sort === key) {
        state.dir = -state.dir;
      } else {
        state.sort = key;
        state.dir = key === 'rank' ? 1 : -1;
      }
      render();
    });
  });
  document.querySelectorAll('tbody tr[data-slug]').forEach((tr) => {
    tr.addEventListener('click', () => openDetail(tr.getAttribute('data-slug')));
  });
}

/* ---------- detail sheet ---------- */

function openDetail(slug) {
  const row = DATA.rows.find((r) => r.slug === slug);
  if (!row) return;
  state.open = slug;
  const again = recompute(row);
  const same = again === row.implied_value_usd;
  const steps = planFor(row);
  const dlg = byId('detail');
  dlg.innerHTML =
    `<button type="button" class="close">Close</button>` +
    `<p class="rankline">Rank ${row.rank} of ${DATA.board_size}</p>` +
    `<h2>${esc(row.name)}</h2>` +
    `<p class="sub">${esc(row.category || 'Other')} on ${esc((row.chains || []).join(', '))}</p>` +
    `<h3>Implied value</h3>` +
    `<dl class="eq">` +
    `<div><dt>TVL</dt><dd class="num">${money(row.tvl_usd)}</dd></div>` +
    `<div><dt>Comparable multiple (${esc(row.category || 'Other')})</dt><dd class="num">${row.multiple.toFixed(4)}</dd></div>` +
    `<div><dt>Seven-day growth</dt><dd class="num">${growth(row.change_7d)}</dd></div>` +
    `<div><dt>Age with no token</dt><dd class="num">${ageLabel(row.age_days)}</dd></div>` +
    `<div><dt>Growth multiplier</dt><dd class="num">${row.growth_multiplier.toFixed(4)}</dd></div>` +
    `<div><dt>Maturity multiplier</dt><dd class="num">${row.maturity_multiplier.toFixed(4)}</dd></div>` +
    `<div><dt>Implied value</dt><dd class="num">${money(row.implied_value_usd)}</dd></div>` +
    `</dl>` +
    `<p class="note">Model ${esc(DATA.model_version)}: the same function scores every protocol. ` +
    `The page recomputes this row as ${money(again)}, ` +
    (same
      ? 'the same number board.json carries.'
      : 'which differs from the board: the data would be stale.') +
    ` This is an estimate, not a price.</p>` +
    `<h3>Farm plan</h3>` +
    `<ol class="plan">` +
    steps
      .map(
        (s) =>
          `<li>${esc(s.text)}<span class="cost">Cost: ${esc(s.cost)}. Time: ${esc(s.time)}.</span></li>`,
      )
      .join('') +
    `</ol>`;
  dlg.querySelector('.close').addEventListener('click', () => dlg.close());
  if (!dlg.open) dlg.showModal();
  syncHash();
}

/* ---------- hash: #p=<slug> opens a protocol, #category=<name> filters ---------- */

function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('category')) state.category = p.get('category');
  return p.get('p');
}

function syncHash() {
  const p = new URLSearchParams();
  if (state.category) p.set('category', state.category);
  if (state.open) p.set('p', state.open);
  const h = p.toString();
  history.replaceState(null, '', h ? '#' + h : location.pathname);
}

byId('detail').addEventListener('close', () => {
  state.open = null;
  syncHash();
});

const first = readHash();
render();
if (first) openDetail(first);
