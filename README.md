# Nightlet Checkout (Mini-Landingpages + Stripe + iMessage)

Ablauf: **Meta Ad → Mini-Landingpage → Stripe Checkout → Danke-Seite → iMessage**

| Seite | Pfad |
| --- | --- |
| Read Him ($3.99) | `/read-him/` |
| Compatibility Check ($9.99) | `/compatibility-check/` |
| Love Timing ($2.99) | `/love-timing/` |
| Danke-Seite (nach Zahlung) | `/thanks/?session_id=…` |

## Einrichtung auf Netlify (einmalig, ca. 5 Minuten)

1. Projekt auf Netlify anlegen: **Add new site → Import an existing project** (GitHub) oder Ordner per Netlify CLI deployen. Build-Einstellungen kommen aus `netlify.toml`, es gibt keinen Build-Befehl.
2. Unter **Site configuration → Environment variables** eintragen:
   - `STRIPE_SECRET_KEY` = Stripe Secret Key. **Zum Testen den Test-Key (`sk_test_…`) nehmen.**
   - optional `STRIPE_PRICE_READ_HIM`, `STRIPE_PRICE_COMPATIBILITY_CHECK`, `STRIPE_PRICE_LOVE_TIMING` = Price-IDs (`price_…`) aus Stripe. Ohne diese Variablen werden die Preise aus `netlify/lib/products.mjs` genommen.
3. Neu deployen (Deploys → Trigger deploy).
4. In `public/assets/config.js` die iMessage-Nummer bzw. Apple-ID bei `SMS_TARGET` eintragen (dieselbe wie auf astro.nightlet.com).

Geheime Schlüssel gehören **nur** in die Netlify-Umgebungsvariablen, nie in den Code.

## Testen

Mit Test-Key auf eine Landingpage gehen, Button drücken, Stripe-Testkarte `4242 4242 4242 4242` (beliebiges Datum in der Zukunft, beliebige CVC) nutzen. Danach landet man auf der Danke-Seite, die die Zahlung prüft und den iMessage-Button freischaltet.

## Was technisch passiert

- **Button** → `POST /api/checkout` (Netlify Function `create-checkout`): legt eine Stripe Checkout Session an, mit
  - Telefonnummer-Abfrage im Checkout (`phone_number_collection`), damit das Backend die erste iMessage der Zahlung zuordnen kann, ganz ohne sichtbaren Code,
  - einer zufälligen, natürlichen Eröffnungsnachricht (z. B. „Hey Nightlet… read him for me 🌙“) in `metadata.imessage_text`,
  - Meta-Attribution (`fbclid`, `_fbp`, `_fbc`, UTM-Parameter) in den Metadaten.
- **Danke-Seite** → `GET /api/session` (Function `session-status`): prüft, ob bezahlt wurde, und gibt Produkt, Betrag und Eröffnungsnachricht zurück (keine E-Mail, keine Telefonnummer).
- **Meta Pixel**: `PageView` + `ViewContent` auf der Landingpage, `InitiateCheckout` beim Button. Auf der Danke-Seite nur `PageView` (setzt `_fbp`/`_fbc`). **Kein Browser-`Purchase`** — `Purchase` kommt serverseitig über die Conversions API, damit nichts doppelt gezählt wird.

## Für Johannes (Backend)

- Zuordnung iMessage ↔ Kauf: Telefonnummer aus der Checkout Session (`customer_details.phone`) + Wortlaut aus `metadata.imessage_text` + Zeitpunkt.
- Stripe-Webhook `checkout.session.completed` → Kauf speichern und serverseitig per Meta Conversions API als `Purchase` melden. Die Seite feuert bewusst keinen Pixel-`Purchase`, die `event_id` kann also frei gewählt werden (z. B. die Zahlungs-ID).
- Attribution für die Conversions API liegt in den Metadaten der Checkout Session: `fbclid`, `fbp`, `fbc`, `utm_*`, `landing_page`.
- `event_source_url`: die Landingpage-URL aus `metadata.landing_page`. Steht unter „Traffic permissions“ des Datensatzes eine Allow-Liste, muss `nightlet-checkout.netlify.app` (bzw. die spätere Domain) darin stehen.
- Pixel-/Dataset-ID: `1677007814153494` (in `public/assets/config.js`). Access Token wird in Events Manager → Settings → Conversions API erzeugt und liegt im 1Password, nicht im Repo.
