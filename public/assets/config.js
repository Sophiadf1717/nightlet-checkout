/* ===== Nightlet Checkout – Einstellungen =====
   Nur diesen Block anpassen. Keine geheimen Schlüssel hier eintragen. */
window.NL = {
  PIXEL_ID: "1677007814153494",
  SMS_TARGET: "",            // nur noch für Produkte ohne Nightlet-Kampagne (alter Weg)
  CURRENCY: "USD",

  // Nightlet-Backend: Produkte mit einer Kampagnen-ID laufen über api2.client.nightlet.ai,
  // alle anderen weiter über die eigene Netlify-Funktion mit Stripe.
  API: "https://api2.client.nightlet.ai",
  LANG: "en",
  MARKETING_CONSENT: true,   // steuert, ob fbclid/_fbp/_fbc an Nightlet gehen (siehe README)
  CAMPAIGNS: {
    "read-him":            "f28b3cac-054d-44f5-9085-d7185f273623",
    "love-timing":         "73733557-a7b5-4791-bcbb-cfe0ddbdb7b6",
    "compatibility-check": "30142ffe-0081-4796-9c4f-0edb74ac85f6"
  },

  PRODUCTS: {
    "read-him":            { name: "Read Him",            price: 3.99 },
    "compatibility-check": { name: "Compatibility Check", price: 9.99 },
    "love-timing":         { name: "Love Timing",         price: 2.99 }
  }
};
