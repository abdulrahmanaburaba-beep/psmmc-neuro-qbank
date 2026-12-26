/* CerebrobanQ store app: native touches and account deletion.
   Classic JS, string concatenation only. Loaded after the app module's markup; it never
   changes a question, an answer or a score. Every entry point is wrapped. */
(function () {
  'use strict';
  var doc = document, html = doc.documentElement;
  var cap = window.capacitorExports || null;
  var native = !!(cap && cap.Capacitor && cap.Capacitor.isNativePlatform());
  function plugin(name) { return native && cap.Capacitor.isPluginAvailable(name) ? cap.registerPlugin(name) : null; }
  function $(s, r) { return (r || doc).querySelector(s); }
  function quiet(p) { if (p && p.catch) p.catch(function () {}); return p; }

  /* ---- status bar text follows the theme ---- */
  var bars = plugin('SystemBars');
  function isLight() {
    var t = html.dataset.theme;
    if (t === 'light') return true;
    if (t === 'dark') return false;
    var gate = $('#gate');
    if (gate && !gate.classList.contains('hide')) return false;
    return window.matchMedia('(prefers-color-scheme: light)').matches;
  }
  function paintBars() { if (bars) quiet(bars.setStyle({ style: isLight() ? 'LIGHT' : 'DARK' })); }

  /* ---- the logo turns while the page is open, unless the phone asks for less motion ---- */
  function spinLogos() {
    var still = window.matchMedia('(prefers-reduced-motion: reduce)');
    var img = new Image();
    img.onload = function () {
      function set() {
        Array.prototype.forEach.call(doc.querySelectorAll('[data-logo3d]'), function (el) {
          el.style.backgroundImage = still.matches ? '' : 'url("./logo-spin.webp")';
          el.classList.toggle('is-spin', !still.matches);
        });
      }
      set();
      if (still.addEventListener) still.addEventListener('change', set);
    };
    img.src = './logo-spin.webp';
  }

  /* ---- Android back button: close what is open, then step back to Practice, then leave ---- */
  function closeTop() {
    var pol = $('#polwrap'); if (pol) { pol.remove(); return true; }
    var rep = $('#apReport'); if (rep) { rep.remove(); return true; }
    var exam = Array.prototype.some.call(doc.body.children, function (e) { return e.style && e.style.position === 'fixed' && e.style.zIndex === '9998'; });
    if (exam) return true;                       /* never throw away a paper in progress */
    var app = $('#app');
    if (app && !app.classList.contains('hide')) {
      if (window.cbqLibraryUp && window.cbqLibraryUp()) return true;
      var front = $('#viewHome');                                  /* then the welcome page, then out */
      if (window.cbqHome && front && front.classList.contains('hide') && window.cbqHome()) return true;
    }
    return false;
  }
  var appPlugin = plugin('App');
  if (appPlugin && cap.Capacitor.getPlatform() === 'android') {
    appPlugin.addListener('backButton', function () { if (!closeTop()) quiet(appPlugin.minimizeApp()); });
  }

  /* ---- pulling the page down from the top opens the filters, wherever the finger is ---- */
  var pullY = null, pullX = 0;
  doc.addEventListener('touchstart', function (e) { var v = $('#viewPractice'); pullY = window.scrollY <= 0 && v && !v.classList.contains('hide') && v.contains(e.target) ? e.touches[0].clientY : null; pullX = e.touches[0].clientX; }, { passive: true });
  doc.addEventListener('touchmove', function (e) {
    if (pullY == null) return; var dy = e.touches[0].clientY - pullY, dx = Math.abs(e.touches[0].clientX - pullX);
    if (dy < -10 || dx > 40) pullY = null; else if (dy > 70) { pullY = null; if (window.cbqFilters) window.cbqFilters(true); }
  }, { passive: true });

  /* ---- the menu at the bottom, where the thumb is ----
     It presses the page's own tabs, so there is one way of changing screen, not two. Theme and
     sign out move to My progress; anything beyond these five (a consultant's Cohort) stays at the top. */
  var I = { practice: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9l1.6 1.6L12.5 7.6M8 16h8M15 10h1"/>', library: '<path d="M12 6.2C10 4.6 7.2 4.2 4 4.6v13.6c3.2-.4 6 0 8 1.6 2-1.6 4.8-2 8-1.6V4.6c-3.2-.4-6 0-8 1.6zM12 6.2v13.6"/>',
    exam: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.6 1.8M9.5 2.8h5"/>', osce: '<path d="M6 3.5v5a4 4 0 0 0 8 0v-5M10 12.5v2.2a4.8 4.8 0 0 0 9.6 0v-1.4"/><circle cx="19.6" cy="11" r="2.1"/>', progress: '<path d="M4 20h16M7 16.5v-4M12 16.5v-9M17 16.5v-6"/>' };
  var MENU = [['practice', 'Practice', '.tabs [data-tab="practice"]'], ['library', 'Library', '#tabLibrary'], ['exam', 'Exam', '.tabs [data-tab="exam"]'], ['osce', 'OSCE', '#tabOsce'], ['progress', 'Progress', '.tabs [data-tab="progress"]']];
  function bottomMenu() {
    var bar = $('.tabs'), app = $('#app'); if (!bar || !app || $('#apNav')) return;
    var nav = doc.createElement('nav'); nav.id = 'apNav'; nav.setAttribute('aria-label', 'Main menu');
    nav.innerHTML = '<div>' + MENU.map(function (m) { return '<button type="button" data-ap-go="' + m[0] + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + I[m[0]] + '</svg><span>' + m[1] + '</span></button>'; }).join('') + '</div>';
    doc.body.appendChild(nav);
    function sync() {
      var extra = 0;
      MENU.forEach(function (m) {
        var from = $(m[2]), b = $('[data-ap-go="' + m[0] + '"]', nav); if (from && !from.hasAttribute('data-ap')) from.setAttribute('data-ap', '');
        var on = !!from && from.classList.contains('on');
        b.hidden = !from || from.classList.contains('hide'); b.classList.toggle('on', on); b.classList.toggle('has-alert', !!from && from.classList.contains('has-alert'));
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
      Array.prototype.forEach.call(bar.children, function (c) { if (c.tagName === 'BUTTON' && !c.hasAttribute('data-ap') && !c.classList.contains('hide')) extra++; });
      var was = html.className; html.classList.toggle('ap-nav', !app.classList.contains('hide')); html.classList.toggle('ap-few', !extra);
      if (html.className !== was) window.dispatchEvent(new Event('resize'));       /* the page measures its header again */
    }
    nav.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ap-go]'); if (!b) return;
      var m = MENU.filter(function (x) { return x[0] === b.getAttribute('data-ap-go'); })[0], from = $(m[2]); if (!from) return;
      if (b.classList.contains('on')) {                                            /* a second tap: back to the top of that part */
        if (m[0] === 'library' && window.cbqLibraryUp) { while (window.cbqLibraryUp()) { /* up to the front page */ } }
        window.scrollTo({ top: 0, behavior: 'smooth' }); return;
      }
      from.click(); window.scrollTo(0, 0);
    });
    new MutationObserver(sync).observe(bar, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
    new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['class'] });
    /* out of the way while the keyboard is up */
    function field(t) { return t && t.matches && t.matches('input:not([type=checkbox]):not([type=radio]),textarea'); }
    doc.addEventListener('focusin', function (e) { if (field(e.target)) html.classList.add('ap-kb'); });
    doc.addEventListener('focusout', function () { setTimeout(function () { if (!field(doc.activeElement)) html.classList.remove('ap-kb'); }, 60); });
    sync();
  }
  function accountRows() {
    var c = $('#displayCard'), t = $('#app header [data-theme-toggle]'), out = $('#signout'); if (!c || $('#apOut', c)) return;
    var d = doc.createElement('div');
    d.innerHTML = '<div class="setrow"><span>Appearance</span><button type="button" class="themebtn" data-theme-toggle></button></div>'
      + '<div class="setrow"><span class="ap-me"></span><button type="button" id="apOut">Sign out</button></div>';
    if (t) $('[data-theme-toggle]', d).innerHTML = t.innerHTML;
    $('.ap-me', d).textContent = ($('#uemail') || {}).textContent || 'Signed in';
    $('#apOut', d).onclick = function () { if (out) out.click(); };
    while (d.firstChild) c.appendChild(d.firstChild);
  }

  /* ---- offline notice ---- */
  function net() {
    var id = 'apOffline', el = doc.getElementById(id);
    if (navigator.onLine) { if (el) el.remove(); return; }
    if (el) return;
    el = doc.createElement('div'); el.id = id; el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + var(--sab) + var(--apn,0px));z-index:10000;padding:11px 14px;border-radius:12px;'
      + 'background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);font-size:13.5px;text-align:center';
    el.textContent = 'You are offline. CerebrobanQ needs a connection to load questions and save answers.';
    doc.body.appendChild(el);
  }
  window.addEventListener('online', net); window.addEventListener('offline', net);

  /* ---- daily study reminder, kept on the phone ---- */
  var notes = plugin('LocalNotifications'), RKEY = 'cbq.reminder', RID = 4101;
  function saved() { try { return localStorage.getItem(RKEY) || ''; } catch (e) { return ''; } }
  function keep(v) { try { if (v) localStorage.setItem(RKEY, v); else localStorage.removeItem(RKEY); } catch (e) {} }
  function setReminder(time) {
    var hm = time.split(':');
    return notes.requestPermissions().then(function (p) {
      if (p.display !== 'granted') throw new Error('Notifications are off for CerebrobanQ. Turn them on in your phone\u2019s Settings, then try again.');
      return notes.cancel({ notifications: [{ id: RID }] });
    }).then(function () {
      return notes.schedule({ notifications: [{ id: RID, title: 'Time for your questions',
        body: 'A short block today keeps your board revision on track.',
        schedule: { on: { hour: Number(hm[0]), minute: Number(hm[1]) }, allowWhileIdle: true } }] });
    }).then(function () { keep(time); });
  }
  function clearReminder() { keep(''); return notes ? notes.cancel({ notifications: [{ id: RID }] }) : Promise.resolve(); }

  function reminderCard() {
    var c = doc.createElement('div'); c.className = 'card'; c.id = 'apReminder';
    function paint(msg, bad) {
      var t = saved();
      c.innerHTML = '<h3 class="ap-h">Daily reminder</h3><p class="ap-p">' + (t ? 'Set for ' + t + ' every day.' : 'A nudge at the time you choose. It stays on this phone.') + '</p>'
        + '<div class="ap-row"><input type="time" id="apTime" aria-label="Reminder time" value="' + (t || '20:00') + '" style="max-width:140px">'
        + '<button id="apSet" class="primary">' + (t ? 'Change time' : 'Turn on') + '</button>' + (t ? '<button id="apOff">Turn off</button>' : '') + '</div><div class="ap-msg" role="status"></div>';
      var m = $('.ap-msg', c); m.textContent = msg || ''; m.style.color = bad ? 'var(--bad)' : 'var(--ok)';
      $('#apSet', c).onclick = function () {
        var v = $('#apTime', c).value;
        if (!/^\d\d:\d\d$/.test(v)) { paint('Choose a time first.', true); return; }
        setReminder(v).then(function () { paint('Reminder saved.'); }, function (e) { paint(e.message || 'The reminder could not be set.', true); });
      };
      if ($('#apOff', c)) $('#apOff', c).onclick = function () { clearReminder().then(function () { paint('Reminder turned off.'); }, function () { paint('It could not be turned off. Try again.', true); }); };
    }
    paint();
    return c;
  }

  /* ---- delete my account ---- */
  function deleteCard() {
    var c = doc.createElement('div'); c.className = 'card'; c.id = 'apDelete';
    function rest() {
      c.innerHTML = '<h3 class="ap-h">Delete my account</h3><p class="ap-p">Erases your account, answers, notes, stars and reading progress.</p>'
        + '<button id="apDel" class="ap-danger">Delete my account\u2026</button>';
      $('#apDel', c).onclick = ask;
    }
    function ask() {
      c.innerHTML = '<h3 class="ap-h">Delete your account for good?</h3><p class="ap-p">Everything you have saved is erased and any access time you have left is lost. This cannot be undone. '
        + 'Payment records are kept where the law requires it.</p><label for="apWord" class="ap-p" style="display:block;margin-bottom:6px">Type DELETE to confirm</label>'
        + '<input id="apWord" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="10" style="max-width:180px">'
        + '<div class="ap-row" style="margin-top:12px"><button id="apYes" class="ap-danger solid" disabled>Delete for good</button><button id="apNo">Keep my account</button></div><div class="ap-msg" role="alert"></div>';
      var w = $('#apWord', c), yes = $('#apYes', c), msg = $('.ap-msg', c);
      w.oninput = function () { yes.disabled = w.value.trim().toUpperCase() !== 'DELETE'; };
      $('#apNo', c).onclick = rest;
      yes.onclick = function () {
        yes.disabled = true; msg.style.color = 'var(--dim)'; msg.textContent = 'Deleting your account\u2026';
        window.sb.rpc('delete_my_account', { p_confirm: 'DELETE' }).then(function (r) {
          if (r.error || !r.data || !r.data.ok) throw new Error((r.data && r.data.reason) || 'Your account could not be deleted. Try again, or write to support@cerebrobanq.com.');
          return clearReminder().catch(function () {});
        }).then(function () {
          return window.sb.auth.signOut({ scope: 'local' }).catch(function () {});
        }).then(function () {
          try { Object.keys(localStorage).forEach(function (k) { if (/^(qbank|cbq|sb-)/.test(k)) localStorage.removeItem(k); }); sessionStorage.setItem('cbq.deleted', '1'); } catch (e) {}
          location.reload();
        }).catch(function (e) { yes.disabled = false; msg.style.color = 'var(--bad)'; msg.textContent = e.message; });
      };
    }
    rest();
    return c;
  }

  function addCards() {
    var v = $('#viewProgress');
    if (!v || v.classList.contains('hide') || !$('#detailsCard', v) || $('#apDelete', v)) return;
    accountRows();
    if (notes) v.insertBefore(reminderCard(), $('#detailsCard', v));
    v.appendChild(deleteCard());
  }

  /* ---- Apple's and Google's reviewers use the same code screen as everyone. They cannot open our
     inbox, so for that one address a fixed code is checked by our server instead of being emailed. ---- */
  var REVIEW = 'appreview@cerebrobanq.com';
  window.cbqIsReview = function (email) { return String(email || '').trim().toLowerCase() === REVIEW; };
  window.cbqReview = function (code) {
    return window.sb.functions.invoke('review-code', { body: { code: code } }).then(function (r) {
      if (r.error || !r.data || !r.data.token_hash) return { error: { message: 'wrong code' } };
      return window.sb.auth.verifyOtp({ token_hash: r.data.token_hash, type: 'email' });
    });
  };

  /* ---- one source: the page on cerebrobanq.com is the page in the app ----
     Questions, Library, accounts and prices always come live from the one database. This part is for the
     page itself: when the website changes, its app version is fetched quietly and used from the next launch.
     The page packed with the app stays underneath as the fallback. */
  function pageDb(fn) {
    return new Promise(function (ok, no) {
      var q = indexedDB.open('cbq-page', 1);
      q.onupgradeneeded = function () { q.result.createObjectStore('p'); };
      q.onerror = function () { no(q.error); };
      q.onsuccess = function () { var t = q.result.transaction('p', 'readwrite'), r = fn(t.objectStore('p')); t.oncomplete = function () { q.result.close(); ok(r && r.result); }; t.onerror = function () { no(t.error); }; };
    });
  }
  function pageFlag(v) { if (v === undefined) { try { return JSON.parse(localStorage.getItem('cbq.page') || 'null'); } catch (e) { return null; } } if (v) localStorage.setItem('cbq.page', JSON.stringify(v)); else localStorage.removeItem('cbq.page'); }
  function sha(text) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); });
  }
  function settled(n) {                      /* the page's own program has started: this version is sound */
    var P = window.CBQ_PAGE, f = pageFlag();
    if (!P || !P.web || !f || f.v !== P.v) return;
    if (window.sb) { f.tries = 0; pageFlag(f); } else if (n < 40) setTimeout(function () { settled(n + 1); }, 250);
  }
  function freshPage() {
    var P = window.CBQ_PAGE; if (!P || !cap || !native) return;
    var base = 'https://cerebrobanq.com/app/' + P.os;
    fetch(base + '.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('none'); return r.json(); }).then(function (m) {
      if (m.off) { pageFlag(null); return; }
      var have = pageFlag(), bad = Number(localStorage.getItem('cbq.page.bad') || 0);
      if (m.shell !== P.shell || m.v <= P.v || m.v === bad || (have && have.v >= m.v)) return;
      return fetch(base + '.html?v=' + m.v, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('page'); return r.text(); }).then(function (html) {
        return sha(html).then(function (h) {
          if ((h && h !== m.sha256) || html.length !== m.length) throw new Error('damaged');
          return pageDb(function (s) { return s.put(html, 'html'); }).then(function () { pageFlag({ v: m.v, shell: m.shell, tries: 0 }); });
        });
      });
    }).catch(function () {});
  }

  try {
    var strip = doc.createElement('div'); strip.id = 'cbqSat'; strip.setAttribute('aria-hidden', 'true'); doc.body.appendChild(strip);
    /* iPhone slides the whole page up for the keyboard, fixed parts included: keep the strip behind the clock */
    var vv = window.visualViewport;
    if (vv) {
      var pin = function () { strip.style.transform = vv.offsetTop > 0 ? 'translateY(' + vv.offsetTop + 'px)' : ''; };
      vv.addEventListener('scroll', pin); vv.addEventListener('resize', pin);
    }
    spinLogos(); net(); bottomMenu(); addCards(); paintBars(); settled(0); setTimeout(freshPage, 6000);
    var view = $('#viewProgress');
    if (view) new MutationObserver(addCards).observe(view, { childList: true, attributes: true, attributeFilter: ['class'] });
    var mo = new MutationObserver(paintBars);
    mo.observe(html, { attributes: true, attributeFilter: ['data-theme'] });
    if ($('#gate')) mo.observe($('#gate'), { attributes: true, attributeFilter: ['class'] });
    if (sessionStorage.getItem('cbq.deleted')) {
      sessionStorage.removeItem('cbq.deleted');
      var g = $('#gatemsg'); g.className = 'msg good'; g.textContent = 'Your account has been deleted.';
    }
  } catch (e) { if (window.console) console.error('app shell', e); }
})();
