// Fellow passengers = simulated potential buyers. They walk up during the ride, ask the
// questions a real customer would ask, and you can answer them. Claude plays them.
import * as llm from "./llm.js";

const FALLBACK = [
  { name: "Riikka", who: "Product manager at a mid-size company in Tampere", opener: "That sounds interesting. How much would you charge me for it?" },
  { name: "Mikko", who: "Student at Aalto, always on a budget", opener: "Would there be a free version? What exactly would I use it for every week?" },
  { name: "Helena", who: "Small business owner from Oulu", opener: "Why would I pick yours over what I already use?" },
];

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
  job.personas = list.map((p, i) => ({ id: `p${i}`, ...p, interest: null, wouldPay: null, history: [] }));
}

// Buyer questions the passengers work through when Claude isn't available. Each reply reacts
// to what you said, then asks the next clarifying question about the idea.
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

export async function chat(job, persona, message) {
  persona.history.push({ from: "founder", text: message });
  persona.asked ||= [persona.opener];
  if (!llm.enabled()) {
    const kind = /\d/.test(message) ? "price" : message.length < 25 ? "short" : "long";
    const reaction = REACTIONS[kind][persona.history.length % 3];
    const next = QUESTION_BANK[(persona.asked.length - 1 + Number(persona.id.slice(1)) * 2) % QUESTION_BANK.length](job.idea);
    persona.asked.push(next);
    persona.interest = Math.min(90, (persona.interest ?? 30) + (kind === "long" ? 12 : kind === "price" ? 8 : 2));
    const reply = `${reaction} ${next}`;
    persona.history.push({ from: persona.name, text: reply });
    return { reply, question: next, interest: persona.interest, wouldPay: null };
  }
  const { data } = await llm.askJson(
    "eco",
    `You are ${persona.name}, ${persona.who}, chatting with a founder on a train to Lapland. Stay in character and be honest like a real buyer (not a cheerleader). Every reply: one short reaction to what the founder just said, then exactly ONE new clarifying question about their idea that helps them think it through (who it's for, the problem, alternatives, pricing, setup, data, integrations, the team). Never repeat a question already asked. Max 2 short sentences in total. Reply only with JSON.`,
    `The founder's product: "${job.idea}".\nQuestions you already asked: ${JSON.stringify(persona.asked)}\nConversation so far:\n${persona.history.map((h) => `${h.from}: ${h.text}`).join("\n")}\n\nReply to the founder. Then rate how likely you are to buy (0-100) and the most you'd pay per month in EUR (null if you wouldn't). JSON: {"reply":"reaction + new question","question":"just the new question","interest":0,"wouldPay":null}`,
    1200
  );
  if (data.question) persona.asked.push(data.question);
  persona.interest = Math.max(0, Math.min(100, Number(data.interest) || 0));
  persona.wouldPay = data.wouldPay ?? null;
  persona.history.push({ from: persona.name, text: data.reply });
  return { reply: data.reply, question: data.question, interest: persona.interest, wouldPay: persona.wouldPay };
}
