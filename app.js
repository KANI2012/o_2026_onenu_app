'use strict';
/* いっしょにおもいで(本番版)。データは Supabase。メイン画面の画像は、ログインしてから非公開の保管場所から読み込みます。 */
var CFG = window.APP_CONFIG || {};
var NAMES = { omoide: ['おもいで', '--c-omoide'], iku: ['いきたいところ', '--c-iku'], mi: ['みたいもの', '--c-mi'], tabe: ['たべたいもの', '--c-tabe'], setei: ['せってい', '--c-iku'] };
var ASSET_FILES = ['bg-main.png', 'nb-top.png', 'nb-top-blank.png', 'nb-mid.png', 'nb-bottom.png', 'pencil.png', 'menu-pop.png', 'ic-shiori.png', 'ic-omoide.png', 'ic-iku.png', 'ic-mi.png', 'ic-tabe.png', 'btn-setting.png', 'om-haikei.png', 'om-seal.png', 'sec-iku.png', 'sec-blank.png', 'pencil-iku.png', 'pencil-mi.png', 'pencil-tabe.png'];
var i0; for (i0 = 0; i0 < 6; i0++) ASSET_FILES.push('om-k' + i0 + '.png', 'om-m' + i0 + '.png');
for (i0 = 0; i0 < 5; i0++) ASSET_FILES.push('dot-' + i0 + '.png');
var LIMIT = 1024 * 1024 * 1024, ASSET_BYTES = 3 * 1024 * 1024;

var sb = null, me = null, A = {}, assetBlobs = {};
var plans = [], lists = { iku: [], mi: [], tabe: [] }, store = {}, pidKey = {}, thumbUrls = {}, fullUrls = {};
var views = { login: document.getElementById('p-login'), home: document.getElementById('p-home'), section: document.getElementById('p-section') };
var bar = document.getElementById('bar'), rowsEl = document.getElementById('rows'), sheet = document.getElementById('sheet');
var noteEl = document.getElementById('note'), pwEl = document.getElementById('pw'), goBtn = document.querySelector('#f .go');
var lastFocus = null, editing = false, editTarget = null, curKind = 'shiori', delTimer = null, curSection = null, conn = 'idle';
var menu = document.getElementById('menu'), editbar = document.getElementById('editbar'), pencil = document.getElementById('pencil');
var delBtn = document.getElementById('a-del');

function show(name) {
  for (var k in views) views[k].hidden = (k !== name);
  bar.hidden = true; /* 上のバーは使わない(しおりへは下の丸、ログアウトはせってい) */
  window.scrollTo(0, 0);
}
function say(el, t) { el.textContent = t; }
function uuid() { return (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); })); }
function errText(e) { return (e && e.message) ? e.message : String(e); }
function offline() { return typeof navigator !== 'undefined' && navigator.onLine === false; }

/* ===== メイン画面の画像(非公開の保管場所から。ログイン後だけ) ===== */
var cacheName = function () { return 'shiori-private-v' + (CFG.ASSET_VERSION || 1); };
function cacheGet(n) { return (window.caches ? caches.open(cacheName()).then(function (c) { return c.match('/_a/' + n); }).then(function (r) { return r ? r.blob() : null; }) : Promise.resolve(null)).catch(function () { return null; }); }
function cachePut(n, blob) { try { if (window.caches) return caches.open(cacheName()).then(function (c) { return c.put('/_a/' + n, new Response(blob)); }).catch(function () {}); } catch (e) {} return Promise.resolve(); }
function loadAsset(n) {
  return cacheGet(n).then(function (b) {
    if (b) return b;
    return sb.storage.from('assets').download(n).then(function (r) { if (r.error) throw r.error; return cachePut(n, r.data).then(function () { return r.data; }); });
  }).then(function (b) { assetBlobs[n] = b; A[n] = URL.createObjectURL(b); });
}
function pool(items, n, fn) {
  var i = 0, done = 0, total = items.length;
  return new Promise(function (ok, ng) {
    var failed = false;
    function next() {
      if (failed) return; if (i >= total) { if (done === total) ok(); return; }
      var it = items[i++]; fn(it).then(function () { done++; next(); }, function (e) { failed = true; ng(e); });
    }
    for (var k = 0; k < Math.min(n, total); k++) next();
    if (!total) ok();
  });
}
function loadAssets() {
  var n = 0; say(noteEl, 'よみこみ中… 0/' + ASSET_FILES.length);
  return pool(ASSET_FILES, 6, function (f) { return loadAsset(f).then(function () { say(noteEl, 'よみこみ中… ' + (++n) + '/' + ASSET_FILES.length); }); });
}
function applyAssets() {
  var r = document.documentElement.style, i;
  r.setProperty('--u-bg', 'url("' + A['bg-main.png'] + '")'); r.setProperty('--u-nbmid', 'url("' + A['nb-mid.png'] + '")'); r.setProperty('--u-haikei', 'url("' + A['om-haikei.png'] + '")');
  for (i = 0; i < 6; i++) { r.setProperty('--mk' + i, 'url("' + A['om-k' + i + '.png'] + '")'); r.setProperty('--mm' + i, 'url("' + A['om-m' + i + '.png'] + '")'); }
  Array.prototype.forEach.call(document.querySelectorAll('img[data-a]'), function (im) { im.src = A[im.dataset.a]; });
}
function clearPrivate() {
  Object.keys(A).forEach(function (k) { URL.revokeObjectURL(A[k]); }); A = {}; assetBlobs = {};
  Object.keys(thumbUrls).forEach(function (k) { URL.revokeObjectURL(thumbUrls[k]); }); thumbUrls = {};
  Object.keys(fullUrls).forEach(function (k) { URL.revokeObjectURL(fullUrls[k]); }); fullUrls = {};
  var r = document.documentElement.style; ['--u-bg', '--u-nbmid', '--u-haikei', '--u-sec'].forEach(function (k) { r.removeProperty(k); });
  for (var i = 0; i < 6; i++) { r.removeProperty('--mk' + i); r.removeProperty('--mm' + i); }
  Array.prototype.forEach.call(document.querySelectorAll('img[data-a]'), function (im) { im.removeAttribute('src'); });
  try { if (window.caches) return caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('shiori-private') === 0; }).map(function (k) { return caches.delete(k); })); }).catch(function () {}); } catch (e) {}
  return Promise.resolve();
}

/* ===== ログイン(パスワードだけ。中では2人のどちらかのアカウントに当てはめる) ===== */
function setBusy(b) { goBtn.disabled = b; pwEl.disabled = b; }
function tryLogin(pw) {
  var accts = ((CFG.ACCOUNTS && CFG.ACCOUNTS.length) ? CFG.ACCOUNTS : ['anata@example.com', 'tomodachi@example.com']).slice(), res = { net: false };
  function one() {
    if (!accts.length) return Promise.resolve(null);
    return sb.auth.signInWithPassword({ email: accts.shift(), password: pw }).then(function (r) {
      if (!r.error && r.data && r.data.user) return r.data.user;
      if (r.error && !/invalid|credentials/i.test(r.error.message || '')) res.net = r.error.message || 'error';
      return one();
    });
  }
  return one().then(function (u) { if (u) return u; throw res.net ? new Error('net:' + res.net) : new Error('bad'); });
}
document.getElementById('f').addEventListener('submit', function (e) {
  e.preventDefault();
  var pw = pwEl.value;
  if (!pw) { say(noteEl, 'パスワードを入れてください'); return; }
  if (!sb) { say(noteEl, 'config.js の設定がまだです'); return; }
  if (offline()) { say(noteEl, 'ネットにつながっていません'); return; }
  setBusy(true); say(noteEl, '');
  tryLogin(pw).then(function () { pwEl.value = ''; return enter(); }).catch(function (err) {
    setBusy(false);
    say(noteEl, /^net:/.test(err.message) ? 'ログインできませんでした(' + err.message.slice(4) + ')' : (err.message === 'nomember' ? 'このアカウントは、まだ使えません。手順4の設定SQLをもう一度 Run してください' : (err.message === 'bad' ? 'パスワードがちがいます' : 'うまくいきませんでした: ' + errText(err))));
  });
});

function enter() {
  return sb.auth.getUser().then(function (r) {
    if (r.error || !r.data.user) throw new Error('session');
    me = r.data.user.id;
    return sb.rpc('is_member');
  }).then(function (r) {
    if (r.error || r.data !== true) { return sb.auth.signOut().then(function () { throw new Error(r.error ? 'net:' + r.error.message : 'nomember'); }); }
    return loadAssets();
  }).then(function () {
    applyAssets(); return fetchAll();
  }).then(function () {
    setBusy(false); say(noteEl, ''); subscribe(); show('home'); setView('shiori');
  });
}

/* ===== データの読み込み ===== */
var refreshing = false, again = false, refreshTimer = null;
function fetchAll() {
  return Promise.all([
    sb.from('items').select('*').order('created_at', { ascending: true }),
    sb.from('photos').select('*'),
    sb.from('stickers').select('*')
  ]).then(function (rs) {
    rs.forEach(function (r) { if (r.error) throw r.error; });
    var items = rs[0].data, photos = rs[1].data, stk = rs[2].data;
    plans = []; lists = { iku: [], mi: [], tabe: [] };
    items.forEach(function (r) {
      var p = { id: r.id, t: r.time || '', w: r.title, m: r.memo || '', own: r.owner === me };
      if (r.kind === 'shiori') plans.push(p); else if (lists[r.kind]) lists[r.kind].push(p);
    });
    var oldKeys = Object.keys(store), next = {}, pk = {}, need = [];
    photos.forEach(function (r) {
      var key = Math.floor(r.slot / 6) + ':' + (r.slot % 6);
      next[key] = { id: r.id, own: r.owner === me, bytes: r.bytes || 0, path: r.path, tpath: r.thumb_path, thumbUrl: thumbUrls[r.thumb_path] || null, fullUrl: null };
      pk[r.id] = key; if (!thumbUrls[r.thumb_path]) need.push(r.thumb_path);
    });
    return pool(need, 6, function (tp) {
      return sb.storage.from('photos').download(tp).then(function (d) { if (d.error) throw d.error; thumbUrls[tp] = URL.createObjectURL(d.data); });
    }).then(function () {
      Object.keys(next).forEach(function (k) { next[k].thumbUrl = thumbUrls[next[k].tpath]; });
      store = next; pidKey = pk;
      stickers = stk.map(function (r) { return pidKey[r.photo_id] ? { id: ++stkSeq, sid: r.id, key: pidKey[r.photo_id], mk: r.mk, ar: r.ar, w: r.w, cx: r.cx, cy: r.cy, rot: r.rot } : null; }).filter(Boolean);
      renderAll();
    });
  });
}
function refresh() {
  if (!me) return Promise.resolve();
  if (refreshing) { again = true; return Promise.resolve(); }
  refreshing = true;
  return fetchAll().catch(function (e) { say(omStatus, 'よみこめませんでした'); }).then(function () { refreshing = false; if (again) { again = false; refresh(); } });
}
function softRefresh() { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, 250); }
var channel = null;
function subscribe() {
  if (channel) return;
  channel = sb.channel('shiori-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, softRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'photos' }, softRefresh)
    .subscribe(function (status) { conn = status; updateConn(); if (status === 'SUBSCRIBED') softRefresh(); });
}
window.addEventListener('online', function () { updateConn(); refresh(); });
window.addEventListener('offline', updateConn);
document.addEventListener('visibilitychange', function () { if (!document.hidden && me) softRefresh(); });
function updateConn() {
  var el = document.getElementById('set-conn'); if (!el) return;
  var ok = !offline() && (conn === 'SUBSCRIBED');
  el.innerHTML = ''; var d = document.createElement('i'); d.className = 'dot'; if (!ok) d.style.background = '#d9a441'; el.appendChild(d);
  el.appendChild(document.createTextNode(ok ? 'つながっています' : (offline() ? 'つながっていません' : 'つなぎなおしています')));
}
function fmt(b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(b / 1024)) + 'KB'; }
function updateMeter() {
  var used = ASSET_BYTES + Object.keys(store).reduce(function (n, k) { return n + store[k].bytes; }, 0);
  document.getElementById('set-used').textContent = fmt(used) + ' / 1GB';
  document.getElementById('set-fill').style.width = Math.max(1, Math.min(100, used / LIMIT * 100)).toFixed(1) + '%';
}
function renderAll() { render(); renderList(); if (typeof view !== 'undefined' && view === 'omoide') renderPhotos(); else renderStickers(); updateMeter(); updateConn(); }

/* ===== しおり ===== */
function render() {
  if (typeof clampStickers === 'function') setTimeout(clampStickers, 0);
  plans.sort(function (a, b) { return (a.t || '99:99') < (b.t || '99:99') ? -1 : (a.t || '99:99') > (b.t || '99:99') ? 1 : 0; });
  rowsEl.textContent = '';
  plans.forEach(function (p) {
    var row = document.createElement('div'); row.className = 'row'; row.setAttribute('role', 'listitem');
    var t = document.createElement('div'); t.className = 'time'; t.textContent = p.t || '—';
    var w = document.createElement('div'); w.className = 'what';
    var line = document.createElement('div'); line.className = 'title';
    var s1 = document.createElement('span'); s1.textContent = p.w; line.appendChild(s1);
    if (editing) {
      var mk = document.createElement('span'); mk.className = 'mark'; mk.textContent = '直す'; line.appendChild(mk);
      row.classList.add('editable'); row.tabIndex = 0; row.setAttribute('role', 'button');
      row.setAttribute('aria-label', (p.t || '') + ' ' + p.w + ' を直す');
      row.addEventListener('click', function () { openSheet(p, 'shiori'); });
      row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSheet(p, 'shiori'); } });
    }
    w.appendChild(line);
    if (p.m) { var m = document.createElement('div'); m.className = 'memo'; m.textContent = p.m; w.appendChild(m); }
    row.appendChild(t); row.appendChild(w); rowsEl.appendChild(row);
  });
}
function setMenu(on) { menu.hidden = !on; pencil.setAttribute('aria-expanded', on ? 'true' : 'false'); }
function setEditing(on) { editing = on; setMenu(false); editbar.hidden = !on; render(); }
function resetDel() { clearTimeout(delTimer); delBtn.classList.remove('confirm'); delBtn.textContent = '消す'; }
function openSheet(p, kind) {
  lastFocus = document.activeElement; editTarget = p || null; curKind = kind;
  document.getElementById('add').reset(); document.getElementById('a-err').textContent = '';
  var label = kind === 'shiori' ? 'よてい' : NAMES[kind][0];
  document.getElementById('add-h').textContent = label + (p ? 'を直す' : 'を足す');
  document.getElementById('a-ok').textContent = p ? '直す' : '足す';
  document.querySelector('label[for="a-time"]').hidden = (kind !== 'shiori');
  document.getElementById('a-what').classList.toggle('two', kind !== 'shiori');
  var lw = document.querySelector('label[for="a-what"]'), lm = document.querySelector('label[for="a-memo"]'), sh = (kind === 'shiori');
  lw.firstChild.nodeValue = sh ? '内容' : '左の枠（なまえ）'; lm.firstChild.nodeValue = sh ? 'ひとことメモ' : '右の枠（くわしく・リンク）';
  document.getElementById('a-what').placeholder = sh ? '例：駅で待ち合わせ' : '例：公園'; document.getElementById('a-memo').placeholder = sh ? '例：改札の外で' : '例：東京都杉並区　お弁当もっていく　https://…';
  if (p) { document.getElementById('a-time').value = p.t || ''; document.getElementById('a-what').value = p.w; document.getElementById('a-memo').value = p.m || ''; }
  delBtn.hidden = !(p && p.own);
  var note = document.getElementById('a-note'); note.textContent = (kind === 'shiori' ? '友達が足した予定' : '友達が足したもの') + 'なので、直すだけできます'; note.hidden = !(p && !p.own);
  resetDel(); sheet.hidden = false;
  document.getElementById(kind === 'shiori' ? 'a-time' : 'a-what').focus();
}
function closeSheet() { sheet.hidden = true; resetDel(); if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus(); }
function failMsg(el, e) { el.textContent = offline() ? 'ネットにつながっていません' : 'うまくいきませんでした。もう一度ためしてください'; if (window.console) console.warn(e); }
document.getElementById('add').addEventListener('submit', function (e) {
  e.preventDefault();
  var what = document.getElementById('a-what').value.trim(); if (curKind === 'shiori') what = what.replace(/\s*\n+\s*/g, ' ');
  var err = document.getElementById('a-err'), ok = document.getElementById('a-ok');
  if (!what) { err.textContent = '内容を入れてください'; document.getElementById('a-what').focus(); return; }
  var vals = { title: what, memo: document.getElementById('a-memo').value.trim() || null, time: curKind === 'shiori' ? (document.getElementById('a-time').value || null) : null };
  ok.disabled = true;
  var q = editTarget ? sb.from('items').update(vals).eq('id', editTarget.id) : sb.from('items').insert(Object.assign({ kind: curKind }, vals));
  q.then(function (r) {
    ok.disabled = false; if (r.error) throw r.error;
    closeSheet(); return refresh();
  }).catch(function (x) { ok.disabled = false; failMsg(err, x); });
});
delBtn.addEventListener('click', function () {
  if (!delBtn.classList.contains('confirm')) {
    delBtn.classList.add('confirm'); delBtn.textContent = 'もう一度おすと消えます';
    clearTimeout(delTimer); delTimer = setTimeout(resetDel, 3500); return;
  }
  var t = editTarget; if (!t) return;
  sb.from('items').delete().eq('id', t.id).then(function (r) { if (r.error) throw r.error; closeSheet(); return refresh(); })
    .catch(function (x) { failMsg(document.getElementById('a-err'), x); resetDel(); });
});
document.getElementById('a-what').addEventListener('keydown', function (e) { if (e.key === 'Enter' && curKind === 'shiori') { e.preventDefault(); document.getElementById('a-ok').click(); } });
document.getElementById('a-what').addEventListener('input', function () { var l = this.value.split('\n'); if (l.length > 2) this.value = l.slice(0, 2).join('\n'); });
document.getElementById('a-cancel').addEventListener('click', closeSheet);
sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
pencil.addEventListener('click', function () { if (editing) setEditing(false); else setMenu(menu.hidden); });
document.getElementById('m-add').addEventListener('click', function () { setMenu(false); openSheet(null, 'shiori'); });
document.getElementById('m-edit').addEventListener('click', function () { setEditing(true); });
document.getElementById('m-done').addEventListener('click', function () { setEditing(false); pencil.focus(); });
document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target) && !pencil.contains(e.target)) setMenu(false); });
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  if (!sheet.hidden) closeSheet(); else if (!menu.hidden) setMenu(false); else if (!slMenu.hidden) slSetMenu(false);
});

/* ===== いきたいところ・みたいもの・たべたいもの ===== */
var slEditing = false, selId = null, URL_RE = /https?:\/\/[^\s<>"']+/;
function renderList() {
  var rows = document.getElementById('l-rows'), card = document.getElementById('sl-card'); rows.textContent = '';
  var arr = (curSection && lists[curSection]) || [], sel = null;
  arr.forEach(function (p) { if (p.id === selId) sel = p; });
  if (slEditing) sel = null;
  if (!sel) selId = null;
  if (!arr.length) { var e = document.createElement('p'); e.className = 'sl-empty'; e.textContent = '右上のえんぴつで足してね'; rows.appendChild(e); }
  arr.forEach(function (p) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'srow'; b.setAttribute('role', 'listitem');
    b.setAttribute('aria-pressed', p.id === selId ? 'true' : 'false'); b.textContent = p.w;
    if (slEditing) { b.classList.add('editable'); b.addEventListener('click', function () { openSheet(p, curSection); }); }
    else b.addEventListener('click', function () { selId = (selId === p.id) ? null : p.id; renderList(); });
    rows.appendChild(b);
  });
  card.hidden = !sel;
  if (sel) {
    var mt = sel.m || '', um = mt.match(URL_RE), link = document.getElementById('sl-link');
    document.getElementById('sl-ct').textContent = sel.w;
    document.getElementById('sl-cm').textContent = um ? mt.replace(um[0], '').replace(/\n{3,}/g, '\n\n').trim() : mt;
    if (um) { link.href = um[0]; link.hidden = false; } else { link.removeAttribute('href'); link.hidden = true; }
    card.classList.toggle('has-link', !!um);

  }
}
var slMenu = document.getElementById('sl-menu'), slBar = document.getElementById('sl-editbar'), slPencil = document.getElementById('sl-pencil');
function slSetMenu(on) { slMenu.hidden = !on; slPencil.setAttribute('aria-expanded', on ? 'true' : 'false'); }
function slSetEditing(on) { slEditing = on; slSetMenu(false); slBar.hidden = !on; renderList(); }
slPencil.addEventListener('click', function () { if (slEditing) slSetEditing(false); else slSetMenu(slMenu.hidden); });
document.getElementById('sm-add').addEventListener('click', function () { slSetMenu(false); if (curSection) openSheet(null, curSection); });
document.getElementById('sm-edit').addEventListener('click', function () { slSetEditing(true); });
document.getElementById('sm-done').addEventListener('click', function () { slSetEditing(false); slPencil.focus(); });
document.addEventListener('click', function (e) { if (!slMenu.hidden && !slMenu.contains(e.target) && !slPencil.contains(e.target)) slSetMenu(false); });

document.querySelectorAll('.ic[data-k]').forEach(function (b) {
  b.addEventListener('click', function () {
    var k = b.dataset.k;
    if (k === 'shiori') { show('home'); setView('shiori'); return; }
    if (k === 'omoide') { show('home'); omPage = 0; setView('omoide'); return; }
    var n = NAMES[k], h = document.getElementById('s-title');
    h.textContent = n[0]; h.style.setProperty('--c', 'var(' + n[1] + ')');
    var isSet = k === 'setei', sec = document.getElementById('section');
    sec.classList.toggle('is-set', isSet); sec.classList.toggle('is-list', !isSet);
    document.getElementById('setlist').hidden = !isSet;
    curSection = isSet ? null : k; selId = null; slEditing = false; slMenu.hidden = true; slBar.hidden = true; document.getElementById('s-note').textContent = '';
    document.getElementById('p-section').style.setProperty('--c', 'var(' + n[1] + ')');
    var stg = document.querySelector('#p-section .stage'); stg.classList.toggle('sl-on', !isSet); stg.classList.toggle('sl-baked', k === 'iku');
    if (!isSet) stg.style.setProperty('--u-sec', 'url("' + A[k === 'iku' ? 'sec-iku.png' : 'sec-blank.png'] + '")');
    document.getElementById('sl').hidden = isSet; document.getElementById('sl-pencil').hidden = isSet;
    if (!isSet && A['pencil-' + k + '.png']) document.querySelector('#sl-pencil img').src = A['pencil-' + k + '.png'];
    document.querySelectorAll('#p-section .ic').forEach(function (x) { if (x.dataset.k === k) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    if (!isSet) renderList(); else { updateMeter(); updateConn(); }
    show('section');
  });
});


/* ===== おもいで ===== */
var omBody = document.getElementById('om-body'), omGrid = document.getElementById('om-grid'), omStatus = document.getElementById('om-status');
var nbShiori = document.getElementById('nb-shiori'), nbOmoide = document.getElementById('nb-omoide');
var toShiori = document.getElementById('to-shiori'), view = 'shiori';
var TPL = [
  [ { img: 'om-k0.png', mk: 'mk0', x: 708, y: 1399, w: 716, h: 715 }, { img: 'om-k1.png', mk: 'mk1', x: 1574, y: 1449, w: 771, h: 780 }, { img: 'om-k2.png', mk: 'mk2', x: 661, y: 2240, w: 611, h: 612 },
    { img: 'om-k3.png', mk: 'mk3', x: 1610, y: 2365, w: 643, h: 753 }, { img: 'om-k4.png', mk: 'mk4', x: 657, y: 2910, w: 927, h: 942 }, { img: 'om-k5.png', mk: 'mk5', x: 1698, y: 3316, w: 646, h: 624 } ],
  [ { img: 'om-m0.png', mk: 'mm0', x: 654, y: 1411, w: 773, h: 773 }, { img: 'om-m1.png', mk: 'mm1', x: 1535, y: 1411, w: 773, h: 773 },
    { img: 'om-m2.png', mk: 'mm2', x: 649, y: 2276, w: 773, h: 773 }, { img: 'om-m3.png', mk: 'mm3', x: 1530, y: 2276, w: 773, h: 773 },
    { img: 'om-m4.png', mk: 'mm4', x: 649, y: 3142, w: 773, h: 773 }, { img: 'om-m5.png', mk: 'mm5', x: 1530, y: 3142, w: 773, h: 773 } ]
];
var omPage = 0, pages = 5;
var DOTS = [ { x: 762, w: 135, h: 130 }, { x: 976, w: 106, h: 105 }, { x: 1160, w: 136, h: 130 }, { x: 1374, w: 106, h: 105 }, { x: 1559, w: 135, h: 130 } ];
function tplOf(p) { return TPL[p % TPL.length]; }
var pickTarget = null, pickReplace = false, dotsEl = document.getElementById('pg-dots');
function renderDots() {
  dotsEl.textContent = '';
  DOTS.forEach(function (d, p) {
    var u = 100 / 2457, b = document.createElement('button'); b.type = 'button'; b.className = 'dotbtn'; b.setAttribute('role', 'tab');
    b.setAttribute('aria-label', (p + 1) + 'ページ目'); b.setAttribute('aria-selected', p === omPage ? 'true' : 'false');
    var cx = (d.x + d.w / 2) * u, cy = 4210 * u;
    b.style.left = (cx - 4.2).toFixed(3) + 'cqw'; b.style.top = (cy - 4.2).toFixed(3) + 'cqw';
    var im = document.createElement('img'); im.src = A['dot-' + p + '.png'] || ''; im.alt = ''; im.style.width = (d.w * u).toFixed(3) + 'cqw'; im.style.left = (4.2 - d.w * u / 2).toFixed(3) + 'cqw'; im.style.top = (4.2 - d.h * u / 2).toFixed(3) + 'cqw';
    b.appendChild(im); b.addEventListener('click', function () { goPage(p); }); dotsEl.appendChild(b);
  });
}
var PLUS = '<svg class="plus" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5v15M4.5 12h15" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
function renderPhotos(dir) {
  omPage = Math.max(0, Math.min(omPage, pages - 1));
  omGrid.textContent = '';
  tplOf(omPage).forEach(function (sl, k) {
    var key = omPage + ':' + k, p = store[key], b = document.createElement('button'), u = 100 / 2457;
    b.type = 'button'; b.className = 'ph flat' + (p ? '' : ' empty'); b.setAttribute('role', 'listitem');
    b.setAttribute('aria-label', p ? '写真を見る' : '写真を入れる');
    b.style.left = (sl.x * u).toFixed(3) + 'cqw'; b.style.top = (sl.y * u).toFixed(3) + 'cqw';
    b.style.width = (sl.w * u).toFixed(3) + 'cqw'; b.style.height = (sl.h * u).toFixed(3) + 'cqw'; b.style.setProperty('--r', '0deg');
    b.style.setProperty('--mk', 'var(--' + sl.mk + ')');
    var im = document.createElement('img'); im.alt = ''; im.decoding = 'async';
    if (p) { im.src = p.thumbUrl; im.style.objectFit = 'cover'; } else im.src = A[sl.img];
    b.appendChild(im);
    b.addEventListener('click', function () { if (store[key]) openPhoto(key); else choose({ page: omPage, slot: k }, false); });
    omGrid.appendChild(b);
  });
  renderDots();
  if (dir) { omGrid.style.setProperty('--fx', (dir > 0 ? 4 : -4) + 'cqw'); omGrid.classList.remove('flip'); void omGrid.offsetWidth; omGrid.classList.add('flip'); }
}
function choose(target, replace) { pickTarget = target; pickReplace = replace; var inp = document.getElementById('om-pick'); inp.multiple = !replace; inp.click(); }
function goPage(n) { var t = Math.max(0, Math.min(n, pages - 1)); if (t === omPage) return; var d = t > omPage ? 1 : -1; omPage = t; renderPhotos(d); }
  (function () {
    var x0 = null, y0 = 0;
    omBody.addEventListener('touchstart', function (e) { var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
    omBody.addEventListener('touchend', function (e) {
      if (x0 === null) return; var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dy) < 40) goPage(omPage + (dx < 0 ? 1 : -1));
    }, { passive: true });
  })();


  function loadBitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return viaImg(file); });
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (ok, ng) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); ok(im); };
      im.onerror = function () { URL.revokeObjectURL(u); ng(new Error('read')); };
      im.src = u;
    });
  }
  function toBlob(c, q) { return new Promise(function (ok, ng) { c.toBlob(function (b) { b ? ok(b) : ng(new Error('blob')); }, 'image/jpeg', q); }); }
  function compress(file) {
    return loadBitmap(file).then(function (bm) {
      var w = bm.width, h = bm.height, k = Math.min(1, 1280 / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
      var side = Math.min(w, h), t = document.createElement('canvas'); t.width = t.height = 480;
      var tx = t.getContext('2d'); tx.drawImage(bm, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 480, 480);
      if (bm.close) bm.close();
      return Promise.all([toBlob(c, 0.8), toBlob(t, 0.8)]);
    });
  }

function slotOf(key) { var k = key.split(':'); return Number(k[0]) * 6 + Number(k[1]); }
function upload(path, blob) { return sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false }).then(function (r) { if (r.error) throw r.error; }); }
function removeFiles(paths) { return sb.storage.from('photos').remove(paths).then(function () {}, function () {}); }

function handleFiles(list, start, replace) {
  var files = Array.prototype.filter.call(list, function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name); });
  if (!files.length) { omStatus.textContent = '写真のファイルを選んでください'; return; }
  if (offline()) { omStatus.textContent = 'ネットにつながっていません'; return; }
  if (replace) files = files.slice(0, 1);
  var done = 0, failed = 0, full = 0, taken = 0, pg = start.page, sl = start.slot, firstPage = -1;
  function nextEmpty() {
    while (true) {
      if (sl >= tplOf(pg).length) { pg++; sl = 0; if (pg >= pages) return false; continue; }
      if (!store[pg + ':' + sl]) return true;
      sl++;
    }
  }
  omStatus.textContent = '小さくしています… 0/' + files.length;
  files.reduce(function (chain, f) {
    return chain.then(function () {
      return compress(f).then(function (r) {
        var key, old = null;
        if (replace) { key = pg + ':' + sl; old = store[key]; if (!old || !old.own) { failed++; return; } }
        else { if (!nextEmpty()) { full++; return; } key = pg + ':' + sl; sl++; }
        var id = uuid(), path = me + '/' + id + '.jpg', tpath = me + '/' + id + '_t.jpg', bytes = r[0].size + r[1].size;
        return upload(path, r[0]).then(function () { return upload(tpath, r[1]); }).then(function () {
          if (old) return sb.from('photos').update({ path: path, thumb_path: tpath, bytes: bytes }).eq('id', old.id).select().then(function (x) { if (x.error) throw x.error; if (!x.data.length) throw new Error('denied'); return removeFiles([old.path, old.tpath]); });
          return sb.from('photos').insert({ id: id, slot: slotOf(key), path: path, thumb_path: tpath, bytes: bytes }).then(function (x) { if (x.error) throw x.error; });
        }).then(function () { done++; if (firstPage < 0) firstPage = Number(key.split(':')[0]); }, function (e) {
          removeFiles([path, tpath]); if (e && e.code === '23505') taken++; else failed++;
        });
      }, function () { failed++; }).then(function () { omStatus.textContent = '小さくしています… ' + (done + failed + taken + full) + '/' + files.length; });
    });
  }, Promise.resolve()).then(function () { return refresh(); }).then(function () {
    if (done && firstPage >= 0 && firstPage !== omPage) { var d = firstPage > omPage ? 1 : 0; omPage = firstPage; renderPhotos(d); }
    var msg = [];
    if (full) msg.push('5ページがいっぱいです。' + full + '枚は入れられませんでした');
    if (taken) msg.push('友達が先に入れた場所がありました。もう一度ためしてください');
    if (failed) msg.push(failed + '枚は入れられませんでした');
    omStatus.textContent = msg.join(' ');
  });
}

var pvBtn = document.getElementById('pv-del'), pvTimer = null, pvKey = null, pvLast = null;
function resetPv() { clearTimeout(pvTimer); pvBtn.classList.remove('confirm'); pvBtn.textContent = '消す'; }
function openPhoto(key) {
  var p = store[key]; if (!p) return;
  pvKey = key; pvLast = document.activeElement; resetPv();
  var img = document.getElementById('pv-img'); img.src = fullUrls[p.path] || p.thumbUrl;
  pvBtn.hidden = !p.own; document.getElementById('pv-note').hidden = p.own; document.getElementById('pv-replace').hidden = !p.own;
  document.getElementById('pv').hidden = false; document.getElementById('pv-close').focus();
  if (!fullUrls[p.path]) sb.storage.from('photos').download(p.path).then(function (d) {
    if (d.error) return; fullUrls[p.path] = URL.createObjectURL(d.data); if (pvKey === key && !document.getElementById('pv').hidden) img.src = fullUrls[p.path];
  });
}
function closePhoto() { document.getElementById('pv').hidden = true; resetPv(); if (pvLast && pvLast.focus && document.contains(pvLast)) pvLast.focus(); }
pvBtn.addEventListener('click', function () {
  if (!pvBtn.classList.contains('confirm')) { pvBtn.classList.add('confirm'); pvBtn.textContent = 'もう一度おすと消えます'; pvTimer = setTimeout(resetPv, 3000); return; }
  var p = store[pvKey]; if (!p) return;
  pvBtn.disabled = true;
  sb.storage.from('photos').remove([p.path, p.tpath]).then(function (r) { if (r.error) throw r.error; return sb.from('photos').delete().eq('id', p.id); })
    .then(function (r) { pvBtn.disabled = false; if (r.error) throw r.error; closePhoto(); return refresh(); })
    .catch(function (e) { pvBtn.disabled = false; resetPv(); document.getElementById('pv-note').hidden = false; document.getElementById('pv-note').textContent = 'うまくいきませんでした。もう一度ためしてください'; });
});
document.getElementById('pv-replace').addEventListener('click', function () { var k = pvKey.split(':'); closePhoto(); choose({ page: Number(k[0]), slot: Number(k[1]) }, true); });
document.getElementById('pv-close').addEventListener('click', closePhoto);
document.getElementById('pv').addEventListener('click', function (e) { if (e.target === this) closePhoto(); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !document.getElementById('pv').hidden) closePhoto(); });
document.getElementById('om-pick').addEventListener('change', function () { if (this.files && this.files.length && pickTarget) handleFiles(this.files, pickTarget, pickReplace); this.value = ''; });

  /* ===== シール: おもいでの写真を、メイン画面に自由に貼る(見本では、このページを開いている間だけ残ります) ===== */
  var stkLayer = document.getElementById('stk-layer'), stage = document.querySelector('#p-home .stage'), stripEl = document.querySelector('#p-home .strip');
  var stickers = [], stkSeq = 0, stkSel = null, ptrs = {}, gest = null;
  function unitPx() { return stage.clientWidth / 100; }
  function limitBottom() { return stripEl.offsetTop / unitPx() - 1; } /* 下の丸いアイコンより上まで */
  function halfOf(st) { var h = st.w / st.ar, t = st.rot * Math.PI / 180, c = Math.abs(Math.cos(t)), n = Math.abs(Math.sin(t)); return { x: (st.w * c + h * n) / 2 + 3.2, y: (st.w * n + h * c) / 2 + 3.2 }; } /* +3.2 は、はがす・大きさの丸ボタンが画面の外に出ない余白 */
  function fitStk(st) {
    var mb = limitBottom(), hf = halfOf(st), g = 0;
    while ((hf.x * 2 > 100 || hf.y * 2 > mb) && st.w > 8 && g++ < 60) { st.w *= 0.97; hf = halfOf(st); }
    st.w = Math.max(8, Math.min(st.w, 90)); hf = halfOf(st);
    st.cx = Math.max(hf.x, Math.min(100 - hf.x, st.cx)); st.cy = Math.max(hf.y, Math.min(mb - hf.y, st.cy));
  }
  function stkById(id) { for (var i = 0; i < stickers.length; i++) if (stickers[i].id === id) return stickers[i]; return null; }
  function applyStk(st) {
    var el = stkLayer.querySelector('[data-id="' + st.id + '"]'); if (!el) return;
    el.style.left = st.cx.toFixed(2) + 'cqw'; el.style.top = st.cy.toFixed(2) + 'cqw'; el.style.width = st.w.toFixed(2) + 'cqw';
    el.style.transform = 'translate(-50%, -50%) rotate(' + st.rot.toFixed(1) + 'deg)';
  }
  function clampStickers() { if (!stage || !stickers.length) return; stickers.forEach(function (st) { fitStk(st); applyStk(st); }); }
  function selectStk(id) {
    stkSel = id;
    Array.prototype.forEach.call(stkLayer.children, function (el) { el.classList.toggle('sel', el.dataset.id === String(id)); });
    var el = id && stkLayer.querySelector('[data-id="' + id + '"]');
    if (el && el !== stkLayer.lastChild) { var had = document.activeElement === el; stkLayer.appendChild(el); if (had) el.focus(); } /* 選んだシールを一番上に */
    var i = stickers.indexOf(stkById(id)); if (i >= 0) stickers.push(stickers.splice(i, 1)[0]);
  }
  function removeStk(id) { var gone = stkById(id); if (gone) deleteSticker(gone); stickers = stickers.filter(function (s) { return s.id !== id; }); if (stkSel === id) stkSel = null; renderStickers(); }
  function renderStickers() {
    if (!stkLayer) return;
    stkLayer.textContent = '';
    stickers = stickers.filter(function (st) { return store[st.key]; });
    stickers.forEach(function (st) {
      var el = document.createElement('div'); el.className = 'stk' + (st.id === stkSel ? ' sel' : ''); el.dataset.id = st.id; el.tabIndex = 0;
      el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'シール(矢印で動かす、+と-で大きさ、[と]で傾き、Deleteではがす)');
      el.style.aspectRatio = String(st.ar);
      var face = document.createElement('div'); face.className = 'face';
      var sh = document.createElement('span'); sh.className = 'sh';
      if (st.mk != null) { var m = 'var(--' + st.mk + ') center / 100% 100% no-repeat'; sh.style.webkitMask = m; sh.style.mask = m; }
      else { sh.style.clipPath = 'url(#cp' + st.shape + ')'; sh.style.webkitClipPath = 'url(#cp' + st.shape + ')'; }
      var img = document.createElement('img'); img.src = store[st.key].thumbUrl; img.alt = ''; img.draggable = false;
      sh.appendChild(img); face.appendChild(sh); el.appendChild(face);
      var x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.setAttribute('aria-label', 'はがす');
      x.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
      x.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      x.addEventListener('click', function (e) { e.stopPropagation(); removeStk(st.id); });
      var hd = document.createElement('span'); hd.className = 'hd'; hd.setAttribute('aria-hidden', 'true');
      hd.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M5 19L19 5M12 5h7v7M12 19H5v-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      el.appendChild(x); el.appendChild(hd); stkLayer.appendChild(el);
      el.addEventListener('keydown', function (e) {
        var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], ch = true;
        if (d) { st.cx += d[0]; st.cy += d[1]; } else if (e.key === '+' || e.key === '=') st.w *= 1.06; else if (e.key === '-') st.w /= 1.06;
        else if (e.key === '[') st.rot -= 5; else if (e.key === ']') st.rot += 5;
        else if (e.key === 'Delete' || e.key === 'Backspace') { removeStk(st.id); e.preventDefault(); return; } else ch = false;
        if (ch) { e.preventDefault(); selectStk(st.id); fitStk(st); applyStk(st); queueSave(st); }
      });
      applyStk(st);
    });
  }
  function ctr(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  stkLayer.addEventListener('pointerdown', function (e) {
    var el = e.target.closest('.stk'); if (!el) return;
    var st = stkById(Number(el.dataset.id)); if (!st) return;
    if (stkSel !== st.id) selectStk(st.id);
    el = stkLayer.querySelector('[data-id="' + st.id + '"]');
    e.preventDefault();
    if (e.target.closest('.hd')) {
      var c = ctr(el); ptrs = {};
      gest = { mode: 'handle', st: st, id: e.pointerId, a0: Math.atan2(e.clientY - c.y, e.clientX - c.x), d0: Math.hypot(e.clientX - c.x, e.clientY - c.y) || 1, rot0: st.rot, w0: st.w };
      try { el.setPointerCapture(e.pointerId); } catch (x) {} return;
    }
    if (gest && gest.st !== st) return;
    ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { el.setPointerCapture(e.pointerId); } catch (x) {}
    startBase(st);
  });
  function startBase(st) {
    var ids = Object.keys(ptrs);
    if (ids.length >= 2) {
      var a = ptrs[ids[0]], b = ptrs[ids[1]];
      gest = { mode: 'pinch', st: st, d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x), w0: st.w, rot0: st.rot, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cx0: st.cx, cy0: st.cy };
    } else if (ids.length === 1) {
      var p = ptrs[ids[0]]; gest = { mode: 'move', st: st, sx: p.x, sy: p.y, cx0: st.cx, cy0: st.cy };
    } else gest = null;
  }
  /* 2本目の指は、シールの外に置いてもよい */
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.stk')) return;
    if (gest && gest.st && gest.mode !== 'handle' && Object.keys(ptrs).length === 1) { ptrs[e.pointerId] = { x: e.clientX, y: e.clientY }; startBase(gest.st); return; }
    if (stkSel) selectStk(null);
  });
  document.addEventListener('pointermove', function (e) {
    if (!gest) return; var st = gest.st, u = unitPx();
    if (gest.mode === 'handle') {
      if (e.pointerId !== gest.id) return;
      var el = stkLayer.querySelector('[data-id="' + st.id + '"]'); if (!el) return; var c = ctr(el);
      st.rot = gest.rot0 + (Math.atan2(e.clientY - c.y, e.clientX - c.x) - gest.a0) * 180 / Math.PI;
      st.w = gest.w0 * (Math.hypot(e.clientX - c.x, e.clientY - c.y) / gest.d0);
    } else {
      if (!ptrs[e.pointerId]) return; ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (gest.mode === 'move') { st.cx = gest.cx0 + (e.clientX - gest.sx) / u; st.cy = gest.cy0 + (e.clientY - gest.sy) / u; }
      else {
        var ids = Object.keys(ptrs), a = ptrs[ids[0]], b = ptrs[ids[1]]; if (!a || !b) return;
        st.w = gest.w0 * Math.hypot(b.x - a.x, b.y - a.y) / gest.d0;
        st.rot = gest.rot0 + (Math.atan2(b.y - a.y, b.x - a.x) - gest.a0) * 180 / Math.PI;
        st.cx = gest.cx0 + ((a.x + b.x) / 2 - gest.mx) / u; st.cy = gest.cy0 + ((a.y + b.y) / 2 - gest.my) / u;
      }
    }
    fitStk(st); applyStk(st);
  });
  function endPtr(e) {
    if (!gest) return;
    if (gest.mode === 'handle') { if (e.pointerId === gest.id) { queueSave(gest.st); gest = null; } return; }
    if (!ptrs[e.pointerId]) return; delete ptrs[e.pointerId];
    if (Object.keys(ptrs).length) startBase(gest.st); else { queueSave(gest.st); gest = null; }
  }
  document.addEventListener('pointerup', endPtr); document.addEventListener('pointercancel', endPtr);
  window.addEventListener('resize', clampStickers);


/* シールの保存(自分のだけ。相手には見えません) */
var saveTimers = {};
function queueSave(st) {
  if (!st || !st.sid) return; clearTimeout(saveTimers[st.sid]);
  saveTimers[st.sid] = setTimeout(function () { saveSticker(st); }, 500);
}
function saveSticker(st) {
  var p = store[st.key]; if (!p || !me) return;
  sb.from('stickers').upsert({ id: st.sid, photo_id: p.id, mk: st.mk, ar: st.ar, w: st.w, cx: st.cx, cy: st.cy, rot: st.rot }).then(function (r) { if (r.error && window.console) console.warn(r.error.message); });
}
function deleteSticker(st) { clearTimeout(saveTimers[st.sid]); if (st.sid) sb.from('stickers').delete().eq('id', st.sid).then(function () {}); }

document.getElementById('pv-stick').addEventListener('click', function () {
  var k = pvKey.split(':'), sl = tplOf(Number(k[0]))[Number(k[1])]; if (!sl) return;
  var st = { id: ++stkSeq, sid: uuid(), key: pvKey, mk: sl.mk, ar: sl.w / sl.h, w: Math.min(34, sl.w * 100 / 2457 * 0.95), cx: 50, cy: 66, rot: 0 };
  fitStk(st); stickers.push(st); stkSel = st.id; closePhoto(); setView('shiori'); omStatus.textContent = ''; saveSticker(st);
});

function setView(v) {
  view = v; var om = v === 'omoide';
  if (om) { setEditing(false); setMenu(false); }
  if (stage) stage.classList.toggle('om', om);
  nbShiori.hidden = om; nbOmoide.hidden = !om; pencil.hidden = om; toShiori.hidden = !om;
  if (om) renderPhotos();
  stkLayer.hidden = om; if (!om) { renderStickers(); clampStickers(); }
  window.scrollTo(0, 0);
}
toShiori.addEventListener('click', function () { setView('shiori'); });

/* ===== アーカイブを保存(自分の端末に、1つのファイルとして) ===== */
function blobToData(b) { return new Promise(function (ok, ng) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = ng; r.readAsDataURL(b); }); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function makeArchive() {
  var note = document.getElementById('s-note'), btn = document.getElementById('s-arc');
  btn.disabled = true; note.textContent = 'アーカイブをつくっています…';
  var D = { saved: new Date().toISOString(), plans: [], lists: lists, photos: [], stickers: [], assets: {}, font: '' };
  return refresh().then(function () {
    D.plans = plans.map(function (p) { return { t: p.t, w: p.w, m: p.m }; });
    D.lists = { iku: lists.iku.map(function (p) { return { w: p.w, m: p.m }; }), mi: lists.mi.map(function (p) { return { w: p.w, m: p.m }; }), tabe: lists.tabe.map(function (p) { return { w: p.w, m: p.m }; }) };
    var keys = Object.keys(store);
    return pool(keys, 4, function (k) {
      var p = store[k];
      return sb.storage.from('photos').download(p.path).then(function (d) { if (d.error) throw d.error; return blobToData(d.data); }).then(function (u) { D.photos.push({ key: k, own: p.own, src: u }); note.textContent = 'アーカイブをつくっています… ' + D.photos.length + '/' + keys.length; });
    });
  }).then(function () {
    D.stickers = stickers.map(function (s) { return { key: s.key, mk: s.mk, ar: s.ar, w: s.w, cx: s.cx, cy: s.cy, rot: s.rot }; });
    return pool(ASSET_FILES, 6, function (f) { return blobToData(assetBlobs[f]).then(function (u) { D.assets[f] = u; }); });
  }).then(function () { return fetch('elmerp.woff2').then(function (r) { return r.blob(); }).then(blobToData).then(function (u) { D.font = u; }); })
  .then(function () { return fetch('archive-template.html').then(function (r) { return r.text(); }); })
  .then(function (t) {
    var json = JSON.stringify(D).replace(/</g, '\\u003c');
    var html = t.replace('/*DATA*/null', function () { return json; });
    var d = new Date(), name = 'いっしょにおもいで_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.html';
    var blob = new Blob([html], { type: 'text/html' }), file = null;
    try { file = new File([blob], name, { type: 'text/html' }); } catch (e) {}
    function dl() { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000); note.textContent = '保存しました(' + fmt(blob.size) + ')。ダウンロードのフォルダを見てください'; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: name }).then(function () { note.textContent = '保存しました(' + fmt(blob.size) + ')'; }, function (e) { if (e && e.name === 'AbortError') note.textContent = 'やめました'; else dl(); });
    }
    dl();
  }).catch(function (e) { note.textContent = 'うまくいきませんでした。つながってから、もう一度ためしてください'; if (window.console) console.warn(e); })
  .then(function () { btn.disabled = false; });
}
document.getElementById('s-arc').addEventListener('click', makeArchive);

/* ===== ログアウト・はじまり ===== */
function logout() {
  var done = function () {
    me = null; plans = []; lists = { iku: [], mi: [], tabe: [] }; store = {}; stickers = []; pidKey = {};
    if (channel) { try { sb.removeChannel(channel); } catch (e) {} channel = null; }
    return clearPrivate().then(function () { pwEl.value = ''; setBusy(false); say(noteEl, ''); setView('shiori'); show('login'); });
  };
  return (sb ? sb.auth.signOut() : Promise.resolve()).then(done, done);
}
document.getElementById('out').addEventListener('click', logout);
document.getElementById('s-out').addEventListener('click', logout);

(function boot() {
  if (!CFG.SUPABASE_URL || /ここに/.test(CFG.SUPABASE_URL) || !window.supabase) { show('login'); say(noteEl, 'config.js の設定がまだです'); return; }
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  show('login');
  sb.auth.getSession().then(function (r) {
    if (r.data && r.data.session) { setBusy(true); say(noteEl, 'よみこみ中…'); return enter().catch(function (e) { setBusy(false); say(noteEl, offline() ? 'ネットにつながっていません' : ''); if (!offline()) return logout(); }); }
  });
})();
