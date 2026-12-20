"use strict";
const $ = (s, r = document) => r.querySelector(s), KEY = "channel-desk-v1";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/* ---------- dates: plain yyyy-mm-dd strings in the viewer's own time zone ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s) && iso(day(s)) === s;
const add = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const gap = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const today = () => iso(new Date());
const say = (s, o = { weekday: "long", day: "numeric", month: "long" }) => day(s).toLocaleDateString("en-GB", o);
const num = n => Math.round(n).toLocaleString("en-GB");

/* ---------- saved state (this browser only) ---------- */
const fresh = () => ({ v: 1, start: "2026-12-21", time: "17:00", channel: "", done: {}, posts: {}, numbers: [], calc: { mins: 4, rate: 4, goal: 1000 } });
const plain = o => o && typeof o === "object" && !Array.isArray(o);
function clean(o) {
  if (!plain(o) || o.v !== 1 || !isDate(o.start)) throw Error("not a backup");
  const s = fresh(), n = x => Number.isFinite(+x) && +x >= 0 ? +x : 0;
  s.start = o.start; s.time = /^([01]\d|2[0-3]):[0-5]\d$/.test(o.time) ? o.time : s.time; s.channel = String(o.channel ?? "").slice(0, 60);
  s.done = {}; for (const k in plain(o.done) ? o.done : {}) if (o.done[k]) s.done[k] = 1;
  for (const p of POSTS) { const q = plain(o.posts) && o.posts[p.id]; if (!plain(q)) continue;
    const r = s.posts[p.id] = {}; if (isDate(q.date ?? "")) r.date = q.date; if (q.notes) r.notes = String(q.notes).slice(0, 5000);
    if (plain(q.posted)) { r.posted = {}; for (const k of p.on) if (q.posted[k]) r.posted[k] = 1; } }
  s.numbers = (Array.isArray(o.numbers) ? o.numbers : []).filter(r => plain(r) && isDate(r.date ?? "")).map(r => ({ date: r.date, subs: n(r.subs), hours: n(r.hours), shorts: n(r.shorts), income: n(r.income) })).sort((a, b) => a.date < b.date ? -1 : 1);
  for (const k in s.calc) if (plain(o.calc) && +o.calc[k] > 0 && Number.isFinite(+o.calc[k])) s.calc[k] = +o.calc[k];
  return s;
}
let memory = null;
function load() {
  if (memory) return memory;
  let raw; try { raw = localStorage.getItem(KEY); } catch { return memory = fresh(); }
  if (!raw) return fresh();
  try { return clean(JSON.parse(raw)); } catch { try { localStorage.setItem(KEY + "-damaged", raw); } catch {} return fresh(); }
}
/** Re-reads before every change, so two open tabs don't undo each other. */
function change(fn, message) {
  const s = load(); fn(s);
  try { localStorage.setItem(KEY, JSON.stringify(s)); if (message) toast(message); } catch { memory = s; toast("This browser won't save. Download a backup in Settings before you close the page."); }
}
let timer; function toast(m) { $("#toast").textContent = m; clearTimeout(timer); timer = setTimeout(() => $("#toast").textContent = "", 5000); }
async function copy(t) { try { await navigator.clipboard.writeText(t); toast("Copied"); } catch { toast("Couldn't copy. Select the text and copy it by hand."); } }

/* ---------- the plan, worked out from state ---------- */
const dateOf = (s, p) => s.posts[p.id]?.date || add(s.start, p.day);
const label = p => `${p.kind} ${p.n}`;
const posted = (s, p) => p.on.every(k => s.posts[p.id]?.posted?.[k]);
const begun = (s, p) => p.on.some(k => s.posts[p.id]?.posted?.[k]);
const status = (s, p) => posted(s, p) ? "Posted" : begun(s, p) ? "Partly posted" : s.done[p.id + ":approve"] ? "Approved" : p.built || s.done[p.id + ":build"] ? "Ready to watch" : "Planned";
const buildAsk = p => p.kind !== "Long video" ? `Build Short ${p.n}: "${p.hook}". Concept: ${p.concept}. Run this test first and write the script from the real result: ${p.test}.` : `Build long video ${p.n} (8-12 minutes): "${p.hook}". ${p.concept}. Test: ${p.test}.`;
function tasks(s) {
  const out = JOBS.map(([id, d, who, title, text]) => ({ id, date: add(s.start, d), who, title, text }));
  for (const p of POSTS) { const d = dateOf(s, p), t = (k, n, who, title, text) => out.push({ id: `${p.id}:${k}`, date: add(d, n), who, title, text, post: p });
    t("build", p.kind !== "Long video" ? -4 : -6, "claude", `Test and build ${label(p)}`, buildAsk(p));
    t("approve", -1, "you", `Watch and approve ${label(p)}`, `"${p.hook}". Watch it with sound. Check the claims match the test.`);
    t("post", 0, "you", `Post ${label(p)} at ${s.time}`, `"${p.hook}". Goes to ${p.on.map(k => PLATFORMS[k]).join(", ")}. On YouTube, switch it from private to public.`);
    t("reply", 1, "you", `Reply to comments on ${label(p)}`, "Answer every real comment. Save good questions: they are future episodes."); }
  return out.map(t => ({ ...t, done: t.id.endsWith(":post") ? posted(s, t.post) : t.id.endsWith(":build") && t.post.built ? true : !!s.done[t.id] })).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
function tick(id, on) {
  const [pid, kind] = id.split(":");
  change(s => { if (kind === "post") { const p = POSTS.find(p => p.id === pid), r = s.posts[pid] ??= {}; r.posted = on ? Object.fromEntries(p.on.map(k => [k, 1])) : {}; }
    else if (on) s.done[id] = 1; else delete s.done[id]; });
}
const caption = p => p.caption || (p.id === "s1" ? "Some AI lets a weaker AI write first, and the answer doesn't get worse.\n\nWe tested it on two toy models: 2.1 letters per big-model pass instead of 1.\n\nWhat should we test next?\n\n(AI voices, real experiment.)"
  : `${p.hook}${/[?.]$/.test(p.hook) ? "" : "."}\n\nWe tested it: [add the real result]\n\n${p.ask}\n\n(AI voices, real experiment.)`);

/* ---------- pages ---------- */
const face = w => `<span class="face ${w}" aria-hidden="true"></span>`;
const task = (t, when) => `<li class="task ${t.done ? "done" : ""}"><input type="checkbox" id="t-${t.id}" data-task="${t.id}" ${t.done ? "checked" : ""}><label for="t-${t.id}">${esc(t.title)}</label>
 <div><span class="who">${face(t.who)}${t.who === "you" ? "You" : "Claude"}${when ? `, due ${say(t.date, { weekday: "short", day: "numeric", month: "short" })}` : ""}</span><p>${esc(t.text)}</p>
 ${t.who === "claude" && !t.done ? `<button class="btn" data-copy="${esc(t.text)}" aria-label="Copy request for Claude: ${esc(t.title)}">Copy request for Claude</button>` : ""}${t.post ? `<button class="link" data-post="${t.post.id}" aria-label="Open ${label(t.post)}, ${esc(t.title)}">Open ${label(t.post)}</button>` : ""}</div></li>`;
const group = (h, list, when) => list.length ? `<h2>${h}</h2><ul class="tasks">${list.map(t => task(t, when)).join("")}</ul>` : "";

let showAll = false; const ticked = new Set();   // ticked on this visit: stay visible, so a slip can be undone
const PAGES = {
  today(s) {
    const now = today(), n = gap(s.start, now), all = tasks(s), due = all.filter(t => t.date === now), late = all.filter(t => t.date < now && (!t.done || ticked.has(t.id))), soon = all.filter(t => t.date > now && (!t.done || ticked.has(t.id))).slice(0, 4 + all.filter(t => t.date > now && ticked.has(t.id)).length);
    const next = POSTS.filter(p => !posted(s, p)).sort((a, b) => dateOf(s, a) < dateOf(s, b) ? -1 : 1)[0], phase = PHASES.find(p => n >= p.from && n <= p.to), left = due.filter(t => !t.done).length;
    const head = n < 0 ? `Day 1 is ${n === -1 ? "tomorrow" : "in " + -n + " days"}` : n > 89 ? "The 90 days are done" : `Day ${n + 1} of 90`;
    const sub = n < 0 ? `${say(s.start)}. You can start early: tick anything off now.` : phase ? `${phase.name}: ${phase.aim}` : "Plan the next 90 days from what worked.";
    return `<div class="today"><div><div class="lead"><h1>${head}</h1><p>${esc(sub)}</p></div>
      ${group(left ? "Do today" : "Done for today", due)}${!due.length && n >= 0 ? `<p class="stack" style="margin-bottom:2rem">Nothing is due today.</p>` : ""}
      ${group(`Catch up (${late.filter(t => !t.done).length})`, showAll ? late : late.slice(0, 5), 1)}${late.length > 5 ? `<div class="bar"><button class="btn" data-all>${showAll ? "Show fewer" : `Show all ${late.length}`}</button><a href="#settings">Fallen behind? Move Day 1 in Settings.</a></div>` : ""}
      ${group("Coming up", soon, 1)}</div>
      <aside class="stack">${next ? `<h2>Next video</h2><button class="poster ${next.pillar}" data-post="${next.id}"><span>${label(next)}, ${status(s, next).toLowerCase()}</span><b>${esc(next.hook)}</b><span class="pair">${face("you")}${face("claude")}</span><span>${say(dateOf(s, next))} at ${s.time}</span></button>` : `<h2>Every planned video is posted</h2>`}</aside></div>`;
  },
  calendar(s) {
    month ??= today() < s.start ? s.start.slice(0, 7) : today().slice(0, 7);
    const first = month + "-01", lead = (day(first).getDay() + 6) % 7, from = add(first, -lead), dim = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate(), cells = Math.ceil((lead + dim) / 7) * 7;
    const on = d => POSTS.filter(p => dateOf(s, p) === d), slot = p => `<button class="slot ${p.pillar}" data-post="${p.id}">${esc(p.hook)}<small>${label(p)}, ${s.time}<br>${status(s, p)}</small></button>`;
    let grid = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<div class="wd">${d}</div>`).join(""), list = "";
    for (let i = 0; i < cells; i++) { const d = add(from, i), ps = on(d), inM = d.startsWith(month);
      grid += `<div class="cell ${inM ? "" : "out"} ${d === today() ? "now" : ""}"><span class="d">${+d.slice(8)}${d === today() ? " Today" : ""}${d === s.start ? " Day 1" : ""}</span>${ps.map(slot).join("")}</div>`;
      if (inM && ps.length) list += `<li><span>${say(d, { weekday: "short", day: "numeric" })}</span><div class="stack">${ps.map(slot).join("")}</div></li>`; }
    const inMonth = POSTS.filter(p => dateOf(s, p).startsWith(month)).length;
    return `<h1>What goes out, and when</h1><div class="bar"><button class="btn" data-month="-1">Previous</button><h2 aria-live="polite">${say(first, { month: "long", year: "numeric" })}</h2><button class="btn" data-month="1">Next</button><span class="soft">${inMonth} ${inMonth === 1 ? "video" : "videos"}</span><button class="btn" data-ics>Add all to my calendar app</button></div>
      <div class="month">${grid}</div><ul class="daylist">${list || "<li style='display:block'>No videos this month.</li>"}</ul>
      <div class="bar key">${Object.entries(PILLARS).map(([k, v]) => `<span><i class="${k}"></i>${v}</span>`).join("")}</div>
      <p>Three Shorts a week, basics first, and a long video about every two weeks. ${s.time} is a starting guess: once YouTube Studio shows when your viewers are online, change it in Settings.</p>`;
  },
  plan(s) {
    const n = gap(s.start, today()), all = tasks(s);
    return `<div class="lead"><h1>90 days, four stages</h1><p>The aim by the end: one format that clearly works, and a first paying customer or sponsor. Ad income comes later, because YouTube asks for an audience first.</p></div>
      ${PHASES.map(p => { const a = add(s.start, p.from), b = add(s.start, p.to), o = { day: "numeric", month: "short" }, jobs = all.filter(t => !t.post && !t.id.startsWith("num") && t.date >= a && t.date <= b), vids = POSTS.filter(q => dateOf(s, q) >= a && dateOf(s, q) <= b).sort((x, y) => dateOf(s, x) < dateOf(s, y) ? -1 : 1);
        return `<section class="phase"><div><h2>${p.name}</h2><p>Days ${p.from + 1} to ${p.to + 1}${n >= p.from && n <= p.to ? ", you are here" : ""}</p><p class="soft">${say(a, o)} to ${say(b, o)}</p></div><div><p><b>${p.aim}</b></p><p>${p.rule}</p>
        <ul>${jobs.map(t => `<li>${face(t.who)}<span>${t.done ? "<s>" : ""}${esc(t.title)}${t.done ? "</s> done" : ""} <span class="soft">${t.who === "you" ? "you" : "Claude"}, ${say(t.date, o)}</span></span></li>`).join("")}</ul>
        ${vids.length ? `<details style="margin-top:.8rem"><summary>${vids.length} videos</summary><ul>${vids.map(v => `<li><button class="link" data-post="${v.id}">${say(dateOf(s, v), o)}: ${esc(v.hook)}</button></li>`).join("")}</ul></details>` : ""}</div></section>`; }).join("")}`;
  },
  money(s) {
    const N = s.numbers, last = N[N.length - 1], prev = N[N.length - 2], c = s.calc, total = N.reduce((a, r) => a + r.income, 0);
    const pace = (k, goal) => { if (!last) return ""; if (last[k] >= goal) return "Reached"; if (!prev || last[k] <= prev[k]) return ""; const perDay = (last[k] - prev[k]) / gap(prev.date, last.date), d = (goal - last[k]) / perDay; return d > 1825 ? "More than 5 years at the latest pace" : `About ${num(Math.max(1, d / 7))} weeks at the latest pace`; };
    const meter = (name, k, goal) => { const v = last?.[k] || 0, pc = Math.min(100, v / goal * 100); return `<div><div class="row"><span>${name}</span><b>${num(v)} of ${num(goal)}</b></div><div class="meter" role="progressbar" aria-label="${name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(pc)}"><i style="width:${pc}%"></i></div><span class="soft">${pace(k, goal)}</span></div>`; };
    const f = (id, name, v, extra = "") => `<label class="field">${name}<input id="${id}" name="${id}" value="${esc(v)}" ${extra}></label>`, nn = 'type="number" min="0" step="any" inputmode="decimal" required';
    return `<div class="lead"><h1>The road to getting paid</h1><p>${last ? `Recorded income so far: <b>$${total.toLocaleString("en-GB", { maximumFractionDigits: 2 })}</b>. Latest numbers: ${say(last.date)}.` : "Record your first numbers below and the bars start moving. Until then they show zero."}</p></div>
      <div class="cols" style="margin-top:0">${TARGETS.map(t => `<section class="goal"><h2>${t.name}</h2>${meter("Subscribers", "subs", t.subs)}<h3>And one of these</h3>${meter("Watch hours, last 365 days", "hours", t.hours)}${meter("Shorts views, last 90 days", "shorts", t.shorts)}</section>`).join("")}</div>
      <p>These are YouTube's thresholds for anyone applying from 1 February 2027, checked on 20 December 2026. <a href="https://support.google.com/youtube/answer/12843009" rel="noreferrer">Check them on YouTube</a></p>
      <section style="margin:2.5rem 0"><h2>This week's numbers</h2><p style="margin:.3rem 0 1rem">Copy them from the Earn page in YouTube Studio. Saving the same date again replaces that entry.</p>
      <form id="numbers" novalidate>${f("date", "Date", today(), `type="date" required max="${today()}"`)}${f("subs", "Subscribers", "", nn)}${f("hours", "Watch hours, 365 days", "", nn)}${f("shorts", "Shorts views, 90 days", "", nn)}${f("income", "Income since last entry ($)", "0", nn)}<button class="btn main">Save numbers</button></form>
      ${N.length ? `<div class="scroll" tabindex="0" role="region" aria-label="Saved numbers" style="margin-top:1.5rem"><table><tr><th>Date</th><th>Subscribers</th><th>Watch hours</th><th>Shorts views</th><th>Income</th><th></th></tr>${[...N].reverse().map(r => `<tr><td>${say(r.date, { day: "numeric", month: "short", year: "numeric" })}</td><td>${num(r.subs)}</td><td>${num(r.hours)}</td><td>${num(r.shorts)}</td><td>$${r.income.toLocaleString("en-GB")}</td><td><button class="link" data-del="${r.date}" aria-label="Delete numbers for ${say(r.date)}">Delete</button></td></tr>`).join("")}</table></div>` : ""}</section>
      <section style="margin:2.5rem 0"><h2>What would it take?</h2><p style="margin:.3rem 0 1rem">Simple sums, not a forecast. The starting values are placeholders. Replace them with your own from YouTube Studio.</p>
      <div class="fields">${f("mins", "Average minutes watched, long video", c.mins, nn + ' data-calc="mins"')}${f("rate", "Ad income per 1,000 views ($)", c.rate, nn + ' data-calc="rate"')}${f("goal", "Monthly ad income goal ($)", c.goal, nn + ' data-calc="goal"')}</div><div id="sums" aria-live="polite" style="margin-top:1rem">${sums(c)}</div></section>
      <section><h2>Where the money can come from</h2><p style="margin:.3rem 0 1rem">In the order it can realistically start. The first three don't need YouTube's permission.</p><div class="scroll" tabindex="0" role="region" aria-label="Income sources"><table><tr><th>Source</th><th>Starts</th><th>How it works</th></tr>${INCOME.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join("")}</tr>`).join("")}</table></div></section>`;
  },
  settings(s) {
    return `<h1>Settings</h1><div class="cols"><section class="stack"><h2>The plan</h2>
      <label class="field">Channel name (stays in this browser)<input id="channel" maxlength="60" value="${esc(s.channel)}" data-set="channel"></label>
      <label class="field">Day 1<input id="start" type="date" value="${s.start}" data-set="start"></label><p class="soft">A Monday works best. Videos you've already posted keep their dates. Everything else moves, including dates you changed by hand.</p>
      <label class="field">Posting time, your local time<input id="time" type="time" value="${s.time}" data-set="time"></label></section>
      <section class="stack"><h2>Your data</h2><p>Ticks, notes and numbers are saved only in this browser. They aren't on GitHub, and other devices can't see them.</p><p>Use a backup to move to another device, or to show Claude how the channel is doing.</p>
      <button class="btn" data-backup>Download backup</button><button class="btn" data-pick>Restore a backup</button><input type="file" id="file" accept=".json,application/json" hidden><button class="btn" data-reset>Clear everything</button></section></div>`;
  },
};
const sums = c => `<p><b>${num(8000 * 60 / c.mins)} long-video views</b> in a year reach 8,000 watch hours.</p><p><b>${num(c.goal / c.rate * 1000)} views a month</b> earn $${num(c.goal)} from ads, once ads are switched on.</p>`;

let month = null;
const page = () => PAGES[location.hash.slice(1)] ? location.hash.slice(1) : "today";
function draw(focusId) {
  const s = load(), p = page(); $("#main").innerHTML = PAGES[p](s); $("#brand").textContent = s.channel || "Channel desk"; document.title = `${p[0].toUpperCase() + p.slice(1)}, ${s.channel || "Channel desk"}`;
  document.querySelectorAll("nav a").forEach(a => a.hash === "#" + p ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
}

/* ---------- one video ---------- */
let openId = null;
function openPost(id) {
  const s = load(), p = POSTS.find(p => p.id === id), r = s.posts[id] || {}, ep = p.ep; openId = id;
  $("#dlg").innerHTML = `<div class="dtop ${p.pillar}"><div><p>${label(p)}, ${PILLARS[p.pillar].toLowerCase()}</p><h2 id="dt">${esc(p.hook)}</h2></div><button class="btn" data-close>Close</button></div>
   <div class="dbody"><dl><div><dt>Concept</dt><dd>${esc(p.concept)}</dd></div><div><dt>The test</dt><dd>${esc(p.test)}</dd></div></dl>
   <label class="field">Posting date<input type="date" id="pdate" value="${dateOf(s, p)}" data-pdate></label>
   <div><h3>Progress</h3><div class="checks">${[["build", "Built"], ["approve", "Approved"]].map(([k, n]) => `<label><input type="checkbox" data-task="${id}:${k}" ${k === "build" && p.built ? "checked disabled" : s.done[`${id}:${k}`] ? "checked" : ""}>${n}</label>`).join("")}${p.on.map(k => `<label><input type="checkbox" data-posted="${k}" ${r.posted?.[k] ? "checked" : ""}>Posted on ${PLATFORMS[k]}</label>`).join("")}</div></div>
   <div><h3>${p.built ? "Caption" : "Draft caption"}</h3><pre>${esc(caption(p))}</pre><button class="btn" data-copy="${esc(caption(p))}">Copy caption</button></div>
   ${p.built ? "" : `<div><h3>Ask Claude to build it</h3><pre>${esc(buildAsk(p))}</pre><button class="btn" data-copy="${esc(buildAsk(p))}">Copy request for Claude</button></div>`}
   <div>${p.kind !== "Long video" ? `<h3>Post it from the studio folder</h3><pre>.venv/bin/python studio.py approve ${ep}\n.venv/bin/python studio.py publish ${ep} --live</pre>` : `<h3>The studio can't make long videos yet</h3><p>That job is on the plan for Day 5. Ask Claude for it first.</p>`}</div>
   <label class="field">Notes<textarea id="notes" rows="4" maxlength="5000" data-notes>${esc(r.notes)}</textarea></label></div>`;
  if (!$("#dlg").open) $("#dlg").showModal(); $("#dlg").scrollTop = 0;
}
$("#dlg").addEventListener("close", () => { const id = openId; openId = null; draw(); $(`[data-post="${id}"]`)?.focus({ preventScroll: true }); });

/* ---------- calendar file ---------- */
function ics(s) {
  const t = x => x.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n"), enc = new TextEncoder();
  const fold = l => { let out = "", n = 0; for (const c of l) { const b = enc.encode(c).length; if (n + b > 73) { out += "\r\n "; n = 1; } out += c; n += b; } return out; };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ""), L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//channel-desk//EN"];
  for (const p of POSTS) if (!posted(s, p)) L.push("BEGIN:VEVENT", `UID:${p.id}@channel-desk`, `DTSTAMP:${stamp}`, `DTSTART:${dateOf(s, p).replace(/-/g, "")}T${s.time.replace(":", "")}00`, "DURATION:PT30M", `SUMMARY:${t(`Post ${label(p)}: ${p.hook}`)}`, `DESCRIPTION:${t(`${p.concept}. ${p.test}`)}`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Time to post", "TRIGGER:-PT1H", "END:VALARM", "END:VEVENT");
  return [...L, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
function save(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }

/* ---------- actions ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if ("copy" in d) copy(d.copy);
  else if ("post" in d) openPost(d.post);
  else if ("close" in d) $("#dlg").close();
  else if ("all" in d) { showAll = !showAll; draw(); $("[data-all]")?.focus(); }
  else if ("month" in d) { const m = day(month + "-01"); m.setMonth(m.getMonth() + +d.month); month = iso(m).slice(0, 7); draw(); $(`[data-month="${d.month}"]`).focus(); }
  else if ("ics" in d) { save("channel-schedule.ics", ics(load()), "text/calendar"); toast("Schedule downloaded. Open the file to add it to your calendar."); }
  else if ("del" in d) { if (confirm(`Delete the numbers for ${say(d.del)}?`)) { change(s => { s.numbers = s.numbers.filter(r => r.date !== d.del); }, "Deleted"); draw(); } }
  else if ("backup" in d) { save(`channel-desk-${today()}.json`, JSON.stringify(load(), null, 1), "application/json"); toast("Backup downloaded"); }
  else if ("pick" in d) $("#file").click();
  else if ("reset" in d) { if (confirm("Clear every tick, note and number in this browser? Download a backup first if you might want them.")) { change(s => { for (const k in s) delete s[k]; Object.assign(s, fresh()); }, "Cleared"); month = null; draw(); } }
});
document.addEventListener("change", async e => {
  const el = e.target, d = el.dataset;
  if ("task" in d) { ticked.add(d.task); tick(d.task, el.checked); if (!openId) draw("t-" + d.task); }
  else if ("posted" in d) { const id = openId; change(s => { const r = s.posts[id] ??= {}; (r.posted ??= {}); if (el.checked) r.posted[d.posted] = 1; else delete r.posted[d.posted]; }); }
  else if ("pdate" in d) { const id = openId; if (isDate(el.value)) change(s => { (s.posts[id] ??= {}).date = el.value; }, `Moved to ${say(el.value)}`); else { el.value = dateOf(load(), POSTS.find(p => p.id === id)); toast("Choose a full date"); } }
  else if ("set" in d) {
    if (d.set === "start" && !isDate(el.value) || d.set === "time" && !el.value) { draw(el.id); return toast("That can't be empty"); }
    change(s => { if (d.set === "start") { for (const p of POSTS) { const r = s.posts[p.id]; if (begun(s, p)) r.date = dateOf(s, p); else if (r) delete r.date; } month = null; } s[d.set] = el.value.trim(); }, "Saved"); draw(); }
  else if (el.id === "file" && el.files[0]) {
    let s; try { s = clean(JSON.parse(await el.files[0].text())); } catch { el.value = ""; return toast("That file isn't a backup from this dashboard. Nothing was changed."); }
    el.value = ""; if (confirm("Replace everything in this browser with the backup?")) { change(t => { for (const k in t) delete t[k]; Object.assign(t, s); }, "Backup restored"); month = null; draw(); } }
});
document.addEventListener("input", e => {
  const d = e.target.dataset;
  if ("notes" in d && openId) { const id = openId; change(s => { (s.posts[id] ??= {}).notes = e.target.value; }); }
  else if ("calc" in d) { const v = +e.target.value; if (v > 0) { change(s => { s.calc[d.calc] = v; }); $("#sums").innerHTML = sums(load().calc); } else $("#sums").innerHTML = "<p>Enter a number above zero.</p>"; }
});
document.addEventListener("submit", e => {
  e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f)), bad = [...f.elements].find(i => i.name && !i.checkValidity());
  if (bad) { bad.focus(); return toast(`Check this field: ${bad.labels[0].textContent.trim()}`); }
  change(s => { s.numbers = [...s.numbers.filter(r => r.date !== v.date), { date: v.date, subs: +v.subs, hours: +v.hours, shorts: +v.shorts, income: +v.income }].sort((a, b) => a.date < b.date ? -1 : 1); }, "Numbers saved"); draw();
});
/** Never redraw over something being typed. */
const typing = () => openId || [...document.querySelectorAll("#numbers input")].some(i => i.value !== i.defaultValue) || document.activeElement?.matches("input:not([type=checkbox]),textarea");
addEventListener("storage", e => { if (e.key === KEY && !typing()) draw(); });
let seen = today(); document.addEventListener("visibilitychange", () => { if (!document.hidden && today() !== seen && !typing()) { seen = today(); draw(); } });
addEventListener("hashchange", () => { if ($("#dlg").open) $("#dlg").close(); draw(); $("#main").focus({ preventScroll: true }); scrollTo(0, 0); });
draw();
