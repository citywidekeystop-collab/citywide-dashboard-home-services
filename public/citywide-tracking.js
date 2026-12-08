/* Citywide Google Ads measurement. Never send customer form fields to Google. */
(function () {
  'use strict';
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', 'AW-16693027016');
  gtag('config', 'AW-16693027016/rNdYCLb5_bEdEMjB7Zc-', {
    phone_conversion_number: '443-578-1686'
  });

  // Attribute only recognizable AI referrals; never transmit raw URLs or form data.
  var aiSource = '';
  try {
    var source = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase();
    var host = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : '';
    var chatgpt = ['chatgpt','chatgpt.com','chat.openai.com'].indexOf(source) !== -1 ||
      host === 'chatgpt.com' || host.endsWith('.chatgpt.com') || host === 'chat.openai.com';
    if (chatgpt) {
      aiSource = 'chatgpt';
      sessionStorage.setItem('citywide_ai_source', aiSource);
      trackAi('landing');
    } else {
      aiSource = sessionStorage.getItem('citywide_ai_source') === 'chatgpt' ? 'chatgpt' : '';
    }
  } catch (_) {}
  function trackAi(action) {
    if (!aiSource) return;
    gtag('event', 'citywide_ai_' + action, { ai_source: aiSource, transport_type: 'beacon' });
    try {
      var payload = JSON.stringify({source:'chatgpt',action:action});
      var queued = navigator.sendBeacon && navigator.sendBeacon('/api/ai-engagement', new Blob([payload], {type:'application/json'}));
      if (!queued) fetch('/api/ai-engagement', {method:'POST',headers:{'Content-Type':'application/json'},body:payload,keepalive:true}).catch(function(){});
    } catch (_) {}
  }

  // Engagement events are not counted as completed calls or appointments.
  document.addEventListener('click', function (event) {
    var target = event.target.closest && event.target.closest('a,button');
    if (!target) return;
    if (target.matches('a[href^="tel:"]')) {
      gtag('event', 'citywide_phone_click', { transport_type: 'beacon' });
      trackAi('phone_click');
    }
    if (target.matches('[data-booking-open],a[href*="book.stripe.com"]')) {
      gtag('event', 'citywide_booking_start', { transport_type: 'beacon' });
      trackAi('booking_start');
    }
  });

  // AJAX quote forms dispatch this event only AFTER /api/citywide/quote succeeds.
  document.addEventListener('citywide:quote-submitted', function () {
    gtag('event', 'citywide_quote_submitted', { transport_type: 'beacon' });
    trackAi('quote_submitted');
  });

  // Checkout was created successfully, but payment has not been completed.
  document.addEventListener('citywide:booking-checkout-start', function () {
    gtag('event', 'citywide_booking_checkout_start', { transport_type: 'beacon' });
  });

  // Called only after the server verifies a paid Stripe Checkout session.
  // Keep the existing conversion label; its Google Ads action still needs
  // verification in account 688-013-2960 before reporting can be relied on.
  window.citywideTrackConfirmedBooking = function (sessionId) {
    if (typeof sessionId !== 'string' || !/^cs_(test_|live_)[A-Za-z0-9_]+$/.test(sessionId)) return;
    if (sessionId.indexOf('cs_test_') === 0) {
      gtag('event', 'citywide_booking_paid_test', { transport_type: 'beacon' });
      return;
    }
    gtag('event', 'citywide_booking_paid', {
      value: 25.0,
      currency: 'USD',
      transaction_id: sessionId,
      transport_type: 'beacon'
    });
    gtag('event', 'conversion', {
      send_to: 'AW-16693027016/I4RjCK22orIdEMjB7Zc-',
      value: 25.0,
      currency: 'USD',
      transaction_id: sessionId,
      transport_type: 'beacon'
    });
  };
})();
