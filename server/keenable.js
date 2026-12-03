// Keenable web search + fetch. Uses the keyed API when KEENABLE_API_KEY is set,
// otherwise the keyless /public endpoints (needs the X-Keenable-Title header).
const BASE = "https://api.keenable.ai";

function headers() {
  const h = { "Content-Type": "application/json", "X-Keenable-Title": (process.env.PRODUCT_NAME || "KaamosExpress").replace(/[^A-Za-z0-9]/g, "") };
  if (process.env.KEENABLE_API_KEY) h["X-API-Key"] = process.env.KEENABLE_API_KEY;
  return h;
}
const path = (p) => (process.env.KEENABLE_API_KEY ? p : `${p}/public`);

export const stats = { searches: 0, fetches: 0 };

// One retry on network errors / 5xx / 429 before giving up (the train calls it a "disruption").
async function post(url, body) {
  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { method: "POST", headers: headers(), body: JSON.stringify(body), signal: AbortSignal.timeout(25000) });
      if (r.ok) return r.json();
      last = new Error(`Keenable ${r.status}: ${(await r.text()).slice(0, 200)}`);
      last.status = r.status;
      if (r.status < 500 && r.status !== 429) throw last;
    } catch (e) {
      last = e;
      if (e.status && e.status < 500 && e.status !== 429) throw e;
    }
    await new Promise((res) => setTimeout(res, 1500));
  }
  throw last;
}

export async function search(query, { maxResults = 10, publishedAfter } = {}) {
  const body = { query, max_results: maxResults, snippet_max_length: 600 };
  if (publishedAfter) body.published_after = publishedAfter;
  stats.searches++;
  const j = await post(BASE + path("/v1/search"), body);
  return (j.results || []).map((x) => ({
    title: x.title,
    url: x.url,
    snippet: (x.snippet || "").slice(0, 600),
    published_at: x.published_at,
    acquired_at: x.acquired_at,
  }));
}

export async function fetchPages(urls, maxChars = 4000) {
  if (!urls.length) return [];
  stats.fetches += urls.length;
  const j = await post(BASE + path("/v1/fetch"), { urls: urls.slice(0, 10) });
  return (j.results || [])
    .filter((x) => x.content)
    .map((x) => ({ url: x.url, title: x.title, content: x.content.slice(0, maxChars) }));
}

// Time Machine: what a page looked like at an earlier date. Early access, needs a key; throws 403 otherwise.
export async function fetchAsOf(urls, asOf, maxChars = 3000) {
  if (!process.env.KEENABLE_API_KEY) {
    const e = new Error("Time Machine needs a Keenable API key");
    e.status = 403;
    throw e;
  }
  stats.fetches += urls.length;
  const j = await post(BASE + "/v1/time-machine/fetch", { urls: urls.slice(0, 10), as_of: asOf, content: { max_chars: maxChars } });
  return (j.results || [])
    .filter((x) => x.content && (x.status === undefined || x.status === "ok"))
    .map((x) => ({ url: x.url, acquired_at: x.acquired_at, content: x.content.slice(0, maxChars) }));
}
