// Campus Sidequest's planning logic, with no page or network access, so Node tests can
// import it.
//
//   parseMessage(text, state)  reads one key-free chat message: what the visitor wants
//                              to do, and their time and budget
//   searchTerms(request)       the listing words an activity request stands for
//   findPlans(lists, choices)  ranks plans from the groups' public lists
//   nearMisses(lists, choices) when nothing fits, the smallest change of time or budget
//                              that would give plans
//
// Words are matched whole ("art" does not match "start"), and an unknown or off-topic
// message never starts a plan: it gets a short reply instead.

export const MOODS = {
  meet: { label: "Meet people", noun: "meeting people", adjective: "social" },
  make: { label: "Make something", noun: "making something", adjective: "creative" },
  move: { label: "Get moving", noun: "getting moving", adjective: "active" },
};
export const TIME_OPTIONS = [30, 60, 90];
export const BUDGET_OPTIONS = [0, 5, 10];

// What a request word stands for in the groups' listings. Keys are singular; plurals and
// -ing forms are folded in wordKey().
const ACTIVITY_WORDS = {
  zine: ["zine"], magazine: ["zine"], comic: ["zine", "doodle"],
  badge: ["badge"], button: ["badge"], pin: ["badge"],
  photo: ["photo"], photograph: ["photo"], photography: ["photo"], picture: ["photo"], pic: ["photo"], camera: ["photo"],
  sketch: ["sketch", "doodle"], doodle: ["doodle", "sketch"], draw: ["sketch", "doodle", "draw"], drawing: ["sketch", "doodle", "draw"],
  paint: ["sketch", "doodle", "collage"], painting: ["sketch", "doodle", "collage"], art: ["sketch", "doodle", "collage", "zine"],
  postcard: ["postcard"], print: ["print", "postcard"], printing: ["print", "postcard"],
  collage: ["collage"], sticker: ["sticker", "collage"], paper: ["paper"],
  weave: ["weave", "key tag"], weaving: ["weave", "key tag"], cord: ["cord"], knot: ["weave", "cord"], keychain: ["key tag"], keytag: ["key tag"], bracelet: ["weave", "cord"],
  craft: ["make"], crafty: ["make"], diy: ["make"], handmade: ["make"],
  card: ["card"], cardgame: ["card"], poker: ["card"], uno: ["card"],
  game: ["game", "puzzle", "card", "trivia", "mystery"], boardgame: ["game", "puzzle", "card"], play: ["game", "puzzle", "card", "trivia", "mystery"], playing: ["game", "puzzle", "card", "trivia", "mystery"],
  puzzle: ["puzzle"], jigsaw: ["puzzle"], brainteaser: ["puzzle", "mystery"],
  trivia: ["trivia"], quiz: ["trivia", "question"],
  mystery: ["mystery", "clue"], clue: ["clue", "mystery"], detective: ["mystery", "clue"], riddle: ["mystery", "puzzle"], escape: ["mystery", "puzzle"],
  scavenger: ["scavenger", "bingo"], hunt: ["scavenger", "bingo"], bingo: ["bingo"], challenge: ["challenge"],
  walk: ["walk", "trail"], walking: ["walk", "trail"], stroll: ["walk"], wander: ["walk"], hike: ["trail", "walk"], hiking: ["trail", "walk"], trail: ["trail", "walk"],
  snack: ["snack"], food: ["snack"], eat: ["snack"], drink: ["drink"], coffee: ["drink"], tea: ["drink"],
  team: ["team"], teamwork: ["team"],
};

const MOOD_WORDS = {
  meet: ["meet", "social", "socialize", "people", "friend", "friends", "together", "connect", "someone", "hang", "hangout", "chat", "company", "new people", "lonely", "squad", "crew"],
  make: ["make", "making", "creative", "create", "craft", "crafts", "crafty", "crafting", "art", "arts", "artsy", "draw", "build", "hands on", "hands-on", "diy"],
  move: ["move", "moving", "walk", "walking", "outside", "outdoors", "outdoor", "active", "explore", "fresh air", "stretch", "exercise", "legs", "hike", "hiking", "touch grass", "steps"],
};

// Words that mean "give me something" without naming an activity.
const OPEN_REQUEST = /\b(surprise me|anything|something|suggest|suggestion|recommend|idea|ideas|bored|plan|plans|break|kill time|free time|free hour|what can i do|what should i do|sidequest|quest|activity|activities|fun|stuff|chill)\b/;

// Messages that are only social, matched whole after unstretch() and expandSlang(), so
// "HIIII", "heyy whats up", "tysm!!", "byeee" and "lol" each get the right short reply.
const GREET_WORDS = "hi|hey|hello|helo|hallo|hiya|heya|heyo|hai|yo|sup|whats up|whats good|wsg|wsp|hola|howdy|ayo|ay|greetings|morning|good (?:morning|afternoon|evening|day)";
const SMALL_TALK = "how are you(?: doing)?|how you doing|hows it going|how is it going|wyd|whats new";
const ADDRESSEE = "there|sidequest|bot|you|friend|bestie|bro|bruh|dude|fam|guys|all|everyone|mate";
const GREETING = new RegExp(`^(?:${GREET_WORDS})(?:[^a-z0-9]+(?:${GREET_WORDS}|${SMALL_TALK}|${ADDRESSEE}))*[^a-z0-9]*$`);
const ASKS_HOW = /\bhow (?:are you|you doing|is it going)\b|\bhows it going\b/;
const THANKS_WORDS = "thanks|thank you(?: so much| very much)?|cheers|great|cool|nice|awesome|perfect|amazing|sweet|dope|lit|fire|love it|love this|appreciate it|much appreciated|bet|bye|bye bye|goodbye|good night|see you|see ya|later|laters|peace|peace out";
const THANKS = new RegExp(`^(?:(?:ok|alright)[^a-z0-9]+)?(?:${THANKS_WORDS})(?:[^a-z0-9]+(?:${THANKS_WORDS}|a lot|so much|very much|again|man|${ADDRESSEE}))*[^a-z0-9]*$`);
const ACK_WORDS = "ok|alright|sure|yeah|ya|yes|no|maybe|got it|i see|oh|ah|hmm|hm|sounds good|sounds fun|fair enough|(?:ha)+h?|(?:he)+h?|(?:lo)+l|lmf?ao+|rofl|xd";
const ACK = new RegExp(`^(?:${ACK_WORDS})(?:[^a-z0-9]+(?:${ACK_WORDS}|please|thanks|thank you|then|cool|im good|all good|its fine|fine))*[^a-z0-9]*$`);
const HELP = /\b(help|what can you do|what do you do|how does this work|how do you work|how do i use (?:this|it)|how to use|who are you|what are you|what is this|whats this)\b/;
const BOOKING = /\b(book|booking|reserve|reservation|register|sign me up|sign up|pay|payment|buy|ticket|tickets)\b/;
const RESET = /\b(start over|reset|clear (?:my )?(?:choices|filters|plan)|new plan|forget (?:that|it))\b/;
// Asking to be surprised: plan with the planner's current vibe rather than asking for one.
const SURPRISE = /\b(surprise me|surprise|anything|whatever|bored|boring|dont care|dont know|dont mind|no idea|you pick|you choose|you decide|up to you|random|either)\b/;
// Asking for something short, whatever time is free: the planner's shortest setting.
const QUICK = /\b(quick|quickly|short|fast|brief|in a hurry|not much time|little time)\b/;
// Exact end times need the AI agent, which can compare them with the visitor's local time.
// Quick chat must not silently ignore an end-time constraint and build a longer plan.
const DEADLINE = /\b(?:until|till|til|by|before)\s+(?:\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?|noon|midnight)(?![a-z])/;
// "Make me a plan" asks for a plan; it is not the "make something" vibe.
const MAKE_A_PLAN = /\bmake (?:me|us|it|one|a (?:plan|sidequest|quest|break|trip))\b/g;

export const VIBE_QUESTION = "Sure! What kind of thing: meet people, make something, or get moving? Or name an activity, like cards or a zine. Say “surprise me” and I’ll pick.";

const NUMBER_WORDS = { ten: 10, fifteen: 15, twenty: 20, "twenty five": 25, thirty: 30, forty: 40, "forty five": 45, fifty: 50, sixty: 60, ninety: 90, one: 1, two: 2, three: 3, five: 5 };

export const HELP_REPLY = "I plan short campus breaks from two student groups' public lists: making things (zines, badges, sketching), games (cards, puzzles, trivia) or short walks. Try “cards for 30 minutes, free” or “something creative with friends, up to $5”.";

// Chat shorthand, read as the words it stands for. Whole words, in chat messages only.
const SLANG = new Map(Object.entries({
  u: "you", r: "are", ur: "your", ppl: "people", pls: "please", plz: "please",
  thx: "thanks", thnx: "thanks", thnks: "thanks", thanx: "thanks", tnx: "thanks",
  ty: "thank you", tysm: "thank you so much", tyvm: "thank you very much", thanku: "thank you", thankyou: "thank you",
  wassup: "whats up", wazzup: "whats up", whatsup: "whats up", wsup: "whats up", hru: "how are you",
  gm: "good morning", gn: "good night", cya: "see you", seeya: "see you", ttyl: "bye",
  idk: "i dont know", dunno: "dont know", idc: "i dont care",
  wanna: "want to", gonna: "going to", lemme: "let me", gimme: "give me",
  smth: "something", sth: "something", sumn: "something", somethin: "something",
  hr: "hour", hrs: "hours",
  k: "ok", kk: "ok", okay: "ok", okie: "ok", okey: "ok", aight: "alright", ight: "alright",
  yea: "yeah", ye: "yeah", yep: "yeah", yup: "yeah", nah: "no", nope: "no",
}));

/** Read chat shorthand as the words it stands for: "idk u pick" -> "i dont know you pick". */
const expandSlang = (text) => text.replace(/[a-z]+/g, (word) => SLANG.get(word) ?? word);

// Every word the parser knows, from its own lists and patterns. unstretch() folds a
// stretched spelling back to one of these.
const wordsOf = (pattern) => pattern.source.replace(/\\[a-z]/gi, " ").match(/[a-z]{2,}/g) || [];
const KNOWN = new Set([
  ...Object.keys(ACTIVITY_WORDS),
  ...Object.values(MOOD_WORDS).flat().flatMap((phrase) => phrase.split(/[ -]/)),
  ...[OPEN_REQUEST, GREETING, THANKS, ACK, HELP, BOOKING, RESET, SURPRISE].flatMap(wordsOf),
  ...SLANG.keys(),
  ...Object.keys(NUMBER_WORDS).flatMap((word) => word.split(" ")),
  ..."free money cash broke budget spend spending dollar dollars bucks usd hour hours minute minutes min mins half under below less than max maximum most nothing without zero haha hehe lol lmao lmfao".split(" "),
]);

/** True for a word the parser knows, including plurals of activity words. */
function isKnown(word) {
  return KNOWN.has(word) || wordKey(word) !== null;
}

/**
 * Fold a stretched spelling back to the word it stretches: "hiii" -> "hi", "heyyy" ->
 * "hey", "freeee" -> "free", "cardsss" -> "cards". A run of three or more of one letter
 * becomes two; then, for a word the parser does not know, each doubled letter may become
 * one, keeping the known spelling with the most letters. Known words ("good", "free") and
 * words no spelling matches ("jazz") keep their doubled letters.
 */
function unstretch(word) {
  const squeezed = word.replace(/([a-z])\1{2,}/g, "$1$1");
  if (isKnown(squeezed)) return squeezed;
  const parts = squeezed.match(/([a-z])\1|[a-z]/g) || [];
  const doubles = parts.flatMap((part, index) => (part.length === 2 ? [index] : []));
  if (!doubles.length || doubles.length > 4) return squeezed;
  let best = null;
  for (let mask = 1; mask < 2 ** doubles.length; mask += 1) {
    const candidate = parts.map((part, index) => {
      const bit = doubles.indexOf(index);
      return bit >= 0 && mask & (2 ** bit) ? part[0] : part;
    }).join("");
    if (isKnown(candidate) && (!best || candidate.length > best.length)) best = candidate;
  }
  return best || squeezed;
}

// Text faces such as ":)", ":D", ";P" or "<3": they ask for nothing.
const EMOTICON = /(^|\s)(?:[:;=8][-'^]?[()[\]dpo3/\\|*]+|<3+)(?=[\s!.?,]|$)/gi;

/**
 * Lower-case a message, drop text faces, fold curly quotes, drop apostrophes inside words
 * ("what's" -> "whats"), fold stretched spellings ("heyyy" -> "hey") and spell out number
 * words, so no stray one-letter fragment is left behind.
 */
function normalize(text) {
  let out = String(text || "").replace(EMOTICON, "$1").toLowerCase().replace(/[‘’ʼ]/g, "'").replace(/(\w)'(\w)/g, "$1$2").replace(/[a-z]+/g, unstretch);
  for (const [word, value] of Object.entries(NUMBER_WORDS).sort((a, b) => b[0].length - a[0].length)) {
    out = out.replace(new RegExp(`\\b${word.replace(" ", "[ -]")}\\b`, "g"), String(value));
  }
  return out.replace(/\s+/g, " ").trim();
}

/** The largest option that does not exceed the value, or the smallest option. */
function fitDown(value, options) {
  const fits = options.filter((option) => option <= value);
  return fits.length ? fits[fits.length - 1] : options[0];
}

export const fitTime = (minutes) => fitDown(minutes, TIME_OPTIONS);
export const fitBudget = (dollars) => fitDown(dollars, BUDGET_OPTIONS);

/**
 * Find a time limit. Returns {minutes, rest} where rest is the text without it, so a
 * number like the 30 in "under 30 minutes" is not read again as a budget.
 */
function readTime(text) {
  const patterns = [
    [/\b(an?|1) hour and (a )?half\b|\bhour and a half\b|\b1\.5 ?(hours?|hrs?|h)\b/, () => 90],
    [/\bhalf (an )?hour\b/, () => 30],
    [/\b(a |an |1 )?free hour\b/, () => 60],
    [/\b(\d{1,3}(?:\.\d)?) ?(hours?|hrs?|h)\b/, (m) => Math.round(Number(m[1]) * 60)],
    [/\b(\d{1,3}) ?(minutes?|mins?|m)\b/, (m) => Number(m[1])],
    [/\b(an|one) hour\b/, () => 60],
  ];
  for (const [pattern, toMinutes] of patterns) {
    const match = text.match(pattern);
    if (match) return { minutes: toMinutes(match), rest: text.replace(match[0], " ") };
  }
  return { minutes: null, rest: text };
}

function readBudget(text) {
  // "a free hour" or "free time" is about time, not money.
  text = text.replace(/\bfree (time|hour|period|block|slot|moment|afternoon|morning|evening)\b/g, " ");
  if (/\b(free|no money|no cash|broke|no budget|nothing to spend|zero dollars|0 dollars|\$0|for nothing|without spending)\b/.test(text) || /\$0\b/.test(text)) return 0;
  const match = text.match(/\$ ?(\d{1,4})\b/)
    || text.match(/\b(\d{1,4}) ?\$/)
    || text.match(/\b(\d{1,4}) ?(dollars?|bucks|usd)\b/)
    || text.match(/\b(?:up to|under|below|less than|max(?:imum)?|at most|budget(?: of| is)?|spend|spending)\s+(\d{1,4})\b/);
  return match ? Number(match[1]) : null;
}

function readMood(text) {
  for (const [mood, words] of Object.entries(MOOD_WORDS)) {
    if (words.some((word) => new RegExp(`\\b${word}\\b`).test(text))) return mood;
  }
  return "";
}

/** Fold a word to its dictionary key: "cards" -> "card", "puzzles" -> "puzzle". */
function wordKey(word) {
  // Own keys only: "constructor" is not an activity.
  if (Object.hasOwn(ACTIVITY_WORDS, word)) return word;
  for (const ending of ["es", "s"]) {
    const stem = word.slice(0, -ending.length);
    if (word.endsWith(ending) && Object.hasOwn(ACTIVITY_WORDS, stem)) return stem;
  }
  return null;
}

/** The activity words a message names, in order, as dictionary keys. */
export function activityWords(text) {
  const words = normalize(text).match(/[a-z]+/g) || [];
  const found = [];
  for (const word of words) {
    const key = wordKey(word);
    if (key && !found.includes(key)) found.push(key);
  }
  return found;
}

/**
 * Read one key-free chat message.
 *
 * :param message: The visitor's text.
 * :param state: {hasActivity, askedVibe}: whether an earlier message already said what to
 *     do, and whether the chat already asked for a vibe.
 * :return: {kind, patch, reply?, assumedVibe?}. kind is "reset", "greeting", "thanks",
 *     "ack", "help", "booking", "unknown", "need-activity", "need-vibe" or "plan". patch holds
 *     the planner choices the message sets: mood, timeMinutes, budget, activityRequest.
 *     Only "plan" builds. assumedVibe is true when a plan uses the planner's current vibe
 *     because the visitor named none.
 */
export function parseMessage(message, state = {}) {
  const text = expandSlang(normalize(message));
  if (!text) return { kind: "unknown", patch: {}, reply: HELP_REPLY };
  if (RESET.test(text)) return { kind: "reset", patch: {}, reply: "Fresh start. What would you like to do?" };
  if (GREETING.test(text)) return { kind: "greeting", patch: {}, reply: `${ASKS_HOW.test(text) ? "Doing great, thanks for asking!" : "Hey!"} What do you feel like doing, and how much time do you have? For example: “a card game for 30 minutes, free”.` };
  if (THANKS.test(text)) return { kind: "thanks", patch: {}, reply: "Have a good break! Message me any time you want another plan." };
  if (ACK.test(text)) return { kind: "ack", patch: {}, reply: "Whenever you’re ready, tell me what you feel like doing, like “cards for 30 minutes, free”, or say “surprise me”." };

  if (DEADLINE.test(text)) return {
    kind: "unknown",
    patch: {},
    reply: "I don't want to guess how much time you have from an end time. Ask the AI agent; it can compare the deadline with your local time.",
  };

  const { minutes, rest } = readTime(text);
  const dollars = readBudget(rest);
  const mood = readMood(rest.replace(MAKE_A_PLAN, " "));
  const words = activityWords(rest);
  const patch = {};
  if (minutes !== null && minutes > 0) patch.timeMinutes = fitTime(minutes);
  // "Quick" asks for something short even with more time free: the shortest setting.
  // (A stated time of 30 minutes or less already gets it, with its own note.)
  const quick = QUICK.test(rest) && !(minutes > 0 && minutes <= TIME_OPTIONS[0]);
  if (quick) patch.timeMinutes = TIME_OPTIONS[0];
  if (dollars !== null) patch.budget = fitBudget(dollars);
  if (mood) patch.mood = mood;
  if (words.length) patch.activityRequest = words.join(" ");
  const said = notes(minutes, dollars, patch, quick);

  if (BOOKING.test(text) && !words.length && !mood) {
    return { kind: "booking", patch: {}, reply: "I can’t book, register or pay for anything. These are demo listings, so check the group’s own page for current details. I can still plan a break for you." };
  }
  if (words.length > 0 || mood) return { kind: "plan", patch, notes: said };
  if (OPEN_REQUEST.test(rest) || SURPRISE.test(rest)) {
    // A request with no vibe or activity: ask once, unless the visitor wants a surprise or
    // already said what to do earlier in the chat.
    if (state.hasActivity) return { kind: "plan", patch, notes: said };
    if (SURPRISE.test(rest) || state.askedVibe) return { kind: "plan", patch, notes: said, assumedVibe: true };
    return { kind: "need-vibe", patch, notes: said, reply: VIBE_QUESTION };
  }
  if ("timeMinutes" in patch || "budget" in patch) {
    if (state.hasActivity) return { kind: "plan", patch, notes: said };
    return { kind: "need-activity", patch, notes: said, reply: "Got it. What would you like to do: make something, play a game, or take a short walk?" };
  }
  if (HELP.test(text)) return { kind: "help", patch: {}, reply: HELP_REPLY };
  return { kind: "unknown", patch: {}, reply: "I’m the quick planner, not an AI, so I can only follow campus-break requests like “cards for 30 minutes, free”. For anything else, ask the AI agent." };
}

/** Say when a stated limit had to be rounded down to the planner's options, or "quick" shortened it. */
function notes(minutes, dollars, patch, quick = false) {
  const out = [];
  if (quick) {
    out.push(minutes > 0 ? `You asked for something quick, so I kept it to ${patch.timeMinutes} of your ${minutes} minutes.` : `You asked for something quick, so I kept it to ${patch.timeMinutes} minutes.`);
  } else if (minutes !== null && minutes > 0 && patch.timeMinutes !== minutes) {
    out.push(minutes < patch.timeMinutes ? `The shortest setting is ${patch.timeMinutes} minutes, so pick a one-stop option for your ${minutes}.` : `I’ll keep it within ${patch.timeMinutes} minutes so it fits your ${minutes}.`);
  }
  if (dollars !== null && patch.budget !== dollars && dollars > 0) {
    const choices = BUDGET_OPTIONS.map((option) => (option === 0 ? "free" : `$${option}`)).join(", ").replace(/, ([^,]*)$/, " or $1");
    out.push(patch.budget === 0 ? `I’ll keep it free so it stays under $${dollars}.` : `Budgets go ${choices}, so I’ll keep it within $${patch.budget} to stay under your $${dollars}.`);
  }
  return out;
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** True when the term appears in the text as whole words, allowing a plural ending. */
export function hasTerm(text, term) {
  return new RegExp(`\\b${escapeRegExp(term)}(?:s|es)?\\b`, "i").test(text);
}

/**
 * The listing words a free-text request stands for. Known activity words map through
 * the dictionary; any other word of three or more letters is searched as typed.
 */
export function searchTerms(request) {
  const words = normalize(request).match(/[a-z0-9]+/g) || [];
  const ignore = new Set(["the", "and", "for", "with", "some", "something", "anything", "want", "would", "like", "try", "please", "can", "activity", "quick", "fun", "campus"]);
  const terms = [];
  for (const word of words) {
    const key = wordKey(word);
    const mapped = key ? ACTIVITY_WORDS[key] : word.length >= 3 && !ignore.has(word) ? [word] : [];
    for (const term of mapped) if (!terms.includes(term)) terms.push(term);
  }
  return terms;
}

/**
 * How well one listing fits the terms: a term in the title counts 3, in the description
 * 2, in the setting or mood tags 1. Zero means no term appears.
 */
export function relevanceScore(item, terms) {
  const fields = [[item.title, 3], [item.description, 2], [`${item.setting || ""} ${(item.moods || []).join(" ")}`, 1]];
  return terms.reduce((total, term) => total + Math.max(0, ...fields.map(([text, weight]) => (hasTerm(String(text || ""), term) ? weight : 0))), 0);
}

function usable(item, budget) {
  return item && typeof item.title === "string" && Number.isFinite(item.duration) && Number.isFinite(item.cost) && item.duration > 0 && item.cost >= 0 && item.cost <= budget;
}

/**
 * Rank up to three plans from the groups' lists.
 *
 * A plan pairs one activity from each group when both fit; otherwise it is one activity.
 * With an activity request, listings are ranked by relevanceScore(); without one, they
 * must suit the chosen mood. The three picks differ: a free one first,
 * then a paid one near half the budget and a fuller one, each preferring activities the
 * earlier picks did not use.
 *
 * :param lists: [{peer, activities}], one per group, in a fixed order.
 * :param choices: {mood, timeMinutes, budget, activityRequest}.
 * :return: [{label, stops: [{peer, item}], minutes, cost}].
 */
export function findPlans(lists, choices) {
  const terms = searchTerms(choices.activityRequest || "");
  const score = (item) => relevanceScore(item, terms);
  const eligible = lists.map(({ peer, activities }) => ({
    peer,
    items: (Array.isArray(activities) ? activities : []).filter((item) => usable(item, choices.budget)
      && item.duration <= choices.timeMinutes
      && (terms.length ? score(item) > 0 : Array.isArray(item.moods) && item.moods.includes(choices.mood))),
  }));

  const pairs = [];
  for (const first of eligible[0]?.items || []) {
    for (const second of eligible[1]?.items || []) {
      const minutes = first.duration + second.duration;
      const cost = first.cost + second.cost;
      if (minutes <= choices.timeMinutes && cost <= choices.budget) {
        pairs.push({ stops: [{ peer: eligible[0].peer, item: first }, { peer: eligible[1].peer, item: second }], minutes, cost });
      }
    }
  }
  const singles = eligible.flatMap(({ peer, items }) => items.map((item) => ({ stops: [{ peer, item }], minutes: item.duration, cost: item.cost })));
  // Pairs make the fuller plan; with an activity request, a single exact match can beat a pair.
  const candidates = pairs.length >= 3 && !terms.length ? pairs : [...pairs, ...singles];

  const key = (stop) => `${stop.peer.id}:${stop.item.id || stop.item.title}`;
  const signature = (plan) => plan.stops.map(key).join("+");
  const relevance = (plan) => (terms.length ? plan.stops.reduce((total, stop) => total + score(stop.item), 0) / plan.stops.length : 0);
  const stable = (a, b) => signature(a).localeCompare(signature(b));

  const selected = [];
  const used = new Set();
  const overlap = (plan) => plan.stops.filter((stop) => used.has(key(stop))).length;
  const pick = (list, label, order) => {
    const pool = list.filter((plan) => !selected.some((entry) => signature(entry) === signature(plan)));
    pool.sort((a, b) => overlap(a) - overlap(b) || relevance(b) - relevance(a) || order(a, b) || stable(a, b));
    const plan = pool[0];
    if (!plan) return false;
    selected.push({ ...plan, label: typeof label === "function" ? label(plan) : label });
    plan.stops.forEach((stop) => used.add(key(stop)));
    return true;
  };

  const free = candidates.filter((plan) => plan.cost === 0);
  const paid = candidates.filter((plan) => plan.cost > 0);
  pick(free, "FREE", (a, b) => b.stops.length - a.stops.length || b.minutes - a.minutes);
  pick(paid, "A LITTLE EXTRA", (a, b) => Math.abs(a.cost - choices.budget * 0.45) - Math.abs(b.cost - choices.budget * 0.45) || a.cost - b.cost);
  pick(paid, "MORE TO TRY", (a, b) => b.cost - a.cost || b.minutes - a.minutes);
  const another = (plan) => (plan.cost === 0 ? "ANOTHER FREE IDEA" : "ANOTHER OPTION");
  while (selected.length < 3 && pick(candidates, another, (a, b) => a.cost - b.cost || b.stops.length - a.stops.length || b.minutes - a.minutes));
  return selected;
}

/**
 * When nothing fits, the smallest changes that would give plans: the next budget option,
 * the next time option, or both together only when neither alone is enough. The visitor's
 * activity words and vibe stay as they are.
 *
 * :param lists: [{peer, activities}], as for findPlans().
 * :param choices: {mood, timeMinutes, budget, activityRequest}.
 * :return: [{change: {budget?, timeMinutes?}, plans}], budget first; empty when no
 *     change helps.
 */
export function nearMisses(lists, choices) {
  const next = (options, value) => options.find((option) => option > value);
  const budget = next(BUDGET_OPTIONS, choices.budget);
  const timeMinutes = next(TIME_OPTIONS, choices.timeMinutes);
  const attempt = (change) => ({ change, plans: findPlans(lists, { ...choices, ...change }) });
  const singles = [
    ...(budget === undefined ? [] : [attempt({ budget })]),
    ...(timeMinutes === undefined ? [] : [attempt({ timeMinutes })]),
  ].filter((miss) => miss.plans.length);
  if (singles.length || budget === undefined || timeMinutes === undefined) return singles;
  const both = attempt({ budget, timeMinutes });
  return both.plans.length ? [both] : [];
}

// ---- Why a plan fits, and how fresh its listings are --------------------------------------

// A list older than this many days is shown as "may be out of date".
export const STALE_AFTER_DAYS = 30;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * How fresh a group's activity list is, from the fields its get_activities result carries.
 *
 * :param listing: {demo?, updated?}: demo is true for sample data; updated is the date
 *     (YYYY-MM-DD) the group last checked or edited its list.
 * :param today: The visitor's current date.
 * :return: {demo, updated (YYYY-MM-DD or null), ageDays (or null), stale, label}. label
 *     reads like "Demo list, updated 22 Nov 2026" or "List has no update date".
 */
export function listingFreshness(listing = {}, today = new Date()) {
  const demo = listing.demo === true;
  const match = typeof listing.updated === "string" ? listing.updated.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  const date = match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null;
  const valid = Boolean(date) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
  const kind = demo ? "Demo list" : "List";
  if (!valid) return { demo, updated: null, ageDays: null, stale: false, label: `${kind} has no update date` };
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const ageDays = Math.max(0, Math.round((now - date.getTime()) / 86400000));
  const stale = ageDays > STALE_AFTER_DAYS;
  const day = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  return { demo, updated: match[0], ageDays, stale, label: `${kind}, updated ${day}${stale ? "; may be out of date" : ""}` };
}

/** The search terms one listing matches, in the order given. */
function matchedTerms(item, terms) {
  const text = `${item.title || ""} ${item.description || ""} ${item.setting || ""} ${(item.moods || []).join(" ")}`;
  return terms.filter((term) => hasTerm(text, term));
}

/**
 * Why a plan fits the visitor's choices, from the plan's own facts only.
 *
 * :param plan: A plan from findPlans(): {stops: [{peer, item}], minutes, cost}.
 * :param choices: The choices it was ranked for: {mood, timeMinutes, budget, activityRequest}.
 * :param freshness: {peerId: listingFreshness()} for the groups whose lists were read.
 * :return: {fit, time, budget, sources}: short phrases for the plan card, where sources
 *     is [{name, label, stale}], one per group in the plan.
 */
export function explainPlan(plan, choices, freshness = {}) {
  const stops = plan.stops || [];
  const terms = searchTerms(choices.activityRequest || "");
  let fit;
  if (terms.length) {
    const found = [...new Set(stops.flatMap(({ item }) => matchedTerms(item, terms)))];
    fit = found.length ? `Matches ${found.map((term) => `“${term}”`).join(", ")}` : `Close to “${choices.activityRequest}”`;
  } else {
    const adjective = MOODS[choices.mood]?.adjective || "short";
    fit = stops.length > 1 ? `Both stops suit a ${adjective} break` : `Suits a ${adjective} break`;
  }
  const spare = choices.timeMinutes - plan.minutes;
  const time = `${plan.minutes} of your ${choices.timeMinutes} min${spare > 0 ? `, ${spare} to spare` : ""}`;
  const left = choices.budget - plan.cost;
  const budget = plan.cost === 0
    ? (choices.budget === 0 ? "Free, as you asked" : `Free; keeps your $${choices.budget}`)
    : `$${plan.cost} of your $${choices.budget}${left > 0 ? `, $${left} left` : ""}`;
  const sources = [];
  for (const { peer } of stops) {
    if (sources.some((source) => source.name === peer.name)) continue;
    const fresh = freshness[peer.id] || listingFreshness({});
    sources.push({ name: peer.name, label: fresh.label, stale: fresh.stale });
  }
  return { fit, time, budget, sources };
}
