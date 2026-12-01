// {{GROUP_NAME}}'s public activity list. This file is the only one most groups edit.
//
// Everything here is public: any site can read it once a visitor allows it. Never add
// names, emails, phone numbers, sign-up links with personal codes, or anything private.
// Check it with: node scripts/check-listings.mjs <this folder>
//
// LISTING
//   demo     true while these are sample ideas, not real sessions. Set false only when
//            every entry is something the group actually runs.
//   updated  the date (YYYY-MM-DD) the group last checked or edited this list. Change it
//            every time you review the list, even if nothing changed. Sidequest shows it
//            next to every plan that uses your list, and flags lists older than 30 days.
//
// ACTIVITIES, one object each
//   id           short, unique, lowercase with dashes ("quick-cards")
//   title        what it is, in a few words
//   description  one sentence: what someone will actually do
//   duration     minutes, a whole number from 5 to 90
//   cost         US dollars a visitor pays, 0 for free
//   moods        one or more of "meet" (social), "make" (creative), "move" (active)
//   setting      where it happens, as a visitor would recognise it ("Student lounge")
export const LISTING = { demo: true, updated: "{{TODAY}}" };

// Example entries. Replace them with your group's own activities.
export const ACTIVITIES = [
  { id: "example-drop-in", title: "Drop-in welcome round", description: "Example entry: say hello, learn one quick thing the group does, and leave whenever you like.", duration: 15, cost: 0, moods: ["meet"], setting: "Your usual room" },
  { id: "example-hands-on", title: "Ten-minute hands-on try", description: "Example entry: try a small hands-on task with materials the group provides.", duration: 20, cost: 0, moods: ["make", "meet"], setting: "Your usual room" },
  { id: "example-walk", title: "Short campus loop", description: "Example entry: a short walk with one thing to look out for on the way.", duration: 20, cost: 0, moods: ["move"], setting: "Around campus" },
];

export function getActivities() {
  return { source: "{{GROUP_NAME}}", ...LISTING, activities: ACTIVITIES.map((item) => ({ ...item, moods: [...item.moods] })) };
}
