// Measures extraction and matching on the labelled cases in cases.json.
// Usage: node build.js && node tests/eval.js   (writes tests/results/eval.json)
// Runs the real page in headless Chromium with the bundled model. Nothing leaves this machine.
const path = require("path"), fs = require("fs");
const { chromium } = require("playwright");
const serve = require("./serve");

const FIELDS = ["name", "type", "start", "end", "limit", "ded", "loss", "cover"];
const ROLES = ["venue", "power", "stage"];
const nrm = v => (v === "" || v === undefined ? null : v);

(async () => {
  const { cases } = JSON.parse(fs.readFileSync(path.join(__dirname, "cases.json"), "utf8"));
  const port = 8765, srv = await serve(path.join(__dirname, "..", "dist"), port);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://localhost:${port}/`);
  const tLoad0 = Date.now();
  await page.evaluate(() => UqdahAI.load());
  const modelLoadMs = Date.now() - tLoad0;

  const run = async (text, mode) => page.evaluate(async ({ text, mode }) => {
    const U = window.UQDAH;
    U.S.aiSug = {}; U.S.match = {}; U.S.lang = /[؀-ۿ]/.test(text) ? "ar" : "en";
    const t0 = performance.now();
    let kind;
    if (mode === "rules") { U.S.drafts.paste = U.draftFromRead(UqdahAI.rules(text), "paste", "rules"); kind = "rules"; }
    else kind = await U.readInto("paste", text);
    const tRead = performance.now() - t0;
    const d = U.draft("paste");
    const t1 = performance.now(); U.analyse(d); const tCalc = performance.now() - t1;
    const deps = {};
    d.deps.forEach((dep, i) => {
      const r = dep.raw ? U.resolve(dep, "paste:" + i) : { how: "none" };
      deps[dep.role] = { raw: dep.raw, how: r.how, id: r.how === "cr" ? r.id : r.how === "pending" ? r.cand : null, ai: !!r.ai, m: (d.src && d.src[dep.role] || {}).m };
    });
    return { kind, tRead, tCalc, aiMs: d.read && d.read.ms, f: { name: d.name, type: d.type, start: d.start, end: d.end, limit: d.limit, ded: d.ded, loss: d.loss, cover: d.cover }, deps };
  }, { text, mode });

  const out = { date: new Date().toISOString(), cases: cases.length, modelLoadMs, modes: {} };
  const results = {};
  for (const mode of ["rules", "ai"]) { results[mode] = {}; for (const c of cases) results[mode][c.id] = await run(c.text, mode); }
  for (const mode of ["rules", "ai"]) for (const set of ["dev", "holdout", "all"]) {
    const subset = cases.filter(c => set === "all" || c.set === set);
    const field = Object.fromEntries(FIELDS.map(f => [f, { ok: 0, n: 0 }]));
    let tp = 0, fp = 0, fn = 0, tn = 0, viaCr = 0, viaName = 0, viaAi = 0, foundByAi = 0;
    const errors = [], readMs = [], calcMs = [];
    for (const c of subset) {
      const r = results[mode][c.id];
      readMs.push(r.tRead); calcMs.push(r.tCalc);
      for (const f of FIELDS) {
        const exp = nrm(c.expected[f]), got = nrm(r.f[f]);
        const ok = exp === got || (typeof exp === "string" && typeof got === "string" && exp.trim() === got.trim());
        field[f].n++; if (ok) field[f].ok++; else errors.push({ id: c.id, field: f, expected: exp, got });
      }
      for (const role of ROLES) {
        const exp = c.match[role] || null, g = r.deps[role] || { id: null }, got = g.id || null;
        if (got && got === exp) { tp++; if (g.how === "cr") viaCr++; else if (g.ai) viaAi++; else viaName++; if (g.m === "ai") foundByAi++; }
        else if (got && got !== exp) { fp++; errors.push({ id: c.id, field: "match." + role, expected: exp, got, raw: g.raw }); }
        if (exp && got !== exp) { fn++; if (!got) errors.push({ id: c.id, field: "match." + role, expected: exp, got: null, raw: g.raw }); }
        if (!exp && !got) tn++;
      }
    }
    const tot = FIELDS.reduce((a, f) => a + field[f].ok, 0), all = FIELDS.reduce((a, f) => a + field[f].n, 0);
    const med = a => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    out.modes[mode + ":" + set] = { cases: subset.length,
      fieldAccuracy: +(tot / all * 100).toFixed(1), perField: Object.fromEntries(FIELDS.map(f => [f, `${field[f].ok}/${field[f].n}`])),
      matching: { tp, fp, fn, tn, foundByAi, precision: +(tp / Math.max(1, tp + fp) * 100).toFixed(1), recall: +(tp / Math.max(1, tp + fn) * 100).toFixed(1), viaCr, viaName, viaAi },
      medianReadMs: +med(readMs).toFixed(1), medianCalcMs: +med(calcMs).toFixed(2), errors
    };
  }
  fs.mkdirSync(path.join(__dirname, "results"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "results", "eval.json"), JSON.stringify(out, null, 1));
  for (const m in out.modes) { const x = out.modes[m]; console.log(m, "fields", x.fieldAccuracy + "%", JSON.stringify(x.perField), "match P/R", x.matching.precision, x.matching.recall, JSON.stringify(x.matching), "read ms", x.medianReadMs, "calc ms", x.medianCalcMs); }
  console.log("model load ms", modelLoadMs);
  await browser.close(); srv.close();
})();
