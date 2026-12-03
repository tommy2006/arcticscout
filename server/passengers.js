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

export async function chat(job, persona, message) {
  persona.history.push({ from: "founder", text: message });
  if (!llm.enabled()) {
    const reply = message.match(/\d/) ? "Hmm, that price could work for me. Send me a link when it's live." : "Okay… I'd need to see it working before I pay anything.";
    persona.interest = message.match(/\d/) ? 65 : 40;
    persona.history.push({ from: persona.name, text: reply });
    return { reply, interest: persona.interest, wouldPay: null };
  }
  const { data } = await llm.askJson(
    "eco",
    `You are ${persona.name}, ${persona.who}, chatting with a founder on a train to Lapland. Stay in character, be honest like a real buyer (not a cheerleader), and reply in max 2 short sentences. Reply only with JSON.`,
    `The founder's product: "${job.idea}".\nConversation so far:\n${persona.history.map((h) => `${h.from}: ${h.text}`).join("\n")}\n\nReply to the founder. Then rate how likely you are to buy (0-100) and the most you'd pay per month in EUR (null if you wouldn't). JSON: {"reply":"","interest":0,"wouldPay":null}`,
    1200
  );
  persona.interest = Math.max(0, Math.min(100, Number(data.interest) || 0));
  persona.wouldPay = data.wouldPay ?? null;
  persona.history.push({ from: persona.name, text: data.reply });
  return { reply: data.reply, interest: persona.interest, wouldPay: persona.wouldPay };
}
