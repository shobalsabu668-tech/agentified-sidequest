# Campus Sidequest

**Status:** Implemented, tested and hosted. The unit tests and the headless-Chrome checks across three origins (including the AI agent path with a scripted router) passed on 2026-12-01, after the "Why it fits" boxes, list dates and starter kit were added. The demo is hosted at <https://campus-sidequest.netlify.app/>, with the two activity sites on their own Netlify origins. A live check with a real model and student feedback remain. Submission write-up: [SUBMISSION.md](SUBMISSION.md).

## The product

Campus Sidequest turns a gap between classes into a small, low-cost campus plan. Visitors tell Sidequest what they feel like doing and how much time or money they have, or set the planner directly. Two independent campus sites publish their own activity lists. The hub asks permission before reading those lists, then matches and ranks suitable activities in the browser.

The interface stays plain: **say what you want, approve the read, choose a plan**. It avoids accounts, location tracking, sign-ups, bookings and payments. All current listings are clearly marked as demo examples rather than scheduled events.

## User journey

1. Tell Sidequest what you want to do and any time or budget limit, in the chat or the planner (one vibe choice, an optional activity, time and budget).
2. Review a dialog naming Makers Studio and Campus Games with their origins, then allow or cancel. Once allowed, later plans on the same visit reuse the lists already read, without asking again or contacting either site. "Don't ask again in this tab" also skips the dialog after a reload; "Ask me each time" undoes both.
3. If allowed, Sidequest reads each site's public manifest and its read-only `get_activities` action through the site's action bridge, with an empty argument object. Nothing about the visitor is sent.
4. Sidequest ranks plans locally: up to three, each different, within the time and budget. Every stop links to its group and names its place. Each card's "Why it fits" box gives the vibe or the request words it matched, the minutes used of the visitor's time, the cost against their budget, and each group's list with its demo label and update date (from the group's own `demo` and `updated` fields; lists older than 30 days show "may be out of date"). The AI agent gets the same facts as `whyItFits` and per-stop `listing`. Choosing a plan opens its route, checkboxes, a wildcard challenge and a completion recap with a badge. When nothing matches the visitor's activity words, Sidequest says so and shows the best options for their vibe instead; when nothing fits, it names the smallest bigger budget or time that would. If a group cannot be read, the visitor gets a plain message, and the technical reason goes to the browser console.

## The chat panel

One panel, two modes:

- **Quick chat** (default, no key). A bounded parser in `sidequest/planner.js` reads activity words, mood, time and budget, matched as whole words. A request with no vibe or activity ("I want to do something") gets one short question first, and the answer lists every option with its price. Stretched spellings and chat shorthand read like the words they stand for ("HEYYY", "tysm", "idk u pick", "an hr"). Greetings, thanks, goodbyes, short replies such as "ok" or "lol", help, booking requests and off-topic messages get a short reply and never open the dialog. Quick chat says it is not an AI; for a message it cannot follow, an "Ask the AI agent" button takes the message to the AI agent, which sends it at once when an AI provider is connected and otherwise keeps it in its box until one is. Limits round down to the planner's options, and the reply says so; "quick" means the shortest setting, 30 minutes.
- **AI agent** (visitor's AI provider). The hub's own network, `campus_sidequest`, runs in the browser through the agentic-web runtime with bring-your-own-key (Otari by default; any OpenAI-compatible provider). Connect with OpenRouter needs no key to copy: the visitor signs in to a free OpenRouter account and the agent uses a free model with a daily limit. The agent replies to anything the visitor says, briefly and honestly (it cannot look things up), and steers back to a plan when it fits. Its front agent uses five page actions: `website_get_sidequest_status` (the planner, the options, the active quest and the visitor's local time), `website_set_sidequest_choices` (write; validated against the planner's options), `website_build_sidequest` (shows the page's dialog before any read), and `website_start_quest` and `website_mark_stop_done` (write; they do only what the page's "Choose this quest" button and stop checkboxes do, and only the visitor's "Finish quest" completes a quest). For "what does this group offer?" it calls the group's own network (`maker_studio` or `campus_games`) with a fixed, generic request after the runtime's consent card; that network loads from the group's origin and runs on the visitor's model. The runtime loads only when the visitor switches to the agent.

## Architecture

- `sidequest/`: hub page (`index.html`, `sidequest.js`), planning logic (`planner.js`), agent mount (`site.js`), the agent's page actions (`site-actions.js`), the network source (`campus_sidequest.hocon`) and the consent dialog. A static site.
- `publishers/maker-studio/`: independent creative activity page, `maker_studio` network and read-only bridge.
- `publishers/campus-games/`: independent play activity page, `campus_games` network and read-only bridge.
- `scripts/build.mjs`: bundles the three Sidequest sites and validates their networks.
- `scripts/serve-all.mjs`: starts the three static sites on separate loopback origins, with CORS on the public agent files.
- `scripts/retarget-sidequest.mjs`: points the sites at three separate HTTPS origins and rebuilds.
- `starter-kit/`: a template and guide for a campus group's own activity site; `scripts/new-publisher.mjs` creates one, and `scripts/check-listings.mjs` checks a list before it is published.
- `scripts/capture-screenshots.mjs`: captures the screenshots in `docs/screenshots/` from the local sites.

Activity lists are small fixed demo data, not live campus inventory.

## Checks

- `node --test tests/sidequest.test.mjs`: 20 unit tests (parser, chat shorthand, matching, ranking, limits, near misses, the agent's action definitions and files).
- `node tests/e2e/run-sidequest-e2e.mjs`: 13 headless-Chrome checks on three origins, including the AI agent and site composition with a scripted router.

## Judging story

- **Technical implementation:** one browser-run hub agent drives the page through validated actions, reads two independent sites through their own action bridges after consent, and composes with each group's own agent network, loaded from its origin and run on the visitor's model.
- **Design:** one clear promise, one panel with a key-free mode and an agent mode, three varied choices, visible progress, source links and a responsive identity.
- **Potential impact:** a campus planner can surface small, free activities from clubs that students may not find otherwise. Validate this with student interviews and campus life offices before claiming impact.
- **Idea:** club-owned agent sites contribute to one plan without handing their listings to a central directory.

A possible future business model is campus licensing for branded activity pages and publishing tools, while keeping the student experience free. That is unvalidated and is not built into the prototype. No product plan can guarantee a prize.

## Next work

1. Done on 2026-12-01: the hub, Makers Studio and Campus Games run at <https://campus-sidequest.netlify.app/>, <https://sidequest-makers-studio.netlify.app/> and <https://sidequest-campus-games.netlify.app/>, deployed from a copy retargeted with `node scripts/retarget-sidequest.mjs --sidequest <hub> --maker <makers> --games <games>`.
2. Try the AI agent with a real key (Otari's challenge credits, or another provider) and tune the agent's instructions if the model strays.
3. Review the hosted flow in a clean browser on desktop and mobile.
4. Gather student feedback and refine the first-use flow.
5. Record the sub-two-minute demo ([DEMO_SCRIPT.md](DEMO_SCRIPT.md)) after the hosted flow works. Local screenshots are in `docs/screenshots/` (`npm run screenshots`); the AI agent one shows the agent before a provider is connected, so replace it once a real-model run has been checked.
6. Before any real group's list replaces demo data, get what `starter-kit/README.md` lists under "What a hub needs from a real group".
