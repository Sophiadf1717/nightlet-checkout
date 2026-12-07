// GET /api/session?session_id=cs_...  ->  { paid, product, value, currency, message }
// Lets the thank-you page confirm the payment before it fires the Purchase event
// and shows the buyer's iMessage opener. No email or phone number leaves the server.
import { PRODUCTS, stripe, json } from "../lib/products.mjs";

export default async (req) => {
  const id = new URL(req.url).searchParams.get("session_id") || "";
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return json(400, { error: "Invalid session" });

  try {
    const s = await stripe("checkout/sessions/" + encodeURIComponent(id));
    const key = s.metadata && s.metadata.product;
    const product = PRODUCTS[key];
    return json(200, {
      paid: s.payment_status === "paid",
      product: product ? key : null,
      name: product ? product.name : null,
      value: (s.amount_total || 0) / 100,
      currency: (s.currency || "usd").toUpperCase(),
      message: (s.metadata && s.metadata.imessage_text) || (product ? product.messages[0] : "Hey Nightlet 🌙")
    });
  } catch (err) {
    console.error("session-status failed:", err.message);
    return json(502, { error: "Could not check the payment." });
  }
};

export const config = { path: "/api/session" };
