// Capture the README and submission screenshots from the real local sites.
//
//   node scripts/capture-screenshots.mjs [--chrome <path>] [--out docs/screenshots]
//
// It starts the three local sites (ports 8080, 8081 and 8083 must be free), opens the hub
// in headless Chrome, and clicks through it as a visitor would. Chrome can reach only
// loopback hosts (tests/linking/chrome/chrome_launcher.mjs), so no model, provider or
// outside site is contacted, and no key is entered: the AI agent capture shows the agent
// before a provider is connected, exactly as a new visitor sees it.
//
//   sidequest-01-plans.png        desktop: three plans with "Why it fits"
//   sidequest-02-ai-agent.png     desktop: the AI agent mode, before a provider is connected
//   sidequest-03-quick-chat.png   desktop: a quick-chat request answered after approval
//   sidequest-04-consent.png      desktop: the consent dialog that names both sites
//   sidequest-05-mobile-plans.png 390 px wide: a plan card with "Why it fits"
import { mkdirSync, mkdtempSync, rmSync, existsSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ChromeLauncher } from "../tests/linking/chrome/chrome_launcher.mjs";
import { CdpClient } from "../tests/linking/chrome/cdp_client.mjs";
import { startAll } from "./serve-all.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HUB = "http://127.0.0.1:8080/";
const CHROME_PORT = 9787;
const argv = process.argv.slice(2);
const arg = (name) => { const at = argv.indexOf(name); return at < 0 ? null : argv[at + 1] ?? null; };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(client, session, expression, label, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const value = await client.evaluate(session, expression);
      if (value) return value;
    } catch {}
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${label}.`);
}

/**
 * Screenshot one element. An element that fits the viewport is scrolled into view and
 * captured from the viewport as it is, so sticky panels stay where they are drawn; a
 * taller one is captured beyond the viewport.
 */
async function shot(client, session, file, selector, { pad = 8 } = {}) {
  const metrics = await client.evaluate(session, `(() => {
    const node = document.querySelector(${JSON.stringify(selector)});
    if (!node) return null;
    const fits = node.getBoundingClientRect().height + ${pad * 2} <= innerHeight;
    if (fits) node.scrollIntoView({ block: "center" });
    const r = node.getBoundingClientRect();
    return { fits, x: Math.max(0, r.left + scrollX - ${pad}), y: Math.max(0, r.top + scrollY - ${pad}), width: Math.min(r.width + ${pad * 2}, document.documentElement.clientWidth), height: Math.min(r.height + ${pad * 2}, 3000) };
  })()`);
  if (!metrics) throw new Error(`Nothing matches ${selector}.`);
  await sleep(700);
  const { fits, ...clip } = metrics;
  const image = await client.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: !fits, clip: { ...clip, scale: 1 } }, session);
  writeFileSync(file, Buffer.from(image.data, "base64"));
  console.log(`Wrote ${path.relative(ROOT, file)}`);
}

async function openHub(client, { width, height, mobile }) {
  const target = await client.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await client.send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
  await client.send("Page.enable", {}, sessionId);
  await client.send("Runtime.enable", {}, sessionId);
  await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }, sessionId);
  // Still frames: no motion, so every capture shows the settled page.
  await client.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }, sessionId);
  await client.send("Page.navigate", { url: HUB }, sessionId);
  await waitFor(client, sessionId, `!!window.Sidequest && !!document.querySelector("#chat-form")`, "the hub page");
  await sleep(800);
  return sessionId;
}

const allowWhenAsked = (client, session) => waitFor(client, session, `document.querySelector("#contact-dialog").open`, "the consent dialog")
  .then(() => client.evaluate(session, `document.querySelector('#contact-dialog button[value="allow"]').click(), "allowed"`));
const planDone = (client, session) => waitFor(client, session, `document.querySelector("#planner-status").dataset.kind === "success"`, "the plans");

async function main() {
  for (const url of ["http://127.0.0.1:8080/", "http://127.0.0.1:8081/", "http://[::1]:8083/"]) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(800) });
      console.error(`${url} is already serving. Stop serve-all.mjs first.`);
      process.exit(2);
    } catch {}
  }
  const chromePath = ChromeLauncher.locate(arg("--chrome"))
    || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => existsSync(p));
  if (!chromePath) {
    console.error("No Chrome found. Pass --chrome <path> or set CHROME.");
    process.exit(2);
  }
  const out = path.resolve(arg("--out") || path.join(ROOT, "docs", "screenshots"));
  mkdirSync(out, { recursive: true });
  const work = mkdtempSync(path.join(os.tmpdir(), "sidequest-shots-"));
  const servers = startAll({ quiet: true });
  const chrome = new ChromeLauncher(chromePath, CHROME_PORT, path.join(work, "profile"), path.join(work, "chrome.log"));
  let client = null;
  let failed = false;
  try {
    await sleep(1200);
    await chrome.start();
    client = await CdpClient.connect(CHROME_PORT);

    // Desktop: quick chat → consent dialog → plans.
    const desk = await openHub(client, { width: 1440, height: 1000, mobile: false });
    await client.evaluate(desk, `document.querySelector("#planner").scrollIntoView({ block: "start" }), "scrolled"`);
    await client.evaluate(desk, `{ const i = document.querySelector("#chat-input"); i.value = "45 mins, no money, make a zine"; document.querySelector("#chat-form").requestSubmit(); "sent"; }`);
    await waitFor(client, desk, `document.querySelector("#contact-dialog").open`, "the consent dialog");
    await shot(client, desk, path.join(out, "sidequest-04-consent.png"), "#contact-dialog", { pad: 0 });
    await client.evaluate(desk, `document.querySelector('#contact-dialog button[value="allow"]').click(), "allowed"`);
    await waitFor(client, desk, `[...document.querySelectorAll("#chat-messages .chat-message")].some((m) => /options? fits?/.test(m.textContent)) && !document.querySelector(".pending-message")`, "the quick chat's answer");
    await shot(client, desk, path.join(out, "sidequest-03-quick-chat.png"), ".side-agent");

    // Wider limits from the planner itself: three plans, each with "Why it fits".
    await client.evaluate(desk, `Sidequest.setChoices({ mood: "make", timeMinutes: 60, budget: 5, activityRequest: "" }), document.querySelector("#build-quest").click(), "clicked"`);
    await planDone(client, desk);
    await shot(client, desk, path.join(out, "sidequest-01-plans.png"), "#quest-result");

    // The AI agent mode as a new visitor sees it: no provider connected, no key entered.
    await client.evaluate(desk, `document.querySelector("#mode-ai").click(), "clicked"`);
    await waitFor(client, desk, `["needs-key", "ready", "error"].includes(document.querySelector("#assistant-status")?.dataset.state) && document.querySelector("#assistant-status").dataset.state`, "the AI agent", 30000);
    await client.evaluate(desk, `document.querySelector("#planner").scrollIntoView({ block: "start" }), "scrolled"`);
    await shot(client, desk, path.join(out, "sidequest-02-ai-agent.png"), ".side-agent");

    // Mobile: one plan card.
    const phone = await openHub(client, { width: 390, height: 844, mobile: true });
    await client.evaluate(phone, `Sidequest.setChoices({ mood: "make", timeMinutes: 60, budget: 5, activityRequest: "" }), document.querySelector("#build-quest").click(), "clicked"`);
    await allowWhenAsked(client, phone);
    await planDone(client, phone);
    await shot(client, phone, path.join(out, "sidequest-05-mobile-plans.png"), "#quest-result .plan-card");
  } catch (error) {
    failed = true;
    console.error(error.stack || String(error));
  } finally {
    client?.close();
    await chrome.stop().catch(() => {});
    for (const child of servers) child.kill();
    await sleep(300);
    rmSync(work, { recursive: true, force: true });
  }
  process.exit(failed ? 1 : 0);
}

main();
