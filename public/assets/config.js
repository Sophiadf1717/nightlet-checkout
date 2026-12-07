/* ===== Nightlet Checkout – Einstellungen =====
   Nur diesen Block anpassen. Keine geheimen Schlüssel hier eintragen:
   Stripe-Keys gehören in die Netlify-Umgebungsvariablen (siehe README). */
window.NL = {
  PIXEL_ID: "1677007814153494",
  SMS_TARGET: "",            // iMessage-Nummer oder Apple-ID von Nightlet (gleich wie auf astro.nightlet.com)
  CURRENCY: "USD",
  PRODUCTS: {
    "read-him":            { name: "Read Him",            price: 3.99 },
    "compatibility-check": { name: "Compatibility Check", price: 9.99 },
    "love-timing":         { name: "Love Timing",         price: 2.99 }
  }
};
