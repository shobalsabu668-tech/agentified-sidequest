# Agentified Sidequest

**Turn a gap between classes into a small campus adventure.**

Campus Sidequest reads public activity lists from Makers Studio and Campus Games, then
builds up to three short plans in the visitor's browser. Each plan says why it fits the
visitor's vibe, time and budget, and which group's list it came from with that list's
update date. The visitor approves each read; their mood, time and budget stay on their
device. The listings are demo examples, not scheduled events. There are no accounts,
bookings or payments.

**Live demo:** <https://campus-sidequest.netlify.app/>. The two activity sites run on their
own origins: <https://sidequest-makers-studio.netlify.app/> and
<https://sidequest-campus-games.netlify.app/>.

![Three plans, each with a "Why it fits" box](docs/screenshots/sidequest-01-plans.png)

## Run locally

Requires Node.js 22 or newer. From the repository root:

```shell
npm run build
npm run serve
```

Open <http://127.0.0.1:8080/>. The two activity sites run on separate origins at
`http://localhost:8081/` and `http://[::1]:8083/`. Quick chat works without an AI key.
The optional AI agent runs in the browser with the visitor's own provider key.

## Project layout

- `sidequest/` — hub page, planner, browser agent and network.
- `publishers/maker-studio/` and `publishers/campus-games/` — independent activity sites.
- `skills/agentify-website/` — the browser runtime and network builder used by the sites.
- `starter-kit/` — template and guide for a campus group's own activity site.
- `scripts/` — build, local serve, three-origin retargeting, new-publisher, listing
  check and screenshot commands.
- `tests/` — planner tests and a headless Chrome end-to-end check.
- `docs/SIDEQUEST_PLAN.md` — user flow, architecture, privacy boundary and remaining work.
- `docs/SUBMISSION.md` and `docs/DEMO_SCRIPT.md` — challenge write-up and demo script.

## Publish your group's activities

```shell
npm run new-publisher -- --name "Chess Club"
node scripts/check-listings.mjs publishers/chess-club
```

This creates a working activity site from `starter-kit/template/`. Edit its
`activities.js`, then see [starter-kit/README.md](starter-kit/README.md) for the listing
format, hosting, and what a hub needs before it reads a real group's list.

## Screenshots

`npm run screenshots` (ports 8080, 8081 and 8083 free) captures `docs/screenshots/` from
the local sites in headless Chrome that can reach only this computer. `npm run e2e`
also writes the first three images, with its own framing.

## Checks

```shell
npm test
npm run e2e
```

The end-to-end check needs Chrome or Chromium. It starts all three local sites and uses a
scripted router; it does not call a real model.

## Hosting

The hub and each activity publisher must use three distinct HTTPS origins for the
cross-site agent calls. Run:

```shell
node scripts/retarget-sidequest.mjs --sidequest <hub-url> --maker <makers-url> --games <games-url>
```

Then deploy `sidequest/`,
`publishers/maker-studio/` and `publishers/campus-games/` separately to static hosts that
serve the included `_headers` rules. The live demo is deployed this way to three Netlify
sites from a retargeted copy; this repository keeps the local origins. Listings are fixed
demo data.
