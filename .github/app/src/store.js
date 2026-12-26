/* CerebrobanQ iPhone app: buying access through the App Store.
   The phone only passes Apple's signed record to our server; the server checks it and opens the account.
   A purchase is marked finished only after the server says so, so a dropped connection loses nothing. */
(function () {
  'use strict';
  var doc = document, cap = window.capacitorExports;
  if (!cap || !cap.Capacitor || !cap.Capacitor.isNativePlatform() || !cap.Capacitor.isPluginAvailable('CbqStore')) return;
  var store = cap.registerPlugin('CbqStore');
  var PLANS = [['com.aburaba.cerebrobanq.m3', 'Three months'], ['com.aburaba.cerebrobanq.m6', 'Six months'], ['com.aburaba.cerebrobanq.m12', 'One year']];
  var HELP = 'support@cerebrobanq.com', box = null, me = '', prices = null, busy = false;
  function $(s) { return box ? box.querySelector(s) : null; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function day(d) { return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function good(m) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m); }

  /* ---- our server checks Apple's record ---- */
  function deliver(t) {
    /* Xcode's practice shop: not signed by Apple, so there is nothing for the server to check */
    if (t.practice) return store.finish({ id: t.id }).catch(function () {}).then(function () { return { ok: true, applied: true, practice: true }; });
    return window.sb.functions.invoke('apple-purchase', { body: { jws: t.jws } }).then(function (r) {
      if (r.error || !r.data || !r.data.ok) throw new Error('unconfirmed');
      return store.finish({ id: t.id }).catch(function () {}).then(function () { return r.data; });
    });
  }
  var LATER = 'Apple took the payment, but we could not confirm it yet. Your purchase is safe. Check your connection and tap Restore purchases, or write to ' + HELP + '.';

  /* ---- the sheet ---- */
  function close() { if (box && !busy) { box.remove(); box = null; doc.documentElement.style.overflow = ''; } }
  function shell(inner) {
    if (!box) {
      box = doc.createElement('div'); box.id = 'apStore'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'apStoreT');
      doc.body.appendChild(box); doc.documentElement.style.overflow = 'hidden';
    }
    box.innerHTML = '<div class="as-card"><button class="as-x" aria-label="Close">\u00d7</button>' + inner + '</div>';
    $('.as-x').onclick = close; box.scrollTop = 0;
  }
  function say(text, kind) { var m = $('.as-msg'); if (m) { m.textContent = text || ''; m.className = 'as-msg msg ' + (kind || 'info') + (text ? '' : ' hide'); if (text) m.scrollIntoView({ block: 'nearest' }); } }
  function lock(on) { busy = on; if (box) Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = on; }); }

  function plans(email) {
    shell('<h2 id="apStoreT">Full access</h2>'
      + '<p class="as-lede">Every question with its explanation, timed papers, Library chapters and OSCE cases.</p>'
      + (me ? '<p class="as-for">For <b>' + esc(me) + '</b></p>'
            : '<label for="asEmail">Email address for your account</label><input id="asEmail" type="email" autocomplete="email" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="name@example.com" maxlength="200" value="' + esc(email) + '">')
      + '<div class="as-plans" aria-live="polite"></div><div class="as-msg hide" role="status" aria-live="polite"></div>'
      + '<p class="as-fine">One payment, charged to your Apple Account. It does not renew by itself. New time is added to any you have left.</p>'
      + '<p class="as-fine">By buying you accept the <a href="#" data-policy="terms">Terms of Use</a> and <a href="#" data-policy="privacy">Privacy policy</a>.</p>'
      + '<button class="as-restore">Restore purchases</button>');
    $('.as-restore').onclick = restore;
    if (prices) list(); else load();
  }
  function load() {
    var host = $('.as-plans'); host.innerHTML = '<p class="as-fine">Loading plans\u2026</p>';
    store.products({ ids: PLANS.map(function (p) { return p[0]; }) }).then(function (r) {
      prices = {}; r.products.forEach(function (p) { prices[p.id] = p.price; });
      if (!r.products.length) throw new Error('none');
      if (box) list();
    }).catch(function () {
      prices = null; if (!$('.as-plans')) return;
      $('.as-plans').innerHTML = '<p class="as-fine">The plans could not be loaded from the App Store.</p><button class="as-again">Try again</button>';
      $('.as-again').onclick = load;
    });
  }
  function list() {
    $('.as-plans').innerHTML = PLANS.filter(function (p) { return prices[p[0]]; }).map(function (p) {
      return '<button class="as-plan" data-id="' + p[0] + '"><span>' + p[1] + '</span><b>' + esc(prices[p[0]]) + '</b></button>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.as-plan'), function (b) { b.onclick = function () { choose(b.dataset.id); }; });
  }
  function choose(id) {
    if (me) { buy(id, me); return; }
    var em = $('#asEmail').value.trim();
    if (!good(em)) { say('Enter your email address first. Your access is opened for that address.', 'err'); $('#asEmail').focus(); return; }
    /* the address is typed by hand and money follows it, so it is read back once */
    shell('<h2 id="apStoreT">Is this address right?</h2><p class="as-mail">' + esc(em) + '</p>'
      + '<p class="as-lede">Your access is opened for this address, and your sign-in code is sent to it.</p>'
      + '<div class="as-msg hide" role="status" aria-live="polite"></div>'
      + '<button class="primary as-go">Continue with ' + esc(prices[id]) + '</button><button class="as-back">Change address</button>');
    $('.as-go').onclick = function () { buy(id, em); };
    $('.as-back').onclick = function () { plans(em); $('#asEmail').focus(); };
  }
  function buy(id, email) {
    lock(true); say('Opening the App Store\u2026');
    window.sb.rpc('apple_purchase_start', { p_email: email }).then(function (r) {
      if (r.error || !r.data) throw new Error((r.error && r.error.message) || 'Please try again.');
      return store.buy({ id: id, token: r.data.token });
    }).then(function (t) {
      if (t.state === 'cancelled') { lock(false); say(''); return; }
      if (t.state === 'pending') { lock(false); say('Your purchase is waiting for approval. Your access opens as soon as it is approved.'); return; }
      say('Confirming your purchase\u2026');
      return deliver(t).then(function (d) { lock(false); done(d); }, function () { lock(false); plans(email); say(LATER, 'err'); });
    }).catch(function (e) { lock(false); say((e && e.message) || 'The purchase did not go through. You have not been charged.', 'err'); });
  }
  function done(d) {
    if (d.practice) {
      shell('<h2 id="apStoreT">Practice purchase complete</h2><p class="as-lede">This is the simulator\u2019s practice shop. No money was taken and no access was opened.</p><button class="primary as-ok">Close</button>');
      $('.as-ok').onclick = close; return;
    }
    var mine = me && d.email === me;
    shell('<h2 id="apStoreT">Thank you</h2><p class="as-lede">' + (mine || !d.email ? 'Your access' : 'Access for <b>' + esc(d.email) + '</b>')
      + (d.expires_at ? ' runs until <b>' + day(d.expires_at) + '</b>.' : ' is open.') + '</p>'
      + (me ? '' : '<p class="as-lede">Sign in with a code sent to that address.</p>')
      + '<button class="primary as-ok">' + (me ? 'Done' : 'Email me a code') + '</button>');
    $('.as-ok').onclick = $('.as-x').onclick = function () {
      if (me) { location.reload(); return; }
      close(); var em = doc.getElementById('email'); if (!em || !d.email) return;
      em.value = d.email; em.dispatchEvent(new Event('input', { bubbles: true }));
      if (this.classList.contains('as-ok')) doc.getElementById('send').click();
    };
  }
  function restore() {
    var failed = false;
    lock(true); say('Checking your App Store purchases\u2026');
    store.restore().then(function (r) {
      if (r.cancelled) { lock(false); say(''); return; }
      if (!r.transactions.length) { lock(false); say('This Apple Account has no CerebrobanQ purchases.'); return; }
      return r.transactions.reduce(function (p, t) {
        return p.then(function (best) { return deliver(t).then(function (d) {
          return d.reason !== 'refunded' && (!best || (d.expires_at || '') > (best.expires_at || '')) ? d : best;
        }, function () { failed = true; return best; }); });
      }, Promise.resolve(null)).then(function (best) {
        lock(false);
        if (best) done(best); else say(failed ? LATER : 'This Apple Account has no active CerebrobanQ purchases.', failed ? 'err' : 'info');
      });
    }).catch(function (e) { lock(false); say((e && e.message) || 'The App Store could not be reached. Try again.', 'err'); });
  }

  function open() {
    return window.sb.auth.getSession().then(function (r) {
      var s = r && r.data && r.data.session; me = (s && s.user && s.user.email || '').toLowerCase();
      plans(((doc.getElementById('email') || {}).value || '').trim());
    });
  }
  doc.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-ap-plans]')) { e.preventDefault(); open(); } });

  /* ---- paid earlier, confirmed now: an approval that came later, or a connection that dropped ---- */
  function late(t) {
    deliver(t).then(function (d) {
      if (!d.applied || busy || box) return;
      window.sb.auth.getSession().then(function (r) { var s = r && r.data && r.data.session; me = (s && s.user && s.user.email || '').toLowerCase(); done(d); });
    }, function () {});
  }
  store.addListener('transaction', late);
  setTimeout(function () { store.unfinished().then(function (r) { r.transactions.forEach(late); }, function () {}); }, 2500);
})();
