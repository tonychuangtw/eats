'use strict';
// 餐廳口袋名單：純靜態，資料 data.json 由 RestaurantMemo/public_build.py 產生。
const LEVELS = ['三星', '二星', '一星', '必比登', '入選'];
const STAR_RANK = { '三星': 5, '二星': 4, '一星': 3, '必比登': 2, '入選': 1 };
const COUNTRY_ORDER = ['台灣', '日本', '中國', '泰國', '香港', '澳門', '新加坡'];
const PAGE = 48;
const $ = s => document.querySelector(s);
const st = { q: '', c: '', city: '', cat: '', m: '', book: '', new: '', day: '', sort: 'rec', id: '', ids: [] };
const isOnline = it => (it.book_how || '').includes('線上訂位');
let ALL = [], here = null, shown = PAGE, current = [], DATA_UPDATED = '';
// 12/27 TG1609 #YONB：挑幾間店傳給朋友選。候選存這台裝置；連結 ?ids=a,b,c 只列這幾間、照挑的順序編號
const PICK_MAX = 8, PICK_KEY = 'eats-picks';
let picks = [];
const parseIds = s => [...new Set(String(s || '').toLowerCase().split(/[^0-9a-z-]+/).filter(Boolean))].slice(0, PICK_MAX);
const byId = id => ALL.find(it => it.id === id || (it.aka || []).includes(id));
const loadPicks = () => { try { return parseIds(localStorage.getItem(PICK_KEY)); } catch { return []; } };
const savePicks = () => { try { localStorage.setItem(PICK_KEY, picks.join(',')); } catch { /* 無痕模式存不了，這次照用 */ } };
function isNew(it, days) {
  const n = Number(days || 14);
  if (!it.added || !DATA_UPDATED || !(n > 0)) return false;
  const diff = (Date.parse(DATA_UPDATED + 'T00:00:00Z') - Date.parse(it.added + 'T00:00:00Z')) / 86400000;
  return diff >= 0 && diff < n;
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const norm = s => String(s ?? '').toLowerCase().replace(/\s+/g, '');
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

// 12/11 夜檢：只有 book_how 寫「線上訂位」才顯示「📅 訂位」；平台頁但只能現場候位／電話的顯示「🔗 店頁」
function bookLabel(it) {
  const online = (it.book_how || '').includes('線上訂位');
  if (it.book_site && it.book_site !== '官網') return online ? `📅 訂位・${it.book_site}` : `🔗 店頁・${it.book_site}`;
  return online ? '📅 官網訂位' : '🌐 官網';
}
function readUrl() {
  // 網址參數不分大小寫（shared §16）
  const p = new URLSearchParams(location.search);
  const g = k => { for (const [kk, v] of p) if (kk.toLowerCase() === k) return v; return ''; };
  const nv = g('new'); Object.assign(st, { q: g('q'), c: g('c'), city: g('city'), cat: g('cat'), m: g('m'), book: g('book') === '1' ? '1' : '', new: /^[1-9]\d*$/.test(nv) ? nv : '', day: /^[0-7]$/.test(g('day')) ? g('day') : '', sort: g('sort') || 'rec', id: g('id').toLowerCase(), ids: parseIds(g('ids')) });
}
function writeUrl() {
  const p = new URLSearchParams();
  for (const k of ['q', 'c', 'city', 'cat', 'm', 'book', 'new', 'day', 'id']) if (st[k]) p.set(k, st[k]);
  if (st.sort !== 'rec' && st.sort !== 'near') p.set('sort', st.sort);
  const qs = st.ids.length ? 'ids=' + st.ids.join(',') : p.toString();
  history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
}

function km(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b[0] - a[0]), dLon = r(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const fmtKm = d => d < 1 ? `${Math.round(d * 1000)} 公尺` : d < 100 ? `${d.toFixed(1)} 公里` : `${Math.round(d)} 公里`;

function filtered(skip) {
  const q = String(st.q || '').split(/\s+/).map(norm).filter(Boolean);  // 空格拆詞、全部都要有（「高雄 火鍋」）
  return ALL.filter(it =>
    (skip === 'c' || !st.c || it.country === st.c) &&
    (skip === 'city' || !st.city || it.city === st.city) &&
    (skip === 'cat' || !st.cat || it.cat === st.cat) &&
    (skip === 'm' || !st.m || (st.m === '有星' ? STAR_RANK[it.michelin] >= 3 : st.m === '米其林' ? !!it.michelin : it.michelin === st.m)) &&
    (skip === 'book' || !st.book || isOnline(it)) &&
    (skip === 'new' || !st.new || isNew(it, st.new)) &&
    (skip === 'day' || !st.day || (st.day === '0' ? !it.days : (it.days || '').includes(st.day))) &&
    q.every(w => it._s.includes(w)));
}

function countBy(list, key) {
  const m = new Map();
  for (const it of list) if (it[key]) m.set(it[key], (m.get(it[key]) || 0) + 1);
  return m;
}

function renderCountries() {
  const cnt = countBy(filtered('c'), 'country');
  const keys = [...cnt.keys()].sort((a, b) => (COUNTRY_ORDER.indexOf(a) + 1 || 99) - (COUNTRY_ORDER.indexOf(b) + 1 || 99) || cnt.get(b) - cnt.get(a));
  const total = filtered('c').length;
  $('#countries').innerHTML = [`<button class="chip${!st.c ? ' on' : ''}" data-c="">全部<small>${total}</small></button>`]
    .concat(keys.map(k => `<button class="chip${st.c === k ? ' on' : ''}" data-c="${esc(k)}">${esc(k)}<small>${cnt.get(k)}</small></button>`)).join('');
}
function fillSelect(sel, key, cur) {
  const cnt = countBy(filtered(key), key);
  const keys = [...cnt.keys()].sort((a, b) => cnt.get(b) - cnt.get(a) || a.localeCompare(b, 'zh-Hant'));
  if (cur && !cnt.has(cur)) keys.unshift(cur);
  sel.innerHTML = `<option value="">全部</option>` + keys.map(k => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(k)}（${cnt.get(k) || 0}）</option>`).join('');
}
function renderMichelin() {
  const base = filtered('m');
  const cnt = countBy(base, 'michelin');
  const stars = base.filter(it => STAR_RANK[it.michelin] >= 3).length;
  const all = base.filter(it => it.michelin).length;
  const opts = [['', '不限', null], ['米其林', '米其林全部', all], ['有星', '⭐ 有星', stars]].concat(LEVELS.map(l => [l, l, cnt.get(l) || 0]));
  $('#michelin').innerHTML = opts.filter(([v, , n]) => n === null || n > 0 || st.m === v)
    .map(([v, label, n]) => `<button class="chip${st.m === v ? ' on' : ''}" data-m="${esc(v)}">${esc(label)}${n === null ? '' : `<small>${n}</small>`}</button>`).join('');
}

function renderBook() {
  const n = filtered('book').filter(isOnline).length;
  const nd = st.new || '14';
  const nn = filtered('new').filter(it => isNew(it, nd)).length;
  $('#book').innerHTML = `<button class="chip${st.book ? ' on' : ''}" data-book="1" aria-pressed="${!!st.book}">📅 可線上訂位<small>${n}</small></button>` +
    `<button class="chip${st.new ? ' on' : ''}" data-new="${esc(nd)}" aria-pressed="${!!st.new}">🆕 最近 ${esc(nd)} 天新增<small>${nn}</small></button>`;
}

// 12/21 TG1378：星期幾有開。it.days＝有開的日子（1=週一…7=週日）；沒有 days＝沒查到，絕不當成有開
const WEEK = ['一', '二', '三', '四', '五', '六', '日'];
const todayNo = () => String(new Date().getDay() || 7);
function daysLabel(it) {
  if (!it.days) return '營業日未確認' + (it.days_note ? `（${it.days_note}）` : '');
  const has = (s, i) => (s || '').includes(String(i + 1));
  const off = WEEK.filter((_, i) => !has(it.days, i) && !has(it.days_unsure, i));
  const main = it.days_unsure ? `確定有開：週${WEEK.filter((_, i) => has(it.days, i)).join('、')}` + (off.length ? `；週${off.join('、')}公休` : '') : !off.length ? '每天有開' : it.days.length <= 2 ? `只開週${WEEK.filter((_, i) => it.days.includes(String(i + 1))).join('、')}` : `週${off.join('、')}公休`;
  return main + (it.days_note ? `｜${it.days_note}` : '');
}
// 12/28 夜檢：這裡的有開是平常週，年底年初臨時休的店沒算進去；12/26–1/5 顯示提醒，過了自己消失
const yearEnd = d => { const n = (d.getMonth() + 1) * 100 + d.getDate(); return n >= 1226 || n <= 105; };
function renderDays() {
  const base = filtered('day'), t = todayNo();
  const chip = (v, label, n) => `<button class="chip${st.day === v ? ' on' : ''}" data-day="${v}" aria-pressed="${st.day === v}">${label}<small>${n}</small></button>`;
  $('#days').innerHTML = '<span class="lab">有開</span>' + WEEK.map((w, i) => { const v = String(i + 1); return chip(v, `週${w}${v === t ? '（今天）' : ''}`, base.filter(it => (it.days || '').includes(v)).length); }).join('') +
    chip('0', '營業日未確認', base.filter(it => !it.days).length);
  $('#yearend').hidden = !yearEnd(new Date());
}

function sortList(list) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'zh-Hant');
  if (st.sort === 'near' && here) {
    return list.map(it => ({ it, d: it.ll ? km(here, it.ll) : Infinity })).sort((a, b) => a.d - b.d).map(x => x.it);
  }
  if (st.sort === 'name') return [...list].sort(byName);
  if (st.sort === 'star') return [...list].sort((a, b) => (STAR_RANK[b.michelin] || 0) - (STAR_RANK[a.michelin] || 0) || byName(a, b));
  // 推薦：米其林等級 → 有照片 → 有介紹 → 原表順序
  return [...list].sort((a, b) => (STAR_RANK[b.michelin] || 0) - (STAR_RANK[a.michelin] || 0) || (!!b.photo - !!a.photo) || (!!b.desc - !!a.desc) || a._i - b._i);
}

function badge(m) {
  if (!m) return '';
  const cls = m === '必比登' ? ' bib' : m === '入選' ? ' sel' : '';
  const label = { '三星': '⭐⭐⭐ 米其林三星', '二星': '⭐⭐ 米其林二星', '一星': '⭐ 米其林一星', '必比登': '必比登推介', '入選': '米其林入選' }[m];
  return `<span class="badge${cls}">${label}</span>`;
}

// 12/25 客人逛站：地址不再用時鐘圖示；沒查到的講清楚，不留白讓人以為壞掉
function infoLines(it) {
  const line = (cls, s) => `<p class="info${cls}">${s}</p>`;
  if (it.info) return line('', `📍 ${esc(it.info)}`);
  if (!it.addr && !it.hours) return line(' unk', '📍 地址、營業時間未確認');
  return line(it.addr ? '' : ' unk', `📍 ${esc(it.addr || '地址未確認')}`) + line(it.hours ? '' : ' unk', `🕘 ${esc(it.hours || '營業時間未確認')}`);
}

function card(it, i) {
  const picked = picks.includes(it.id);
  const pickBtn = st.ids.length ? '' : `<button type="button" class="pick${picked ? ' on' : ''}" data-pick="${esc(it.id)}" aria-pressed="${picked}">${picked ? '✓ 已加候選' : '＋候選'}</button>`;
  const ph = it.photo
    ? `<div class="ph"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${esc(it.photo)}" alt="${esc(it.name)} 照片" onerror="this.closest('.ph').classList.add('none');this.closest('.ph').innerHTML='🍽️'"><a class="src" href="${esc(it.photo_src)}" target="_blank" rel="noopener">照片：${esc(host(it.photo_src))}</a></div>`
    : '';
  const d = st.sort === 'near' && here && it.ll ? `<span class="dist">📍 ${fmtKm(km(here, it.ll))}</span>` : '';
  // 訂位：電話點了直接撥；按鈕字樣見 bookLabel
  const book = it.book_url ? `<a class="book" href="${esc(it.book_url)}" target="_blank" rel="noopener">${esc(bookLabel(it))}</a>` : '';
  const tel = it.tel ? `<a href="tel:${esc(it.tel.replace(/[^+\d]/g, ''))}">📞 ${esc(it.tel)}</a>` : '';
  const how = [it.book_how, it.book_note].filter(Boolean).join('｜');
  const link = it.url && it.url !== it.michelin_url && it.url !== it.book_url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener">🔗 ${esc(host(it.url) || '介紹')}</a>` : '';
  const mlink = it.michelin_url ? `<a href="${esc(it.michelin_url)}" target="_blank" rel="noopener">📕 米其林頁</a>` : '';
  return `<article class="card${st.id === it.id ? ' hl' : ''}" id="r-${esc(it.id)}">${ph}<div class="body">
<h2 class="name">${st.ids.length ? `<span class="no">${i + 1}</span>` : ''}${esc(it.name)}${badge(it.michelin)}</h2>
<div class="meta"><span>${esc(it.country)}・${esc(it.city)}</span><span>${esc(it.cat)}</span>${it.price ? `<span>💰 ${esc(it.price)}</span>` : ''}${d}</div>
${it.desc ? `<p class="desc">${esc(it.desc)}</p>` : ''}${infoLines(it)}<p class="info days${it.days ? '' : ' unk'}">🗓️ ${esc(daysLabel(it))}</p>${how ? `<p class="info">📅 訂位：${esc(how)}</p>` : ''}
<div class="acts"><a class="map" href="${esc(it.maps)}" target="_blank" rel="noopener">🗺️ Google 地圖</a>${book}${tel}${link}${mlink}<button type="button" data-share="${esc(it.id)}">↗ 分享</button>${pickBtn}</div>
</div></article>`;
}

function render(keepPage) {
  if (!keepPage) shown = PAGE;
  renderCountries();
  fillSelect($('#city'), 'city', st.city);
  fillSelect($('#cat'), 'cat', st.cat);
  renderMichelin();
  renderBook();
  renderDays();
  $('#sort').value = st.sort;
  $('#q').value !== st.q && ($('#q').value = st.q);
  $('#near').classList.toggle('on', st.sort === 'near' && !!here);
  let list = filtered();
  let gone = false;
  if (st.id) {
    const one = ALL.find(it => it.id === st.id || (it.aka || []).includes(st.id));
    if (one && one.id !== st.id) st.id = one.id;  // 12/06 合併重複列：舊分享連結的 ID 對到合併後那家
    if (one) list = [one]; else gone = true;  // 分享連結的店已下架或改名：說清楚，下面列全部
  }
  current = sortList(list);
  let lost = 0;
  if (st.ids.length) {
    const got = [...new Set(st.ids.map(byId).filter(Boolean))];
    lost = st.ids.length - st.ids.filter(byId).length;
    if (got.length) current = got; else { st.ids = []; gone = true; }
  }
  document.body.classList.toggle('picked', st.ids.length > 0);
  renderTray();
  const noGeo = st.sort === 'near' && here ? current.filter(it => !it.ll).length : 0;
  const unk = !st.id && st.day && st.day !== '0' ? filtered('day').filter(it => !it.days).length : 0;
  $('#count').textContent = st.ids.length ? `朋友挑了 ${current.length} 間，選好回他號碼就行` + (lost ? `（另有 ${lost} 間已下架或改名）` : '') : gone ? `這個分享連結已失效（店可能已下架或改名），以下是全部 ${current.length} 間` : st.id ? '分享給你的這一間' : `共 ${current.length} 間` + (noGeo ? `（其中 ${noGeo} 間沒有座標，排在最後）` : '') + (unk ? `，另有 ${unk} 間營業日未確認沒列出` : '');
  $('#reset').textContent = st.ids.length ? '看全部餐廳' : '清除條件';
  $('#reset').hidden = !(st.ids.length || st.q || st.c || st.city || st.cat || st.m || st.book || st.new || st.day || st.id || st.sort !== 'rec');
  $('#list').innerHTML = current.length ? current.slice(0, shown).map(card).join('') : '<p class="empty">沒有符合條件的餐廳，換個關鍵字或清除條件試試。</p>';
  $('#more').textContent = current.length > shown ? `還有 ${current.length - shown} 間，往下捲會繼續載入` : '';
  writeUrl();
}

function renderTray() {
  if (!$('#tray')) return;  // 剛改版時可能新 app.js 配到快取的舊 index.html
  const list = picks.map(byId).filter(Boolean), on = list.length > 0 && !st.ids.length;
  $('#tray').hidden = !on; document.body.classList.toggle('hastray', on);
  if (!on) return;
  $('#trayList').innerHTML = list.map(it => `<button type="button" class="chip" data-unpick="${esc(it.id)}" aria-label="拿掉 ${esc(it.name)}">${esc(it.name)} ✕</button>`).join('');
  $('#traySend').textContent = `傳給朋友（${list.length}）`;
}
function togglePick(id) {
  if (picks.includes(id)) picks = picks.filter(x => x !== id);
  else if (picks.length >= PICK_MAX) { toast(`最多挑 ${PICK_MAX} 間，先拿掉一間`); return; }
  else picks.push(id);
  savePicks(); renderTray();
  const b = document.querySelector(`[data-pick="${CSS.escape(id)}"]`), on = picks.includes(id);  // 只改這顆鈕，不重畫整頁（捲動位置不跳）
  if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.textContent = on ? '✓ 已加候選' : '＋候選'; }
}
async function sendPicks() {
  const list = picks.map(byId).filter(Boolean);
  const url = `${location.origin}${location.pathname}?ids=${list.map(it => it.id).join(',')}`;
  await sendLink(list.length > 1 ? '幫我選一間：' + list.map((it, i) => `${i + 1}. ${it.name}`).join('、') : `${list[0].name}（${list[0].city}）`, url);
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2200);
}

async function share(id) {
  const it = ALL.find(x => x.id === id);
  const url = `${location.origin}${location.pathname}?id=${id}`;
  await sendLink(`${it.name}（${it.city}）`, url);
}
async function sendLink(text, url) {
  if (navigator.share) { try { await navigator.share({ title: text, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('連結已複製'); } catch { prompt('複製這個連結', url); }
}

function locate() {
  if (!navigator.geolocation) { toast('這個瀏覽器不能取得位置'); return; }
  toast('取得位置中…');
  navigator.geolocation.getCurrentPosition(pos => {
    here = [pos.coords.latitude, pos.coords.longitude];
    st.sort = 'near'; st.id = ''; render(); toast('已依距離排序');
  }, () => { toast('沒有取得位置（請允許定位）'); if (st.sort === 'near') { st.sort = 'rec'; render(); } }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}

function bind() {
  let tmr;
  $('#q').addEventListener('input', e => { clearTimeout(tmr); tmr = setTimeout(() => { st.q = e.target.value.trim(); st.id = ''; render(); }, 180); });
  $('#countries').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; st.c = b.dataset.c; st.city = ''; st.id = ''; render(); });
  $('#michelin').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; st.m = b.dataset.m; st.id = ''; render(); });
  $('#book').addEventListener('click', e => { if (e.target.closest('[data-book]')) { st.book = st.book ? '' : '1'; st.id = ''; render(); } else if (e.target.closest('[data-new]')) { st.new = st.new ? '' : (e.target.closest('[data-new]').dataset.new || '14'); st.id = ''; render(); } });
  $('#days').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (!b) return; st.day = st.day === b.dataset.day ? '' : b.dataset.day; st.id = ''; render(); });
  $('#exportCsv')?.addEventListener('click', exportCsv);
  $('#city').addEventListener('change', e => { st.city = e.target.value; st.id = ''; render(); });
  $('#cat').addEventListener('change', e => { st.cat = e.target.value; st.id = ''; render(); });
  $('#sort').addEventListener('change', e => { st.sort = e.target.value; if (st.sort === 'near' && !here) locate(); else render(); });
  $('#near').addEventListener('click', locate);
  $('#reset').addEventListener('click', () => { Object.assign(st, { q: '', c: '', city: '', cat: '', m: '', book: '', new: '', day: '', sort: 'rec', id: '', ids: [] }); render(); });
  $('#trayList')?.addEventListener('click', e => { const b = e.target.closest('[data-unpick]'); if (b) togglePick(b.dataset.unpick); });
  $('#traySend')?.addEventListener('click', sendPicks);
  $('#trayClear')?.addEventListener('click', () => { picks = []; savePicks(); render(true); });
  $('#list').addEventListener('click', e => { const b = e.target.closest('[data-share]'); if (b) share(b.dataset.share); const k = e.target.closest('[data-pick]'); if (k) togglePick(k.dataset.pick); });
  const sc = document.getElementById('scroller');
  const onScroll = () => {
    const el = getComputedStyle(sc).overflowY === 'auto' ? sc : document.documentElement;
    const bottom = (el === sc ? sc.scrollTop + sc.clientHeight : window.scrollY + window.innerHeight);
    if (current.length > shown && bottom > el.scrollHeight - 900) { shown += PAGE; render(true); }
  };
  sc.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
}

async function main() {
  readUrl();
  const d = await (await fetch('data.json', { cache: 'no-cache' })).json();
  DATA_UPDATED = d.updated || '';
  ALL = d.items.map((it, i) => ({ ...it, _i: i, _s: norm([it.name, it.city, it.country, it.cat, it.desc, it.info, it.addr, it.michelin].join(' ')) }));
  { const g = ALL.filter(it => it.ll).length; $("#near").title = `依離你多近排序（${ALL.length} 間中有 ${g} 間有位置，其餘排在最後）`; $("#near").setAttribute("aria-label", $("#near").title); }
  const nc = new Set(ALL.map(it => it.country)).size;
  $('#sub').textContent = `${ALL.length} 間餐廳・${nc} 個國家地區・米其林 ${ALL.filter(it => it.michelin).length} 間`;
  $('#updated').textContent = `資料更新：${d.updated}`;
  picks = [...new Set(loadPicks().map(byId).filter(Boolean).map(it => it.id))];
  bind();
  if (st.sort === 'near') st.sort = 'rec';
  render();
  if (st.id) document.getElementById('r-' + st.id)?.scrollIntoView({ block: 'center' });
}
main().catch(e => { $('#sub').textContent = '資料載入失敗，請重新整理'; console.error(e); });

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function exportCsv() {
  if (!current.length) return;
  const header = ['名稱', '國家', '城市', '分類', '米其林', '價格', '特色', '地址與營業時間', '營業日', '訂位網址', '電話', 'Google地圖', '緯度', '經度', '新增日期'];
  const rows = current.map(it => [it.name, it.country, it.city, it.cat, it.michelin || '', it.price || '', it.desc || '', it.info || [it.addr, it.hours].filter(Boolean).join('；'), daysLabel(it), it.book_url || '', it.tel || '', it.maps || '', it.ll ? it.ll[0] : '', it.ll ? it.ll[1] : '', it.added || '']);
  const csv = '\uFEFF' + [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `eats-mymaps-${DATA_UPDATED || 'export'}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
