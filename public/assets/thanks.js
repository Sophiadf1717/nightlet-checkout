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
  function stillWorking() {
    unpaid('Almost there.', 'Reload this page in a moment.', product ? '/' + product + '/' : '/');
  }

  if (!id) { unpaid('Nothing to show here.', 'Start from a reading page.'); return; }

  hero(product);
  if (product && name(product)) $('prod').textContent = name(product);

  // --- Nightlet backend (campaigns)
  if (campaign) {
    var tries = 0;
    (function ask() {
      fetch(C.API + '/landing/campaigns/' + campaign + '/purchase', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: id })
      })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          var d = res.data || {};
          if (d.status === 'open') {
            if (++tries < 5) { setTimeout(ask, 2000); return; }
            stillWorking(); return;
          }
          if (d.status === 'paid') {
            var list = d.messages || [];
            var m = list.filter(function (x) { return x.language === (C.LANG || 'en'); })[0] || list[0];
            if (m) { paid(m.text, m.link || sms(m.text)); return; }
            stillWorking(); return;
          }
          if (d.status === 'claimed') { unpaid('Already claimed.', 'That message has been used. Check your iMessage.', product ? '/' + product + '/' : '/'); return; }
          if (d.status === 'expired') { unpaid('Not quite.', 'Nothing was charged.', product ? '/' + product + '/' : '/'); return; }
          if (d.status === 'failed') { unpaid('Something went wrong.', 'Your payment is being refunded.', product ? '/' + product + '/' : '/'); return; }
          stillWorking();
        })
        .catch(function () { stillWorking(); });
    })();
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
