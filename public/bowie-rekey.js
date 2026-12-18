(() => {
  'use strict';
  const form = document.getElementById('rekey-quote');
  const open = document.getElementById('open-text');
  const direct = document.getElementById('text-direct');
  if (!form || !open || !direct) return;
  const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const sms = (body) => 'sms:+14435781686' + (appleMobile ? '&' : '?') +
    'body=' + encodeURIComponent(body);
  direct.href = sms('Bowie rekey quote: My ZIP is ___ and I have ___ locks.');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const zip = form.elements.zip.value.trim();
    const count = Number(form.elements.locks.value);
    if (!/^\d{5}$/.test(zip) || !Number.isInteger(count) || count < 1 || count > 50) return;
    window.location.href = sms('Bowie rekey quote: My ZIP is ' + zip + ' and I have ' +
      count + (count === 1 ? ' lock.' : ' locks.'));
  });
  open.hidden = false;
})();
