import crypto from "node:crypto";

const base = () => (process.env.CREEM_API_BASE || "https://test-api.creem.io") + "/v1";

async function call(method, path, body) {
  const key = process.env.CREEM_API_KEY;
  if (!key) throw new Error("CREEM_API_KEY is not set");
  const r = await fetch(base() + path, {
    method,
    headers: { "x-api-key": key, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`CREEM ${method} ${path} ${r.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

export const enabled = () => Boolean(process.env.CREEM_API_KEY);

export const TIER_PRODUCT = () => ({
  comfort: process.env.CREEM_PRODUCT_COMFORT,
  plus: process.env.CREEM_PRODUCT_PLUS,
});

export function createCheckout({ productId, requestId, successUrl, metadata }) {
  return call("POST", "/checkouts", {
    product_id: productId,
    request_id: requestId,
    success_url: successUrl,
    metadata,
  });
}

// Not in the docs we could read; used as a fallback when the webhook has not arrived.
export async function getCheckout(checkoutId) {
  return call("GET", `/checkouts?checkout_id=${encodeURIComponent(checkoutId)}`);
}

export function createProduct(p) {
  return call("POST", "/products", p);
}

export function verifyWebhook(rawBody, signature) {
  const secret = process.env.CREEM_WEBHOOK_SECRET;
  // No secret configured: don't trust webhooks at all (payments are still confirmed by looking up the checkout)
  if (!secret) return false;
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}
