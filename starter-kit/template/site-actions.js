// The one action {{GROUP_NAME}}'s own guide may use: read the public list. It takes no
// arguments and changes nothing.
import { getActivities } from "./activities.js";

export function registerActions(actions) {
  actions.register({
    name: "get_activities",
    description: "Read the public activity list from {{GROUP_NAME}}. Returns activity names, descriptions, durations, costs, moods and settings, whether the list is demo data, and the date it was last checked. Takes no personal information and changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: getActivities,
  });
}
