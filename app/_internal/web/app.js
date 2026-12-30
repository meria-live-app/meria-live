"use strict";
const $ = (s, el = document) => el.querySelector(s);
const SLOT = "スロット";
const SLOT_RESCUE = "スロット救済";
const FOLLOW = "フォロー";   // 割り当てのキー（フォローされたとき・1人1回）
const api = async (path, body) => {
  const r = await fetch("/api/" + path, body === undefined ? {} :
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.text()) || r.status);
  return r.json();
};
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c);
  return e;
};
const flash = (el, text) => { el.textContent = text; clearTimeout(el._t); el._t = setTimeout(() => el.textContent = "", 2500); };

let state = { mapping: null, gifts: [], effects: [], titles: {}, live: "stopped" };

// ---------- タブ ----------
document.querySelectorAll(".tab").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tab").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("on", p.id === b.dataset.tab));
  if (b.dataset.tab === "map") loadMap();
  if (b.dataset.tab === "settings") loadSettings();
  if (b.dataset.tab === "test") loadEffects().then(renderTest);
});

// ---------- ホーム ----------
const lamp = (id, cls) => { $("#" + id).className = "lamp " + cls; };
// ---------- ゲームと Mod の準備 ----------
function showSetup(st) {
  const card = $("#setup-card");
  if (!st || st.state === "none") { card.hidden = true; return; }
  card.hidden = false;
  $("#setup-msg").textContent = st.message || "";
  const lamp = $("#setup-lamp");
  lamp.className = "lamp " + ({ ready: "ok", error: "bad", need_game: "bad", paused: "bad" }[st.state] || "wait");
  $("#setup-game").textContent = st.game ? `ゲームの場所: ${st.game}` + (st.installed ? `　/ 入っているModの版: ${st.installed}` : "") : "";
  const busy = !!st.busy || st.state === "installing";
  for (const id of ["#setup-install", "#setup-choose", "#setup-rescan", "#setup-remove"]) $(id).disabled = busy;
  $("#setup-install").disabled = busy || !st.game || !st.payload;
  $("#setup-remove").disabled = busy || !st.installed;
}
// ---------- 更新とログ ----------
function showRemote(r) {
  const u = r.update || {}, p = r.report || {};
  const showU = !!u.enabled, showR = !!p.enabled;
  $("#remote-card").hidden = false;
  $("#upd-row").hidden = !showU;
  $("#rep-auto").hidden = !showR; $("#rep-send").hidden = !showR;
  $("#upd-msg").textContent = (u.message || "") + (u.local ? `（今の版: ${u.local}）` : "");
  $("#upd-lamp").className = "lamp " + ({ latest: "ok", staged: "wait", downloading: "wait", error: "bad" }[u.state] || "");
  $("#upd-apply").hidden = u.state !== "staged";
  $("#upd-check").disabled = u.state === "downloading";
  const on = $("#rep-on"); if (document.activeElement !== on) on.checked = !!p.on;
  if (p.last) $("#rep-msg").textContent = p.last;
}
async function pollRemote() { try { showRemote(await api("remote")); } catch (e) { } }
$("#upd-check").onclick = async () => { $("#upd-msg").textContent = "確かめています…"; try { showRemote(await api("remote", { action: "check" })); } catch (e) { } setTimeout(pollRemote, 1500); };
$("#upd-apply").onclick = async () => {
  if (!confirm("更新を入れて、コントローラーを開き直します。よろしいですか？")) return;
  try { await api("remote", { action: "apply" }); } catch (e) { }
  $("#upd-msg").textContent = "更新しています。少しすると、新しい版で開き直します…";
};
$("#rep-save").onclick = async () => {
  const note = prompt("どんなことが起きましたか？（空でもかまいません）", "");
  if (note === null) return;
  try { const r = await api("remote", { action: "save", note }); $("#rep-msg").textContent = "デスクトップにログを置きました: " + r.path.split(/[\\/]/).pop(); }
  catch (e) { $("#rep-msg").textContent = "ログをまとめられませんでした: " + e.message; }
};
$("#rep-on").onchange = async e => { try { showRemote(await api("remote", { action: "report", on: e.target.checked })); } catch (er) { } };
$("#rep-send").onclick = async () => {
  const note = prompt("どんなことが起きましたか？（空でも送れます）", "") ;
  if (note === null) return;
  $("#rep-msg").textContent = "送っています…";
  try { await api("remote", { action: "send", note: note || "手で送ったログ" }); $("#rep-msg").textContent = "ログを送りました。ありがとうございます！"; }
  catch (e) { $("#rep-msg").textContent = "送れませんでした。ネットにつながっているか確かめてください。"; }
};

async function pollSetup() { try { showSetup(await api("setup")); } catch (e) { } }
async function setupAction(action, confirmText) {
  if (confirmText && !confirm(confirmText)) return;
  $("#setup-msg").textContent = "少し待ってください…";
  try { showSetup(await api("setup", { action })); } catch (e) { $("#setup-msg").textContent = "うまくいきませんでした: " + e.message; }
}
$("#setup-install").onclick = () => setupAction("install");
$("#setup-choose").onclick = () => setupAction("choose");
$("#setup-rescan").onclick = () => setupAction("rescan");
$("#setup-remove").onclick = () => setupAction("remove", "ゲームから EggFx と EggSlot を外します。よろしいですか？（設定と BepInEx 本体は残します）");

async function pollStatus() {
  try {
    const s = await api("status");
    state.live = s.live.state;
    lamp("lamp-live", { live: "ok", connecting: "wait", offline: "wait", error: "bad" }[s.live.state] || "");
    lamp("lamp-fx", s.fx ? "ok" : "bad");
    lamp("lamp-slot", s.slot ? "ok" : "bad");
    $("#live-msg").textContent = s.live.message || "";
    $("#game-msg").textContent = s.fx ? "" : "ゲーム未接続：ゲームを起動すると EggFx につながります（つながるまで演出は起きません）";
    const running = !!s.live.running;
    const b = $("#startstop");
    b.textContent = running ? "配信停止" : "配信開始";
    b.classList.toggle("stop", running);
    const av = $("#avatar-on"); if (document.activeElement !== av && typeof s.avatar === "boolean") av.checked = s.avatar;
    const ca = $("#carrot-on"); if (document.activeElement !== ca && typeof s.carrot === "boolean") ca.checked = s.carrot;
    if (s.fx && !state._fxSeen) { state._fxSeen = true; state.effects = []; }
  } catch (e) {
    lamp("lamp-live", "bad"); $("#live-msg").textContent = "コントローラーの中身と話せません（閉じて開き直してください）";
  }
}
$("#carrot-on").onchange = async (e) => { try { await api("carrot", { on: e.target.checked }); } catch (er) { } };
$("#avatar-on").onchange = async (e) => { try { await api("avatar", { on: e.target.checked }); } catch (er) { } };
let lastLog = 0;
async function pollLog() {
  try {
    const items = await api("log?after=" + lastLog);
    const ol = $("#log");
    for (const e of items) {
      lastLog = Math.max(lastLog, e.id);
      ol.prepend(h("li", { class: e.kind }, h("time", {}, e.time), e.text));
    }
    while (ol.children.length > 500) ol.lastChild.remove();
  } catch (e) { }
}
$("#startstop").onclick = async () => {
  const b = $("#startstop"); b.disabled = true;
  try {
    if (b.textContent === "配信停止") await api("stop", {});
    else await api("start", { username: $("#username").value });
  } catch (e) { alert("うまくいきませんでした: " + e.message); }
  b.disabled = false; pollStatus(); pollLog();
};
$("#username").addEventListener("keydown", e => { if (e.key === "Enter") $("#startstop").click(); });

// ---------- 演出の一覧 ----------
async function loadEffects() {
  if (state.effects.length) return state.effects;
  try { state.effects = await api("effects"); } catch (e) { state.effects = []; }
  if (!state.allTitles) try { state.allTitles = await api("titles"); } catch (e) { state.allTitles = {}; }
  state.titles = Object.assign({}, state.allTitles, Object.fromEntries(state.effects.map(e => [e.key, e.title])));
  return state.effects;
}
const title = k => k === SLOT ? "タマゴスロット" : k === SLOT_RESCUE ? "卵777スロット・救済" : (state.titles[k] && state.titles[k] !== k ? state.titles[k] : k);

// ---------- ギフト割り当て ----------
const lc = s => String(s).trim().toLowerCase();
async function loadMap() {
  await loadEffects();
  [state.mapping, state.gifts] = await Promise.all([api("mapping"), api("gifts")]);
  $("#likes-on").checked = !!state.mapping.likes;
  renderMap();
}
function keyFor(g) {   // 割り当てのキー（名前か番号）。今ある書き方を優先する
  const eff = state.mapping.effects;
  const names = [lc(g.name), String(g.id || "")];
  return Object.keys(eff).find(k => names.includes(lc(k))) || (g.id ? String(g.id) : g.name);
}
function mappedKeys() { return new Set([...Object.keys(state.mapping.effects), ...state.mapping.slot_gifts].map(lc)); }
function isMapped(g, keys) { return keys.has(lc(g.name)) || (g.id && keys.has(String(g.id))) || (g.en && keys.has(lc(g.en))); }
function rows() {   // 表に出すのは：フォロー、演出が付いているギフト、一覧から足したギフト
  const out = [{ id: 0, name: FOLLOW, label: "フォローされたとき（1人1回）", diamonds: null, icon: "", fixed: true }], seen = new Set([lc(FOLLOW)]);
  const keys = mappedKeys();
  for (const g of state.gifts) {
    if (!g.pinned && !isMapped(g, keys)) continue;
    out.push(g); seen.add(lc(g.name)); if (g.id) seen.add(String(g.id)); if (g.en) seen.add(lc(g.en));
  }
  for (const k of keys) if (!seen.has(k)) { seen.add(k); out.push({ id: 0, name: k, diamonds: null, icon: "" }); }
  return out;
}
function fxOf(g) {
  const names = [lc(g.name), String(g.id || ""), lc(g.en || "")].filter(Boolean);
  let list = [];
  for (const [k, v] of Object.entries(state.mapping.effects)) if (names.includes(lc(k))) list = list.concat(v);
  if (state.mapping.slot_gifts.some(s => names.includes(lc(s)))) list.unshift(SLOT);
  return [...new Set(list)];
}
async function saveMap() {
  try { state.mapping = await api("mapping", state.mapping); flash($("#map-saved"), "保存しました"); }
  catch (e) { alert("保存できませんでした: " + e.message); }
}
function addFx(g, fx) {
  if (fx === SLOT && !g.fixed) { if (!fxOf(g).includes(SLOT)) state.mapping.slot_gifts.push(g.id ? String(g.id) : g.name); }
  else { const k = keyFor(g); const l = state.mapping.effects[k] || []; if (!l.includes(fx)) state.mapping.effects[k] = l.concat(fx); }
  renderMap(); saveMap();
}
function removeFx(g, fx) {
  const names = [lc(g.name), String(g.id || ""), lc(g.en || "")].filter(Boolean);
  if (fx === SLOT) state.mapping.slot_gifts = state.mapping.slot_gifts.filter(s => !names.includes(lc(s)));
  for (const k of Object.keys(state.mapping.effects)) if (names.includes(lc(k))) {
    state.mapping.effects[k] = state.mapping.effects[k].filter(f => f !== fx);
    if (!state.mapping.effects[k].length) delete state.mapping.effects[k];
  }
  renderMap(); saveMap();
}
function renderMap() {
  const f = lc($("#gift-filter").value || "");
  const tb = $("#gift-table tbody"); tb.textContent = "";
  const list = rows().filter(g => !f || lc(g.name).includes(f) || String(g.id).includes(f));
  if (list.length <= 1) tb.append(h("tr", {}, h("td", { colspan: 4, class: "empty" }, "「＋ ギフトを選んで追加」から、演出を付けたいギフトを選んでください。")));
  for (const g of list) {
    const fx = fxOf(g);
    const sel = h("select", { class: "add", onchange: e => { if (e.target.value) addFx(g, e.target.value); } },
      h("option", { value: "" }, "＋ 演出を足す"),
      h("option", { value: SLOT }, "タマゴスロット"),
      h("option", { value: SLOT_RESCUE }, "卵777スロット・救済"),
      state.effects.map(e => h("option", { value: e.key }, e.title && e.title !== e.key ? `${e.title}（${e.key}）` : e.key)));
    tb.append(h("tr", {},
      h("td", { class: "icon" }, g.icon ? h("img", { src: g.icon, alt: "", referrerpolicy: "no-referrer", loading: "lazy" }) : ""),
      h("td", {}, g.label || g.name, g.en && g.en !== g.name ? h("span", { class: "gid" }, g.en) : "", g.id ? h("span", { class: "gid" }, "#" + g.id) : "",
        g.pinned && !fx.length ? h("button", { class: "unpin", title: "表から外す", onclick: () => pinGift(g, false) }, "×") : "",
        !g.fixed && fx.length ? h("button", { class: "swap", title: "付いている演出を、そのまま別のギフトに移す", onclick: () => startSwap(g) }, "⇄ ギフトを変える") : ""),
      h("td", { class: "dia" }, g.diamonds == null ? "" : String(g.diamonds)),
      h("td", {}, fx.map(x => h("span", { class: "chip" + (x === SLOT || x === SLOT_RESCUE ? " slot" : "") }, title(x),
        h("button", { title: "外す", onclick: () => removeFx(g, x) }, "×"))), sel)));
  }
}
$("#gift-filter").oninput = () => state.mapping && renderMap();
$("#gift-add").onclick = async () => {
  const v = $("#gift-add-name").value.trim(); if (!v) return;
  const isId = /^\d+$/.test(v);
  state.gifts = await api("gifts", isId ? { name: v, id: v } : { name: v });
  const g = state.gifts.find(x => isId ? String(x.id) === v : lc(x.name) === lc(v));
  if (g && g.id) state.gifts = await api("gifts", { pin: g.id, on: true });
  $("#gift-add-name").value = ""; renderMap(); renderPicker();
};

// ---------- ギフトを入れ替える（付いている演出を、そのまま別のギフトに移す） ----------
function startSwap(g) {
  state.swapFrom = g;
  $("#swap-text").textContent = `「${g.name}」の演出（${fxOf(g).map(title).join("・")}）を移すギフトを、下から選んでください`;
  $("#swap-bar").hidden = false;
  $("#picker").hidden = false; renderPicker(); $("#pick-search").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });   // 一覧は表の上にある。上の帯（入れ替え中の案内）まで見えるように
  if (!state.gifts.some(x => x.official)) refreshOfficial(false);
}
function endSwap() { state.swapFrom = null; $("#swap-bar").hidden = true; renderPicker(); }
async function doSwap(to) {
  const from = state.swapFrom;
  if (!from || (to.id && String(to.id) === String(from.id))) { endSwap(); return; }
  const names = [lc(from.name), String(from.id || ""), lc(from.en || "")].filter(Boolean);
  const fx = fxOf(from).filter(x => x !== SLOT);
  const slot = state.mapping.slot_gifts.some(s => names.includes(lc(s)));
  // 前のギフトから外す
  for (const k of Object.keys(state.mapping.effects)) if (names.includes(lc(k))) delete state.mapping.effects[k];
  state.mapping.slot_gifts = state.mapping.slot_gifts.filter(s => !names.includes(lc(s)));
  // 新しいギフトに付ける（もともと付いていた演出とは合わせる）
  if (fx.length) { const k = keyFor(to); state.mapping.effects[k] = [...new Set((state.mapping.effects[k] || []).concat(fx))]; }
  if (slot && !fxOf(to).includes(SLOT)) state.mapping.slot_gifts.push(to.id ? String(to.id) : to.name);
  endSwap(); $("#picker").hidden = true;
  await saveMap();
  if (to.id) state.gifts = await api("gifts", { pin: to.id, on: true });
  if (from.id && from.pinned) state.gifts = await api("gifts", { pin: from.id, on: false });
  renderMap();
  flash($("#map-saved"), `「${from.name}」→「${to.name}」に入れ替えました`);
}
$("#swap-cancel").onclick = endSwap;

// ---------- ギフトを一覧から選ぶ ----------
async function pinGift(g, on) {
  if (!g.id) return;
  state.gifts = await api("gifts", { pin: g.id, on });
  renderMap(); renderPicker();
}
function renderPicker() {
  if ($("#picker").hidden) return;
  const f = lc($("#pick-search").value || ""), sort = $("#pick-sort").value, kind = $("#pick-kind").value;
  const keys = mappedKeys();
  let list = state.gifts.filter(g => g.id && (!f || lc(g.name).includes(f) || lc(g.en || "").includes(f) || String(g.id) === f));
  const seenG = g => !g.official || (g.name && g.name !== g.en);
  if (kind === "seen") list = list.filter(seenG);
  // シークレット：公式のふつうの画面に出ないもの・鍵付き・公式の一覧にないのに届いたもの
  if (kind === "secret") list = list.filter(g => g.secret || !g.official);
  list.sort(sort === "desc" ? (a, b) => b.diamonds - a.diamonds : sort === "name" ? (a, b) => lc(a.name).localeCompare(lc(b.name), "ja") : (a, b) => a.diamonds - b.diamonds);
  const grid = $("#pick-grid"); grid.textContent = "";
  if (!list.length) { grid.append(h("p", { class: "hint" }, state.gifts.length ? "見つかりません。" : "まだ一覧がありません。「公式から最新の一覧を取得」を押してください。")); return; }
  for (const g of list.slice(0, 600)) {
    const on = g.pinned || isMapped(g, keys);
    const swapping = !!state.swapFrom;
    grid.append(h("div", { class: "pick" + (on ? " on" : ""), title: swapping ? "このギフトに入れ替える" : on ? "表から外す（演出が付いていないときだけ）" : "表に足す",
        onclick: () => { if (swapping) doSwap(g); else if (!on) pinGift(g, true); else if (!fxOf(g).length) pinGift(g, false); } },
      on ? h("span", { class: "mark" }, "✓ 追加済み") : "",
      g.official && g.name === g.en ? "" : h("span", { class: "seen" }, "届いた"),
      g.icon ? h("img", { src: g.icon, alt: "", referrerpolicy: "no-referrer", loading: "lazy" }) : h("div", { class: "noimg" }),
      h("div", { class: "nm" }, g.name),
      g.en && g.en !== g.name ? h("div", { class: "en" }, g.en) : "",
      h("div", { class: "dia" }, "💎 " + (g.diamonds || 0)),
      g.secret || !g.official ? h("span", { class: "secret" }, "シークレット") : ""));
  }
  if (list.length > 600) grid.append(h("p", { class: "hint" }, `ほか ${list.length - 600} 種類。さがす欄でしぼってください。`));
}
async function refreshOfficial(quiet) {
  const b = $("#pick-refresh"), m = $("#pick-msg");
  b.disabled = true; m.className = "msg"; m.textContent = "TikTok公式からギフト一覧を取っています…";
  try {
    const r = await api("gifts", { refresh: true });
    state.gifts = r.gifts; m.textContent = `${r.count} 種類のギフトを読み込みました`;
    renderMap(); renderPicker();
  } catch (e) { m.className = "msg warn"; m.textContent = quiet ? "" : "取れませんでした。ネットにつながっているか確かめて、もう一度押してください。"; }
  b.disabled = false;
}
$("#pick-open").onclick = () => {
  $("#picker").hidden = false; renderPicker(); $("#pick-search").focus();
  if (!state.gifts.some(g => g.official)) refreshOfficial(false);
};
$("#pick-close").onclick = () => { $("#picker").hidden = true; if (state.swapFrom) endSwap(); };
$("#pick-search").oninput = renderPicker;
$("#pick-sort").onchange = renderPicker;
$("#pick-kind").onchange = renderPicker;
$("#pick-refresh").onclick = () => refreshOfficial(false);
$("#gift-add-name").addEventListener("keydown", e => { if (e.key === "Enter") $("#gift-add").click(); });
$("#likes-on").onchange = e => { state.mapping.likes = e.target.checked; saveMap(); };

// ---------- 演出設定 ----------
let settings = [], changes = new Map();
async function loadSettings() {
  await loadEffects();
  settings = await api("settings"); changes.clear(); updateSaveBtn(); renderSettings();
}
const ck = (s, k) => s + "\u0000" + k;
function updateSaveBtn() { const b = $("#set-save"); b.disabled = !changes.size; b.textContent = changes.size ? `保存（${changes.size}）` : "保存"; }
function input(sec, e) {
  const t = (e.type || "").toLowerCase();
  const cur = changes.has(ck(sec, e.key)) ? changes.get(ck(sec, e.key)) : e.value;
  const set = v => {
    if (v === e.value) changes.delete(ck(sec, e.key)); else changes.set(ck(sec, e.key), v);
    row.classList.toggle("changed", changes.has(ck(sec, e.key))); updateSaveBtn();
  };
  let el;
  if (t === "boolean") el = h("input", { type: "checkbox", onchange: ev => set(ev.target.checked ? "true" : "false") }), el.checked = cur.toLowerCase() === "true";
  else if (/^(int|single|double|float|byte)/.test(t)) el = h("input", { type: "number", step: /^int|byte/.test(t) ? "1" : "any", value: cur, oninput: ev => set(ev.target.value) });
  else el = h("input", { type: "text", value: cur, oninput: ev => set(ev.target.value) });
  const row = h("div", { class: "ent" + (changes.has(ck(sec, e.key)) ? " changed" : "") },
    h("div", { class: "k", title: e.default ? "はじめの値: " + e.default : "" }, e.key), h("div", {}, el), h("div", { class: "d" }, e.desc || ""));
  return row;
}
function renderSettings() {
  const f = lc($("#set-filter").value || "");
  const box = $("#set-list"); box.textContent = "";
  for (const s of settings) {
    const t = title(s.name);
    const hit = !f || lc(s.name).includes(f) || lc(t).includes(f) || s.entries.some(e => lc(e.key).includes(f) || lc(e.desc).includes(f));
    if (!hit) continue;
    box.append(h("div", { class: "sec" }, h("h3", {}, t, t !== s.name ? h("small", {}, s.name) : ""), s.entries.map(e => input(s.name, e))));
  }
  if (!box.children.length) box.append(h("div", { class: "empty" }, settings.length ? "見つかりません" : "EggFx の設定ファイルが見つかりません（ゲームを一度起動すると作られます）"));
}
$("#set-filter").oninput = renderSettings;
$("#set-save").onclick = async () => {
  const list = [...changes].map(([k, v]) => [...k.split("\u0000"), v]);
  try {
    const r = await api("settings", { changes: list });
    flash($("#set-saved"), `保存しました（${r.changed} 行）`);
    settings = await api("settings"); changes.clear(); updateSaveBtn(); renderSettings();
  } catch (e) { alert("保存できませんでした: " + e.message); }
};

// ---------- テスト ----------
const RESULT = { ok: "起こしました", unknown: "キーが違います", disabled: "設定で止めています", offline: "ゲーム未接続" };
function renderTest() {
  const box = $("#test-buttons"); box.textContent = "";
  const list = [{ key: SLOT, title: "タマゴスロット" }, { key: SLOT_RESCUE, title: "卵777スロット・救済" }, ...state.effects];
  for (const e of list) box.append(h("button", { onclick: async () => {
    const n = Math.max(1, Math.min(100, parseInt($("#test-n").value) || 1));
    try { const r = await api("test", { name: e.key, n }); flash($("#test-result"), `${title(e.key)}：${RESULT[r.result] || r.result}`); }
    catch (err) { flash($("#test-result"), "失敗: " + err.message); }
  } }, title(e.key), title(e.key) !== e.key && e.key !== SLOT && e.key !== SLOT_RESCUE ? h("small", {}, e.key) : ""));
}
$("#like-100").onclick = async () => { const r = await api("like", { n: 100 }); flash($("#test-result"), "いいね +100：" + (RESULT[r.result] || r.result)); };

// ---------- 起動 ----------
(async () => {
  try { const m = await api("mapping"); $("#username").value = m.username || ""; } catch (e) { }
  pollStatus(); pollLog(); pollSetup(); pollRemote();
  setInterval(pollSetup, 3000);
  setInterval(pollRemote, 4000);
  setInterval(pollLog, 1000);
  setInterval(pollStatus, 1000);   // ライブ待ちの「あと○秒」を1秒ずつ出す
})();

// ギフト表（オーバーレイ）の URL
function ovUrl() {
  const q = new URLSearchParams();
  if ($("#ov-rows").value !== "4") q.set("rows", $("#ov-rows").value);
  if ($("#ov-w").value !== "160") q.set("w", $("#ov-w").value);
  if ($("#ov-bg").value) q.set("bg", $("#ov-bg").value);
  if ($("#ov-theme").value) q.set("theme", $("#ov-theme").value);
  if (!$("#ov-dia").checked) q.set("dia", "0");
  // TikTok LIVE Studio の「リンク」は 127.0.0.1 / localhost を受け付けないので、
  // 127.0.0.1 を指す名前 localtest.me で出す（配信ソフトの「ブラウザ」でもそのまま使える）
  const qs = q.toString();
  return `http://localtest.me:${location.port || 80}/overlay${qs ? "?" + qs : ""}`;
}
function ovShow() { $("#ov-url").value = ovUrl(); }
["#ov-rows", "#ov-w", "#ov-bg", "#ov-theme", "#ov-dia"].forEach(id => $(id).addEventListener("change", ovShow));
$("#ov-copy").onclick = async () => {
  try { await navigator.clipboard.writeText(ovUrl()); $("#ov-msg").textContent = "コピーしました"; }
  catch (e) { $("#ov-url").select(); document.execCommand("copy"); $("#ov-msg").textContent = "コピーしました"; }
  setTimeout(() => $("#ov-msg").textContent = "", 2500);
};
$("#ov-open").onclick = () => window.open(ovUrl(), "eggfx-overlay", "width=1080,height=420");
ovShow();
