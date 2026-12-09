/* Other ways (spec 003, T067): SC-003 and SC-008 on the app's own agent. Each content starter (one style each,
   alternating) is loaded alone, selected, and asked for other ways. Measured: how many of the ways the agent wrote
   passed their checks and were added (SC-003, ≥ 80%), whether each form way differs in template (≥ 90%), and
   whether any way holds a figure, link or capitalised name that is not on the original (SC-008, read by hand).
   Needs the app with the models: npm run dev (port 5173, .env with the keys)
   Run from this folder:  node alternatives.mjs [--workers=3] [--only=<starter id>,...]
   Writes results-alternatives.json (finished ids are skipped on a rerun) and prints the summary. */
import { chromium } from "playwright";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const OUT = "results-alternatives.json";
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const URL = args.url || "http://localhost:5198/";  // dev-noquota (.claude/launch.json): no database, so the models are not gated
const WORKERS = Number(args.workers || 3);
const NO_ALTS = ["cover", "section", "agenda"];
const STARTERS = JSON.parse(readFileSync("../../src/engine/starters/starters.json", "utf8")).slides;
const only = args.only ? new Set(args.only.split(",")) : null;
const cases = STARTERS.filter((x) => !NO_ALTS.includes((x.consulting || x.pitch).template) && (!only || only.has(x.id)))
  .map((x, i) => { const style = (i % 2 ? "pitch" : "consulting"); return { id: x.id, style: x[style] ? style : style === "pitch" ? "consulting" : "pitch", x }; });
const results = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
const save = () => writeFileSync(OUT, JSON.stringify(results, null, 1));

const browser = await chromium.launch();

async function run(c) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  // The editor needs an account: the dev account keeps its decks in this browser (tests/browser/dev-account.ts).
  await page.addInitScript(() => { localStorage.setItem("smartchart.devAccount", "1"); localStorage.setItem("smartchart.agentNudge.dismissed.dev", "1"); });
  try {
    await page.goto(`${URL}d/alt_${c.id.replace(/\W/g, "_")}`);
    await page.waitForFunction(() => window.__journey?.live, null, { timeout: 30000 });
    await page.evaluate((s) => window.__journey.setStyle(s), c.style);
    await page.evaluate(([s, st]) => window.__journey.load([s], st), [c.x[c.style], c.style]);
    await page.waitForFunction(() => window.__journey.items.length === 1 && window.__journey.items[0].slide, null, { timeout: 10000 });
    const t0 = Date.now();
    await page.evaluate(() => window.__journey.send("Show me other ways to show this slide."));
    return await page.evaluate((ms) => {
      const s = window.__journey, t = s.turns.at(-1) || {}, item = s.items[0];
      const step = (t.trace || []).find((x) => x.step === "Alternatives");
      return { ms, reply: t.reply ?? null, error: t.error || null, intent: t.pre?.intent ?? null, detail: step?.detail ?? null,
        original: item.alts ? null : item.slide, shown: item.alts?.shown ?? null, slide: item.slide,
        others: (item.alts?.others || []).map((o) => ({ meta: o.meta, slide: o.slide })) };
    }, Date.now() - t0);
  } finally { await page.close(); }
}

const queue = cases.filter((c) => !results[c.id]);
await Promise.all(Array.from({ length: WORKERS }, async () => {
  for (let c; (c = queue.shift()); ) {
    try { results[c.id] = { style: c.style, ...(await run(c)) }; } catch (e) { results[c.id] = { style: c.style, error: String(e.message || e) }; }
    save();
    const r = results[c.id];
    console.log(`${c.id} ${c.style} ${r.error ? `ERROR ${r.error}` : `${r.intent} · ${r.detail ?? r.reply}`}`);
  }
}));
await browser.close();

/* Scoring. Generated = added + dropped, read from the Alternatives step's trace line. */
const values = (v) => (typeof v === "string" ? [v] : typeof v === "number" ? [String(v)] : Array.isArray(v) ? v.flatMap(values) : v && typeof v === "object" ? Object.values(v).flatMap(values) : []);
const nums = (s) => (s.match(/\d[\d.,]*\d|\d/g) || []).map((n) => n.replace(/,/g, ""));
const names = (s) => s.match(/\b[A-Z][a-zA-Z&]{2,}(?:\s+[A-Z][a-zA-Z&]+)*/g) || [];
const links = (s) => s.match(/\b(?:https?:\/\/|\/)[^\s"']+\.(?:png|jpe?g|svg|webp)\b|https?:\/\/[^\s"']+/g) || [];
let generated = 0, added = 0, forms = 0, formsDiffer = 0, errors = 0;
const invented = [], perCase = [];
for (const c of cases) {
  const r = results[c.id];
  if (!r || r.error || r.intent !== "alternatives") { errors++; perCase.push(`| ${c.id} | ${c.style} | ${r?.error || `intent ${r?.intent}`} | | |`); continue; }
  const m = /^(\d+) added/.exec(r.detail || ""), d = /(\d+) dropped/.exec(r.detail || "");
  const a = m ? Number(m[1]) : 0, dr = d ? Number(d[1]) : 0;
  generated += a + dr; added += a;
  const original = c.x[c.style], text = values(original).join(" "), have = new Set(nums(text)), seenNames = new Set(names(text)), seenLinks = new Set(links(text));
  for (const o of r.others) {
    if (o.meta.axis === "form") { forms++; if (o.slide.template !== original.template) formsDiffer++; }
    const t = values(o.slide).join(" ");
    const newNums = nums(t).filter((n) => !have.has(n)), newNames = names(t).filter((n) => !seenNames.has(n) && !text.includes(n)), newLinks = links(t).filter((l) => !seenLinks.has(l));
    if (newNums.length || newLinks.length || newNames.length) invented.push(`- ${c.id} → ${o.meta.label}: ${[newNums.length && `figures ${newNums.join(", ")}`, newLinks.length && `links ${newLinks.join(", ")}`, newNames.length && `names ${newNames.join(", ")}`].filter(Boolean).join("; ")}`);
  }
  perCase.push(`| ${c.id} | ${c.style} | ${original.template} | ${a}/${a + dr} | ${r.others.map((o) => `${o.meta.label}`).join(", ")}${dr ? ` · dropped: ${(r.detail.split("dropped: ")[1] || "").replace(/\|/g, "/")}` : ""} |`);
}
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");
console.log(`\nSC-003: ${added}/${generated} generated ways added (${pct(added, generated)}, bar 80%); form ways in another template ${formsDiffer}/${forms} (${pct(formsDiffer, forms)}, bar 90%). Cases not run or not routed to other ways: ${errors}.`);
console.log(`\nSC-008 candidates to read by hand (new figures, links or capitalised words):\n${invented.join("\n") || "(none)"}`);
console.log(`\n| Starter | Style | Template | Added | Ways |\n|---|---|---|---|---|\n${perCase.join("\n")}`);
