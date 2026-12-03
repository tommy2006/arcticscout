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

// one Keenable lookup; returns the most useful result (prefers a real snippet)
async function lookUp(query) {
  const rs = await keenable.search(query, { maxResults: 6 });
  const r = rs.find((x) => x.snippet && x.snippet.length > 80) || rs[0];
  return r ? { title: r.title, url: r.url, host: host(r.url), snippet: r.snippet.slice(0, 500), query } : null;
}

// a buyer question grounded in what Keenable found
async function groundedQuestion(job, persona, found, context = "") {
  if (llm.enabled()) {
    const { data } = await llm.askJson(
      "eco",
      `You are ${persona.name}, ${persona.who}, a potential buyer on a train to Lapland. You just looked the founder's market up on the web. Ask ONE sharp, honest buyer question (max 28 words) that uses a concrete detail from the web result (a price, a feature, a complaint, a competitor). Mention where you read it in a few words. Reply only with JSON.`,
      `Founder's product: "${job.idea}".\n${context}\nWeb result you found (${found.host}): "${found.title}". ${found.snippet}\n\nJSON: {"question":""}`,
      800
    );
    if (data.question) return data.question;
  }
  return `I just looked it up: "${found.title.slice(0, 70)}" on ${found.host}. So what makes yours different, and why would I pay for it?`;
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
          const found = await lookUp(query);
          if (found) {
            p.opener = await groundedQuestion(job, p, found);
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
  if (persona.keenable) {
    const query = `${job.idea} ${keywords(message)}`.trim();
    persona.thinking = true;
    say(job, persona.name, `${persona.mood} with Keenable… searching “${query}”`);
    try {
      found = await lookUp(query);
    } catch (e) {
      console.warn("[passengers] keenable:", e.message);
    }
    persona.thinking = false;
    if (found) persona.source = { title: found.title, url: found.url, host: found.host };
  }

  if (!llm.enabled()) {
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
  const web = found ? `\nYou just looked this up with Keenable on ${found.host}: "${found.title}". ${found.snippet}\nYour new question MUST use a concrete detail from it and mention where you read it.` : "";
  const { data } = await llm.askJson(
    "eco",
    `You are ${persona.name}, ${persona.who}, chatting with a founder on a train to Lapland. Stay in character and be honest like a real buyer (not a cheerleader). Every reply: one short reaction to what the founder just said, then exactly ONE new clarifying question about their idea that helps them think it through (who it's for, the problem, alternatives, pricing, setup, data, integrations, the team). Never repeat a question already asked. Max 2 short sentences in total. Reply only with JSON.`,
    `The founder's product: "${job.idea}".\nQuestions you already asked: ${JSON.stringify(persona.asked)}\nConversation so far:\n${persona.history.map((h) => `${h.from}: ${h.text}`).join("\n")}${web}\n\nReply to the founder. Then rate how likely you are to buy (0-100) and the most you'd pay per month in EUR (null if you wouldn't). JSON: {"reply":"reaction + new question","question":"just the new question","interest":0,"wouldPay":null}`,
    1200
  );
  if (data.question) persona.asked.push(data.question);
  persona.interest = Math.max(0, Math.min(100, Number(data.interest) || 0));
  persona.wouldPay = data.wouldPay ?? null;
  persona.history.push({ from: persona.name, text: data.reply });
  return { reply: data.reply, question: data.question, interest: persona.interest, wouldPay: persona.wouldPay, source: found && persona.source };
}
