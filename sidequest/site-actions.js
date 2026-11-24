// The page actions Campus Sidequest's agent may use, as website_<name> tools
// (agent-manifest.json actions.agentTools). None of them can book or pay: Sidequest has no
// such function. build_sidequest asks the visitor before it reads the groups' lists;
// start_quest and mark_stop_done do only what the page's own buttons and checkboxes do.
import { Sidequest } from "./sidequest.js";
import { MOODS, TIME_OPTIONS, BUDGET_OPTIONS } from "./planner.js";

export function registerActions(actions) {
  actions.register({
    name: "get_sidequest_status",
    description: "Read the page: the planner's choices (mood, time, budget, activity), the two activity groups with their links, the options on the page, the quest the visitor is on (its stops, which are done, the wildcard challenge, whether it is finished and any badge), and the visitor's local time (24-hour, to turn \"until 2:30\" into minutes). Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: Sidequest.status,
  });
  actions.register({
    name: "set_sidequest_choices",
    description: "Set the planner's choices on the page from what the visitor said. Give only the choices to change. Time and budget must be one of the planner's options: use the largest option that does not exceed the visitor's limit. Contacts no one.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        mood: { type: "string", enum: Object.keys(MOODS), description: "meet = social, make = creative, move = active." },
        timeMinutes: { type: "integer", enum: TIME_OPTIONS, description: "Minutes available." },
        budget: { type: "integer", enum: BUDGET_OPTIONS, description: "Dollars the visitor will spend; 0 means free only." },
        activityRequest: { type: "string", maxLength: 100, description: "A few activity keywords, such as \"zine\", \"card game\" or \"photo walk\". Empty string to clear." },
      },
      additionalProperties: false,
    },
    execute: (args) => Sidequest.setChoices(args),
  });
  actions.register({
    name: "build_sidequest",
    description: "Build up to three plans from the planner's current choices. The page first shows the visitor both groups' names and origins and asks to read their public activity lists; nothing about the visitor is sent to them. Once the visitor has approved on this visit, later builds reuse the lists already read without asking or contacting anyone again (reusedLists true). If nothing matched the activity words, the options match the vibe instead (requestMatched false): say so first. suggestions name a bigger time or budget that would give options: offer it, and never set it without asking. Returns ok false with a reason if the visitor declined, a group could not be read, or nothing fits. Never claim a plan was made unless ok is true.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => Sidequest.build(),
  });
  actions.register({
    name: "start_quest",
    description: "Start the quest for one of the options on the page, as its \"Choose this quest\" button does. Use it only when the visitor picks an option. Returns the quest: its stops, the wildcard challenge and what is done.",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: { option: { type: "integer", minimum: 1, maximum: 3, description: "The option's number on the page; 1 is the top one." } },
      required: ["option"],
      additionalProperties: false,
    },
    execute: (args) => Sidequest.startOption(args),
  });
  actions.register({
    name: "mark_stop_done",
    description: "Tick a stop of the quest on the page, as its checkbox does, only when the visitor says they did it (done false unticks it). Finishing the quest and any badge stay with the visitor: once every stop is ticked, they tap \"Finish quest\".",
    effect: "write",
    inputSchema: {
      type: "object",
      properties: {
        stop: { type: "integer", minimum: 1, description: "The stop's number in the quest." },
        done: { type: "boolean", description: "false unticks the stop. Defaults to true." },
      },
      required: ["stop"],
      additionalProperties: false,
    },
    execute: (args) => Sidequest.markStop(args),
  });
}
