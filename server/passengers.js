// Fellow passengers = simulated potential buyers. They walk up during the ride, ask the
// questions a real customer would ask, and you can answer them. Claude plays them.
// At least half of them "think with Keenable": before they ask, they look your business up on
// the live web with Keenable and ask about what they found, with the source.
import * as llm from "./llm.js";
import * as keenable from "./keenable.js";

const FALLBACK = [
  { name: "Riikka", who: "Product manager at a mid-size company in Tampere", opener: "That sounds interesting. How much would you charge me for it?" },
  { name: "Mikko", who: "Student at Aalto, always on a budget", opener: "Would there be a free version? What exactly would I use it for every week?" },
  { name: "Helena", who: "Small business owner from Oulu", opener: "Why would I pick yours over what I already use?" },
];
// what a Keenable thinker is doing while the search runs (shown as a thought bubble)
const MOODS = ["Staring out the window", "Dreaming", "Sleeping on it", "Sipping glögi", "Doodling on a napkin", "Watching the snow"];
// the angle each thinker looks into
const ANGLES = [(idea) => `${idea} pricing plans`, (idea) => `${idea} reviews complaints`, (idea) => `${idea} startup news`];
const THINKERS = 2; // of 3 passengers

const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};
const say = (job, who, text, kind = "search") => job.events.push({ at: Date.now(), agent: who, text, kind });

// Does the idea already name a place? Then search there; otherwise also search close to home (Finland).
const PLACE = /\b(in|at|near|for)\s+([A-ZÅÄÖ][\wåäöÅÄÖ-]+(?:\s+[A-ZÅÄÖ][\wåäöÅÄÖ-]+)?)/;
const placeOf = (idea) => idea.match(PLACE)?.[2] || null;

// Keenable lookup: a handful of candidates (local ones first), minus sources other passengers already used.
// The caller picks the one that actually fits the founder's idea.
async function lookUp(job, query) {
  const place = placeOf(job.idea);
  const queries = place ? [query] : [`${query} Finland`, query];
  const lists = await Promise.all(queries.map((q) => keenable.search(q, { maxResults: 6 }).catch(() => [])));
  const used = new Set((job.personas || []).map((p) => p.source?.url).filter(Boolean));
  const seen = new Set();
  const out = [];
  for (const r of lists.flat()) {
    if (!r.snippet || r.snippet.length < 60 || used.has(r.url) || seen.has(r.url)) continue;
    seen.add(r.url);
    out.push({ title: r.title, url: r.url, host: host(r.url), snippet: r.snippet.slice(0, 400), query });
    if (out.length >= 6) break;
  }
  return out;
}

// Pick the web result that really fits the founder's idea and market, and ask a buyer question about it.
// Returns { question, found } where found is the result used (or null if none fit).
async function groundedQuestion(job, persona, results, context = "") {
  if (!results.length) return { question: null, found: null };
  const place = placeOf(job.idea) || "Finland and the Nordics";
  if (llm.enabled()) {
    const { data } = await llm.askJson(
      "eco",
      `You are ${persona.name}, ${persona.who}, a potential buyer on a train to Lapland. You just looked the founder's market up on the web. From the results, choose the ONE most relevant to the founder's actual product and to its market (${place}); skip results about unrelated businesses or far-away places that tell the founder nothing. Then ask ONE sharp, honest buyer question (max 28 words) using a concrete detail from it (a price, a feature, a complaint, a competitor) and say where you read it in a few words. If none is relevant, set pick to -1 and ask a good general buyer question instead. Reply only with JSON.`,
      `Founder's product: "${job.idea}".\n${context}\nWeb results:\n${results.map((r, i) => `[${i}] ${r.host}: "${r.title}". ${r.snippet}`).join("\n")}\n\nJSON: {"pick":0,"question":""}`,
      900
    );
    const k = Number(data.pick);
    return { question: data.question || null, found: Number.isInteger(k) && k >= 0 && k < results.length ? results[k] : null };
  }
  const found = results[0];
  return { question: `I just looked it up: "${found.title.slice(0, 70)}" on ${found.host}. So what makes yours different, and why would I pay for it?`, found };
}

export async function generate(job) {
  let list = FALLBACK;
  if (llm.enabled()) {
    try {
      const { data } = await llm.askJson(
        "eco",
        "You invent realistic potential customers for a product. Reply only with JSON.",
        `Product idea: "${job.idea}". Invent 3 different potential buyers who could be riding a train from Helsinki to Rovaniemi (Finnish first names, varied roles and budgets, at least one sceptic). For each, write the first thing they'd ask the founder: a buyer's question about price, use cases or why switch (max 20 words). JSON: {"passengers":[{"name":"","who":"one line: role and context","opener":""}]}`,
        1500
      );
      if (data.passengers?.length) list = data.passengers.slice(0, 3);
    } catch (e) {
      console.warn("[passengers] fallback:", e.message);
    }
  }
  job.personas = list.map((p, i) => ({
    id: `p${i}`,
    ...p,
    interest: null,
    wouldPay: null,
    history: [],
    // the first passengers think with Keenable: they look things up before asking
    keenable: i < THINKERS,
    mood: MOODS[(i + job.idea.length) % MOODS.length],
    thinking: i < THINKERS,
    source: null,
  }));
  // look the business up for each thinker, then ask about what they found
  await Promise.all(
    job.personas
      .filter((p) => p.keenable)
      .map(async (p, k) => {
        const query = ANGLES[k % ANGLES.length](job.idea);
        say(job, p.name, `${p.mood} with Keenable… searching “${query}”`);
        try {
          const results = await lookUp(job, query);
          const { question, found } = await groundedQuestion(job, p, results);
          if (question) p.opener = question;
          if (found) {
            p.source = { title: found.title, url: found.url, host: found.host };
            say(job, p.name, `Found something on ${found.host}. Has a question for you.`, "found");
          }
        } catch (e) {
          console.warn("[passengers] keenable:", e.message);
        }
        p.thinking = false;
      })
  );
}

// Buyer questions for the non-Keenable passengers when Claude isn't available.
const QUESTION_BANK = [
  (idea) => `Who exactly is ${idea} for? Describe the first ten customers.`,
  () => "What problem does it solve that people are paying for today?",
  () => "What are they using instead right now, and why would they switch?",
  () => "How long until I see a result after signing up?",
  () => "Is it a monthly subscription or a one-off? What's in the cheapest plan?",
  () => "What happens to my data? Where is it stored?",
  () => "Does it work with the tools I already use?",
  () => "Who's building it, and why are you the right team?",
];
const REACTIONS = {
  price: ["Hmm, that price could work for me.", "That's a bit steep for me, honestly.", "Cheaper than I expected."],
  short: ["Okay… tell me more.", "I'm not sure I follow yet.", "Go on."],
  long: ["That's clearer, thanks.", "Interesting, I hadn't thought of that.", "Right, that makes sense."],
};
const STOP = new Set("the a an and or but to of for in on with is are it this that i we you my our your be will would can just".split(" "));
const keywords = (t) => t.toLowerCase().replace(/[^a-z0-9äöå€ ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).slice(0, 5).join(" ");

export async function chat(job, persona, message) {
  persona.history.push({ from: "founder", text: message });
  persona.asked ||= [persona.opener];
  const kind = /\d/.test(message) ? "price" : message.length < 25 ? "short" : "long";

  // Keenable thinkers look up what you just said before they answer
  let found = null;
  let candidates = [];
  if (persona.keenable) {
    const query = `${job.idea} ${keywords(message)}`.trim();
    persona.thinking = true;
    say(job, persona.name, `${persona.mood} with Keenable… searching “${query}”`);
    try {
      candidates = await lookUp(job, query);
    } catch (e) {
      console.warn("[passengers] keenable:", e.message);
    }
    persona.thinking = false;
  }

  if (!llm.enabled()) {
    found = candidates[0] || null;
    if (found) persona.source = { title: found.title, url: found.url, host: found.host };
    const reaction = REACTIONS[kind][persona.history.length % 3];
    const next = found
      ? `But I just read on ${found.host}: "${found.title.slice(0, 70)}". How is yours better?`
      : QUESTION_BANK[(persona.asked.length - 1 + Number(persona.id.slice(1)) * 2) % QUESTION_BANK.length](job.idea);
    persona.asked.push(next);
    persona.interest = Math.min(90, (persona.interest ?? 30) + (kind === "long" ? 12 : kind === "price" ? 8 : 2));
    const reply = `${reaction} ${next}`;
    persona.history.push({ from: persona.name, text: reply });
    return { reply, question: next, interest: persona.interest, wouldPay: null, source: found && persona.source };
  }
  const place = placeOf(job.idea) || "Finland and the Nordics";
  const web = candidates.length
    ? `\nYou just looked things up with Keenable:\n${candidates.map((r, i) => `[${i}] ${r.host}: "${r.title}". ${r.snippet}`).join("\n")}\nPick the ONE result most relevant to the founder's product and market (${place}) and use a concrete detail from it in your new question, saying where you read it; ignore unrelated businesses or far-away places. If none fits, set pick to -1 and don't cite anything.`
    : "";
  const { data } = await llm.askJson(
    "eco",
    `You are ${persona.name}, ${persona.who}, chatting with a founder on a train to Lapland. Stay in character and be honest like a real buyer (not a cheerleader). Every reply: one short reaction to what the founder just said, then exactly ONE new clarifying question about their idea that helps them think it through (who it's for, the problem, alternatives, pricing, setup, data, integrations, the team). Never repeat a question already asked. Max 2 short sentences in total. Reply only with JSON.`,
    `The founder's product: "${job.idea}".\nQuestions you already asked: ${JSON.stringify(persona.asked)}\nConversation so far:\n${persona.history.map((h) => `${h.from}: ${h.text}`).join("\n")}${web}\n\nReply to the founder. Then rate how likely you are to buy (0-100) and the most you'd pay per month in EUR (null if you wouldn't). JSON: {"reply":"reaction + new question","question":"just the new question","pick":-1,"interest":0,"wouldPay":null}`,
    1200
  );
  if (data.question) persona.asked.push(data.question);
  const k = Number(data.pick);
  found = Number.isInteger(k) && k >= 0 && k < candidates.length ? candidates[k] : null;
  if (found) persona.source = { title: found.title, url: found.url, host: found.host };
  persona.interest = Math.max(0, Math.min(100, Number(data.interest) || 0));
  persona.wouldPay = data.wouldPay ?? null;
  persona.history.push({ from: persona.name, text: data.reply });
  return { reply: data.reply, question: data.question, interest: persona.interest, wouldPay: persona.wouldPay, source: found && persona.source };
}
