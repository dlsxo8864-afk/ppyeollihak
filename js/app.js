// 뻘리학 실험 의뢰서 v1.0 — 빈칸 문장 → 구글 앱스 스크립트(시트 저장) → 접수 도장 + 의뢰서 사본
const LOCAL = ["127.0.0.1", "localhost"].includes(location.hostname);
// 공개용 저장 주소(구글 앱스 스크립트 웹앱). 로컬 시험은 tools/mock_server.py 의 /api.
const API = LOCAL ? "/api" : "https://script.google.com/macros/s/AKfycbx_Bp3CWgTkhhWLiWtImKwKwLEYcERHiuD_D78KORcS1EqujNCRusRBnQM9fKOOFUMl/exec";
const UNITS = ["개", "대", "장", "명", "잔", "컵", "통", "봉지", "마리", "켤레", "병", "캔", "판", "권", "알", "톨", "방울", "번"];
// 공개된 실험(유튜브 @ppyeollihak) — 예시 문장과 '이런 실험을 했습니다' 카드
const DONE = [
  { tag: "실험 #001", q: "드라이기 몇 대면 젖은 수건이 1분 만에 마를까?", url: "https://youtube.com/shorts/XumldVkvZU8", img: "img/exp-001.jpg" },
  { tag: "실험 #002", q: "컵얼음 몇 개면 뜨거운 욕조가 냉탕이 될까?", url: "https://youtube.com/shorts/kCknjL19F4c", img: "img/exp-002.jpg" },
  { tag: "실험 #003", q: "선풍기 몇 대면 사람이 하늘을 날까?", url: "https://youtube.com/shorts/-ywTetEvn6c", img: "img/exp-003.jpg" },
];
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(4, "0");

// 기기 표시(같은 기기에서 짧은 시간에 너무 많이 보내는 것만 막는 용도)
const cid = localStorage.getItem("pp_cid") || (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
localStorage.setItem("pp_cid", cid);

async function call(body) {
  const r = await fetch(API, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

// ── 단위 선택지 ──
const unitSel = $("unit"), unitEtc = $("unit-etc"), unitBack = $("unit-back");
const ETC = "__etc";
for (const u of UNITS) unitSel.append(new Option(u, u));
unitSel.append(new Option("기타(직접 입력)", ETC)); // 12-06 사용자: "단위 탭 최하단 기타 직접입력 추가"
// 글자 수만큼 + 화살표 자리(22px) — 12-06 '단위에서 아래화살표 겹침' 고침
const fitUnit = () => { unitSel.style.width = `calc(${unitSel.value.length * 1.05 + 0.2}em + 22px)`; };
const fitEtc = () => { unitEtc.style.width = `${Math.max(2, unitEtc.value.length) * 1.05 + 0.2}em`; };
unitEtc.addEventListener("input", fitEtc);
const etcMode = () => !unitEtc.hidden;
const unitValue = () => (etcMode() ? clean(unitEtc.value) : unitSel.value);
unitSel.addEventListener("change", () => {
  if (unitSel.value === ETC) {
    unitSel.hidden = true; unitEtc.hidden = false; unitBack.hidden = false;
    fitEtc(); unitEtc.focus();
    return;
  }
  fitUnit();
});
unitBack.addEventListener("click", () => {
  unitEtc.value = ""; unitEtc.hidden = true; unitBack.hidden = true;
  unitSel.hidden = false; unitSel.value = UNITS[0]; fitUnit(); unitSel.focus();
});
fitUnit();

// ── 접수 건수(있을 때만) ──
function showCount(total) {
  const el = $("count");
  if (total > 0) { el.innerHTML = `지금까지 의뢰 <b>${total.toLocaleString("ko-KR")}</b>건`; el.hidden = false; }
}
call({ r: "stats" }).then((d) => d && d.ok && showCount(d.total)).catch(() => {});

// ── 예시 문장: 공개된 실험 제목(완성된 한 줄)을 서서히 바꿔 가며 ──
(function examples() {
  const line = document.querySelector(".example"), tag = $("ex-tag"), text = $("ex-text");
  let i = 0;
  const show = () => { const ex = DONE[i % DONE.length]; tag.textContent = ex.tag; text.textContent = "예) " + ex.q; };
  show();
  if (REDUCED) return;
  setInterval(() => {
    line.classList.add("fade");
    setTimeout(() => { i++; show(); line.classList.remove("fade"); }, 380);
  }, 4200);
})();
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

// ── 했던 실험 카드 ──
$("exps").innerHTML = DONE.map((d) => `<li><a href="${d.url}" target="_blank" rel="noopener"><img src="${d.img}" alt="${d.tag} ${d.q}" loading="lazy"><span>${d.q}</span></a></li>`).join("");

// ── 입력 확인 ──
const obj = $("obj"), res = $("res"), agree = $("agree"), privacy = $("privacy"), pub = $("pub");
const clean = (s) => s.replace(/\s+/g, " ").trim();
function question() {
  const r = clean(res.value).replace(/[?？]+$/, "");
  return `${clean(obj.value)} 몇 ${unitValue()}면 ${r}?`;
}
function setErr(id, msg) { $(id).textContent = msg || ""; }
function check() {
  let ok = true;
  const o = clean(obj.value), r = clean(res.value).replace(/[?？]+$/, "");
  obj.closest(".blank").classList.toggle("bad", !o);
  res.closest(".blank").classList.toggle("bad", r.length < 2);
  if (!o && r.length < 2) { setErr("err-q", "무엇을, 어떻게 되면 — 두 빈칸을 채워 주세요."); ok = false; }
  else if (!o) { setErr("err-q", "어떤 물건으로 실험할지 적어 주세요."); ok = false; }
  else if (r.length < 2) { setErr("err-q", "몇 개면 어떻게 되는지 적어 주세요."); ok = false; }
  else if (etcMode() && !/^[가-힣A-Za-z0-9]{1,4}$/.test(unitValue())) { setErr("err-q", "단위를 1~4자로 적어 주세요. (예: 송이, 그릇)"); unitEtc.closest(".blank").classList.add("bad"); ok = false; }
  else setErr("err-q", "");
  if (!agree.checked) { setErr("err-agree", "영상에 써도 좋다는 칸에 표시해 주세요."); ok = false; } else setErr("err-agree", "");
  // 12-06 법 점검: 개인정보 수집·이용 동의(만 14세 이상)는 영상 이용 동의와 따로
  if (!privacy.checked) { setErr("err-privacy", "개인정보 수집·이용 동의(만 14세 이상) 칸에 표시해 주세요."); ok = false; } else setErr("err-privacy", "");
  return ok;
}
for (const el of [obj, res, unitEtc]) el.addEventListener("input", () => { el.closest(".blank").classList.remove("bad"); if ($("err-q").textContent) setErr("err-q", ""); });
agree.addEventListener("change", () => agree.checked && setErr("err-agree", ""));
privacy.addEventListener("change", () => privacy.checked && setErr("err-privacy", ""));

// ── 접수 도장 소리(누른 뒤에만, 작게) ──
let ac;
function thump() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.22);
    const n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * 0.05, ac.sampleRate), d = b.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / d.length) * 0.5;
    const ng = ac.createGain(); ng.gain.value = 0.18; n.buffer = b; n.connect(ng).connect(ac.destination); n.start(t);
  } catch { /* 소리가 안 돼도 접수는 그대로 */ }
}

// ── 의뢰서 사본 ──
function fmtTime(d) {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${z(d.getMonth() + 1)}.${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;
}
function showCopy(rec, scroll) {
  $("c-no").textContent = "No. " + pad(rec.no);
  $("c-q").textContent = rec.q;
  $("c-nick").textContent = rec.nick || "익명 의뢰인";
  $("c-time").textContent = rec.time;
  $("copy").hidden = false;
  if (scroll) setTimeout(() => $("copy").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" }), REDUCED ? 0 : 650);
}
try { const last = JSON.parse(localStorage.getItem("pp_last") || "null"); if (last && last.no) showCopy(last, false); } catch {}

// ── 보내기 ──
const send = $("send");
$("sheet").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (send.classList.contains("ok")) { $("copy").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" }); return; }
  setErr("err-send", "");
  if (!check()) { (!clean(obj.value) ? obj : !agree.checked ? agree : !privacy.checked ? privacy : res).focus(); return; }
  send.disabled = true; send.textContent = "접수하는 중…";
  const body = { r: "submit", obj: clean(obj.value), unit: unitValue(), unit_custom: etcMode(), result: clean(res.value).replace(/[?？]+$/, ""),
    reason: clean($("reason").value), nick: clean($("nick").value), agree: true, privacy: true, public: pub.checked, hp: $("hp").value, cid };
  try {
    const d = await call(body);
    if (d.ok) {
      const rec = { no: d.no, q: question(), nick: body.nick, time: fmtTime(new Date()) };
      localStorage.setItem("pp_last", JSON.stringify(rec));
      $("no").textContent = pad(d.no);
      const stamp = $("stamp"), sheet = $("sheet");
      stamp.classList.remove("hit", "on"); void stamp.offsetWidth; stamp.classList.add(REDUCED ? "on" : "hit");
      if (!REDUCED) { sheet.classList.remove("thud"); void sheet.offsetWidth; sheet.classList.add("thud"); }
      thump();
      if (d.total) showCount(d.total);
      if (body.public) { mine.add(d.no); localStorage.setItem("pp_mine", JSON.stringify([...mine])); }
      loadBoard();
      showCopy(rec, true);
      send.disabled = false; send.classList.add("ok"); send.textContent = "접수 완료 · 사본 보기 ↓";
      return;
    }
    if (d.error === "dup") setErr("err-q", `이미 접수된 실험입니다${d.no ? ` (No. ${pad(d.no)})` : ""}. 숫자나 상황을 조금 바꿔 의뢰해 주세요.`);
    else if (d.error === "rate") setErr("err-send", "잠시 뒤에 다시 의뢰해 주세요. (한 기기에서 10분에 5건까지)");
    else if (d.error === "invalid") setErr("err-q", d.field === "obj" ? "물건 이름은 30자 안으로 적어 주세요." : d.field === "result" ? "일어날 일은 2~60자로 적어 주세요." : d.field === "unit" ? "단위를 1~4자로 적어 주세요." : d.field === "privacy" ? "개인정보 수집·이용 동의(만 14세 이상) 칸에 표시해 주세요." : "적은 내용을 한 번 더 확인해 주세요.");
    else setErr("err-send", "접수하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
  } catch {
    setErr("err-send", "접수하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.");
  }
  send.disabled = false; send.textContent = "의뢰서 내기";
});

// ── 하나 더 ──
$("again").addEventListener("click", () => {
  obj.value = ""; res.value = ""; $("reason").value = ""; agree.checked = false; privacy.checked = false; pub.checked = true;
  $("no").textContent = "______"; $("stamp").classList.remove("hit", "on");
  send.disabled = false; send.classList.remove("ok"); send.textContent = "의뢰서 내기";
  $("sheet").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
  setTimeout(() => obj.focus({ preventScroll: true }), REDUCED ? 0 : 500);
});

// ── 접수된 의뢰(공개를 고른 것) · 추천(비추천 없음) — 12-06 ──
// 추천은 기기당 한 번(서버가 기기 임의 번호의 요약값으로 막음). 내가 추천한 번호·내가 보낸 번호는 이 기기에만 저장.
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const boardList = $("board-list"), boardMore = $("board-more");
const readSet = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k) || "[]")); } catch { return new Set(); } };
const voted = readSet("pp_votes"), mine = readSet("pp_mine");
let boardRows = [], boardSort = "votes", boardShown = 20;
function renderBoard() {
  const rows = [...boardRows].sort(boardSort === "votes" ? (a, b) => b.votes - a.votes || b.no - a.no : (a, b) => b.no - a.no);
  if (!rows.length) {
    boardList.innerHTML = '<li class="bempty">아직 공개된 의뢰가 없어요. 위 의뢰서로 첫 의뢰를 보내 보세요!</li>';
    boardMore.hidden = true;
    return;
  }
  boardList.innerHTML = rows.slice(0, boardShown).map((r) => {
    const my = mine.has(r.no), on = voted.has(r.no);
    return `<li class="bitem${my ? " mine" : ""}"><div class="bmain"><p class="bq">${esc(r.q)}</p>` +
      `<p class="bmeta">No.${pad(r.no)} · ${esc(r.nick || "익명 의뢰인")} · ${esc(r.date)}${my ? " · <b>내 의뢰</b>" : ""}</p></div>` +
      `<button type="button" class="bvote${on ? " on" : ""}" data-no="${r.no}" aria-pressed="${on}" aria-label="추천 ${r.votes}개${on ? ", 추천함" : ""}">추천 <b>${r.votes}</b></button></li>`;
  }).join("");
  boardMore.hidden = rows.length <= boardShown;
}
async function loadBoard() {
  try {
    const d = await call({ r: "public" });
    if (d && d.ok) { boardRows = d.rows || []; renderBoard(); }
  } catch { if (!boardRows.length) boardList.innerHTML = '<li class="bempty">목록을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</li>'; }
}
boardList.addEventListener("click", async (e) => {
  const btn = e.target.closest(".bvote");
  if (!btn) return;
  const no = Number(btn.dataset.no), row = boardRows.find((r) => r.no === no);
  if (!row || voted.has(no)) return;
  voted.add(no); row.votes += 1; renderBoard(); // 먼저 보여 주고 서버에 기록
  let ok = false;
  try {
    const d = await call({ r: "vote", no, cid });
    if (d && d.ok) { row.votes = d.votes; ok = true; }
  } catch {}
  if (!ok) { voted.delete(no); row.votes -= 1; }
  localStorage.setItem("pp_votes", JSON.stringify([...voted]));
  renderBoard();
});
document.querySelectorAll(".board-sort button").forEach((b) => b.addEventListener("click", () => {
  boardSort = b.dataset.sort;
  document.querySelectorAll(".board-sort button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
  renderBoard();
}));
boardMore.addEventListener("click", () => { boardShown += 20; renderBoard(); });
loadBoard();

// ── 사본 그림으로 저장(1080×1350) ──
$("save").addEventListener("click", async () => {
  try { await document.fonts.ready; } catch {}
  const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), F = (w, s) => `${w} ${s}px Pretendard, "Malgun Gothic", sans-serif`;
  g.fillStyle = "#0B132B"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#F4F7FB"; g.font = F(900, 54); g.fillText("뻘리학", 80, 130);
  g.fillStyle = "#3CC8F2"; roundRect(g, 290, 88, 250, 56, 12); g.fill();
  g.fillStyle = "#06122A"; g.font = F(800, 30); g.fillText("시청자 실험 의뢰", 312, 126);
  g.fillStyle = "#E9EEF8"; roundRect(g, 80, 210, W - 160, 860, 22); g.fill();
  g.fillStyle = "#1E3A8A"; g.font = F(900, 50); g.fillText("의뢰서 사본", 140, 310);
  g.font = F(900, 44); g.textAlign = "right"; g.fillText($("c-no").textContent, W - 140, 310); g.textAlign = "left";
  g.fillStyle = "#152B6B"; g.font = F(900, 64);
  wrap(g, $("c-q").textContent, 140, 450, W - 380, 84);
  g.fillStyle = "#5A6FA8"; g.font = F(600, 36); g.fillText("의뢰인", 140, 930); g.fillText("접수", 140, 990);
  g.fillStyle = "#1E3A8A"; g.font = F(800, 36); g.fillText($("c-nick").textContent, 290, 930); g.fillText($("c-time").textContent, 290, 990);
  g.save(); g.translate(W - 230, 520); g.rotate(-14 * Math.PI / 180); g.strokeStyle = "#E5483B"; g.lineWidth = 12; g.globalAlpha = .9;
  g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.stroke(); g.fillStyle = "#E5483B"; g.font = F(900, 52); g.textAlign = "center"; g.fillText("접수", 0, 18); g.restore();
  ruler(g, 80, 1160, W - 160);
  g.fillStyle = "#F4F7FB"; g.font = F(800, 38); g.textAlign = "center"; g.fillText("쓸데없는 상상에 물리학을 낭비합니다", W / 2, 1250);
  g.fillStyle = "#3CC8F2"; g.font = F(700, 30); g.fillText("@ppyeollihak", W / 2, 1300);
  const a = document.createElement("a"); a.download = `뻘리학 의뢰서 사본 No.${pad(JSON.parse(localStorage.getItem("pp_last") || "{}").no || 0)}.png`;
  a.href = c.toDataURL("image/png"); document.body.append(a); a.click(); a.remove();
});
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function wrap(g, text, x, y, maxW, lh) {
  let line = "";
  for (const ch of text) {
    if (g.measureText(line + ch).width > maxW && line) { g.fillText(line, x, y); y += lh; line = ch.trimStart(); } else line += ch;
  }
  if (line) g.fillText(line, x, y);
}
function ruler(g, x, y, w) {
  g.fillStyle = "#3CC8F2";
  g.fillRect(x, y, w, 4);
  for (let k = 0; k <= w; k += 24) { const big = k % 120 === 0; g.fillRect(x + k, y - (big ? 26 : 14), 4, big ? 26 : 14); }
}
