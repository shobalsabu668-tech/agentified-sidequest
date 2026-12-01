// Shows the public activity list on the group's own page, with its demo label and the
// date it was last checked.
import { getActivities } from "./activities.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const data = getActivities();
const grid = document.querySelector("#activity-grid");
const money = (value) => (value === 0 ? "Free" : `$${value}`);

const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data.updated || "");
const dated = match ? `Last checked ${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}.` : "No update date given.";
document.querySelector("#list-status").textContent = data.demo
  ? `Sample listings for this demo, not scheduled events. ${dated}`
  : `${dated} Check with the group for current times and places.`;
if (!data.demo) document.querySelector("#list-kind").textContent = "GROUP-RUN ACTIVITIES";
if (data.demo) document.querySelector("#disclaimer").prepend("Demo listings only · Activities are examples, not scheduled events. ");

for (const [index, activity] of data.activities.entries()) {
  const card = document.createElement("article");
  card.className = "activity-card";
  const top = document.createElement("div");
  top.className = "activity-top";
  const number = document.createElement("span");
  number.className = "activity-number";
  number.textContent = String(index + 1).padStart(2, "0");
  const time = document.createElement("span");
  time.textContent = `${activity.duration} MIN`;
  top.append(number, time);
  const title = document.createElement("h3");
  title.textContent = activity.title;
  const text = document.createElement("p");
  text.textContent = activity.description;
  const foot = document.createElement("div");
  foot.className = "activity-foot";
  const setting = document.createElement("span");
  setting.textContent = activity.setting;
  const cost = document.createElement("b");
  cost.textContent = money(activity.cost);
  foot.append(setting, cost);
  card.append(top, title, text, foot);
  grid.append(card);
}
