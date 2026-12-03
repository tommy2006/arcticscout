// ElevenLabs narration. The browser posts a line of text here; we call ElevenLabs with the
// server-side key (never sent to the browser) and return MP3 audio. Lines repeat a lot
// (announcements, chatter), so audio is cached in memory to save credits.
import crypto from "node:crypto";

export const enabled = () => Boolean(process.env.ELEVENLABS_API_KEY);

const DEFAULT_VOICE = "JBFqnCBsd6RMkjVDRZzb"; // the voice used in ElevenLabs' own API examples
const voices = () => ({
  conductor: process.env.ELEVENLABS_VOICE_CONDUCTOR || DEFAULT_VOICE,
  chatter: process.env.ELEVENLABS_VOICE_CHATTER || process.env.ELEVENLABS_VOICE_CONDUCTOR || DEFAULT_VOICE,
});

const cache = new Map(); // sha1(voice|model|text) -> Buffer, oldest evicted first
const MAX_CACHE = 300;

export async function speech(text, who = "conductor") {
  const voice = voices()[who] || voices().conductor;
  const model = process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5";
  const key = crypto.createHash("sha1").update(`${voice}|${model}|${text}`).digest("hex");
  if (cache.has(key)) return cache.get(key);
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: model }),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const audio = Buffer.from(await r.arrayBuffer());
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, audio);
  return audio;
}

// Keeps a public deploy from burning credits: at most `limit` new lines per visitor per minute.
const hits = new Map(); // ip -> timestamps
export function allow(ip, limit = 20) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= limit) return false;
  recent.push(now);
  hits.set(ip, recent);
  return true;
}
