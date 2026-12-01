// What other sites (such as a Campus Sidequest hub) may call through this site's action
// bridge, after their visitor allows it: only the read-only public list.
import { getActivities } from "../activities.js";

export function registerActions(actions) {
  actions.register({
    name: "get_activities",
    description: "Read the public activity list from {{GROUP_NAME}}. Returns activity names, descriptions, durations, costs, moods and settings, whether the list is demo data, and the date it was last checked. Takes no personal information and changes nothing.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: getActivities,
  });
}
