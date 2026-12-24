// ギフト表（オーバーレイ）。/overlay?rows=4&w=160&speed=30&bg=green&theme=blue&dia=0
const P = new URLSearchParams(location.search);
const ROWS = Math.max(1, Math.min(+P.get("rows") || 4, 12));
const W = Math.max(60, Math.min(+P.get("w") || 160, 600));
const SPEED = P.has("speed") ? Math.max(0, +P.get("speed") || 0) : 30;   // 1秒に動く px。0 で止める
const DIA = P.get("dia") !== "0";
document.documentElement.style.setProperty("--w", W + "px");
if (P.get("bg")) document.body.classList.add("bg-" + P.get("bg"));
if (P.get("theme")) document.body.classList.add(P.get("theme"));

// 絵がない演出は絵文字で出す（data/overlay/<演出>.png を置けば、その絵に変わる）
const EMOJI = {
  EggsAdd: "🥚", RandomAdd: "🎲", EggsRemove: "💔", RandomRemove: "🎲", Parachute: "🪂", BoomSmall: "💥", BoomLarge: "💥",
  ChaseEgg: "🥚", Cannon: "💣", MeteorSmall: "☄️", MeteorLarge: "☄️", Laser: "🔫", LaserMecha: "🤖", Giant: "🦖",
  Speed: "⚡", Launch: "🚀", Harisen: "🪭", Duck: "🐥", Shrink: "🐤", HammerRescue: "🔨", Hammer: "🔨", Blackout: "🌑",
  Freeze: "🧊", Chomper: "🌺", PotatoMine: "🥔", Magnet: "🧲", Truck: "🚚", Cage: "🔒", Angel: "👼", Demon: "😈",
  Airdrop: "📦", Peashooter: "🌱", Missile: "🚀", Storm: "🌪️", Teleport: "🌀", Stomp: "🦶", Roller: "🛞", EggRain: "🌧️",
  Clover: "🍀", Slot: "🎰", SlotRescue: "🎰",
};

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function tileHtml(t) {
  const emoji = EMOJI[t.fx] || "✨";
  const pic = `<div class="pic"><img src="/fx/${encodeURIComponent(t.fx)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'emoji',textContent:'${emoji}'}))"></div>`;
  const icon = t.kind === "follow" ? `<div class="icon"><span class="follow">フォロー</span></div>`
    : t.icon ? `<div class="icon"><img src="${esc(t.icon)}" alt=""></div>`
    : `<div class="icon"><span class="emoji">🎁</span></div>`;
  const dia = DIA && t.diamonds ? `<span class="dia">💎${t.diamonds}</span>` : "";
  return `<div class="tile" title="${esc(t.gift)}">${pic}${icon}${dia}<div class="name">${esc(t.title)}</div></div>`;
}

let last = "", anim = [];
function render(tiles) {
  const board = document.getElementById("board");
  document.getElementById("empty").hidden = tiles.length > 0;
  anim.forEach(a => a.cancel()); anim = [];
  const per = Math.ceil(tiles.length / ROWS) || 1;
  board.innerHTML = "";
  for (let r = 0; r * per < tiles.length; r++) {
    const part = tiles.slice(r * per, (r + 1) * per);
    const row = document.createElement("div"); row.className = "row";
    const track = document.createElement("div"); track.className = "track";
    track.innerHTML = part.map(tileHtml).join("");
    row.appendChild(track); board.appendChild(row);
    // はみ出す行だけ、横に流す（同じ並びをもう1つつないで、切れ目なく回す）
    requestAnimationFrame(() => {
      if (!SPEED || track.scrollWidth <= row.clientWidth) return;
      const gap = parseFloat(getComputedStyle(track).gap) || 0;
      const span = track.scrollWidth + gap;
      track.innerHTML += track.innerHTML;
      const dir = r % 2 ? -1 : 1;
      const frames = dir > 0 ? [{ transform: "translateX(0)" }, { transform: `translateX(-${span}px)` }]
                             : [{ transform: `translateX(-${span}px)` }, { transform: "translateX(0)" }];
      anim.push(track.animate(frames, { duration: span / SPEED * 1000, iterations: Infinity }));
    });
  }
}

async function poll() {
  try {
    const d = await (await fetch("/api/overlay", { cache: "no-store" })).json();
    const key = JSON.stringify(d.tiles);
    if (key !== last) { last = key; render(d.tiles || []); }
  } catch (e) { /* コントローラーが閉じている間は、前の表のまま */ }
}
poll();
setInterval(poll, 5000);
let rs; addEventListener("resize", () => { clearTimeout(rs); rs = setTimeout(() => { last = ""; poll(); }, 300); });
