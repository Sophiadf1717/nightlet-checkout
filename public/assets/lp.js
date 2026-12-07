/* Landing page: Meta Pixel, attribution and the Stripe Checkout button. */
(function () {
  var C = window.NL || {};
  var key = document.body.getAttribute("data-product");
  var P = (C.PRODUCTS || {})[key] || { name: key, price: 0 };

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

  // --- Attribution (kept for the Stripe session so purchases can be sent back to Meta)
  function cookie(n) { var m = document.cookie.match('(?:^|; )' + n + '=([^;]*)'); return m ? decodeURIComponent(m[1]) : ''; }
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

  // --- Checkout
  var err = document.getElementById('err');
  if (qs.get('canceled') && err) { err.textContent = 'No worries, nothing was charged. Your reading is still here when you are ready.'; err.classList.add('on'); }

  document.querySelectorAll('[data-buy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.disabled) return;
      btn.disabled = true;
      var label = btn.querySelector('.t'); var old = label ? label.textContent : '';
      if (label) label.textContent = 'Opening checkout…';
      if (window.fbq) fbq('track', 'InitiateCheckout', { content_name: P.name, value: P.price, currency: C.CURRENCY });
      fetch('/api/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: key, attribution: attribution() })
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          if (res.ok && res.d.url) { location.href = res.d.url; return; }
          throw new Error(res.d.error || 'Checkout failed');
        })
        .catch(function () {
          btn.disabled = false; if (label) label.textContent = old;
          if (err) { err.textContent = 'Checkout could not open. Please try again in a moment.'; err.classList.add('on'); }
        });
    });
  });
})();
