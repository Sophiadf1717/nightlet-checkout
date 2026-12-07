// POST /api/checkout  { product, attribution }  ->  { url }
// Creates a Stripe Checkout Session and returns its hosted payment page.
import { PRODUCTS, CURRENCY, stripe, json } from "../lib/products.mjs";

const clip = (v, n = 200) => (typeof v === "string" ? v.slice(0, n) : "");

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Invalid request" }); }

  const key = body && body.product;
  const product = PRODUCTS[key];
  if (!product) return json(400, { error: "Unknown product" });

  const origin = new URL(req.url).origin;
  const a = (body.attribution && typeof body.attribution === "object") ? body.attribution : {};
  const message = product.messages[Math.floor(Math.random() * product.messages.length)];
  const ref = crypto.randomUUID();

  const form = {
    mode: "payment",
    client_reference_id: ref,
    success_url: `${origin}/thanks/?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/${key}/?canceled=1`,
    "phone_number_collection[enabled]": "true",
    "line_items[0][quantity]": "1",
    "metadata[product]": key,
    "metadata[imessage_text]": message,
    "metadata[fbclid]": clip(a.fbclid),
    "metadata[fbp]": clip(a.fbp),
    "metadata[fbc]": clip(a.fbc),
    "metadata[utm_source]": clip(a.utm_source),
    "metadata[utm_medium]": clip(a.utm_medium),
    "metadata[utm_campaign]": clip(a.utm_campaign),
    "metadata[utm_content]": clip(a.utm_content),
    "metadata[landing_page]": clip(a.landing_page, 300),
    "payment_intent_data[metadata][product]": key,
    "payment_intent_data[metadata][client_reference_id]": ref
  };

  const priceId = process.env[product.priceEnv];
  if (priceId) {
    form["line_items[0][price]"] = priceId;
  } else {
    form["line_items[0][price_data][currency]"] = CURRENCY;
    form["line_items[0][price_data][unit_amount]"] = String(product.amount);
    form["line_items[0][price_data][product_data][name]"] = "Nightlet · " + product.name;
  }

  try {
    const session = await stripe("checkout/sessions", { method: "POST", form });
    return json(200, { url: session.url });
  } catch (err) {
    console.error("create-checkout failed:", err.message);
    return json(502, { error: "Checkout is not available right now." });
  }
};

export const config = { path: "/api/checkout" };
