// Local test server: GEMINI_API_KEY=... node dev.js
const http = require("http");
const fs = require("fs");
const path = require("path");
const ask = require("./api/ask");

http.createServer((req, res) => {
  if (req.url === "/api/ask") {
    let raw = "";
    req.on("data", (c) => { raw += c; if (raw.length > 20000) req.destroy(); });
    req.on("end", () => {
      try { req.body = JSON.parse(raw || "{}"); } catch { req.body = {}; }
      res.status = (c) => ((res.statusCode = c), res);
      res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
      ask(req, res);
    });
    return;
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(fs.readFileSync(path.join(__dirname, "public", "index.html")));
}).listen(3000, () => console.log("http://localhost:3000"));
