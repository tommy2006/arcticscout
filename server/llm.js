import Anthropic from "@anthropic-ai/sdk";

let client = null;
export const enabled = () => Boolean(process.env.ANTHROPIC_API_KEY);
function c() {
  if (!client) client = new Anthropic();
  return client;
}

// Ticket class -> model. Eco rides Haiku, Extra Comfort rides Sonnet, Extra Plus rides Opus.
export const MODEL = {
  eco: "claude-haiku-5-5",
  comfort: "claude-sonnet-5-5",
  plus: "claude-opus-5-5",
};
const EFFORT = { eco: "low", comfort: "medium", plus: "high" };

function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(raw);
}

// Plain text answer (used for the landing page HTML).
export async function askText(tier, system, user, maxTokens = 16000) {
  const msg = await c()
    .beta.messages.stream({
      model: MODEL[tier],
      max_tokens: maxTokens,
      system,
      output_config: { effort: EFFORT[tier] },
      messages: [{ role: "user", content: user }],
      ...(tier === "eco" ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
    })
    .finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("Model declined the request");
  return msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

// Ask Claude for a JSON object. Opus/Sonnet get server-side refusal fallbacks.
export async function askJson(tier, system, user, maxTokens = 8000) {
  const model = MODEL[tier];
  const params = {
    model,
    max_tokens: maxTokens,
    system,
    output_config: { effort: EFFORT[tier] },
    messages: [{ role: "user", content: user }],
  };
  let msg;
  if (tier === "eco") {
    msg = await c().messages.stream(params).finalMessage();
  } else {
    msg = await c()
      .beta.messages.stream({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
      .finalMessage();
  }
  if (msg.stop_reason === "refusal") throw new Error("Model declined the request");
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return { data: extractJson(text), model: msg.model, usage: msg.usage };
}
