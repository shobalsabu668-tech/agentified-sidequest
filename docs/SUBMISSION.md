# Campus Sidequest: submission

**Turn a gap between classes into a small campus adventure, planned from activity lists
that campus groups publish themselves.**

> **Status, stated plainly.** A working prototype, hosted at
> <https://campus-sidequest.netlify.app/>. All activity listings are demo data from two
> fictional groups, Makers Studio and Campus Games, and are labelled as such everywhere
> they appear. The AI agent has not been tried with a real model yet, and no students
> have used it yet. There are no partners, usage figures or results to report.

## Fill in before submitting

- [x] Hosted URLs: the hub <https://campus-sidequest.netlify.app/>, Makers Studio
  <https://sidequest-makers-studio.netlify.app/> and Campus Games
  <https://sidequest-campus-games.netlify.app/>
- [ ] Demo video link (script: [DEMO_SCRIPT.md](DEMO_SCRIPT.md))
- [ ] Team names and roles
- [ ] Any fields the challenge's official form asks for that this page does not cover
- [x] A fresh `npm test` and `npm run e2e` run after the latest changes (both passed on
  2026-12-01)

## The idea

Students often have short gaps between classes. Small, low-cost things to do with that
time exist on campus, but they are spread across many groups' own pages. Campus
Sidequest asks what you feel like doing, how long you have and what you will spend, then
builds up to three short plans from groups' public lists. Each plan says why it fits and
where its listings come from.

The open-web part: **each group keeps its own list on its own site.** The hub reads
those lists only after the visitor approves, through a read-only action each group
chooses to share, and never sends the visitor's choices to them. Any group can publish a
compatible site with the included starter kit.

## What a visitor does

1. Says what they want in the chat ("45 mins, no money, make a zine") or sets the
   planner: a vibe (meet, make, move), an optional activity, time and budget.
2. Sees a dialog naming each activity site and its address, marked read-only, with
   "Nothing personal" shared. They allow or cancel.
3. Gets up to three different plans within their limits. Each card shows:
   - the stops, each with its group, place, minutes and cost, and a link to the group;
   - **Why it fits**: the vibe or the words it matched, minutes used of the time
     available, cost against the budget, and each group's list with its demo label and
     update date ("Demo list, updated 22 Nov 2026"). Lists older than 30 days are marked
     "may be out of date".
4. Chooses a quest, ticks off stops, gets a wildcard challenge, and finishes for a badge
   saved in their own browser.

If nothing matches, Sidequest says so and names the smallest change of time or budget
that would give a plan. If a group's site is down, the visitor gets a plain message.

## Two chat modes

- **Quick chat** needs no key and no account. A small parser on the page reads activity
  words, mood, time and budget. It says plainly that it is not an AI, and passes
  anything it cannot follow to the AI agent with one click.
- **AI agent** runs the hub's own agent network in the visitor's browser on the
  visitor's own AI provider (a free OpenRouter sign-in, or their key). It sets the
  planner, builds plans through the same consent dialog, explains them using the "why it
  fits" facts, and can ask a group's own agent what it offers, after a separate consent
  card.

## Screenshots

Captured from the local sites with `npm run screenshots` (headless Chrome that can reach
only this computer; no model, provider or outside site contacted).

| | |
| --- | --- |
| ![Three plans, each with a "Why it fits" box](screenshots/sidequest-01-plans.png) | **Plans with reasons.** Make something, 60 minutes, up to $5. Each card shows why it fits and the demo list's update date. |
| ![Consent dialog naming both sites](screenshots/sidequest-04-consent.png) | **Consent first.** Both sites and their addresses, read-only, nothing personal shared. |
| ![Quick chat answering a request](screenshots/sidequest-03-quick-chat.png) | **Quick chat, no key.** "45 mins, no money, make a zine": rounded to the 30-minute setting, one free option. |
| ![AI agent mode before a provider is connected](screenshots/sidequest-02-ai-agent.png) | **AI agent mode, before a provider is connected**, as a new visitor first sees it. No real-model conversation has been captured yet. |
| ![One plan card on a phone](screenshots/sidequest-05-mobile-plans.png) | **Mobile.** A plan card at 390 px wide. |

## Privacy and safety boundary

- Nothing loads from the activity sites until the visitor approves. The read sends an
  empty argument object: no message, mood, time, budget, cookie or key.
- Approval lasts for the visit; "Don't ask again in this tab" lasts for the tab, and "Ask
  me each time" undoes both.
- The AI agent loads only when the visitor switches to it and runs on their own
  provider. Asking a group's agent shows a separate consent card, and the request it
  sends is fixed and generic.
- No accounts, bookings, payments, location or tracking. Progress and badges stay in the
  visitor's browser.

## Accessibility and mobile

Semantic form controls with visible focus, a skip link, live regions for chat and
progress, a native `<dialog>` for consent, reduced-motion support, and a single-column
layout below 820 px. The "Why it fits" box is a description list, so screen readers
announce each label with its value.

## How it is built

- `sidequest/`: the hub: page, planner (`planner.js`, no network access), agent network,
  page actions and consent dialog. Static files.
- `publishers/maker-studio/`, `publishers/campus-games/`: two independent activity
  sites, each with its own agent network and a read-only action bridge.
- `starter-kit/`: a template, generator and listing checker so a real group can publish
  a compatible site ([starter-kit/README.md](../starter-kit/README.md)).
- `skills/agentify-website/`: the browser runtime and network builder all sites use.

The three sites must run on three different origins; locally they use
`127.0.0.1:8080`, `localhost:8081` and `[::1]:8083`.

## What has been checked

- On 2026-12-01, after the latest changes, `npm test` (20 unit tests) and `npm run e2e`
  (13 headless-Chrome checks across the three local origins, with a scripted model
  router) both passed. The report in `screenshots/sidequest-e2e-report.json` is from the
  earlier run on 2026-11-24.
- The hosted sites passed a browser check on 2026-12-01: no group site is contacted
  before consent; after it, both lists are read across origins with plain GET requests
  carrying no key or cookie; three plans appear with their list dates; the AI agent's
  runtime loads; both group pages render; and there are no Content Security Policy
  violations or page errors.

## Limits and next steps

- **Hosting:** the demo runs on three Netlify origins, deployed from a copy retargeted
  with `scripts/retarget-sidequest.mjs`; the repository itself keeps the local origins.
- **Real model:** try the AI agent with a real provider and tune its instructions if it
  strays.
- **Real groups:** any real group's list replaces demo data only with the group's
  agreement; the starter kit's README lists exactly what is needed.
- **Student feedback:** nothing gathered yet. Useful first questions: Did the plan fit
  the time you had? Did "Why it fits" help you choose? Would you have found these
  activities otherwise? Was the consent dialog clear?
- The hub's matching is keyword and tag based, and it pairs activities from two groups;
  a third group needs the hub changes listed in the starter kit's README.
