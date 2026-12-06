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
unitEtc.addEventListener("input", () => { fitEtc(); syncJosa(); });
const etcMode = () => !unitEtc.hidden;
const unitValue = () => (etcMode() ? clean(unitEtc.value) : unitSel.value);
unitSel.addEventListener("change", () => {
  if (unitSel.value === ETC) {
    unitSel.hidden = true; unitEtc.hidden = false; unitBack.hidden = false;
    fitEtc(); unitEtc.focus(); syncJosa();
    return;
  }
  fitUnit(); syncJosa();
});
unitBack.addEventListener("click", () => {
  unitEtc.value = ""; unitEtc.hidden = true; unitBack.hidden = true;
  unitSel.hidden = false; unitSel.value = UNITS[0]; fitUnit(); unitSel.focus(); syncJosa();
});
fitUnit();

// ── 이어 주는 말 — 12-06 아스트라 가상 시험: '식빵 몇 장면'(장면으로 읽힘)·'몇 가닥면' → 받침에 맞춰 '장이면'·'가닥이면'.
// '몇 개면 쌓으면'처럼 조건이 겹치면 '몇 개를 쌓으면'·'몇 마리가 자리를 잡으면'으로 바꿀 수 있게(apps-script/Code.gs josa_ 와 같은 규칙)
const JOSA = { myeon: ["이면", "면"], eul: ["을", "를"], ga: ["이", "가"] };
function batchim(u) {
  const ch = String(u || "").trimEnd().slice(-1);
  if (!ch) return false;
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return "013678".includes(ch); // 영·일·삼·육·칠·팔
  if (/[A-Za-z]/.test(ch)) return /[gt]/i.test(ch);     // kg·g(그램)·t(톤)만 받침으로 읽힘
  return false;
}
const particle = (u, kind) => (JOSA[kind] || JOSA.myeon)[batchim(u) ? 0 : 1];
const josaSel = $("josa");
for (const k of Object.keys(JOSA)) josaSel.append(new Option("", k));
// 결과 칸의 마지막 말 앞에 '쌓으면·세우면·꼬아야' 같은 조건이 또 있으면 안내(라면·화면 같은 이름씨는 뺌)
const NOUN_MYEON = /(라면|냉면|쫄면|짜장면|가면|표면|단면|정면|화면|지면|측면|수면|전면|장면|반면|국면|안면|평면|곡면|내면|외면)$/;
const doubleIf = (r) => r.split(/\s+/).slice(0, -1).some((w) => (/[가-힣]{2,}면$/.test(w) && !NOUN_MYEON.test(w)) || /[가-힣](아야|어야|여야|해야)$/.test(w));
function syncJosa() {
  const u = unitValue();
  for (const o of josaSel.options) o.text = particle(u, o.value);
  josaSel.style.width = `calc(${josaSel.options[josaSel.selectedIndex].text.length * 1.05 + 0.2}em + 16px)`;
  updatePreview();
}
// 안내 단추에 바뀔 문장 앞부분을 보여 준다(12-06 아스트라 r2: 조사만 보고는 고르기 어려움)
function hintLabels() {
  const u = unitValue(), head = clean(res.value).split(/\s+/).slice(0, 2).join(" ");
  document.querySelectorAll("#josa-hint [data-josa]").forEach((b) => { b.textContent = `몇 ${u}${particle(u, b.dataset.josa)} ${head}…`; });
}
josaSel.addEventListener("change", syncJosa);
document.querySelectorAll("#josa-hint [data-josa]").forEach((b) => b.addEventListener("click", () => { josaSel.value = b.dataset.josa; syncJosa(); }));

// ── 접수 건수(있을 때만) ──
function showCount(total) {
  const el = $("count");
  if (total > 0) { el.innerHTML = `지금까지 의뢰 <b>${total.toLocaleString("ko-KR")}</b>건 · <u>목록 보기</u>`; el.hidden = false; }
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
  const r = clean(res.value).replace(/[?？]+$/, ""), u = unitValue();
  return `${clean(obj.value)} 몇 ${u}${particle(u, josaSel.value)} ${r}?`;
}
// 12-06 아스트라 시험: 긴 질문은 입력칸에서 끝부분만 보여 → 보낼 문장 전체를 바로 아래에 줄바꿈해 보여 줌
const normQ = (q) => String(q).replace(/[\s?？]/g, "").toLowerCase();
function updatePreview() {
  const o = clean(obj.value), r = clean(res.value).replace(/[?？]+$/, "");
  $("preview").hidden = !(o || r);
  $("pv-q").textContent = question();
  $("josa-hint").hidden = !(josaSel.value === "myeon" && r && doubleIf(r)) || $("sheet").classList.contains("locked");
  if (!$("josa-hint").hidden) hintLabels();
  // 12-06 아스트라 r2·r3: 같은 실험(물건·단위·결과 — 서버와 같은 기준)이 이미 목록에 있으면 다 쓰기 전에 알려 주고,
  // 내기 단추도 '그 의뢰 보러 가기'로 바꾼다(닉네임·까닭은 남지 않으니 추천으로 응원)
  const myKey = `${normQ(o)}|${normQ(unitValue())}|${normQ(r)}`;
  const locked = $("sheet").classList.contains("locked");
  const same = o && r.length >= 2 && !locked && !send.classList.contains("ok")
    ? boardRows.find((x) => (x.k ? x.k === myKey : normQ(x.q) === normQ(question()))) : null;
  liveDup = same ? same.no : 0;
  const dh = $("dup-hint");
  dh.hidden = !same;
  if (same && dh.dataset.no !== String(same.no)) {
    dh.dataset.no = same.no;
    // 숫자 끝소리: 공·삼·육 → '으로', 그 밖(일·칠·팔 ㄹ받침 포함) → '로'
    const ro = "036".includes(String(same.no).slice(-1)) ? "으로" : "로";
    dh.textContent = `이미 No. ${pad(same.no)}${ro} 접수된 실험이에요. 추천하면 한 표가 더해져요 — 지금 적은 닉네임·까닭은 저장되지 않아요. `;
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip-btn"; b.textContent = "그 의뢰 보고 추천하기";
    b.addEventListener("click", () => goToItem(same.no));
    dh.append(b);
  } else if (!same) dh.dataset.no = "";
  if (!locked && !send.classList.contains("ok") && !send.disabled) send.textContent = liveDup ? `같은 의뢰 No. ${pad(liveDup)} 보러 가기 ↓` : "의뢰서 내기";
}
let liveDup = 0;
function setErr(id, msg) { $(id).textContent = msg || ""; }
// 비어 있거나 틀린 첫 칸(화면 순서)을 돌려준다 — 없으면 null
function check() {
  const o = clean(obj.value), r = clean(res.value).replace(/[?？]+$/, "");
  const unitBad = etcMode() && !/^[가-힣A-Za-z0-9]{1,4}$/.test(unitValue());
  obj.closest(".blank").classList.toggle("bad", !o);
  res.closest(".blank").classList.toggle("bad", r.length < 2);
  unitEtc.closest(".blank").classList.toggle("bad", unitBad);
  if (!o && r.length < 2) setErr("err-q", "무엇을, 어떻게 되면 — 두 빈칸을 채워 주세요.");
  else if (!o) setErr("err-q", "어떤 물건으로 실험할지 적어 주세요.");
  else if (unitBad) setErr("err-q", "단위는 한글·영문·숫자로 1~4자 적어 주세요. (예: 송이, 가닥, kg)");
  else if (r.length < 2) setErr("err-q", "궁금한 결과를 2자 이상 적어 주세요. (예: 하늘을 날까)");
  else setErr("err-q", "");
  let first = !o ? obj : unitBad ? unitEtc : r.length < 2 ? res : null;
  if (!agree.checked) { setErr("err-agree", "영상에 써도 좋다는 칸에 표시해 주세요."); first = first || agree; } else setErr("err-agree", "");
  // 12-06 법 점검: 개인정보 수집·이용 동의(만 14세 이상)는 영상 이용 동의와 따로
  if (!privacy.checked) { setErr("err-privacy", "개인정보 수집·이용 동의(만 14세 이상) 칸에 표시해 주세요."); first = first || privacy; } else setErr("err-privacy", "");
  return first;
}
for (const el of [obj, res, unitEtc]) el.addEventListener("input", () => { el.closest(".blank").classList.remove("bad"); if ($("err-q").textContent) setErr("err-q", ""); updatePreview(); });
// 12-06 아스트라 검토: 보내는 동안·접수 뒤에는 의뢰서를 잠근다(바꿔도 저장되지 않으므로). '하나 더 의뢰하기'에서 풀림
function lockSheet(on) {
  $("sheet").classList.toggle("locked", on);
  for (const el of $("sheet").querySelectorAll("input, select, textarea, button")) el.disabled = on;
  if (on) { $("josa-hint").hidden = true; $("dup-hint").hidden = true; }
}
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
// 12-06 사용자 "추천사항대로 구축": 공개를 고른 의뢰는 운영자 확인(승인) 뒤 목록에 올라간다 → 접수 직후는 '공개 확인 중'
const PUB_TEXT = { pub: "공개 — 아래 목록에 올라갔어요", private: "비공개 — 목록에는 보이지 않아요", held: "공개 확인 중 — 운영자가 확인하면 목록에 올라가요" };
function showCopy(rec, scroll) {
  $("c-no").textContent = "No. " + pad(rec.no);
  $("c-q").textContent = rec.q;
  $("c-nick").textContent = rec.nick || "익명 의뢰인";
  $("c-time").textContent = rec.time;
  $("c-pub-row").hidden = !PUB_TEXT[rec.pub];
  $("c-pub").textContent = PUB_TEXT[rec.pub] || "";
  $("to-board").hidden = rec.pub !== "pub";
  $("to-board").dataset.no = rec.no;
  $("copy").hidden = false;
  if (scroll) setTimeout(() => $("copy").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" }), REDUCED ? 0 : 650);
}
try {
  const last = JSON.parse(localStorage.getItem("pp_last") || "null");
  if (last && last.no) {
    showCopy(last, false);
    if (last.pub === "private") pub.checked = false; // 12-06 아스트라 r3: 다시 와서 '하나 더'를 눌러도 지난 비공개 선택 유지
  }
} catch {}

// ── 보내기 ──
const send = $("send");
// 12-06 아스트라 r3: 저장 뒤 응답이 끊겨 다시 눌러도 같은 의뢰가 두 번 저장되지 않게 — 같은 내용이면 같은 접수 요청 번호(rid)
let ridSig = "", rid = "";
$("sheet").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (send.classList.contains("ok")) { $("copy").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" }); return; }
  if (liveDup) { goToItem(liveDup); return; } // 같은 실험이 목록에 있으면 새로 내지 않고 그 의뢰로
  setErr("err-send", "");
  const bad = check();
  if (bad) { bad.focus({ preventScroll: true }); bad.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" }); return; }
  send.disabled = true; send.textContent = "접수하는 중…";
  const body = { r: "submit", obj: clean(obj.value), unit: unitValue(), unit_custom: etcMode(), josa: josaSel.value, result: clean(res.value).replace(/[?？]+$/, ""),
    reason: clean($("reason").value), nick: clean($("nick").value), agree: true, privacy: true, public: pub.checked, hp: $("hp").value, cid };
  const sig = JSON.stringify(body);
  if (sig !== ridSig) { ridSig = sig; rid = crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now(); }
  body.rid = rid;
  const asked = question();
  lockSheet(true);
  try {
    const d = await call(body);
    if (d.ok) {
      ridSig = ""; // 다음 의뢰는 새 접수 요청 번호
      // 서버가 확정한 질문·공개 상태로 사본을 만든다(공개 확인 중이면 목록에 바로 안 올라감)
      const state = typeof d.pub === "boolean" ? (d.pub ? "pub" : d.held ? "held" : "private") : (body.public ? "pub" : "private");
      const rec = { no: d.no, q: d.q || asked, nick: body.nick, time: fmtTime(new Date()), pub: state };
      localStorage.setItem("pp_last", JSON.stringify(rec));
      $("no").textContent = pad(d.no);
      const stamp = $("stamp"), sheet = $("sheet");
      stamp.classList.remove("hit", "on"); void stamp.offsetWidth; stamp.classList.add(REDUCED ? "on" : "hit");
      if (!REDUCED) { sheet.classList.remove("thud"); void sheet.offsetWidth; sheet.classList.add("thud"); }
      thump();
      if (d.total) showCount(d.total);
      if (state === "pub") { mine.add(d.no); localStorage.setItem("pp_mine", JSON.stringify([...mine])); }
      if (state === "held") { // 승인 전까지 이 기기 목록 맨 위에 '확인 중'으로(7일)
        waiting = waiting.filter((w) => w.no !== d.no).concat([{ no: d.no, q: rec.q, nick: body.nick, date: rec.time.slice(5, 10), at: Date.now() }]);
        localStorage.setItem("pp_wait", JSON.stringify(waiting));
      }
      loadBoard();
      showCopy(rec, true);
      send.disabled = false; send.classList.add("ok"); send.textContent = "접수 완료 · 사본 보기 ↓";
      return;
    }
    lockSheet(false);
    if (d.error === "dup") dupNotice(d.no);
    else if (d.error === "rate") setErr("err-send", "잠시 뒤에 다시 의뢰해 주세요. (한 기기에서 10분에 5건까지)");
    else if (d.error === "invalid" && d.field === "privacy") { setErr("err-privacy", "개인정보 수집·이용 동의(만 14세 이상) 칸에 표시해 주세요."); privacy.focus(); }
    else if (d.error === "invalid" && d.field === "agree") { setErr("err-agree", "영상에 써도 좋다는 칸에 표시해 주세요."); agree.focus(); }
    else if (d.error === "invalid") setErr("err-q", d.field === "obj" ? "물건 이름은 30자 안으로 적어 주세요." : d.field === "result" ? "일어날 일은 2~60자로 적어 주세요." : d.field === "unit" ? "단위는 한글·영문·숫자로 1~4자 적어 주세요. (예: 송이, 가닥, kg)" : d.field === "nick" ? "닉네임을 20자 이내로 줄여 주세요." : d.field === "reason" ? "궁금한 까닭을 300자 이내로 줄여 주세요." : "적은 내용을 한 번 더 확인해 주세요.");
    else setErr("err-send", "접수하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
  } catch {
    lockSheet(false);
    setErr("err-send", "접수 결과를 확인하지 못했어요. 인터넷 연결을 확인하고 다시 누르면 같은 의뢰의 접수 여부를 확인해요.");
  }
  send.disabled = false; send.textContent = "의뢰서 내기";
});

// 12-06 아스트라 검토: 공개된 의뢰와 같으면 내기 단추 바로 아래에 결과와 '그 의뢰 보러 가기'(추천으로 연결)
function dupNotice(no) {
  setErr("err-q", `이미 목록에 있는 실험이에요${no ? ` (No. ${pad(no)})` : ""}. 숫자나 상황을 바꾸면 새로 의뢰할 수 있어요.`);
  const el = $("err-send");
  el.textContent = "같은 의뢰가 있어서 새로 접수하지 않았어요. ";
  if (no) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "linkbtn"; b.textContent = `No. ${pad(no)} 의뢰 보고 추천하기 →`;
    b.addEventListener("click", () => goToItem(no));
    el.append(b);
  }
}

// ── 하나 더 ──
$("again").addEventListener("click", () => {
  lockSheet(false);
  // 12-06 아스트라 r2: 공개 선택은 직전 그대로 둔다(비공개로 낸 사람의 다음 의뢰가 모르게 공개되지 않게)
  obj.value = ""; res.value = ""; $("reason").value = ""; agree.checked = false; privacy.checked = false;
  josaSel.value = "myeon"; syncJosa(); setErr("err-send", "");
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
// 12-06 승인 뒤 공개: 이 기기에서 공개를 골라 보낸 의뢰 중 아직 목록에 없는 것(7일 동안 '확인 중'으로 보여 줌)
const WAIT_DAYS = 7;
let waiting = (() => { try { return (JSON.parse(localStorage.getItem("pp_wait") || "[]") || []).filter((w) => w && w.no && Date.now() - (w.at || 0) < WAIT_DAYS * 864e5); } catch { return []; } })();
let boardRows = [], boardSort = "votes", boardShown = 20;
const pendingVotes = new Set();
const sortedRows = () => [...boardRows].sort(boardSort === "votes" ? (a, b) => b.votes - a.votes || b.no - a.no : (a, b) => b.no - a.no);
function waitingCards() {
  // 승인돼 목록에 올라온 건 '내 의뢰'로 옮기고 확인 중 목록에서 뺀다
  const listed = new Set(boardRows.map((r) => r.no)), moved = waiting.filter((w) => listed.has(w.no));
  if (moved.length) {
    moved.forEach((w) => mine.add(w.no));
    waiting = waiting.filter((w) => !listed.has(w.no));
    localStorage.setItem("pp_mine", JSON.stringify([...mine]));
    localStorage.setItem("pp_wait", JSON.stringify(waiting));
  }
  return [...waiting].sort((a, b) => b.no - a.no).map((w) => `<li class="bitem mine wait" data-no="${w.no}"><div class="bmain"><p class="bq">${esc(w.q)}</p>` +
    `<p class="bmeta">No.${pad(w.no)} · ${esc(w.nick || "익명 의뢰인")} · ${esc(w.date || "")} · <b>내 의뢰 · 공개 확인 중</b></p></div>` +
    `<span class="bwait" aria-label="운영자가 확인하면 목록에 올라가요">확인 중</span></li>`).join("");
}
function renderBoard() {
  const rows = sortedRows(), mineWait = waitingCards();
  if (!rows.length) {
    boardList.innerHTML = mineWait + (mineWait ? '<li class="bempty">아직 공개된 의뢰가 없어요. 내 의뢰는 운영자가 확인하면 여기 올라가요.</li>'
      : '<li class="bempty">아직 공개된 의뢰가 없어요. 위 의뢰서로 첫 의뢰를 보내 보세요!</li>');
    boardMore.hidden = true;
    return;
  }
  boardList.innerHTML = mineWait + rows.slice(0, boardShown).map((r) => {
    const my = mine.has(r.no), on = voted.has(r.no), wait = pendingVotes.has(r.no);
    const label = wait ? "추천 중…" : `${on ? "추천함" : "추천"} <b>${r.votes}</b>`;
    return `<li class="bitem${my ? " mine" : ""}" data-no="${r.no}"><div class="bmain"><p class="bq">${esc(r.q)}</p>` +
      `<p class="bmeta">No.${pad(r.no)} · ${esc(r.nick || "익명 의뢰인")} · ${esc(r.date)}${my ? " · <b>내 의뢰</b>" : ""}</p></div>` +
      `<button type="button" class="bvote${on ? " on" : ""}" data-no="${r.no}" aria-pressed="${on}"${wait ? " disabled" : ""} aria-label="추천 ${r.votes}개${on ? ", 추천함" : ""}">${label}</button></li>`;
  }).join("");
  boardMore.hidden = rows.length <= boardShown;
}
async function loadBoard() {
  try {
    const d = await call({ r: "public" });
    if (d && d.ok) { boardRows = d.rows || []; renderBoard(); updatePreview(); }
  } catch { if (!boardRows.length) boardList.innerHTML = '<li class="bempty">목록을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</li>'; }
}
// 해당 번호 카드로(정렬·'더 보기'와 상관없이) 이동하고 잠깐 강조
async function goToItem(no) {
  if (!boardRows.some((r) => r.no === no)) await loadBoard();
  const i = sortedRows().findIndex((r) => r.no === no);
  if (i >= boardShown) boardShown = i + 1;
  renderBoard();
  const li = boardList.querySelector(`li[data-no="${no}"]`);
  (li || $("board")).scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
  if (li) { li.classList.remove("flash"); void li.offsetWidth; li.classList.add("flash"); }
}
$("to-board").addEventListener("click", (e) => goToItem(Number(e.currentTarget.dataset.no)));
// 12-06 아스트라 검토: 추천은 저장될 때까지 '추천 중…'으로 잠그고 순서를 그대로 둔다. 실패하면 까닭을 알려 준다
boardList.addEventListener("click", async (e) => {
  const btn = e.target.closest(".bvote");
  if (!btn) return;
  const no = Number(btn.dataset.no), row = boardRows.find((r) => r.no === no);
  if (!row || voted.has(no) || pendingVotes.has(no)) return;
  pendingVotes.add(no); setErr("board-msg", ""); renderBoard();
  let err = "";
  try {
    const d = await call({ r: "vote", no, cid });
    if (d && d.ok) {
      row.votes = d.votes; voted.add(no); localStorage.setItem("pp_votes", JSON.stringify([...voted]));
      // r4: 같은 의뢰 안내를 보고 추천했으면 안내도 결과로 바꾼다
      if (liveDup === no && !$("dup-hint").hidden) $("dup-hint").textContent = `No. ${pad(no)}에 추천했어요. 같은 질문이라 새 의뢰는 접수되지 않아요.`;
    }
    else err = d && d.error === "rate" ? "잠시 뒤 다시 추천해 주세요." : "추천을 저장하지 못했어요. 다시 눌러 주세요.";
  } catch { err = "추천을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요."; }
  pendingVotes.delete(no);
  renderBoard();
  if (err) setErr("board-msg", err);
});
document.querySelectorAll(".board-sort button").forEach((b) => b.addEventListener("click", () => {
  boardSort = b.dataset.sort;
  document.querySelectorAll(".board-sort button").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
  renderBoard();
}));
boardMore.addEventListener("click", () => { boardShown += 20; renderBoard(); });
syncJosa(); // 이어 주는 말·미리보기 처음 맞추기(목록·보내기 단추가 다 준비된 뒤)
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
  // 12-06 아스트라 r2: 긴 질문이 의뢰인 줄을 덮지 않게 — 정해 둔 칸(390~860) 안에 들어갈 때까지 글자를 줄인다
  g.fillStyle = "#152B6B";
  const q = $("c-q").textContent;
  for (const [fs, lh] of [[64, 84], [56, 74], [48, 64], [42, 56], [36, 48]]) {
    g.font = F(900, fs);
    if (lines(g, q, W - 484) * lh <= 470 || fs === 36) { wrap(g, q, 140, 390 + fs, W - 484, lh); break; } // 도장(오른쪽 위)과 16px 이상 띄움
  }
  g.fillStyle = "#5A6FA8"; g.font = F(600, 36); g.fillText("의뢰인", 140, 930); g.fillText("접수", 140, 990);
  g.fillStyle = "#1E3A8A"; g.font = F(800, 36); g.fillText($("c-nick").textContent, 290, 930); g.fillText($("c-time").textContent, 290, 990);
  if (!$("c-pub-row").hidden) { g.fillStyle = "#5A6FA8"; g.font = F(600, 30); g.fillText("목록 " + $("c-pub").textContent.split(" — ")[0], 140, 1045); }
  g.save(); g.translate(W - 230, 520); g.rotate(-14 * Math.PI / 180); g.strokeStyle = "#E5483B"; g.lineWidth = 12; g.globalAlpha = .9;
  g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.stroke(); g.fillStyle = "#E5483B"; g.font = F(900, 52); g.textAlign = "center"; g.fillText("접수", 0, 18); g.restore();
  ruler(g, 80, 1160, W - 160);
  g.fillStyle = "#F4F7FB"; g.font = F(800, 38); g.textAlign = "center"; g.fillText("쓸데없는 상상에 물리학을 낭비합니다", W / 2, 1250);
  g.fillStyle = "#3CC8F2"; g.font = F(700, 30); g.fillText("@ppyeollihak", W / 2, 1300);
  const a = document.createElement("a"); a.download = `뻘리학 의뢰서 사본 No.${pad(JSON.parse(localStorage.getItem("pp_last") || "{}").no || 0)}.png`;
  a.href = c.toDataURL("image/png"); document.body.append(a); a.click(); a.remove();
});
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function lines(g, text, maxW) {
  let n = 1, line = "";
  for (const ch of text) {
    if (g.measureText(line + ch).width > maxW && line) { n++; line = ch.trimStart(); } else line += ch;
  }
  return n;
}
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
