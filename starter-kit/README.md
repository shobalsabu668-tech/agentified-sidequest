# Campus group starter kit

Publish your group's activities as a small website that people can read and agents can
use, without handing your list to a central directory. Your site keeps the list. A hub
such as Campus Sidequest reads it only after a visitor allows it, and only through one
read-only action.

The two demo groups in this repository, `publishers/maker-studio/` and
`publishers/campus-games/`, are built the same way.

## What you get

| File | What it is | Do you edit it? |
| --- | --- | --- |
| `activities.js` | Your public list, with a demo flag and the date you last checked it | **Yes, this is the main one** |
| `index.html` | Your group's page: a short intro, the list and an optional AI guide | The intro text, if you like |
| `activities-page.js` | Draws the list on your page, with the demo label and date | No |
| `site-actions.js`, `bridge/bridge-actions.js` | The one read-only action, `get_activities`: on your page and for other sites | No |
| `<network>.hocon` | Your optional AI guide's instructions | Only to change its tone |
| `agent-manifest.json`, `links.json` | How agents find your site | No |
| `site.js`, `runtime/`, `kit/` | The browser runtime and styles | No |

Nothing in the kit takes sign-ups, payments or personal data. The AI guide on your page
is optional and runs on each visitor's own AI key; your list works without it.

## Five steps

Requires Node.js 22 or newer. From the repository root:

1. **Create your site.**

   ```shell
   node scripts/new-publisher.mjs --name "Chess Club"
   ```

   This writes `publishers/chess-club/` with your name filled in, builds its agent
   network and checks its list. Options: `--id`, `--network`, `--mark` (the letter in the
   logo), `--hub` (the Sidequest address your "Back to Sidequest" link points to) and
   `--out` (another folder). It never overwrites an existing folder.

2. **Write your list.** Open `activities.js`, replace the three example entries with
   your own, and set `updated` to today. Leave `demo: true` until every entry is
   something your group really runs.

3. **Check it.**

   ```shell
   node scripts/check-listings.mjs publishers/chess-club
   ```

   Errors must be fixed; warnings are advice. It checks the fields below, flags anything
   that looks like an email address or phone number, and warns when the list is more than
   30 days old.

4. **Preview it.**

   ```shell
   node skills/agentify-website/scripts/serve_site.mjs publishers/chess-club --port 8085 --open-as localhost
   ```

   Open <http://localhost:8085/>.

5. **Host it** on its own HTTPS address (any static host that honours the `_headers`
   file, such as Netlify or Cloudflare Pages). Then follow "Joining a Sidequest hub"
   below.

## The listing format

`getActivities()` returns:

```js
{
  source: "Chess Club",       // your group's name
  demo: true,                 // true: sample ideas; false: activities you really run
  updated: "2026-12-01",      // the day you last checked the list (YYYY-MM-DD)
  activities: [
    {
      id: "quick-cards",                    // unique, lowercase-with-dashes
      title: "Quick card-table round",      // a few words
      description: "Learn a fast, friendly card game. No experience needed.",
      duration: 20,                         // minutes, 5 to 90
      cost: 0,                              // US dollars a visitor pays; 0 is free
      moods: ["meet"],                      // any of "meet", "make", "move"
      setting: "Student lounge",            // where, as a visitor would say it
    },
  ],
}
```

How Sidequest uses each field:

- `duration`, `cost` and `moods` decide whether an activity fits a visitor's time, budget
  and vibe. Activities over 90 minutes or $10 are never suggested.
- `title`, `description` and `setting` are matched against what the visitor asks for
  ("zine", "card game"). Plain words that people would type match best.
- `demo` and `updated` are shown on every plan card that uses your list, for example
  "Demo list, updated 22 Nov 2026". Lists older than 30 days are marked "may be out of
  date". **Update the date every time you check the list**, even if nothing changed.

Everything in the list is public. Never include names, emails, phone numbers, personal
sign-up links or room codes that should stay private.

## Joining a Sidequest hub

A hub reads your list only after its visitor approves a dialog that names your site and
its address. The hub sends nothing about the visitor; the read takes no arguments.

The hub maintainer, not your group, makes these changes. This repository's hub currently
reads exactly two groups, so adding a third means changing the hub in these places:

1. `sidequest/sidequest.js`: add `{ id, name, base, network }` to `PEERS`. The consent
   dialog, the reads and the plan cards' "Source" lines follow from this list.
2. `sidequest/index.html`: add an `<li id="agent-step-<id>">` to `#agent-steps` (or its
   read progress is not shown) and a card to the "Activity sites" section.
3. `sidequest/campus_sidequest.hocon`: add `<base>/<network>` to the agent's `tools`
   and `link_labels`, and update the instructions, which name the two current groups.
4. `scripts/retarget-sidequest.mjs`: it rewrites the two current publishers' addresses
   only; extend it for the new one.
5. `sidequest/planner.js`: `findPlans()` pairs activities from the first two lists only.
   A third list's activities can appear as one-stop plans, but not when the first two
   lists already give three pairs and the visitor named no activity. Extend the pairing
   before a third group goes live.
6. Copy that says "two groups" or "both groups" (in `sidequest.js`, `planner.js` and the
   consent dialog text).

Then run `npm run build`.

## What a hub needs from a real group

Before a real group's list replaces demo data, the hub maintainer needs:

- **Permission.** Written agreement from someone who can speak for the group that its
  public list may be read and shown by the hub, and how to ask for removal.
- **The public basics.** The group's name, a one-line description, and the public page
  where visitors can check current times, places and access details.
- **Where the list lives.** The HTTPS address the group hosts it at, or an agreement on
  who hosts it for them.
- **The list itself,** in the format above, with each entry confirmed as something the
  group really runs (then `demo: false`), its real cost, and a `setting` a newcomer could
  find.
- **Who keeps it current.** A role, not a personal contact in the list, and how often
  the list will be checked (at least every 30 days, or it shows as possibly out of date).
- **Access notes,** if any activity has limits a visitor should know before going
  (members only, step-free access, age limits).

Keep any private contact details out of `activities.js`: the hub maintainer stores them
elsewhere.
