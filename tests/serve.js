// Minimal static server for the built site (dist/). Used by the test scripts. Local only.
const http = require("http"), fs = require("fs"), path = require("path");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".csv": "text/csv" };
function serve(root, port) {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
      const f = path.join(root, path.normalize(p));
      if (!f.startsWith(path.resolve(root))) { r.writeHead(403); return r.end(); }
      fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end("not found"); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(b); });
    }).listen(port, () => res(s));
  });
}
module.exports = serve;
if (require.main === module) serve(process.argv[2] || path.join(__dirname, "..", "dist"), +process.argv[3] || 8080).then(() => console.log("serving on", +process.argv[3] || 8080));
