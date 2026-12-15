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
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) v.time_zone = String(tz).slice(0, 100);
    } catch (e) {}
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

  var sessionKey = 'nightletSession';
  var campaignCheckout = C.API + '/landing/campaigns/' + campaign + '/checkout';
  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  var stripeScript;
  var busy = false;

  function thanksUrl() {
    var url = new URL('/thanks/', location.origin);
    url.searchParams.set('p', key);
    return url;
  }

  function goToThanks(sessionId) {
    var url = thanksUrl();
    url.searchParams.set('session_id', sessionId);
    location.href = url.href;
  }

  function checkoutBody() {
    var body = { pageUrl: pageUrl(), language: C.LANG, visitor: visitor() };
    if (consent) body.marketingConsent = true;
    return body;
  }

  function post(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }

  async function redirectCheckout() {
    var response;
    if (campaign) {
      var success = thanksUrl();
      success.searchParams.set('checkout', 'hosted');
      var body = checkoutBody();
      body.language = body.language || 'en';
      body.successUrl = success.href;
      body.cancelUrl = body.pageUrl;
      response = await post(campaignCheckout, body);
    } else {
      response = await post('/api/checkout', { product: key, attribution: attribution() });
    }
    var data = await response.json();
    var url = campaign ? (data.data || {}).checkoutUrl : data.url;
    if (!response.ok || !url) throw new Error('Checkout failed');
    location.href = url;
  }

  function loadStripe() {
    if (!stripeScript) {
      stripeScript = new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        script.src = 'https://js.stripe.com/endive/stripe.js';
        script.async = true;
        script.onload = function () { if (window.Stripe) resolve(window.Stripe); else reject(); };
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }
    return stripeScript;
  }

  async function createSession() {
    var saved;
    try { saved = JSON.parse(sessionStorage.getItem(sessionKey)); } catch (e) {}
    var body = checkoutBody();
    body.returnUrl = thanksUrl().href;
    if (saved && saved.campaign === campaign && saved.sessionId && saved.resumeToken) {
      body.sessionId = saved.sessionId;
      body.resumeToken = saved.resumeToken;
    }

    var response;
    try { response = await post(campaignCheckout + '/session', body); }
    catch (e) { return { fallback: true }; }
    if ([429, 502].includes(response.status)) return { fallback: true };
    var payload;
    try { payload = (await response.json()) || {}; }
    catch (e) { if (e instanceof TypeError) return { fallback: true }; else payload = {}; }
    var code = payload.code || (payload.error || {}).code || payload.error;
    if ((response.status === 409 && code === 'campaign_payment_unavailable') ||
        (response.status === 404 && code === 'campaign_not_found')) return { fallback: true };
    if (response.status === 409 && body.sessionId && ['checkout_paid', 'checkout_processing'].includes(code)) {
      return { completed: body.sessionId };
    }
    var data = payload.data || payload;
    if (!response.ok || !data.clientSecret || !data.sessionId || !data.resumeToken) throw new Error('Checkout could not open.');
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify({ sessionId: data.sessionId, resumeToken: data.resumeToken, campaign: campaign }));
    } catch (e) { return { fallback: true }; }
    return data;
  }

  function embeddedCheckout(btn, reset, onFallback) {
    var modal = document.createElement('div');
    modal.className = 'checkout-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'checkout-title');
    modal.innerHTML = '<div class="checkout-panel">' +
      '<button type="button" class="checkout-close" aria-label="Close checkout">&times;</button>' +
      '<div class="brand">Nightlet</div><div class="checkout-summary"><h2 id="checkout-title"></h2>' +
      '<p class="checkout-total" aria-live="polite"></p></div>' +
      '<div id="payment-element"></div><p class="checkout-status" role="status"></p>' +
      '<p class="checkout-error" role="alert"></p>' +
      '<button type="button" class="btn checkout-pay" hidden>Pay</button>' +
      '<button type="button" class="btn checkout-retry" hidden>Try again</button></div>';
    var closeButton = modal.querySelector('.checkout-close');
    var total = modal.querySelector('.checkout-total');
    var status = modal.querySelector('.checkout-status');
    var error = modal.querySelector('.checkout-error');
    var pay = modal.querySelector('.checkout-pay');
    var retry = modal.querySelector('.checkout-retry');
    var viewport = window.visualViewport;
    var background = Array.from(document.querySelectorAll('body > .promo:not([inert]), body > .col:not([inert]), body > .sticky:not([inert])'));
    var paymentElement;
    var openingSession = false;
    var confirming = false;
    var closed = false;
    modal.querySelector('#checkout-title').textContent = P.name;
    total.textContent = usd.format(P.price);
    background.forEach(function (item) { item.inert = true; });
    document.documentElement.classList.add('checkout-open');
    document.body.appendChild(modal);
    if (viewport) {
      fitViewport();
      viewport.addEventListener('resize', fitViewport);
      viewport.addEventListener('scroll', fitViewport);
    }
    closeButton.focus();

    function fitViewport() {
      modal.style.setProperty('--checkout-height', viewport.height + 'px');
      modal.style.setProperty('--checkout-top', viewport.offsetTop + 'px');
    }

    function removePaymentElement() {
      var element = paymentElement;
      paymentElement = null;
      if (element) element.destroy();
    }

    function dismiss() {
      closed = true;
      if (viewport) {
        viewport.removeEventListener('resize', fitViewport);
        viewport.removeEventListener('scroll', fitViewport);
      }
      removePaymentElement();
      modal.remove();
      document.documentElement.classList.remove('checkout-open');
      background.forEach(function (item) { item.inert = false; });
    }

    function restoreButton() {
      reset();
      btn.focus({ preventScroll: true });
    }

    function close() {
      if (closed || confirming) return;
      dismiss();
      if (!openingSession) restoreButton();
    }

    function setupError(message) {
      removePaymentElement();
      status.textContent = '';
      error.textContent = message || 'Checkout could not open. Please try again.';
      pay.hidden = true;
      retry.hidden = false;
    }

    async function start() {
      retry.hidden = true;
      error.textContent = '';
      status.textContent = 'Opening checkout…';
      var Stripe;
      try { Stripe = await loadStripe(); }
      catch (e) {
        if (!closed) { dismiss(); onFallback(); }
        return;
      }
      if (closed) return;
      try {
        openingSession = true;
        var session;
        try { session = await createSession(); }
        finally {
          openingSession = false;
          if (closed) restoreButton();
        }
        if (closed) return;
        if (session.fallback) { dismiss(); onFallback(); return; }
        if (session.completed) { goToThanks(session.completed); return; }
        var stripe = Stripe(C.STRIPE_PK);
        var checkout = stripe.initCheckoutElementsSdk({
          clientSecret: session.clientSecret,
          elementsOptions: { appearance: { theme: 'night', variables: {
            colorPrimary: '#e0c08c', colorBackground: '#232120', colorText: '#f1efec',
            colorDanger: '#ffb4a8', fontSizeBase: '16px', borderRadius: '10px'
          } } }
        });
        var element = checkout.createPaymentElement({ fields: { billingDetails: { email: 'never' } }, wallets: { link: 'never' } });
        paymentElement = element;
        element.on('escape', close);
        element.on('loaderror', function (event) {
          if (paymentElement === element) setupError(event.error.message);
        });
        element.mount('#payment-element');
        var loaded = await checkout.loadActions();
        if (closed || paymentElement !== element) return;
        if (loaded.type === 'error') { setupError(loaded.error.message); return; }
        var actions = loaded.actions;
        function updateTotal() {
          if (paymentElement !== element) return;
          var amount = actions.getSession().total.total.amount;
          total.textContent = Number.isFinite(Number(amount)) ? usd.format(Number(amount)) : amount;
        }
        updateTotal();
        checkout.on('change', updateTotal);
        status.textContent = '';
        pay.hidden = false;
        pay.onclick = async function () {
          if (confirming) return;
          confirming = true;
          pay.disabled = closeButton.disabled = true;
          pay.textContent = 'Processing…';
          error.textContent = '';
          try {
            var result = await actions.confirm({ redirect: 'if_required' });
            if (result.type !== 'error') { goToThanks(session.sessionId); return; }
            error.textContent = result.error.message;
          } catch (e) { error.textContent = 'Payment could not be confirmed. Please try again.'; }
          confirming = false;
          pay.disabled = closeButton.disabled = false;
          pay.textContent = 'Pay';
        };
      } catch (e) {
        if (!closed && (!element || paymentElement === element)) setupError();
      }
    }

    closeButton.onclick = close;
    retry.onclick = start;
    modal.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
    start();
  }

  document.querySelectorAll('[data-buy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (busy || btn.disabled) return;
      busy = true;
      btn.disabled = true;
      var label = btn.querySelector('.t');
      var old = label ? label.innerHTML : '';
      if (label) label.textContent = 'Opening checkout…';
      if (window.fbq) fbq('track', 'InitiateCheckout', { content_name: P.name, value: P.price, currency: C.CURRENCY });

      function reset() {
        busy = false;
        btn.disabled = false;
        if (label) label.innerHTML = old;
      }
      function fallback() {
        redirectCheckout().catch(function () {
          reset();
          btn.focus({ preventScroll: true });
          if (err) { err.textContent = 'Checkout could not open. Please try again in a moment.'; err.classList.add('on'); }
        });
      }

      if (campaign) embeddedCheckout(btn, reset, fallback);
      else fallback();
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
