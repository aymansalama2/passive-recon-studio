import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const root = process.cwd();
const dist = path.join(root, "dist");
const templatePath = path.join(root, "worker", "index.js");
const outputPath = path.join(dist, "server", "index.js");

function contentType(filename) {
  if (filename.endsWith(".html")) return "text/html; charset=utf-8";
  if (filename.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (filename.endsWith(".css")) return "text/css; charset=utf-8";
  if (filename.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

function walk(directory, relative = "") {
  const entries = [];
  for (const name of readdirSync(directory)) {
    const absolute = path.join(directory, name);
    const rel = path.join(relative, name);
    if (rel.startsWith("server" + path.sep) || rel.startsWith(".openai" + path.sep)) continue;
    if (statSync(absolute).isDirectory()) entries.push(...walk(absolute, rel));
    else entries.push({ absolute, relative: rel.replaceAll(path.sep, "/") });
  }
  return entries;
}

if (!existsSync(path.join(dist, "index.html"))) throw new Error("dist/index.html est requis.");
const staticFiles = {};
for (const file of walk(dist)) {
  const key = "/" + file.relative;
  staticFiles[key] = {
    contentType: contentType(file.relative),
    data: gzipSync(readFileSync(file.absolute), { level: 9 }).toString("base64"),
  };
}

const config = JSON.parse(readFileSync(path.join(dist, "demo-config.json"), "utf8"));
const demoReport = JSON.parse(readFileSync(path.join(dist, "demo-report.json"), "utf8"));
let template = readFileSync(templatePath, "utf8");
template = template.replace("__STATIC_FILES__", JSON.stringify(staticFiles));
template = template.replace("__CONFIG__", JSON.stringify(config));
template = template.replace("__DEMO_REPORT__", JSON.stringify(demoReport));
if (template.includes("__STATIC_FILES__") || template.includes("__CONFIG__") || template.includes("__DEMO_REPORT__")) throw new Error("Placeholders Worker non remplacés.");

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, template + "\n", "utf8");
console.log(JSON.stringify({ output: outputPath, static_files: Object.keys(staticFiles).length, bytes: statSync(outputPath).size }));
