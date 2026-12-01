// Create a campus group's own activity site from the starter kit.
//
//   node scripts/new-publisher.mjs --name "Chess Club" [--id chess-club] [--network chess_club]
//        [--mark C] [--hub http://127.0.0.1:8080] [--out publishers]
//
// It copies starter-kit/template/ to <out>/<id>/ with the group's name filled in, adds the
// browser runtime and the publisher stylesheet, writes _headers, builds and checks the
// site's agent network, and checks its activity list. It never overwrites a folder that
// exists, and it does not add the group to any hub: see starter-kit/README.md.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT, SKILL, listFiles, vendoredFiles, headersFile } from "./build.mjs";

const TEMPLATE = path.join(ROOT, "starter-kit", "template");
const argv = process.argv.slice(2);
const arg = (name) => { const at = argv.indexOf(name); return at < 0 ? null : argv[at + 1] ?? null; };

function fail(message) {
  console.error(`${message}\nUsage: node scripts/new-publisher.mjs --name "Chess Club" [--id chess-club] [--network chess_club] [--mark C] [--hub <hub-url>] [--out publishers]`);
  process.exit(2);
}

const name = (arg("--name") || "").trim();
// The name is written into HTML, JSON, HOCON and JavaScript strings: keep it plain.
if (!/^[A-Za-z0-9][A-Za-z0-9 '.-]{1,39}$/.test(name)) fail("--name must be 2 to 40 letters, digits, spaces, apostrophes, dots or dashes.");
const id = arg("--id") || name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fail("--id must be lowercase letters and digits with dashes.");
const network = arg("--network") || id.replace(/-/g, "_");
if (!/^[a-z][a-z0-9_]{2,40}$/.test(network)) fail("--network must start with a letter and use lowercase letters, digits and underscores.");
const mark = (arg("--mark") || name[0]).toUpperCase();
if (!/^[A-Z0-9]{1,2}$/.test(mark)) fail("--mark must be one or two letters or digits.");
let hub;
try {
  const url = new URL(arg("--hub") || "http://127.0.0.1:8080");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
  hub = url.href.replace(/\/+$/, "");
} catch {
  fail("--hub must be a plain http or https URL.");
}
const outDir = path.resolve(arg("--out") || path.join(ROOT, "publishers"));
const dir = path.join(outDir, id);
if (existsSync(dir)) fail(`${dir} already exists. Choose another --id or --out; nothing was changed.`);

const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const tokens = { "{{GROUP_NAME}}": name, "{{NETWORK}}": network, "{{MARK}}": mark, "{{HUB_URL}}": hub, "{{TODAY}}": today };
const fill = (text) => text.replace(/\{\{[A-Z_]+\}\}/g, (token) => {
  if (!(token in tokens)) throw new Error(`Unknown template token ${token}.`);
  return tokens[token];
});

// 1. The template, filled in.
for (const rel of listFiles(TEMPLATE)) {
  const target = path.join(dir, rel === "network.hocon" ? `${network}.hocon` : rel);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, fill(readFileSync(path.join(TEMPLATE, rel), "utf8")));
}

// 2. The runtime, the publisher stylesheet and _headers, as scripts/build.mjs gives every site.
const site = { dir, network, kit: ["publisher.css"], extra: [] };
for (const [from, to] of vendoredFiles(site)) {
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to);
}
writeFileSync(path.join(dir, "_headers"), headersFile(site));

// 3. Build and check the agent network; then check the activity list.
const built = spawnSync(process.execPath, [path.join(SKILL, "scripts", "build_network.mjs"), path.join(dir, `${network}.hocon`), "--manifest", path.join(dir, "agent-manifest.json")], { stdio: "inherit" });
const checked = spawnSync(process.execPath, [path.join(ROOT, "scripts", "check-listings.mjs"), dir], { stdio: "inherit" });
if (built.status !== 0 || checked.status !== 0) {
  // Keep the folder for inspection, but under a name that says it is broken.
  const broken = `${dir}.failed-${Date.now()}`;
  renameSync(dir, broken);
  console.error(`\nThe new site did not build cleanly. It was kept at ${broken} for inspection.`);
  process.exit(1);
}

console.log(`
Created ${path.relative(process.cwd(), dir) || dir} for ${name} (network ${network}).

Next:
  1. Replace the example entries in ${path.join(path.relative(process.cwd(), dir), "activities.js")}, set "updated" to the day you checked them,
     and keep demo: true until every entry is something the group really runs.
  2. Check the list:      node scripts/check-listings.mjs ${path.relative(process.cwd(), dir)}
  3. Preview it locally:  node skills/agentify-website/scripts/serve_site.mjs ${path.relative(process.cwd(), dir)} --port 8085 --open-as localhost
  4. Host the folder on its own HTTPS origin, then ask a hub maintainer to add it
     (starter-kit/README.md, "Joining a Sidequest hub").`);
