// Independent check of the exposure numbers, plus regressions on the 4 sample applications.
// The formula is re-implemented here from the written rule, using the raw synthetic portfolio,
// and compared with what the app computes. Usage: node build.js && node tests/calc.js
const path = require("path"), fs = require("fs");
const { chromium } = require("playwright");
const serve = require("./serve");

const DAY = 864e5, d = s => Date.parse(s + "T00:00:00Z") / DAY, iso = n => new Date(n * DAY).toISOString().slice(0, 10);
const addDays = (s, n) => iso(d(s) + n);

// Scenario exposure = min(limit, max(0, estimated covered loss x loss share x (1 - reduction) - deductible))
function exposure(limit, ded, loss, share, red) { return Math.min(limit, Math.max(0, loss * share * (1 - red) - ded)); }

function expected(P, app, f, set) {
  const share = set.lossMode === "partial" ? set.partial / 100 : 1;
  // dependency periods: given dates, else set-up days before the event to its last day
  const per = (p, x) => [x.from || addDays(p.start, -set.setup), x.to || p.end];
  const byPolicy = new Map();
  P.forEach(p => p.deps.filter(x => x.e === f.id).forEach(x => {
    const [a, b] = per(p, x), cur = byPolicy.get(p.id);
    if (!cur) byPolicy.set(p.id, { p, a, b, alt: !!x.alt });
    else { cur.a = a < cur.a ? a : cur.a; cur.b = b > cur.b ? b : cur.b; cur.alt = cur.alt && !!x.alt; } // one policy counted once
  }));
  const dep = app.deps.find(x => x.role === f.role);
  const na = dep.from || addDays(app.start, -set.setup), nb = dep.to || app.end;
  const exp = l => exposure(l.p.limit, l.p.ded, l.p.loss, share, l.alt ? set.backupPct / 100 : 0);
  const links = [...byPolicy.values()];
  const inWin = (l, w0, w1) => d(l.a) <= w1 && d(l.b) >= w0;
  // window: whole need period, or the D-day window inside it with the highest covered exposure
  let w0 = d(na), w1 = d(nb);
  const D = set.outage === "c" ? set.customDays : set.outage;
  if (D) {
    // D-day windows inside the need period; if the outage is longer than the need period, D-day windows that contain it
    const starts = D <= w1 - w0 + 1 ? [d(na), d(nb) - D + 1] : [d(nb) - D + 1, d(na)];
    let best = -1, bw = null;
    for (let s = starts[0]; s <= starts[1]; s++) {
      const v = links.filter(l => inWin(l, s, s + D - 1) && l.p.cover === "covered").reduce((t, l) => t + exp(l), 0);
      if (v > best + 1e-9) { best = v; bw = [s, s + D - 1]; }
    }
    [w0, w1] = bw;
  }
  const hit = links.filter(l => inWin(l, w0, w1));
  const before = hit.filter(l => l.p.cover === "covered").reduce((t, l) => t + exp(l), 0);
  const unclear = hit.filter(l => l.p.cover === "unknown").reduce((t, l) => t + exp(l), 0);
  const appE = exposure(app.limit, app.ded, app.loss, share, dep.backup === "confirmed" ? set.backupPct / 100 : 0);
  const after = before + (app.cover === "covered" ? appE : 0);
  return { before, unclear, after, n: hit.length };
}

(async () => {
  const port = 8766, srv = await serve(path.join(__dirname, "..", "dist"), port);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://localhost:${port}/`);
  const P = await page.evaluate(() => JSON.parse(JSON.stringify(window.UQDAH.POLICIES0)));
  const lines = []; let checks = 0, fails = 0;
  const settings = [];
  for (const lossMode of ["full", "partial"]) for (const backupPct of [0, 50, 100]) for (const setup of [0, 1, 3]) for (const outage of [0, 1, 3, "c"])
    settings.push({ lossMode, partial: 40, backupPct, setup, outage, customDays: 2, threshold: 1e7 });

  for (const set of settings) {
    const got = await page.evaluate(set => {
      const U = window.UQDAH; U.resetAll(); Object.assign(U.S, set);
      return ["summit", "gala", "expo", "fair"].map(k => {
        const a = U.analyse(U.draft(k), { noMit: true }), app = JSON.parse(JSON.stringify(U.draft(k)));
        return { k, app, status: a.status, f: a.shared.map(f => ({ id: f.id, role: f.role, before: f.before, unclearAmt: f.unclearAmt, after: f.after, n: f.affected.length })) };
      });
    }, set);
    for (const g of got) for (const f of g.f) {
      const e = expected(P, g.app, f, set);
      for (const [k, kk] of [["before", "before"], ["unclearAmt", "unclear"], ["after", "after"], ["n", "n"]]) {
        checks++;
        if (Math.abs((f[k] || 0) - e[kk]) > 0.5) { fails++; lines.push(`MISMATCH ${g.k} ${f.role} ${JSON.stringify(set)} ${k}: app ${f[k]} vs independent ${e[kk]}`); }
      }
    }
  }

  // Regressions on the 4 samples with default settings
  const reg = await page.evaluate(() => {
    const U = window.UQDAH; U.resetAll();
    return ["summit", "gala", "expo", "fair"].map(k => { const a = U.analyse(U.draft(k)); return { k, status: a.status, main: a.main && { role: a.main.role, id: a.main.id, before: a.main.before, after: a.main.after, unclear: a.main.unclearAmt, n: a.main.affected.length } }; });
  });
  const WANT = {
    summit: { status: "over", role: "power", before: 6650000, after: 10070000, unclear: 2375000, n: 3 },
    gala: { status: "over", role: "stage", before: 8265000, after: 10640000, unclear: 1710000, n: 6 },
    expo: { status: "pending" },
    fair: { status: "none" }
  };
  for (const r of reg) {
    const w = WANT[r.k];
    for (const k in w) { checks++; const v = k === "status" ? r.status : r.main && r.main[k]; if (v !== w[k]) { fails++; lines.push(`REGRESSION ${r.k} ${k}: got ${v}, want ${w[k]}`); } }
  }

  // Properties: threshold drives the status; zero baseline gives no Infinity/NaN; scenarios are never added together
  const props = await page.evaluate(() => {
    const U = window.UQDAH, out = [];
    U.resetAll(); U.S.threshold = 2e7; out.push(["threshold 20M -> summit not over", U.analyse(U.draft("summit")).status !== "over"]);
    U.resetAll(); U.S.threshold = 5e6; out.push(["threshold 5M -> summit over", U.analyse(U.draft("summit")).status === "over"]);
    U.resetAll(); const a = U.analyse(U.draft("summit")); const sum = a.shared.reduce((t, f) => t + (f.after || 0), 0);
    out.push(["headline uses one scenario, not a sum", a.main.after < sum && a.shared.some(f => f.after === a.main.after)]);
    U.resetAll(); location.hash = "#check"; U.S.app = "fair"; U.renderCurrent();
    const txt = document.getElementById("view-check").innerText;
    out.push(["no Infinity or NaN shown (zero baseline)", !/Infinity|NaN/.test(txt)]);
    U.resetAll(); const dd = U.draft("summit"); dd.loss = null; out.push(["missing estimated loss -> insufficient, not 0", U.analyse(dd).status === "insufficient"]);
    U.resetAll(); const d2 = U.draft("summit"); d2.cover = "excluded"; const a2 = U.analyse(d2); out.push(["excluded cover adds nothing", a2.main ? a2.main.after === a2.main.before : true]);
    U.resetAll(); const d3 = U.draft("summit"); d3.cover = ""; const a3 = U.analyse(d3); out.push(["unknown cover is not counted as covered", a3.shared.every(f => f.after === null || f.after === f.before)]);
    U.resetAll();
    return out;
  });
  for (const [name, ok] of props) { checks++; if (!ok) { fails++; lines.push("PROPERTY FAILED: " + name); } }

  const summary = { date: new Date().toISOString(), settings: settings.length, checks, fails, regressions: reg, properties: props, problems: lines };
  fs.mkdirSync(path.join(__dirname, "results"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "results", "calc.json"), JSON.stringify(summary, null, 1));
  lines.forEach(l => console.log(l));
  console.log(`${checks - fails}/${checks} checks passed across ${settings.length} setting combinations`);
  await browser.close(); srv.close();
  process.exit(fails ? 1 : 0);
})();
