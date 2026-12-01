// Campus Sidequest's page: the planner form, the key-free quick chat, the switch to the AI
// agent, the consent dialog, the reads of both groups' public lists, and the quest view.
//
// The AI agent is this site's own network (campus_sidequest.network.json), run in the
// visitor's browser by the runtime on the visitor's AI key. It is loaded only when the
// visitor switches the chat to it (site.js), and it drives the same planner through the
// actions in site-actions.js.
import { ActionBridgeClient, sameOriginAsset } from "./runtime/action-transport.js";
import { MOODS, TIME_OPTIONS, BUDGET_OPTIONS, parseMessage, findPlans, nearMisses, explainPlan, listingFreshness } from "./planner.js";

// scripts/retarget-sidequest.mjs rewrites these two base URLs for hosting.
const PEERS = [
  { id: "maker", name: "Makers Studio", base: "http://localhost:8081", network: "maker_studio", color: "maker" },
  { id: "games", name: "Campus Games", base: "http://[::1]:8083", network: "campus_games", color: "games" },
];
const PROGRESS_KEY = "campus-sidequest-progress-v1";
const CONSENT_KEY = "campus-sidequest-read-consent";
const MODE_KEY = "campus-sidequest-chat-mode";
// A message quick chat handed to the AI agent, kept until the agent is ready to take it.
const HANDOFF_KEY = "campus-sidequest-ask-agent";
const $ = (selector) => document.querySelector(selector);

let lastPlan = null;
let building = null;
let hasChatActivity = false;
// The quick chat asked for a vibe already, so it plans with the current one next time.
let askedVibe = false;
// The options the quick chat last described, to say so when a message changes nothing.
let lastOptionsSignature = null;
// The groups' public lists, read after the visitor approved, kept for this visit so later
// plans reuse them without asking again or contacting any site.
let approvedLists = null;
// The quest on the page, started by the visitor or by the agent, for the agent's status.
let activeQuest = null;

const storage = {
  get(area, key) { try { return window[area].getItem(key); } catch { return null; } },
  set(area, key, value) { try { if (value === null) window[area].removeItem(key); else window[area].setItem(key, value); } catch {} },
};

// ---- Progress ---------------------------------------------------------------------------

function readProgress() {
  try { return JSON.parse(storage.get("localStorage", PROGRESS_KEY) || '{"completed":0,"badges":[]}'); }
  catch { return { completed: 0, badges: [] }; }
}
function renderProgress() {
  const progress = readProgress();
  $("#quests-completed").textContent = String(progress.completed || 0);
  const badges = progress.badges || [];
  $("#quest-badges").textContent = badges.length ? `Badges earned: ${badges.join(" · ")}` : "Finish your first quest to earn the First Steps badge.";
}

// ---- Planner choices ----------------------------------------------------------------------

function currentChoices() {
  const form = $("#quest-form");
  if (!form) return { mood: "meet", timeMinutes: 60, budget: 0, activityRequest: "" };
  const data = new FormData(form);
  return {
    mood: String(data.get("mood") || "meet"),
    activityRequest: String(data.get("activityRequest") || "").trim(),
    timeMinutes: Number(data.get("time") || 60),
    budget: Number(data.get("budget") || 0),
  };
}

function checkRadio(name, value) {
  const input = document.querySelector(`#quest-form input[name="${name}"][value="${value}"]`);
  if (input) input.checked = true;
}

/**
 * Set any of the planner's choices. Values outside the planner's options are refused.
 *
 * :param patch: {mood?, timeMinutes?, budget?, activityRequest?}.
 * :return: {ok: true, choices} or {ok: false, reason}.
 */
function setChoices(patch = {}) {
  if (patch.mood !== undefined && !(patch.mood in MOODS)) return { ok: false, reason: `Mood must be one of ${Object.keys(MOODS).join(", ")}.` };
  if (patch.timeMinutes !== undefined && !TIME_OPTIONS.includes(Number(patch.timeMinutes))) return { ok: false, reason: `Time must be one of ${TIME_OPTIONS.join(", ")} minutes.` };
  if (patch.budget !== undefined && !BUDGET_OPTIONS.includes(Number(patch.budget))) return { ok: false, reason: `Budget must be one of ${BUDGET_OPTIONS.join(", ")} dollars.` };
  if (patch.activityRequest !== undefined && (typeof patch.activityRequest !== "string" || patch.activityRequest.length > 100)) return { ok: false, reason: "The activity must be text of at most 100 characters." };
  if (patch.mood !== undefined) checkRadio("mood", patch.mood);
  if (patch.timeMinutes !== undefined) checkRadio("time", String(Number(patch.timeMinutes)));
  if (patch.budget !== undefined) checkRadio("budget", String(Number(patch.budget)));
  if (patch.activityRequest !== undefined) $("#activity-request").value = patch.activityRequest.trim();
  return { ok: true, choices: currentChoices() };
}

function resetChoices() {
  setChoices({ mood: "meet", timeMinutes: 60, budget: 0, activityRequest: "" });
  hasChatActivity = false;
}

const formatCost = (cost) => (cost === 0 ? "Free" : `$${cost}`);
const budgetText = (budget) => (budget === 0 ? "free" : `up to $${budget}`);
const requestLabel = (choices) => choices.activityRequest || MOODS[choices.mood]?.noun || "a campus break";
const routeText = (plan) => plan.stops.map(({ item }) => item.title).join(" → ");
const changeText = (change) => [change.timeMinutes && `${change.timeMinutes} minutes`, change.budget !== undefined && budgetText(change.budget)].filter(Boolean).join(" and ");
const optionCount = (count) => (count === 1 ? "1 option" : `${count} options`);

/** A near miss in words, such as " With up to $5, “collage” would give 1 option, like …". */
function missHint(choices, suggestion) {
  if (!suggestion) return "";
  const route = suggestion.topOption.stops.map((stop) => stop.title).join(" → ");
  return ` With ${changeText(suggestion.change)}, ${choices.activityRequest ? `“${choices.activityRequest}” would give` : "you’d have"} ${optionCount(suggestion.optionCount)}, like ${route}.`;
}

// ---- Consent ------------------------------------------------------------------------------

const consentRemembered = () => storage.get("sessionStorage", CONSENT_KEY) === "allowed";

function renderConsentMemory() {
  const forget = $("#forget-consent");
  if (forget) forget.hidden = !(consentRemembered() || approvedLists);
}

/**
 * Ask before reading both groups' public lists, unless the visitor allowed it for this tab.
 *
 * :return: True when allowed.
 */
function askConsent() {
  if (consentRemembered()) return Promise.resolve(true);
  const dialog = $("#contact-dialog");
  if (!dialog) return Promise.resolve(false);
  const list = $("#contact-sites");
  list.replaceChildren();
  for (const peer of PEERS) {
    const row = document.createElement("div");
    row.className = "contact-site";
    const name = document.createElement("span");
    const title = document.createElement("strong");
    const origin = document.createElement("small");
    title.textContent = peer.name;
    origin.textContent = new URL(peer.base).origin;
    name.append(title, origin);
    const badge = document.createElement("b");
    badge.textContent = "READ ONLY";
    row.append(name, badge);
    list.append(row);
  }
  $("#remember-consent").checked = false;
  dialog.returnValue = "cancel";
  dialog.showModal();
  return new Promise((resolve) => dialog.addEventListener("close", () => {
    const allowed = dialog.returnValue === "allow";
    if (allowed && $("#remember-consent").checked) {
      storage.set("sessionStorage", CONSENT_KEY, "allowed");
      renderConsentMemory();
    }
    resolve(allowed);
  }, { once: true }));
}

// ---- Reading the groups' lists ------------------------------------------------------------

async function fetchPeer(peer) {
  const url = `${peer.base}/agent-manifest.json`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  let response;
  try {
    response = await fetch(url, { credentials: "omit", cache: "no-store", signal: controller.signal });
  } catch (error) {
    throw Object.assign(new Error(`${peer.name} did not respond${error.name === "AbortError" ? " within 10 seconds" : ". Check that its site is running and allows public agent files"}.`), { unreachable: true });
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) throw new Error(`${peer.name} returned HTTP ${response.status}.`);
  if (!response.url || new URL(response.url).origin !== new URL(peer.base).origin) throw new Error(`${peer.name} redirected to a different website.`);
  const manifest = await response.json();
  if (!manifest.networks?.some((network) => network?.name === peer.network)) throw new Error(`${peer.name} does not publish the expected ${peer.network} network.`);
  if (!manifest.actions?.bridge) throw new Error(`${peer.name} has no public read bridge.`);
  const client = new ActionBridgeClient(sameOriginAsset(peer.base, manifest.actions.bridge), manifest.brand || peer.name);
  try {
    await client.connect(false);
    const catalog = await client.request("catalog");
    const action = Array.isArray(catalog) ? catalog.find((entry) => entry.name === "get_activities" && entry.effect === "read") : null;
    if (!action) throw new Error(`${peer.name} does not share the read-only activity list.`);
    const requestId = crypto.randomUUID?.() || `sidequest-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    // Nothing about the visitor is sent: the read takes no arguments.
    const result = await client.request("execute", { name: action.name, args: {}, requestId });
    if (!Array.isArray(result?.activities)) throw new Error(`${peer.name} returned an invalid activity list.`);
    // The group's own word on how current its list is, shown with every plan that uses it.
    const listing = { demo: result.demo === true, updated: typeof result.updated === "string" ? result.updated : null };
    return { peer, activities: result.activities, listing };
  } finally {
    client.dispose();
  }
}

function setAgentStep(id, state, text) {
  const row = $(`#agent-step-${id}`);
  if (!row) return;
  row.dataset.state = state;
  const description = row.querySelector(".agent-step-copy");
  if (description && text) description.textContent = text;
}

/** Each group's list freshness, by peer id, from the lists read on this visit. */
const freshnessOf = (lists) => Object.fromEntries((lists || []).map(({ peer, listing }) => [peer.id, listingFreshness(listing)]));

/**
 * A plan as the agent sees it. Given the choices, it also says why the plan fits and how
 * fresh each stop's list is, so the agent can explain the plan from these facts alone.
 */
function planSummary(plan, choices = null, freshness = {}) {
  const why = choices ? explainPlan(plan, choices, freshness) : null;
  return {
    label: plan.label,
    minutes: plan.minutes,
    cost: plan.cost,
    stops: plan.stops.map(({ peer, item }) => ({
      title: item.title, source: peer.name, duration: item.duration, cost: item.cost, setting: item.setting || "", url: `${peer.base}/`,
      ...(choices ? { listing: (freshness[peer.id] || listingFreshness({})).label } : {}),
    })),
    ...(why ? { whyItFits: [why.fit, why.time, why.budget] } : {}),
  };
}

/**
 * Build plans from the current choices: ask, read both public lists, rank them here.
 *
 * :return: {ok: true, choices, options} or {ok: false, reason, declined?}.
 */
function build() {
  if (building) return building;
  building = runBuild().finally(() => { building = null; });
  return building;
}

async function runBuild() {
  const status = $("#planner-status");
  const button = $("#build-quest");
  const choices = currentChoices();
  if (button) button.disabled = true;
  status.dataset.kind = "";
  status.textContent = "";
  try {
    let lists = approvedLists;
    const reused = Boolean(lists);
    if (reused) {
      // Already read with the visitor's approval on this visit: no question, no new contact.
      $("#agent-steps")?.removeAttribute("hidden");
      for (const { peer, activities } of lists) setAgentStep(peer.id, "done", `${peer.name}: ${activities.length} listings (read earlier)`);
      setAgentStep("match", "waiting", "Match your choices");
      status.dataset.kind = "loading";
      status.textContent = "Using the lists you approved earlier on this visit. No site was contacted again.";
    } else {
      const remembered = consentRemembered();
      if (!(await askConsent())) {
        status.textContent = "No activity sites were contacted.";
        lastPlan = null;
        return { ok: false, declined: true, reason: "The visitor declined to let Sidequest read the activity lists. Nothing was contacted." };
      }
      $("#agent-steps")?.removeAttribute("hidden");
      setAgentStep("maker", "waiting", "Makers Studio");
      setAgentStep("games", "waiting", "Campus Games");
      setAgentStep("match", "waiting", "Match your choices");
      status.dataset.kind = "loading";
      status.textContent = remembered ? "Reading both public lists (you allowed this for this tab)." : "Reading both public lists. Your choices stay on this page.";
      lists = await Promise.all(PEERS.map(async (peer) => {
        setAgentStep(peer.id, "working", `Reading ${peer.name}’s public list…`);
        try {
          const response = await fetchPeer(peer);
          setAgentStep(peer.id, "done", `${peer.name}: ${response.activities.length} listings read`);
          return response;
        } catch (error) {
          setAgentStep(peer.id, "error", `${peer.name}: could not be reached`);
          // The technical reason is for the site's developers; the visitor gets a plain one.
          console.warn(`Sidequest: ${error.message}`);
          throw new Error(error.unreachable ? `${peer.name} isn’t answering right now. Try again in a minute.` : `${peer.name}’s activity list isn’t available right now. Try again later.`);
        }
      }));
      approvedLists = lists;
      renderConsentMemory();
    }

    setAgentStep("match", "working", "Matching your choices…");
    let plans = findPlans(lists, choices);
    let shown = choices;
    let suggestions = [];
    if (!plans.length) {
      // No dead end: say what a little more time or budget would give and, when nothing
      // matched the activity words, show the best options for the vibe instead.
      suggestions = nearMisses(lists, choices).map(({ change, plans: missed }) => ({ change, optionCount: missed.length, topOption: planSummary(missed[0]) }));
      if (choices.activityRequest) {
        shown = { ...choices, activityRequest: "" };
        plans = findPlans(lists, shown);
      }
    }
    const hint = missHint(choices, suggestions[0]);
    const limits = `within ${choices.timeMinutes} minutes, ${budgetText(choices.budget)}`;
    if (!plans.length) {
      setAgentStep("match", "error", "Nothing fits those limits");
      throw Object.assign(new Error(choices.activityRequest
        ? `No listing matched “${choices.activityRequest}” ${limits}.${hint || " Try other words, more time or a bigger budget."}`
        : `No activities fit those choices.${hint || " Try more time, a bigger budget or another vibe."}`), { suggestions });
    }
    const requestMatched = shown === choices;
    setAgentStep("match", "done", requestMatched ? `${plans.length} option${plans.length === 1 ? "" : "s"} fit your limits` : `No match for “${choices.activityRequest}”: ${optionCount(plans.length)} for your vibe`);
    const freshness = freshnessOf(lists);
    lastPlan = { ...plans[0], choices: shown, options: plans };
    renderPlans(plans, shown, freshness);
    status.dataset.kind = requestMatched ? "success" : "";
    status.textContent = requestMatched
      ? "Done. Pick an option below to start your quest."
      : `Nothing matched “${choices.activityRequest}” ${limits}, so here are other ${MOODS[choices.mood]?.adjective || ""} options.${hint} Pick one below to start your quest.`;
    const note = "Demo listings, not scheduled events. The visitor starts a quest with “Choose this quest” on the page, or you can with website_start_quest once they pick one.";
    return {
      ok: true,
      choices,
      options: plans.map((plan) => planSummary(plan, shown, freshness)),
      reusedLists: reused,
      ...(requestMatched ? {} : { requestMatched: false }),
      ...(suggestions.length ? { suggestions } : {}),
      note: requestMatched ? note : `Nothing matched “${choices.activityRequest}”, so these options match the visitor's vibe instead. ${note}`,
    };
  } catch (error) {
    status.dataset.kind = "error";
    status.textContent = error.message || "The activity lists could not be read. Please try again.";
    lastPlan = null;
    return { ok: false, reason: status.textContent, ...(error.suggestions?.length ? { suggestions: error.suggestions } : {}) };
  } finally {
    if (button) button.disabled = false;
  }
}

// ---- Results and the active quest ---------------------------------------------------------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function groupLink(peer, text) {
  const link = el("a", "", text);
  link.href = `${peer.base}/`;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

/**
 * A plan card's "Why it fits" list: the vibe or request it matches, its time and cost
 * against the visitor's limits, and each group's list with its update date.
 */
function whyList(plan, choices, freshness) {
  const why = explainPlan(plan, choices, freshness);
  const list = el("dl", "plan-why");
  const row = (term, ...values) => {
    list.append(el("dt", "", term));
    for (const value of values) list.append(typeof value === "string" ? el("dd", "", value) : value);
  };
  row(choices.activityRequest ? "Request" : "Vibe", why.fit);
  row("Time", why.time);
  row("Budget", why.budget);
  row("Source", ...why.sources.map((source) => el("dd", source.stale ? "is-stale" : "", `${source.name}: ${source.label}`)));
  const box = el("div", "plan-why-box");
  box.append(el("p", "plan-why-title", "Why it fits"), list);
  return box;
}

function renderPlans(plans, choices, freshness = {}) {
  const root = $("#quest-result");
  root.replaceChildren();
  activeQuest = null;
  root.hidden = false;
  const heading = el("div", "quest-result-head");
  const copy = el("div");
  const summary = `${choices.activityRequest ? `For “${choices.activityRequest}”` : MOODS[choices.mood]?.label || "Your break"} · ${choices.timeMinutes} min · ${choices.budget === 0 ? "Free only" : `up to $${choices.budget}`}`;
  copy.append(el("p", "quest-kicker", "YOUR SIDEQUEST OPTIONS"), el("h3", "", "Pick the break that feels right."), el("p", "quest-summary", summary));
  heading.append(copy);
  root.append(heading);

  const grid = el("div", "plan-grid");
  plans.forEach((plan) => {
    const card = el("article", "plan-card");
    const head = el("div", "plan-card-head");
    head.append(el("span", "plan-label", plan.label), el("strong", "plan-total", formatCost(plan.cost)));
    const list = el("ol", "plan-stops");
    plan.stops.forEach(({ peer, item }) => {
      const row = el("li");
      row.append(el("strong", "", item.title), el("span", "", [peer.name, item.setting, `${item.duration} min`, formatCost(item.cost)].filter(Boolean).join(" · ")), groupLink(peer, "View group ↗"));
      list.append(row);
    });
    const choose = el("button", "choose-quest-button", "Choose this quest →");
    choose.type = "button";
    choose.addEventListener("click", () => startQuest(plan, choices));
    card.append(head, el("p", "plan-time", `${plan.minutes} min · ${plan.stops.length === 1 ? "1 activity" : `${plan.stops.length} stops`}`), list, whyList(plan, choices, freshness), choose);
    grid.append(card);
  });
  root.append(grid);
  const why = choices.activityRequest ? "Ranked by how closely each listing matches your request" : `Matched to your ${MOODS[choices.mood]?.adjective || ""} vibe`;
  root.append(el("p", "quest-why", `${why}, from both groups’ public sample lists. Each group publishes its own list and its update date; check the group’s page for access and hours.`));
}

const WILDCARDS = {
  meet: ["Invite someone to join your next stop, or share one thing you enjoyed about it.", "Ask someone at your stop for their favourite spot on campus."],
  make: ["Collect a color or shape from your surroundings to inspire your next tiny creation.", "Leave one small thing you made somewhere it might make someone smile."],
  move: ["Take the scenic path to your next stop and notice one detail you usually miss.", "Find a spot on campus you have never stood in before."],
};

function startQuest(plan, choices) {
  const root = $("#quest-result");
  root.querySelector(".active-quest")?.remove();
  const checked = new Set();
  const checkboxes = [];
  const quest = el("section", "active-quest");
  quest.setAttribute("aria-label", "Active Sidequest");
  const head = el("div", "active-quest-head");
  const share = el("button", "share-quest-button", "Invite a friend");
  share.type = "button";
  share.addEventListener("click", async () => {
    const text = `${MOODS[choices.mood]?.label || "Campus"} Sidequest: ${routeText(plan)} (${plan.minutes} min, ${formatCost(plan.cost)}).`;
    try {
      if (navigator.share) await navigator.share({ title: "My Campus Sidequest", text, url: location.href.split("#")[0] });
      else { await navigator.clipboard.writeText(text); share.textContent = "Invite copied!"; }
    } catch (error) { if (error.name !== "AbortError") share.textContent = "Could not share"; }
  });
  head.append(el("h3", "", "Your quest is on."), share);
  quest.append(head);

  const finish = el("button", "finish-quest-button", "Finish quest");
  finish.type = "button";
  finish.disabled = true;
  const route = el("ol", "quest-route-list");
  plan.stops.forEach(({ peer, item }, index) => {
    const row = el("li");
    const label = el("label", "quest-stop-check");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkboxes.push(checkbox);
    const copy = el("span");
    copy.append(
      el("b", "", `${index + 1}. ${item.title}`),
      el("small", "", `${item.duration} min · ${item.setting || "See the group's page for the place"} · ${formatCost(item.cost)}`),
      el("small", "", item.description || ""),
      groupLink(peer, `Check hours, access & details at ${peer.name} ↗`),
    );
    label.append(checkbox, copy);
    row.append(label);
    route.append(row);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) checked.add(index); else checked.delete(index);
      finish.disabled = state.finished || checked.size !== plan.stops.length;
    });
  });
  quest.append(route);

  const cards = WILDCARDS[choices.mood] || WILDCARDS.move;
  let wildcardIndex = 0;
  const wildcard = el("div", "wildcard-card");
  const wildcardText = el("p", "", `Wildcard challenge: ${cards[0]}`);
  const reroll = el("button", "", "Give me another wildcard");
  reroll.type = "button";
  reroll.addEventListener("click", () => {
    wildcardIndex = (wildcardIndex + 1) % cards.length;
    wildcardText.textContent = `Wildcard challenge: ${cards[wildcardIndex]}`;
  });
  wildcard.append(wildcardText, reroll);
  quest.append(wildcard);

  const recap = el("p", "quest-recap");
  recap.hidden = true;
  finish.addEventListener("click", () => {
    const progress = readProgress();
    progress.completed = (progress.completed || 0) + 1;
    progress.badges ||= [];
    const earned = { 1: "First Steps", 3: "Campus Regular", 5: "Quest Collector" }[progress.completed] || null;
    if (earned && !progress.badges.includes(earned)) progress.badges.push(earned);
    storage.set("localStorage", PROGRESS_KEY, JSON.stringify(progress));
    renderProgress();
    recap.hidden = false;
    recap.textContent = `Quest complete! ${earned ? `You earned the ${earned} badge. ` : ""}${routeText(plan)} · ${plan.minutes} min · ${formatCost(plan.cost)}.`;
    finish.disabled = true;
    finish.textContent = "Completed ✓";
    state.finished = true;
    state.badge = earned;
  });
  quest.append(finish, recap);
  const state = { plan, checked, checkboxes, wildcard: () => cards[wildcardIndex], finished: false, badge: null };
  activeQuest = state;
  root.append(quest);
  quest.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// ---- Quick chat (no key) ------------------------------------------------------------------

/** Add a chat bubble. A list of strings becomes one bubble with a line per string. */
function addChatMessage(message, sender = "assistant", pending = false) {
  const line = el("p", `chat-message ${sender}-message${pending ? " pending-message" : ""}`);
  (Array.isArray(message) ? message : [message]).forEach((text, index) => {
    if (index) line.append(document.createElement("br"));
    line.append(text);
  });
  $("#chat-messages").append(line);
  line.scrollIntoView({ block: "nearest" });
  return line;
}

/**
 * The quick chat's answer to a built plan: every option with its price, so a stated budget
 * visibly counts, or a short "same as before" when a message changed nothing.
 */
function describeOptions(options, choices) {
  const signature = options.map((option) => option.stops.map((stop) => stop.title).join("+")).join("|");
  const same = signature === lastOptionsSignature;
  lastOptionsSignature = signature;
  const limits = `${choices.timeMinutes} min, ${budgetText(choices.budget)}`;
  const prices = [...new Set(options.map((option) => formatCost(option.cost).toLowerCase()))].join(", ").replace(/, ([^,]*)$/, " and $1");
  const maxBudget = BUDGET_OPTIONS[BUDGET_OPTIONS.length - 1];
  const maxTime = TIME_OPTIONS[TIME_OPTIONS.length - 1];
  const more = choices.budget < maxBudget ? ` Say “up to $${maxBudget}” to see more.` : choices.timeMinutes < maxTime ? ` Say “${maxTime} minutes” to see more.` : "";
  if (same) return `Same ${options.length === 1 ? "option" : `${options.length} options`} as before for ${limits} (${prices}); they’re still below.${more}`;
  const lines = [`${options.length === 1 ? "1 option fits" : `${options.length} options fit`} ${limits}:`];
  for (const option of options) {
    lines.push(`${formatCost(option.cost)}: ${option.stops.map((stop) => `${stop.title} (${stop.source})`).join(" → ")}, ${option.minutes} min`);
  }
  if (choices.budget > 0 && options.every((option) => option.cost === 0)) lines.push(`Everything that fits is free, so you won’t need your $${choices.budget}.`);
  lines.push(`Tap “Choose this quest” on the one you like.${options.length < 3 ? more || " More time or budget would give you more options." : ""}`);
  return lines;
}

async function handleQuickChat(message) {
  const parsed = parseMessage(message, { hasActivity: hasChatActivity, askedVibe });
  if (parsed.kind === "reset") {
    resetChoices();
    askedVibe = false;
    lastOptionsSignature = null;
    addChatMessage(parsed.reply);
    return;
  }
  if (!["plan", "need-activity", "need-vibe"].includes(parsed.kind)) {
    const bubble = addChatMessage(parsed.reply);
    // Quick chat is not an AI: what it cannot follow can go to the AI agent, which can reply.
    if (parsed.kind === "unknown") bubble.append(handoffButton(message));
    return;
  }
  setChoices(parsed.patch);
  if (parsed.kind === "plan") hasChatActivity = true;
  const notes = parsed.notes?.length ? ` ${parsed.notes.join(" ")}` : "";
  if (parsed.kind === "need-activity" || parsed.kind === "need-vibe") {
    if (parsed.kind === "need-vibe") askedVibe = true;
    addChatMessage(`${parsed.reply}${notes}`);
    return;
  }
  const choices = currentChoices();
  const others = Object.keys(MOODS).filter((mood) => mood !== choices.mood).map((mood) => `“${mood}”`).join(" or ");
  const assumed = parsed.assumedVibe && !choices.activityRequest ? ` You didn’t name a vibe, so I picked this one; say ${others} to switch.` : "";
  const reading = approvedLists ? "Using the lists I already read, so I won’t contact anyone again." : consentRemembered() ? "Reading both groups’ public lists…" : "I’ll read both groups’ public lists after you approve.";
  const pending = addChatMessage(`Looking for ${requestLabel(choices)} · ${choices.timeMinutes} min · ${budgetText(choices.budget)}.${notes}${assumed} ${reading}`, "assistant", true);
  const result = await build();
  pending.classList.remove("pending-message");
  if (result.ok) {
    const reply = describeOptions(result.options, choices);
    const unmatched = `Nothing matched “${choices.activityRequest}”, so here are other ${MOODS[choices.mood]?.adjective || ""} options.${missHint(choices, result.suggestions?.[0])}`;
    addChatMessage(result.requestMatched === false ? [unmatched, ...[reply].flat()] : reply);
  } else if (result.declined) {
    addChatMessage("No problem. I didn’t contact either group. Message me again whenever you’re ready.");
  } else {
    addChatMessage(result.reason || "The activity lists could not be read. Please try again.");
  }
}

// ---- Chat mode: quick chat or the AI agent ------------------------------------------------

let agentStart = null;

async function setMode(mode) {
  const ai = mode === "ai";
  $("#mode-quick").setAttribute("aria-pressed", String(!ai));
  $("#mode-ai").setAttribute("aria-pressed", String(ai));
  $("#quick-pane").hidden = ai;
  $("#ai-pane").hidden = !ai;
  $(".side-agent").dataset.mode = ai ? "ai" : "quick";
  storage.set("sessionStorage", MODE_KEY, ai ? "ai" : null);
  if (ai && !agentStart) {
    agentStart = import("./site.js").then(({ AssistantMount }) => AssistantMount.start());
  }
  if (!ai) return;
  await agentStart;
  // A message handed over from quick chat waits in the agent's box. It stays saved until
  // the agent is ready, so it survives the reload that saving an AI provider does.
  const handed = storage.get("sessionStorage", HANDOFF_KEY);
  const input = $("#ns-input");
  if (handed && input) {
    input.value = handed;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    if ($("#assistant-status")?.dataset.state === "ready") storage.set("sessionStorage", HANDOFF_KEY, null);
  }
}

/**
 * A button that takes a message quick chat cannot follow to the AI agent: sent at once
 * when the agent is ready, otherwise waiting in its box while the visitor connects one.
 */
function handoffButton(message) {
  const button = el("button", "btn btn-ghost chat-handoff", "Ask the AI agent →");
  button.type = "button";
  button.addEventListener("click", async () => {
    button.disabled = true;
    storage.set("sessionStorage", HANDOFF_KEY, message);
    await setMode("ai");
    if ($("#assistant-status")?.dataset.state === "ready" && $("#ns-input")?.value === message) $("#ns-send")?.click();
  });
  return button;
}

// ---- Wiring -------------------------------------------------------------------------------

/** The quest on the page as the agent sees it, or null. */
function questSummary() {
  if (!activeQuest) return null;
  const { plan, checked, finished, badge } = activeQuest;
  return {
    route: routeText(plan),
    minutes: plan.minutes,
    cost: plan.cost,
    stops: plan.stops.map(({ peer, item }, index) => ({ stop: index + 1, title: item.title, group: peer.name, minutes: item.duration, cost: item.cost, setting: item.setting || "", done: checked.has(index) })),
    wildcardChallenge: activeQuest.wildcard(),
    allStopsDone: checked.size === plan.stops.length,
    finished,
    badgeEarned: badge,
  };
}

/**
 * Start the quest for one of the options on the page, as its "Choose this quest" does.
 *
 * :param option: The option's number on the page, 1 for the top one.
 * :return: {ok: true, quest} or {ok: false, reason}.
 */
function startOption({ option } = {}) {
  if (!lastPlan) return { ok: false, reason: "There are no options on the page yet. Build a plan first." };
  const plan = lastPlan.options[Number(option) - 1];
  if (!plan) return { ok: false, reason: `There ${lastPlan.options.length === 1 ? "is 1 option" : `are ${lastPlan.options.length} options`} on the page.` };
  startQuest(plan, lastPlan.choices);
  return { ok: true, quest: questSummary() };
}

/**
 * Tick or untick one stop of the quest on the page, as its checkbox does. Finishing the
 * quest, and any badge, stays with the visitor's "Finish quest".
 *
 * :param stop: The stop's number in the quest.
 * :param done: false to untick.
 * :return: {ok: true, quest} or {ok: false, reason}.
 */
function markStop({ stop, done = true } = {}) {
  if (!activeQuest) return { ok: false, reason: "No quest has started. The visitor starts one with “Choose this quest”." };
  if (activeQuest.finished) return { ok: false, reason: "This quest is already finished." };
  const box = activeQuest.checkboxes[Number(stop) - 1];
  if (!box) return { ok: false, reason: `This quest has ${activeQuest.checkboxes.length === 1 ? "1 stop" : `${activeQuest.checkboxes.length} stops`}.` };
  if (box.checked !== Boolean(done)) {
    box.checked = Boolean(done);
    box.dispatchEvent(new Event("change"));
  }
  return { ok: true, quest: questSummary() };
}

export const Sidequest = {
  currentChoices,
  setChoices,
  build,
  startOption,
  markStop,
  status: () => ({
    choices: currentChoices(),
    sources: PEERS.map((peer) => {
      const read = approvedLists?.find((list) => list.peer.id === peer.id);
      return { name: peer.name, url: `${peer.base}/`, network: peer.network, ...(read ? { listing: listingFreshness(read.listing).label } : {}) };
    }),
    lastPlan: lastPlan ? {
      minutes: lastPlan.minutes,
      cost: lastPlan.cost,
      route: routeText(lastPlan),
      optionCount: lastPlan.options.length,
      options: lastPlan.options.map((plan, index) => ({ option: index + 1, label: plan.label, route: routeText(plan), minutes: plan.minutes, cost: plan.cost })),
    } : null,
    quest: questSummary(),
    readsAllowedForThisTab: consentRemembered(),
    listsAlreadyReadThisVisit: Boolean(approvedLists),
    // The visitor's local time, 24-hour, so "until 2:30" can become minutes.
    localTime: new Date().toTimeString().slice(0, 5),
  }),
};

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.Sidequest = Sidequest;
  renderProgress();
  renderConsentMemory();
  $("#forget-consent")?.addEventListener("click", () => {
    storage.set("sessionStorage", CONSENT_KEY, null);
    approvedLists = null;
    renderConsentMemory();
    $("#planner-status").dataset.kind = "";
    $("#planner-status").textContent = "Sidequest will ask again before reading the activity lists.";
  });
  $("#quest-form")?.addEventListener("submit", async (event) => { event.preventDefault(); await build(); });
  $("#mode-quick")?.addEventListener("click", () => setMode("quick"));
  $("#mode-ai")?.addEventListener("click", () => setMode("ai"));
  if (storage.get("sessionStorage", MODE_KEY) === "ai") setMode("ai");
  $("#chat-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = $("#chat-input");
    const send = $("#chat-send");
    const message = input.value.trim();
    if (!message || send.disabled) return;
    addChatMessage(message, "user");
    input.value = "";
    send.disabled = true;
    try {
      await handleQuickChat(message);
    } catch (error) {
      addChatMessage(`Something went wrong: ${error.message || "please try again"}`);
    } finally {
      send.disabled = false;
      input.focus();
    }
  });
}
