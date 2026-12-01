# Demo script (under two minutes)

A screen recording of the hub running locally or hosted. Every line below describes
something the prototype really does. Keep the "demo listings" wording on screen and in
the voice-over.

## Before recording

- `npm run build`, then `npm run serve` (or open the hosted hub).
- Use a fresh private window, so the consent dialog appears and the badge count is 0.
- Browser width about 1440 px; zoom 100%.
- Only record the AI agent segment if a real provider is connected and you have tried
  the same prompt once. Otherwise use the alternative line given for that segment.

## Script

| Time | On screen | Say |
| --- | --- | --- |
| 0:00 to 0:12 | The hub's hero, then scroll to the planner. | "You have a gap between classes. Campus Sidequest turns it into a small plan from activities campus groups publish themselves. These are demo listings from two sample groups." |
| 0:12 to 0:30 | In Quick chat, type `45 mins, no money, make a zine` and send. The consent dialog opens. | "Quick chat needs no account and no key. Before anything is read, it names both group sites. They're read-only, and nothing about me is sent." |
| 0:30 to 0:42 | Click **Read activities**. The chat answers with one free option. | "45 minutes rounds down to the 30-minute setting, and it says so. One free option fits." |
| 0:42 to 1:05 | In the planner, choose **Make something**, **1 hour**, **Up to $5**, then **Generate activity**. No dialog this time. Point at one card's **Why it fits** box. | "With more time and a small budget there are three different plans. Each one says why it fits: the vibe, minutes used out of my hour, cost against my budget, and which group's list it came from with that list's date. These are demo lists, and they say so." |
| 1:05 to 1:20 | Click **Choose this quest** on the first card. Tick both stops, click **Finish quest**. | "I pick one, tick off the stops, and get a badge. It's saved in my browser only." |
| 1:20 to 1:40 | Click the **AI agent** tab. **With a provider connected:** ask `I have 30 minutes, free, something social` and approve. **Without one:** show the connect screen. | **With:** "The AI agent runs in my browser on my own provider. It sets the same planner and asks the same consent question." **Without:** "There's also an AI agent that runs in the visitor's browser on their own provider, and it uses the same consent step." |
| 1:40 to 1:55 | Scroll to **Activity sites**, open one group's page in a new tab. | "Each group runs its own site with its own list and agent. A starter kit in the repository lets another group publish one the same way." |

## Do not say

- That any group, event or listing is real, current or partnered.
- That students have used it, liked it, or that it has any number of users.
- That the AI agent books, registers, pays or checks live availability. It cannot.
