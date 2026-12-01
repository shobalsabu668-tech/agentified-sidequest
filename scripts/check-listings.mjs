// Check a campus group's public activity list before it is published.
//
//   node scripts/check-listings.mjs <site folder> [<site folder> ...]
//   node scripts/check-listings.mjs publishers/maker-studio publishers/campus-games
//
// It imports <site>/activities.js, calls getActivities() exactly as the site's read-only
// action does, and checks the result against the listing format in starter-kit/README.md.
// Errors (exit code 1) are things Sidequest cannot use or that must not be public.
// Warnings are worth a look but do not block. It changes no files and contacts no one.
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MOODS, TIME_OPTIONS, BUDGET_OPTIONS, STALE_AFTER_DAYS, listingFreshness } from "../sidequest/planner.js";

const KNOWN_FIELDS = new Set(["id", "title", "description", "duration", "cost", "moods", "setting"]);
const PERSONAL = /[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d ()-]{7,}\d/;
const MAX_TIME = TIME_OPTIONS[TIME_OPTIONS.length - 1];
const MAX_BUDGET = BUDGET_OPTIONS[BUDGET_OPTIONS.length - 1];

/**
 * Check one getActivities() result.
 *
 * :param data: The result.
 * :param today: The date to measure the list's age against.
 * :return: {errors: string[], warnings: string[]}.
 */
export function checkListing(data, today = new Date()) {
  const errors = [];
  const warnings = [];
  if (!data || typeof data !== "object") return { errors: ["getActivities() must return an object."], warnings };
  if (typeof data.source !== "string" || !data.source.trim()) errors.push("source must be the group's name.");
  if (typeof data.demo !== "boolean") errors.push("demo must be true (sample listings) or false (activities the group really runs).");
  const fresh = listingFreshness(data);
  if (!fresh.updated) {
    errors.push("updated must be a real date written YYYY-MM-DD: the day the group last checked this list.");
  } else {
    const [year, month, day] = fresh.updated.split("-").map(Number);
    if (Date.UTC(year, month - 1, day) > Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) errors.push(`updated (${fresh.updated}) is in the future.`);
    else if (fresh.stale) warnings.push(`updated is ${fresh.ageDays} days ago. Sidequest marks lists older than ${STALE_AFTER_DAYS} days as possibly out of date: check the list and change the date.`);
  }
  if (!Array.isArray(data.activities) || !data.activities.length) {
    errors.push("activities must be a list with at least one activity.");
    return { errors, warnings };
  }
  if (data.activities.length > 100) warnings.push(`${data.activities.length} activities is a lot for a short-break planner; consider listing only the ones that run often.`);
  const ids = new Set();
  data.activities.forEach((item, index) => {
    const at = `activities[${index}]${item && typeof item.id === "string" ? ` (${item.id})` : ""}`;
    if (!item || typeof item !== "object") { errors.push(`${at} must be an object.`); return; }
    if (typeof item.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id)) errors.push(`${at}: id must be lowercase letters and digits with dashes, like "quick-cards".`);
    else if (ids.has(item.id)) errors.push(`${at}: id is used twice.`);
    else ids.add(item.id);
    if (typeof item.title !== "string" || !item.title.trim()) errors.push(`${at}: title is missing.`);
    else if (item.title.length > 60) warnings.push(`${at}: title is ${item.title.length} characters; under 60 reads best on a plan card.`);
    if (typeof item.description !== "string" || !item.description.trim()) errors.push(`${at}: description is missing.`);
    else if (item.description.length > 200) warnings.push(`${at}: description is over 200 characters.`);
    if (!Number.isInteger(item.duration) || item.duration < 5) errors.push(`${at}: duration must be a whole number of minutes, at least 5.`);
    else if (item.duration > MAX_TIME) warnings.push(`${at}: ${item.duration} minutes is longer than Sidequest's longest setting (${MAX_TIME}), so it is never suggested.`);
    if (typeof item.cost !== "number" || !Number.isFinite(item.cost) || item.cost < 0) errors.push(`${at}: cost must be a number of US dollars, 0 for free.`);
    else if (item.cost > MAX_BUDGET) warnings.push(`${at}: $${item.cost} is above Sidequest's highest budget ($${MAX_BUDGET}), so it is never suggested.`);
    if (!Array.isArray(item.moods) || !item.moods.length || item.moods.some((mood) => !(mood in MOODS))) errors.push(`${at}: moods must list one or more of ${Object.keys(MOODS).map((mood) => `"${mood}"`).join(", ")}.`);
    if (typeof item.setting !== "string" || !item.setting.trim()) errors.push(`${at}: setting is missing: say where it happens.`);
    const extra = Object.keys(item).filter((key) => !KNOWN_FIELDS.has(key));
    if (extra.length) warnings.push(`${at}: Sidequest ignores ${extra.join(", ")}, but the field is still public.`);
    const text = Object.values(item).filter((value) => typeof value === "string").join(" ");
    if (PERSONAL.test(text)) errors.push(`${at}: looks like it holds an email address or phone number. The list is public: remove it.`);
  });
  if (data.demo === false && data.activities.some((item) => /^example\b|example entry/i.test(`${item.id} ${item.description}`))) {
    errors.push("demo is false, but the starter kit's example entries are still in the list.");
  }
  return { errors, warnings };
}

async function main() {
  const folders = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  if (!folders.length) {
    console.error("Usage: node scripts/check-listings.mjs <site folder> [<site folder> ...]");
    process.exit(2);
  }
  let failed = false;
  for (const folder of folders) {
    const file = path.resolve(folder, "activities.js");
    console.log(`\n=== ${folder}`);
    if (!existsSync(file)) {
      console.log(`ERROR  No activities.js in ${folder}.`);
      failed = true;
      continue;
    }
    let data;
    try {
      const module = await import(pathToFileURL(file).href);
      data = module.getActivities();
    } catch (error) {
      console.log(`ERROR  activities.js could not run: ${error.message}`);
      failed = true;
      continue;
    }
    const { errors, warnings } = checkListing(data);
    for (const message of errors) console.log(`ERROR  ${message}`);
    for (const message of warnings) console.log(`WARN   ${message}`);
    const fresh = listingFreshness(data);
    console.log(`${errors.length ? "FAIL" : "OK"}    ${data?.source || "?"}: ${Array.isArray(data?.activities) ? data.activities.length : 0} activities; ${fresh.label}.`);
    if (errors.length) failed = true;
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main();
}
