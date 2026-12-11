/* Thank-you page: confirms the payment and shows the message that hands the purchase over.
   Products with a Nightlet campaign id ask the Nightlet backend, the others ask our own
   Netlify function. Purchase is never fired here; Nightlet reports it server-side (CAPI). */
(function () {
  var C = window.NL || {};
  var HERO = {
    "read-him": ["/assets/readhim-hero.jpg", "50% 30%"],
    "compatibility-check": ["/assets/compat-band.jpg", "50% 55%"],
    "love-timing": ["/assets/timing-band.jpg", "55% 50%"]
  };
  var $ = function (id) { return document.getElementById(id); };
  var isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
  function sms(body) { return 'sms:' + (C.SMS_TARGET || '') + (isApple ? '&' : '?') + 'body=' + encodeURIComponent(body); }
  function show(id) { ['paid', 'unpaid'].forEach(function (s) { $(s).classList.toggle('on', s === id); }); }

  // Pixel: PageView only. It sets _fbp/_fbc for the backend; Purchase is never fired here.
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');
  if (C.PIXEL_ID) { fbq('init', C.PIXEL_ID); fbq('track', 'PageView'); }

  var qs = new URLSearchParams(location.search);
  var id = qs.get('session_id') || '';
  var product = qs.get('p') || '';
  var campaign = (C.CAMPAIGNS || {})[product] || '';
  var hosted = qs.get('checkout') === 'hosted';
  var sessionKey = 'nightletSession';
  var saved;
  try { saved = JSON.parse(sessionStorage.getItem(sessionKey)); } catch (e) {}

  function hero(key) {
    if (key && HERO[key]) { $('heroImg').src = HERO[key][0]; $('heroImg').style.objectPosition = HERO[key][1]; }
  }
  function name(key) { return ((C.PRODUCTS || {})[key] || {}).name || ''; }

  function paid(text, link) {
    $('h1a').textContent = "You're in.";
    $('h1b').textContent = 'Now text us.';
    $('preview').textContent = text;
    $('open').href = link;
    show('paid');
  }
  function unpaid(a, b, back) {
    $('h1a').textContent = a;
    $('h1b').textContent = b;
    if (back) $('back').href = back;
    show('unpaid');
  }
  if (campaign && saved && saved.sessionId && !hosted) {
    if (saved.campaign !== campaign || (id && id !== saved.sessionId)) id = '';
    else id = saved.sessionId;
  }
  if (!id) { unpaid('Nothing to show here.', 'Start from a reading page.'); return; }

  hero(product);
  if (product && name(product)) $('prod').textContent = name(product);

  // --- Nightlet backend (campaigns)
  if (campaign) {
    var body = { sessionId: id };
    if (saved && saved.sessionId === id && saved.campaign === campaign && saved.resumeToken) body.resumeToken = saved.resumeToken;
    var interval = 7000;
    var nextCheck = 0;
    var back = $('back');
    var note = $('unpaid').querySelector('.sub');
    var retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn';
    retry.textContent = 'Check payment again';

    function stillWorking() {
      back.style.display = note.style.display = 'none';
      back.after(retry);
      retry.disabled = false;
      retry.textContent = 'Check payment again';
      unpaid('Almost there.', 'Check again in a moment.');
    }

    async function check(remaining) {
      var delay = nextCheck - Date.now();
      if (delay > 0) { setTimeout(function () { check(remaining); }, Math.min(delay, 2147483647)); return; }
      nextCheck = Date.now() + interval;
      try {
        var response = await fetch(C.API + '/landing/campaigns/' + campaign + '/purchase', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        });
        if (response.status === 429) {
          var header = response.headers.get('Retry-After');
          var retryAt = /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header);
          if (Number.isFinite(retryAt)) nextCheck = Math.max(nextCheck, retryAt);
        } else if (response.ok) {
          var data = (await response.json()).data || {};
          if (data.status === 'paid') {
            var messages = data.messages || [];
            var message = messages.find(function (item) { return item.language === (C.LANG || 'en'); }) || messages[0];
            if (message) { paid(message.text, message.link || sms(message.text)); return; }
          }
          var terminal = {
            claimed: ['Already claimed.', 'That message has been used. Check your iMessage.'],
            expired: ['Not quite.', 'Nothing was charged.'],
            failed: ['Something went wrong.', 'Your payment is being refunded.']
          };
          if (Object.hasOwn(terminal, data.status)) {
            if (body.resumeToken) {
              try {
                var current = JSON.parse(sessionStorage.getItem(sessionKey));
                if (current && current.sessionId === id && current.campaign === campaign) sessionStorage.removeItem(sessionKey);
              } catch (e) {}
            }
            retry.remove();
            back.style.display = note.style.display = '';
            unpaid(terminal[data.status][0], terminal[data.status][1], '/' + product + '/');
            return;
          }
        }
      } catch (e) {}
      if (remaining > 1) check(remaining - 1);
      else stillWorking();
    }

    retry.onclick = function () {
      if (retry.disabled) return;
      retry.disabled = true;
      retry.textContent = 'Checking payment…';
      check(5);
    };
    check(5);
    return;
  }

  // --- Own Stripe function (read-him, compatibility-check)
  fetch('/api/session?session_id=' + encodeURIComponent(id))
    .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
    .then(function (res) {
      var d = res.d || {};
      if (!res.ok) throw new Error(d.error || 'error');
      hero(d.product);
      if (d.name) $('prod').textContent = d.name;
      if (!d.paid) { unpaid('Not quite.', 'Nothing was charged.', d.product ? '/' + d.product + '/' : '/'); return; }
      paid(d.message, sms(d.message));
    })
    .catch(function () {
      paid('Hey Nightlet, I just paid 🌙', sms('Hey Nightlet, I just paid 🌙'));
    });
})();
