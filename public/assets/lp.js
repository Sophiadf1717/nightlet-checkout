/* Landing page: Meta Pixel, attribution and the checkout button.
   Products with a Nightlet campaign id go through the Nightlet backend,
   the others still go through our own Netlify function with Stripe. */
(function () {
  var C = window.NL || {};
  var key = document.body.getAttribute("data-product");
  var P = (C.PRODUCTS || {})[key] || { name: key, price: 0 };
  var campaign = (C.CAMPAIGNS || {})[key] || "";
  var consent = C.MARKETING_CONSENT === true;

  // --- Meta Pixel
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');
  if (C.PIXEL_ID) {
    fbq('init', C.PIXEL_ID);
    fbq('track', 'PageView');
    fbq('track', 'ViewContent', { content_name: P.name, value: P.price, currency: C.CURRENCY });
  }

  // --- Attribution
  function cookie(n) { var m = document.cookie.match('(?:^|; )' + n + '=([^;]*)'); return m ? decodeURIComponent(m[1]) : ''; }
  var CLICK_IDS = ['fbclid', 'gclid', 'gbraid', 'wbraid', 'ttclid', 'msclkid'];
  var qs = new URLSearchParams(location.search);
  var stored = {};
  try { stored = JSON.parse(sessionStorage.getItem('nl_attr') || '{}'); } catch (e) {}
  ['fbclid','utm_source','utm_medium','utm_campaign','utm_content'].forEach(function (k) { if (qs.get(k)) stored[k] = qs.get(k); });
  try { sessionStorage.setItem('nl_attr', JSON.stringify(stored)); } catch (e) {}

  function attribution() {
    var a = Object.assign({}, stored);
    a.fbp = cookie('_fbp');
    a.fbc = cookie('_fbc') || (a.fbclid ? 'fb.1.' + Date.now() + '.' + a.fbclid : '');
    a.landing_page = location.pathname;
    return a;
  }

  // Nightlet's visitor object: flat strings, click ids only with marketing consent.
  function visitor() {
    var v = {};
    ['utm_source','utm_medium','utm_campaign','utm_content'].forEach(function (k) {
      if (stored[k]) v[k] = String(stored[k]).slice(0, 1000);
    });
    if (consent) {
      if (stored.fbclid) v.fbclid = String(stored.fbclid).slice(0, 1000);
      var fbp = cookie('_fbp'), fbc = cookie('_fbc');
      if (fbp) v.fbp = fbp.slice(0, 1000);
      if (fbc) v.fbc = fbc.slice(0, 1000);
    }
    return v;
  }

  // The page's own address; without consent, strip the click ids out of it.
  function pageUrl() {
    var u = new URL(location.href);
    if (!consent) CLICK_IDS.forEach(function (k) { u.searchParams.delete(k); });
    u.searchParams.delete('canceled');
    return u.href;
  }

  // --- Checkout
  var err = document.getElementById('err');
  if (qs.get('canceled') && err) { err.textContent = 'No worries, nothing was charged. Your reading is still here when you are ready.'; err.classList.add('on'); }

  function fail(btn, label, old) {
    btn.disabled = false;
    if (label) label.textContent = old;
    if (err) { err.textContent = 'Checkout could not open. Please try again in a moment.'; err.classList.add('on'); }
  }

  document.querySelectorAll('[data-buy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.disabled) return;
      btn.disabled = true;
      var label = btn.querySelector('.t');
      var old = label ? label.textContent : '';
      if (label) label.textContent = 'Opening checkout…';
      if (window.fbq) fbq('track', 'InitiateCheckout', { content_name: P.name, value: P.price, currency: C.CURRENCY });

      var request;
      if (campaign) {
        var success = new URL('/thanks/', location.origin);
        success.searchParams.set('p', key);
        var body = {
          successUrl: success.href,
          cancelUrl: pageUrl(),
          pageUrl: pageUrl(),
          language: C.LANG || 'en',
          visitor: visitor()
        };
        if (consent) body.marketingConsent = true;
        request = fetch(C.API + '/landing/campaigns/' + campaign + '/checkout', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, url: (d.data || {}).checkoutUrl, error: d.error }; }); });
      } else {
        request = fetch('/api/checkout', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product: key, attribution: attribution() })
        }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, url: d.url, error: d.error }; }); });
      }

      request.then(function (res) {
          if (res.ok && res.url) { location.href = res.url; return; }
          throw new Error(res.error || 'Checkout failed');
        })
        .catch(function () { fail(btn, label, old); });
    });
  });
})();

/* Sticky buy bar.
   The page runs about four screens on a phone and all paid traffic is iPhone,
   so the price has to stay reachable once she has scrolled past the offer.
   It hides whenever a real buy button is already on screen, to avoid two CTAs. */
(function () {
  var bar = document.getElementById('sticky');
  if (!bar || !('IntersectionObserver' in window)) return;
  var hero = document.querySelector('.hero');
  var btns = [].slice.call(document.querySelectorAll('.offer [data-buy], .end [data-buy]'));
  var shown = [], pastHero = false;

  function update() {
    var anyVisible = shown.indexOf(true) !== -1;
    bar.classList.toggle('on', pastHero && !anyVisible);
  }

  document.body.classList.add('has-sticky');
  bar.hidden = false;

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { shown[btns.indexOf(e.target)] = e.isIntersecting; });
    update();
  }, { rootMargin: '-8px 0px -80px 0px' });
  btns.forEach(function (b) { io.observe(b); });

  if (hero) {
    new IntersectionObserver(function (e) {
      pastHero = !e[0].isIntersecting;
      update();
    }, { threshold: 0 }).observe(hero);
  }
})();
