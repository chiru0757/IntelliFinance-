import fs from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
let images = {};
const types = {
  ".webmanifest": "application/manifest+json", ".png": "image/png",
  ".svg": "image/svg+xml",
  ".js": "application/javascript",
  ".css": "text/css",
  ".gz": "application/octet-stream",
  ".txt": "text/plain",
  ".html": "text/html",
  ".woff2": "font/woff2",
};
for (let f of fs.readdirSync("public", { recursive: true })) {
  if (!fs.statSync("public/" + f).isFile()) continue;
  images["/" + f] = [
    types[path.extname(f)],
    gzipSync(fs.readFileSync("public/" + f)).toString("base64"),
  ];
}
fs.mkdirSync("dist/server", { recursive: true });
fs.mkdirSync("dist/.openai", { recursive: true });
fs.copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
fs.writeFileSync(
  "dist/server/index.js",
  fs.readFileSync("worker/index.js", "utf8") +
    "\nconst files=" +
    JSON.stringify(images),
);
