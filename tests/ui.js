// Browser checks: views in EN/AR, phone width, simulator, threshold, guided demo, CSV import, report, reset and offline.
// Usage: node build.js && node tests/ui.js
const path = require("path"), fs = require("fs"), os = require("os");
const { chromium } = require("playwright");
const serve = require("./serve");

(async () => {
  const port = 8767, srv = await serve(path.join(__dirname, "..", "dist"), port), URL = `http://localhost:${port}/`;
  const browser = await chromium.launch();
  const res = []; const ok = (name, pass, info) => { res.push({ name, pass: !!pass, info }); console.log((pass ? "PASS " : "FAIL ") + name + (info ? "  " + info : "")); };
  const errs = [];
  const watch = p => { p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); }); };

  // 1. Views, both languages, desktop and phone
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    const p = await browser.newPage({ viewport: { width: w, height: h } }); watch(p);
    for (const lang of ["en", "ar"]) {
      await p.goto(URL); await p.evaluate(l => { localStorage.setItem("uqdah.lang", l); }, lang); await p.reload();
      for (const v of ["", "#check", "#how", "#demo"]) {
        await p.evaluate(v => { location.hash = v; }, v); await p.waitForTimeout(250);
        const sw = await p.evaluate(() => document.documentElement.scrollWidth);
        const dir = await p.evaluate(() => document.documentElement.dir);
        ok(`view ${v || "#simple"} ${lang} ${w}px fits width`, sw <= w + 1, `scrollWidth ${sw}`);
        if (v === "#check") ok(`dir ${lang}`, dir === (lang === "ar" ? "rtl" : "ltr"));
      }
    }
    await p.evaluate(() => localStorage.clear());
    await p.close();
  }

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); watch(p);
  await p.goto(URL + "#check"); await p.waitForTimeout(300);
  const text = async s => (await p.locator(s).first().innerText()).replace(/\s+/g, " ");

  // 2. Simulator: hypothetical backup at 50% on the summit sample
  await p.check('[data-mit="backup_power"]'); await p.waitForTimeout(150);
  const mr = await text('[data-live="mitres"]');
  ok("simulator: revised exposure SAR 8.27M, marked hypothetical", /8\.27M/.test(mr) && /Hypothetical/.test(mr), mr.slice(0, 160));
  await p.check('[data-mev="backup_power"]'); await p.waitForTimeout(150);
  ok("simulator: evidence ticked shows confirmed", /Confirmed|confirmed/.test(await text('[data-live="mitres"]')));

  // 3. Threshold changes the verdict
  await p.fill('[data-set="threshold"]', "20,000,000"); await p.waitForTimeout(250);
  const a20 = await text("#ans-summit");
  ok("threshold 20M: summit no longer exceeded", !/threshold exceeded/i.test(a20), a20.slice(0, 80));
  await p.fill('[data-set="threshold"]', "10000000"); await p.waitForTimeout(250);

  // 4. Report download
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('[data-rp="dl"]')]);
  const rep = fs.readFileSync(await dl.path(), "utf8");
  ok("report downloads with exposure figures", rep.length > 3000 && /SAR/.test(rep), `${rep.length} bytes`);

  // 5. CSV import of the template, then back to synthetic
  await p.click("#setBtn"); await p.waitForTimeout(200);
  const csv = await p.evaluate(() => window.UQDAH.templateCSV());
  const tmp = path.join(os.tmpdir(), "uqdah-template-test.csv"); fs.writeFileSync(tmp, csv);
  await p.setInputFiles("[data-import]", tmp); await p.waitForTimeout(400);
  const imp = await text("#setDlg");
  ok("CSV import reads the template", /36 events/.test(imp) && /Imported/.test(imp));
  const bad = "policy_id,event_name,event_start,event_end,role,supplier_name,coverage_limit,deductible\nX1,Test,2027-05-02,2027-05-01,power,ACME,abc,100\n";
  fs.writeFileSync(tmp, bad); await p.setInputFiles("[data-import]", tmp); await p.waitForTimeout(300);
  const impBad = await text("#setDlg");
  ok("CSV import rejects invalid rows with reasons", /ends before it starts|not a number|skipped|No valid/i.test(impBad), impBad.match(/\d+ (?:row|record)[^.]*\./)?.[0]);
  await p.click('[data-pf="synthetic"]').catch(() => {}); await p.waitForTimeout(200);
  await p.click("#setDlg [data-close]"); fs.unlinkSync(tmp);

  // 6. Guided demo: 8 steps, values computed live
  await p.goto(URL + "#demo"); await p.waitForTimeout(300);
  await p.click('#view-demo [data-go="start"]');
  let steps = 0, lastTxt = "";
  for (let i = 0; i < 10; i++) {
    await p.waitForTimeout(i === 1 ? 6000 : 400);
    const g = (await p.locator("#guide").innerText().catch(() => "")).replace(/\s+/g, " ");
    const m = g.match(/Step (\d) of 8/); if (m) steps = Math.max(steps, +m[1]); lastTxt = g;
    const nx = p.locator('#guide [data-go="next"]'); if (await nx.isVisible().catch(() => false)) await nx.click(); else break;
  }
  ok("guided demo runs all 8 steps", steps === 8, lastTxt.slice(0, 100));
  const sum = await text("#view-demo");
  ok("demo summary shows live numbers", /10\.07M/.test(sum) && /8\.27M/.test(sum));

  // 7. Reset clears state
  await p.goto(URL + "#check"); await p.waitForTimeout(200);
  await p.check('#view-check [data-mit="backup_power"]'); await p.click('#view-check [data-dec="accept"]');
  await p.click("#setBtn"); await p.click('[data-sa="reset"]'); await p.waitForTimeout(300);
  const st = await p.evaluate(() => { const S = window.UQDAH.S; return { dec: Object.values(S.decision || {}).filter(Boolean).length, mitSelected: Object.values(S.M || {}).reduce((n, m) => n + Object.values(m.sel).filter(Boolean).length, 0), thr: S.threshold }; });
  ok("reset clears decisions and mitigations", st.dec === 0 && st.mitSelected === 0 && st.thr === 1e7, JSON.stringify(st));

  // 8. Offline: prepare, go offline, open a fresh page, run the live AI reading
  const octx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: "allow" });
  const po = await octx.newPage(); watch(po); await po.goto(URL); await po.waitForTimeout(800);
  await po.click("#setBtn"); await po.click('[data-sa="offPrep"]');
  await po.waitForFunction(() => !document.querySelector('[data-sa="offPrep"]') || !/%/.test(document.querySelector("#setDlg").innerText), null, { timeout: 180000 }).catch(() => {});
  await po.waitForTimeout(500);
  const cached = await po.evaluate(async () => (await (await caches.open("uqdah-offline-v1")).keys()).length);
  ok("offline files cached", cached >= 10, `${cached} files`);
  await octx.setOffline(true);
  const p2 = await octx.newPage(); watch(p2);
  await p2.goto(URL); await p2.waitForTimeout(500);
  ok("offline: page loads with banner", await p2.locator("#offBanner").isVisible());
  await p2.click('[data-q="ex"]');
  const t0 = Date.now();
  await p2.waitForFunction(() => /Live AI reading/.test(document.querySelector("#rv-paste")?.innerText || ""), null, { timeout: 120000 }).catch(() => {});
  const rv = await p2.locator("#rv-paste").innerText().catch(() => "");
  ok("offline: live AI reading works from cache", /Live AI reading/.test(rv), `${Date.now() - t0} ms incl. model start`);
  await octx.setOffline(false);

  const realErrs = errs.filter(e => !/404|Failed to load resource/.test(e));
  ok("no page errors", realErrs.length === 0, realErrs.slice(0, 3).join(" | "));
  fs.mkdirSync(path.join(__dirname, "results"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "results", "ui.json"), JSON.stringify({ date: new Date().toISOString(), results: res }, null, 1));
  const failed = res.filter(r => !r.pass).length;
  console.log(`${res.length - failed}/${res.length} passed`);
  await browser.close(); srv.close(); process.exit(failed ? 1 : 0);
})();
