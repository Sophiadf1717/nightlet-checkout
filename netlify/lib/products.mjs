// Single source of truth on the server: prices (in cents) and the iMessage openers.
// Each buyer gets one opener, picked at checkout and stored on the Stripe session,
// so the chat backend can match the first message to the purchase without a visible code.
export const PRODUCTS = {
  "read-him": {
    name: "Read Him",
    amount: 399,
    priceEnv: "STRIPE_PRICE_READ_HIM",
    messages: [
      "Hey Nightlet, read him for me 🌙",
      "Hey Nightlet… read him for me",
      "Hi Nightlet, can you read him for me?",
      "Hey Nightlet – read him for me 🌙"
    ]
  },
  "compatibility-check": {
    name: "Compatibility Check",
    amount: 999,
    priceEnv: "STRIPE_PRICE_COMPATIBILITY_CHECK",
    messages: [
      "Hey Nightlet, are we actually good together?",
      "Hey Nightlet… are we actually good together? 🌙",
      "Hi Nightlet, are we actually good together?",
      "Hey Nightlet – are we really good together?"
    ]
  },
  "love-timing": {
    name: "Love Timing",
    amount: 299,
    priceEnv: "STRIPE_PRICE_LOVE_TIMING",
    messages: [
      "Hey Nightlet, when is it my turn?",
      "Hey Nightlet… when is it my turn? 🌙",
      "Hi Nightlet, when is it my turn?",
      "Hey Nightlet – when is it finally my turn?"
    ]
  }
};

export const CURRENCY = "usd";

export async function stripe(path, { method = "GET", form } = {}) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  const res = await fetch("https://api.stripe.com/v1/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + key,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {})
    },
    body: form ? new URLSearchParams(form).toString() : undefined
  });
  const data = await res.json();
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || "Stripe error";
    throw new Error(msg);
  }
  return data;
}

export const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
