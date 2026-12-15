/* ============ SETTINGS ============ */
const ROLL_NO = "2601030111";   // <-- CHANGE THIS to your roll number
const KEY = "skillswap_v1", START = 10, MAX_ACTIVE = 3, H = 3600000;
const CATS = ["Programming", "Design", "Music", "Language", "Academics"];
const LEVELS = ["Beginner", "Intermediate", "Advanced"];
let S;                 // the whole app state (saved in localStorage)

/* ============ 1. DATA: seed, load, save ============ */
function seed() {
  const now = Date.now();
  const T = [ // title, mentorId, category, level, minutes, cost, rating, ratingCount
    ["Python Basics",1,"Programming","Beginner",60,3,4.6,12],
    ["Web Dev with HTML/CSS",2,"Programming","Intermediate",60,4,4.4,9],
    ["Data Structures in Java",3,"Programming","Advanced",60,5,4.8,6],
    ["Figma UI Design",4,"Design","Beginner",30,2,4.2,10],
    ["Logo Design in Canva",5,"Design","Beginner",30,1,4.0,7],
    ["Guitar for Beginners",2,"Music","Beginner",60,3,4.7,15],
    ["Piano Chords",3,"Music","Intermediate",30,2,4.3,5],
    ["Spoken German A1",4,"Language","Beginner",60,3,4.5,11],
    ["French Conversation",5,"Language","Intermediate",60,4,4.1,4],
    ["Calculus Doubt Clearing",1,"Academics","Intermediate",60,4,4.6,8],
    ["Statistics Made Easy",3,"Academics","Beginner",30,2,4.4,13],
    ["Excel for Beginners",4,"Academics","Beginner",30,1,3.9,6]];
  const members = ["Aarav", "Diya", "Kabir", "Meera", "Rohan"].map((n, i) => ({ id: i + 1, name: n }));
  const offers = T.map((t, i) => {
    const hrs = i === 11 ? [20] : [1.5 + 3 * i, 26 + 4 * i, 60 + 2 * i, 100]; // last offer has ONE slot (will be Fully Booked)
    return { id: i + 1, title: t[0], mentorId: t[1], category: t[2], level: t[3], duration: t[4], cost: t[5],
      baseRating: t[6], baseCount: t[7],
      slots: hrs.map((h, k) => ({ id: (i + 1) + "-" + k, start: now + Math.round(h * H), bookingId: null })) };
  });
  S = { members, offers, bookings: [], ledger: [], user: 1 };
  // demo data: Diya already booked a session that started 1 hour ago (mentor can complete it)
  const past = { id: "1-p", start: now - H, bookingId: null };
  offers[0].slots.unshift(past);
  place(2, offers[0], past, now - 3 * H);
  place(3, offers[11], offers[11].slots[0], now);   // Kabir took the only Excel slot
  return S;
}
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
function load() {
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
  if (!S) { seed(); save(); }
}

/* ============ 2. HELPERS ============ */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mem = id => S.members.find(m => m.id === id);
const offerOf = id => S.offers.find(o => o.id === id);
const fmt = t => new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const end = (o, s) => s.start + o.duration * 60000;
// Balance is NEVER stored. It is always START + sum(ledger) => it can never disagree with the ledger.
const balance = id => START + S.ledger.filter(l => l.memberId === id).reduce((a, l) => a + l.amount, 0);
const openCount = o => o.slots.filter(s => !s.bookingId && s.start > Date.now()).length;
function avgRating(o) {
  const r = S.bookings.filter(b => b.offerId === o.id && b.rating).map(b => b.rating);
  const n = o.baseCount + r.length;
  return n ? (o.baseRating * o.baseCount + r.reduce((a, b) => a + b, 0)) / n : 0;
}
const ok = msg => ({ ok: true, msg }), err = msg => ({ ok: false, msg });
function ledger(memberId, type, amount, bookingId, note, date) {
  S.ledger.push({ id: S.ledger.length + 1, memberId, type, amount, bookingId, note, date: date || Date.now() });
}

/* ============ 3. BUSINESS RULES (all money/booking logic lives here) ============ */
function place(learnerId, o, s, when) {   // creates the booking + deducts credits together
  const b = { id: "BK-" + (1001 + S.bookings.length), offerId: o.id, slotId: s.id, learnerId, cost: o.cost, status: "Booked", rating: null };
  s.bookingId = b.id; S.bookings.push(b);
  ledger(learnerId, "booking", -o.cost, b.id, o.title, when);
  return b;
}
function book(learnerId, offerId, slotId) {
  const o = offerOf(offerId), s = o.slots.find(x => x.id === slotId);
  if (!s) return err("Please choose a time slot.");
  if (o.mentorId === learnerId) return err("Blocked: you cannot book your own offer.");
  if (s.start <= Date.now()) return err("Blocked: this slot is in the past.");
  if (s.bookingId) return err("Blocked: this slot is unavailable (already taken).");
  if (balance(learnerId) < o.cost) return err(`Blocked: not enough credits. Needs ${o.cost}, you have ${balance(learnerId)}.`);
  const active = S.bookings.filter(b => b.learnerId === learnerId && b.status === "Booked");
  if (active.length >= MAX_ACTIVE) return err("Blocked: booking limit reached (3 active bookings).");
  const clash = active.find(b => { const o2 = offerOf(b.offerId), s2 = o2.slots.find(x => x.id === b.slotId); return s.start < end(o2, s2) && s2.start < end(o, s); });
  if (clash) return err(`Blocked: this overlaps your session ${clash.id}.`);
  const b = place(learnerId, o, s, Date.now());
  return ok(`Booked! Your booking ID is ${b.id}. ${o.cost} credits deducted.`);
}
function cancel(bookingId, userId) {
  const b = S.bookings.find(x => x.id === bookingId);
  if (!b || b.learnerId !== userId) return err("Booking not found.");
  if (b.status !== "Booked") return err(`Not allowed: a ${b.status} session cannot be cancelled.`);
  const o = offerOf(b.offerId), s = o.slots.find(x => x.id === b.slotId);
  const refund = (s.start - Date.now() >= 2 * H) ? b.cost : Math.floor(b.cost / 2);  // 2-hour rule
  b.status = "Cancelled"; s.bookingId = null;                                          // slot reopens
  if (refund > 0) ledger(userId, "refund", refund, b.id, o.title);
  return ok(`Cancelled ${b.id}. Refund: ${refund} of ${b.cost} credits.`);
}
function complete(bookingId, mentorId) {
  const b = S.bookings.find(x => x.id === bookingId), o = offerOf(b.offerId), s = o.slots.find(x => x.id === b.slotId);
  if (o.mentorId !== mentorId) return err("Only the mentor of this offer can complete it.");
  if (b.status === "Cancelled") return err("Not allowed: a Cancelled session cannot be completed.");
  if (b.status === "Completed") return err("This session is already completed.");
  if (Date.now() < s.start) return err("Not allowed: the session has not started yet.");
  b.status = "Completed";
  ledger(mentorId, "earning", b.cost, b.id, o.title);
  return ok(`Completed ${b.id}. ${b.cost} credits added to your wallet.`);
}
function rate(bookingId, userId, n) {
  const b = S.bookings.find(x => x.id === bookingId);
  if (!b || b.learnerId !== userId) return err("Booking not found.");
  if (b.status !== "Completed") return err("You can only rate a Completed session.");
  if (b.rating) return err("Blocked: you already rated this session.");
  if (!Number.isInteger(n) || n < 1 || n > 5) return err("Rating must be 1 to 5.");
  b.rating = n;
  return ok("Thanks! Your rating was saved.");
}
function createOffer(mentorId, f) {
  const title = f.title.trim();
  if (title.length < 3) return err("Title must be at least 3 characters.");
  if (!CATS.includes(f.category)) return err("Choose a category.");
  if (!LEVELS.includes(f.level)) return err("Choose a level.");
  if (![30, 60].includes(f.duration)) return err("Duration must be 30 or 60 minutes.");
  if (!Number.isInteger(f.cost) || f.cost < 1 || f.cost > 5) return err("Credit cost must be a whole number from 1 to 5.");
  const times = f.slots.filter(v => v).map(v => new Date(v).getTime());
  if (times.length === 0) return err("Add at least one time slot.");
  if (times.some(t => isNaN(t) || t <= Date.now())) return err("Every slot must be in the future.");
  if (new Set(times).size !== times.length) return err("Slots must be different times.");
  const id = S.offers.length + 1;
  S.offers.push({ id, title, mentorId, category: f.category, level: f.level, duration: f.duration, cost: f.cost, baseRating: 0, baseCount: 0,
    slots: times.map((t, k) => ({ id: id + "-" + k, start: t, bookingId: null })) });
  return ok(`Offer "${title}" created with ${times.length} slot(s).`);
}

/* ============ 4. UI ============ */
let view = "market", toastTimer;
function act(r) {            // run after any rule: save, show message, redraw
  save(); toast(r); render();
}
function toast(r) {
  const t = $("toast"); t.textContent = r.msg; t.className = r.ok ? "ok" : "err";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = "", 6000);
}
const opts = (arr, first) => (first ? `<option value="">${first}</option>` : "") + arr.map(a => `<option>${a}</option>`).join("");

function render() {
  $("user").innerHTML = S.members.map(m => `<option value="${m.id}" ${m.id === S.user ? "selected" : ""}>${esc(m.name)}</option>`).join("");
  $("bal").textContent = balance(S.user) + " credits";
  $("roll").textContent = "Roll No: " + ROLL_NO;
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.v === view));
  document.querySelectorAll("section").forEach(s => s.classList.toggle("on", s.id === view));
  if (view === "market") cards();
  if (view === "wallet") walletView();
  if (view === "sessions") sessionsView();
  if (view === "mentor") mentorView();
}

function cards() {
  const q = $("q").value.trim().toLowerCase(), cat = $("cat").value, lvl = $("lvl").value, sort = $("sort").value;
  let list = S.offers.filter(o =>
    (!q || o.title.toLowerCase().includes(q) || mem(o.mentorId).name.toLowerCase().includes(q)) &&
    (!cat || o.category === cat) && (!lvl || o.level === lvl));
  if (sort === "costA") list.sort((a, b) => a.cost - b.cost);
  if (sort === "costD") list.sort((a, b) => b.cost - a.cost);
  if (sort === "rateD") list.sort((a, b) => avgRating(b) - avgRating(a));
  if (sort === "rateA") list.sort((a, b) => avgRating(a) - avgRating(b));
  $("cards").innerHTML = list.length ? list.map(o => {
    const n = openCount(o), r = avgRating(o), now = Date.now();
    const slotOpts = o.slots.slice().sort((a, b) => a.start - b.start).map(s =>
      `<option value="${s.id}">${fmt(s.start)}${s.bookingId ? " (taken)" : s.start <= now ? " (past)" : ""}</option>`).join("");
    return `<div class="card"><h3>${esc(o.title)}</h3>
      <p class="muted">Mentor: ${esc(mem(o.mentorId).name)}</p>
      <p><span class="tag">${o.category}</span><span class="tag">${o.level}</span><span class="tag">${o.duration} min</span></p>
      <p><span class="cost">${o.cost} credits</span> &nbsp; Rating ${r ? r.toFixed(1) + " / 5" : "none yet"} &nbsp; ${n} open slot${n === 1 ? "" : "s"}</p>
      ${n ? `<div class="row"><label>Time slot<select id="sl${o.id}">${slotOpts}</select></label>
        <button onclick="act(book(S.user, ${o.id}, $('sl${o.id}').value))">Book this session</button></div>`
        : `<span class="full">Fully Booked</span>`}</div>`;
  }).join("") : `<div class="empty">No offers match your search. Clear a filter to see more.</div>`;
}

function walletView() {
  const rows = S.ledger.filter(l => l.memberId === S.user).slice().reverse();
  const sum = rows.reduce((a, l) => a + l.amount, 0);
  $("wallet").innerHTML = `<div class="box"><p class="muted">Current balance</p><p class="big">${balance(S.user)} credits</p>
    <p class="muted">Check: ${START} starting + ${sum} from ledger = ${START + sum}</p></div>
    <h2>Transaction history</h2>` + (rows.length ? `<div class="wrap"><table><tr><th>Date</th><th>Type</th><th>Amount</th><th>Session</th></tr>` +
    rows.map(l => `<tr><td>${fmt(l.date)}</td><td>${l.type}</td><td class="${l.amount > 0 ? "plus" : "minus"}">${l.amount > 0 ? "+" : ""}${l.amount}</td><td>${l.bookingId} - ${esc(l.note)}</td></tr>`).join("") + `</table></div>`
    : `<div class="empty">No transactions yet. Book a session from the Marketplace.</div>`);
}

function sessionsView() {
  const mine = S.bookings.filter(b => b.learnerId === S.user).slice().reverse();
  $("sessions").innerHTML = `<h2>My sessions</h2>` + (mine.length ? `<div class="wrap"><table><tr><th>ID</th><th>Skill</th><th>Mentor</th><th>Time</th><th>Credits</th><th>Status</th><th>Action</th></tr>` +
    mine.map(b => {
      const o = offerOf(b.offerId), s = o.slots.find(x => x.id === b.slotId);
      let a = "";
      if (b.status === "Booked") a = `<button class="danger" onclick="act(cancel('${b.id}', S.user))">Cancel</button>`;
      if (b.status === "Completed") a = b.rating ? `You rated ${b.rating} / 5` :
        `<select id="r${b.id}" aria-label="Rating">${[5, 4, 3, 2, 1].map(n => `<option>${n}</option>`).join("")}</select> <button onclick="act(rate('${b.id}', S.user, +$('r${b.id}').value))">Rate</button>`;
      return `<tr><td>${b.id}</td><td>${esc(o.title)}</td><td>${esc(mem(o.mentorId).name)}</td><td>${fmt(s.start)}</td><td>${b.cost}</td><td class="st ${b.status}">${b.status}</td><td>${a}</td></tr>`;
    }).join("") + `</table></div>` : `<div class="empty">You have no sessions yet. Find one in the Marketplace.</div>`);
}

function mentorView() {
  const myOffers = S.offers.filter(o => o.mentorId === S.user);
  const bks = S.bookings.filter(b => offerOf(b.offerId).mentorId === S.user)
    .sort((a, b) => offerOf(a.offerId).slots.find(x => x.id === a.slotId).start - offerOf(b.offerId).slots.find(x => x.id === b.slotId).start);
  $("mentor").innerHTML = `<h2>Create an offer</h2>
    <form class="box" onsubmit="event.preventDefault(); makeOffer()">
      <label>Title<input id="mt"></label>
      <label>Category<select id="mc">${opts(CATS, "Choose...")}</select></label>
      <label>Level<select id="ml">${opts(LEVELS, "Choose...")}</select></label>
      <label>Duration<select id="md"><option value="30">30 minutes</option><option value="60">60 minutes</option></select></label>
      <label>Credit cost (1 to 5)<input id="mp" type="number" min="1" max="5"></label>
      <label>Slot 1<input id="s1" type="datetime-local"></label>
      <label>Slot 2 (optional)<input id="s2" type="datetime-local"></label>
      <label>Slot 3 (optional)<input id="s3" type="datetime-local"></label>
      <button>Create offer</button></form>
    <h2>Bookings on my offers</h2>` + (bks.length ? `<div class="wrap"><table><tr><th>ID</th><th>Skill</th><th>Learner</th><th>Start</th><th>Status</th><th>Action</th></tr>` +
    bks.map(b => { const o = offerOf(b.offerId), s = o.slots.find(x => x.id === b.slotId);
      return `<tr><td>${b.id}</td><td>${esc(o.title)}</td><td>${esc(mem(b.learnerId).name)}</td><td>${fmt(s.start)}</td><td class="st ${b.status}">${b.status}</td>
      <td>${b.status === "Completed" ? "" : `<button onclick="act(complete('${b.id}', S.user))">Mark completed</button>`}</td></tr>`; }).join("") + `</table></div>`
    : `<div class="empty">No one has booked your offers yet.</div>`) +
    `<h2>My offers</h2>` + (myOffers.length ? myOffers.map(o => `<p>${esc(o.title)} - ${o.cost} credits, ${openCount(o)} open slot(s)</p>`).join("") : `<div class="empty">You have not created an offer yet.</div>`);
}
function makeOffer() {
  const r = createOffer(S.user, { title: $("mt").value, category: $("mc").value, level: $("ml").value,
    duration: +$("md").value, cost: parseInt($("mp").value, 10), slots: [$("s1").value, $("s2").value, $("s3").value] });
  if (r.ok) act(r); else toast(r);
}

/* ============ 5. START ============ */
load();
$("cat").innerHTML = opts(CATS, "All categories");
$("lvl").innerHTML = opts(LEVELS, "All levels");
["q", "cat", "lvl", "sort"].forEach(id => $(id).addEventListener("input", cards));
$("user").addEventListener("change", e => { S.user = +e.target.value; save(); render(); });
$("nav").addEventListener("click", e => { if (e.target.dataset.v) { view = e.target.dataset.v; render(); } });
$("reset").addEventListener("click", () => { localStorage.removeItem(KEY); load(); toast(ok("Demo data restored.")); render(); });
render();
