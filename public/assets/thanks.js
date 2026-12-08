/* Thank-you page: confirms the Stripe payment and opens iMessage without a code. Purchase is sent server-side (CAPI). */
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

  var id = new URLSearchParams(location.search).get('session_id') || '';
  if (!id) { $('h1a').textContent = 'Nothing to show here.'; $('h1b').textContent = 'Start from a reading page.'; show('unpaid'); return; }

  fetch('/api/session?session_id=' + encodeURIComponent(id))
    .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
    .then(function (res) {
      var d = res.d || {};
      if (!res.ok) throw new Error(d.error || 'error');
      if (d.product && HERO[d.product]) { $('heroImg').src = HERO[d.product][0]; $('heroImg').style.objectPosition = HERO[d.product][1]; }
      if (d.name) $('prod').textContent = d.name;
      if (!d.paid) {
        $('h1a').textContent = 'Not quite.'; $('h1b').textContent = 'Nothing was charged.';
        if (d.product) $('back').href = '/' + d.product + '/';
        show('unpaid'); return;
      }
      $('h1a').textContent = "You're in.";
      $('h1b').textContent = 'Now text us.';
      $('preview').textContent = d.message;
      $('open').href = sms(d.message);
      show('paid');
      // No browser Purchase here on purpose: the backend sends Purchase through the Conversions API.
      // A pixel Purchase would only deduplicate against an identical event_id, so it would double-count.
    })
    .catch(function () {
      $('h1a').textContent = 'Almost there.';
      $('h1b').textContent = 'We could not confirm it yet.';
      $('preview').textContent = 'Hey Nightlet, I just paid 🌙';
      $('open').href = sms('Hey Nightlet, I just paid 🌙');
      show('paid');
    });
})();
