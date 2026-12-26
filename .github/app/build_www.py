#!/usr/bin/env python3
"""Turn the live cerebrobanq.com index.html into the store-app page.

  python3 build_www.py <site folder> <ios|android> <output folder>            the page packed into the app
  python3 build_www.py <site folder> <ios|android> --web <output .html>       the same page, published for apps already installed

Every cut and swap is checked: if the website changes so that one no longer matches,
the build stops and names it, instead of shipping an app with the website's checkout."""
import sys, os, re, json, shutil, datetime
site, platform, out = sys.argv[1:4]
web = out == '--web'
if web: out = sys.argv[4]
SHELL = 1      # raise by one whenever the native part changes in a way an older app cannot run
BUILD = int(os.environ.get('CBQ_BUILD') or datetime.datetime.now(datetime.timezone.utc).strftime('%y%m%d%H%M'))
assert platform in ('ios', 'android')
here = os.path.dirname(os.path.abspath(__file__))
rd = lambda *p: open(os.path.join(*p), encoding='utf-8').read()
s = rd(site, 'index.html')

def sub(old, new, n=1, name=None):
    global s
    c = s.count(old)
    if c != n: sys.exit('STOP: expected %d of %r, found %d' % (n, name or old[:80], c))
    s = s.replace(old, new)
def cut(start, end, new='', name=None):
    """remove from the start marker up to (not including) the end marker"""
    global s
    if s.count(start) != 1: sys.exit('STOP: start marker found %d times: %r' % (s.count(start), start[:80]))
    a = s.index(start); b = s.find(end, a + len(start))
    if b < 0: sys.exit('STOP: end marker missing: %r' % end[:80])
    s = s[:a] + new + s[b:]

# ---------- head
sub('<html lang="en">', '<html lang="en" class="cbq-app">')
sub('content="width=device-width,initial-scale=1"', 'content="width=device-width,initial-scale=1,viewport-fit=cover"')
cut('<meta name="robots"', '<meta name="referrer"')
s = re.sub(r'(http-equiv="Content-Security-Policy" content=")([^"]+)"',
           lambda m: m.group(1) + m.group(2).replace("'self'", "'self' capacitor://localhost https://localhost").replace("img-src ", "img-src https://cerebrobanq.com ") + '"', s, count=1)
cut('<!-- Home Screen. With these', '<meta name="theme-color"')
cut('<meta name="mobile-web-app-capable"', '<!-- Applied before the first paint')
cut('<style id="appguide-css">', '.g-logo3d{display:block', '<style id="app-shell-css">\n')
sub('</style></head><body>', rd(here, 'src', 'app.css') + '</style></head><body>')

# ---------- landing page -> plain sign-in screen
note = {'ios': 'Use the email address registered on your CerebrobanQ account.',
        'android': 'Use the email address registered on your CerebrobanQ account. New accounts are opened on our website, cerebrobanq.com.'}[platform]
cut('<div id="gate" class="gate">', '<!-- ============ APP ============ -->', rd(here, 'src', 'gate.html').replace('%%SIGNIN_NOTE%%', note).replace('%%PLANS%%', '      <button type="button" class="ap-plans" data-ap-plans>See plans</button>\n' if platform == 'ios' else ''))

# ---------- signed-in page: no Home Screen prompts, no payment mentions
cut('  <div id="agBar"', '  <div id="profileWall"')
cut('    <a href="#" data-policy="refund">Refund policy</a> ·', '    <div id="aboutBox"',
    '    <a href="#" data-policy="privacy">Privacy</a> ·\n    <a href="#" data-policy="terms">Terms</a>\n')
cut('        <a href="https://cerebropilot.com" rel="noopener">cerebropilot.com</a>. Payments are', '    </div>\n  </div>\n</div>',
    '        <a href="https://cerebropilot.com" target="_blank" rel="noopener">cerebropilot.com</a>.</p>\n'
    '      <p><b>Policies.</b> <a href="#" data-policy="privacy">Privacy policy</a> ·\n'
    '        <a href="#" data-policy="terms">Terms and Conditions</a> — both in Arabic and English.</p>\n')
sub("environment: location.hostname === 'cerebrobanq.com' ? 'production' : 'dev'", "environment: 'app-" + platform + "'")

# ---------- policies: privacy added, refund (a website matter) left on the website
pol = {'title': {'en': 'Privacy Policy', 'ar': 'سياسة الخصوصية'}, 'en': rd(here, 'src', 'privacy_en.html'), 'ar': rd(here, 'src', 'privacy_ar.html')}
sub('let POL_LANG =', 'POLICY.privacy = ' + json.dumps(pol, ensure_ascii=False).replace('</', '<\\/') + ';\nlet POL_LANG =')
sub("doc = (doc === 'terms') ? 'terms' : 'refund';", "doc = (doc === 'privacy') ? 'privacy' : 'terms';")
sub("""${doc === 'refund' ? esc(POLICY.terms.title[POL_LANG])
                                                   : esc(POLICY.refund.title[POL_LANG])}""",
    "${doc === 'privacy' ? esc(POLICY.terms.title[POL_LANG]) : esc(POLICY.privacy.title[POL_LANG])}")
sub("doc = (doc === 'refund') ? 'terms' : 'refund'; paint();", "doc = (doc === 'privacy') ? 'terms' : 'privacy'; paint();")
sub("<span>Version ${esc(POLICY_VERSION)} · CerebroPilot", "<span>${doc === 'privacy' ? '' : 'Version ' + esc(POLICY_VERSION) + ' · '}CerebroPilot")
cut("  refund: {\n    title:", "  terms: {")

# ---------- in-app Terms of Use: the website's own wording, minus the sales sections
# (App Review rejected another app of ours for "references to subscription" with nothing sold in it)
BUYING = {
 'en': ('Buying access in the app',
  '<p>Plans sold in this app are charged to your Apple Account at the price Apple shows before you confirm. Each plan is one payment for a fixed period and does not renew by itself. If you already have access, the new period is added to the end of it.</p>\n'
  '<p>Apple handles payment and refunds for plans bought in the app. You can ask for a refund at reportaproblem.apple.com. If Apple refunds a plan, the time it added is removed. Your rights under applicable consumer law are not affected.</p>'),
 'ar': ('الشراء داخل التطبيق',
  '<p>تُحصَّل قيمة الخطط المبيعة في هذا التطبيق عبر حساب Apple الخاص بك وبالسعر الذي تعرضه Apple قبل التأكيد. كل خطة دفعة واحدة لمدة محددة ولا تتجدد تلقائيًا. وإذا كان لديك وصول سارٍ فتُضاف المدة الجديدة إلى نهايته.</p>\n'
  '<p>تتولى Apple الدفع والاسترداد للخطط المشتراة داخل التطبيق، ويمكنك طلب الاسترداد عبر reportaproblem.apple.com. وإذا ردّت Apple قيمة خطة فتُزال المدة التي أضافتها. ولا يؤثر ذلك في حقوقك بموجب أنظمة حماية المستهلك.</p>'),
}
def app_terms(txt, lang):
    parts = re.split(r'(?=<h3>\d+\. )', txt)
    head, sec = parts[0], {}
    for q in parts[1:]:
        m = re.match(r'<h3>(\d+)\. (.*?)</h3>\s*(.*)', q, re.S); sec[int(m.group(1))] = [m.group(2), m.group(3).strip()]
    paras = lambda n: re.findall(r'<p>.*?</p>', sec[n][1], re.S)
    def swap(n, old, new_):
        flat = re.sub(r'\s+', ' ', sec[n][1])
        if flat.count(old) != 1: sys.exit('STOP: terms section %d (%s) changed: %r' % (n, lang, old))
        sec[n][1] = flat.replace(old, new_)
    if lang == 'en':
        swap(1, 'Using the Platform means you accept these Terms and the Refund and Cancellation Policy, which forms part of them.', 'These terms cover your use of the app. Any Terms and Conditions you have already accepted for your account also apply.')
        swap(5, 'You sign in with a one-time link sent to', 'You sign in with a one-time code sent to')
        swap(5, 'to keep a single subscription from being shared', 'to keep a single account from being shared')
        swap(9, ' Where access is withdrawn for such a breach, any refund is assessed under the Refund and Cancellation Policy and applicable law.', '')
        swap(11, ' Section 5 of the Refund and Cancellation Policy covers technical faults that prevent access.', '')
        swap(15, ' · <a href="https://cerebropilot.com" rel="noopener">cerebropilot.com</a>', '')
    else:
        swap(1, 'استخدامك للمنصة يعني موافقتك على هذه الشروط وعلى سياسة الاسترجاع والاسترداد التي تُعد جزءًا منها.', 'تنظم هذه الشروط استخدامك للتطبيق، وتسري معها أي شروط وأحكام سبق أن وافقت عليها لحسابك.')
        swap(5, 'عبر رابط لمرة واحدة يُرسل', 'عبر رمز لمرة واحدة يُرسل')
        swap(5, 'مشاركة الاشتراك الواحد', 'مشاركة الحساب الواحد')
        swap(9, ' وفي حال سحب الوصول لهذا السبب، يُدرس أي طلب استرداد وفق سياسة الاسترجاع والاسترداد والأنظمة المعمول بها.', '')
        swap(11, ' ويغطي البند الخامس من سياسة الاسترجاع والاسترداد الأعطال التقنية التي تمنع الوصول.', '')
        swap(15, ' · <a href="https://cerebropilot.com" rel="noopener">cerebropilot.com</a>', '')
    out = head
    if platform == 'ios': sec[0] = BUYING[lang]
    for i, n in enumerate((1, 2, 3, 4, 5, 6, 9, 11, 0, 14, 15) if platform == 'ios' else (1, 2, 3, 4, 5, 6, 9, 11, 14, 15), 1):
        out += '<h3>%d. %s</h3>\n%s\n\n' % (i, sec[n][0], sec[n][1])
    word = 'any other breach of section 6' if lang == 'en' else 'مخالفة أخرى للبند السادس'
    if out.count(word) != 1: sys.exit('STOP: section 6 reference moved')
    return out
a = s.index("  terms: {\n"); a1 = s.index('en: `', a) + 5; a2 = s.index('`,', a1); a3 = s.index('ar: `', a2) + 5; a4 = s.index('`\n', a3)
s = s[:a1] + app_terms(s[a1:a2], 'en') + s[a2:a3] + app_terms(s[a3:a4], 'ar') + s[a4:]
sub("title: { en: 'Terms and Conditions', ar: 'الشروط والأحكام' }", "title: { en: 'Terms of Use', ar: 'شروط الاستخدام' }")
sub("Free trial — a 370-question sample", "Sample access — 370 questions")
sub("'Your trial has ended.'", "'Your sample access has ended.'")

# ---------- sign-in
sub("emailRedirectTo: new URL('.', window.location.href).href", "emailRedirectTo: 'https://cerebrobanq.com/'", 2)
sub("const { error } = await sb.auth.verifyOtp({ email: OTP_EMAIL, token: code, type: 'email' });", "const { error } = window.cbqIsReview(OTP_EMAIL) ? await window.cbqReview(code) : await sb.auth.verifyOtp({ email: OTP_EMAIL, token: code, type: 'email' });")
sub("    await withTimeout(sb.auth.signInWithOtp({\n      email,\n      // Must be", "    if (!window.cbqIsReview(email)) await withTimeout(sb.auth.signInWithOtp({\n      email,\n      // Must be")
sub("+ 'Enter it below, or tap the link in the same email. Check your spam folder too.'", "+ 'Enter it below. Check your spam folder too.'")
sub("return os + ' · ' + br;", "return os + ' · CerebrobanQ app';")
nr = {'ios': "Check the spelling, or tap See plans to open one.",
      'android': "Check the spelling, or write to support@cerebrobanq.com. New accounts are opened on our website, cerebrobanq.com."}[platform]
ex = {'ios': "Your progress, notes and stars are saved. Tap See plans to carry on.",
      'android': "Your progress, notes and stars are saved. Access is managed on our website, cerebrobanq.com."}[platform]
cut("      show('This email is not registered.", "      toPlans();", "      show('No CerebrobanQ account uses ' + email + '. " + nr + "', 'err');\n")
cut("      show('Your subscription ended on '", "      toPlans();", "      show('Your access ended on ' + chk.expired_on + '. " + ex + "', 'err');\n")
sub("      toPlans();\n", "", 2)
cut("  const toPlans = () => {", "  switch (chk.status){")
cut("// ---- Landing (new design)", "if ($('#aboutLink'))")                    # tabs, plan buttons, trial code
cut("// The subscribe button on the sign-in page", "// ------------------------------------------------ magic-link confirm")
sub("  if (await handlePaymentReturn()) return;\n", "")

# ---------- buying: the whole checkout, bank-transfer and renewal code is removed
cut("// ------------------------------------------------------------ pay / renew", "// ---------------------------------------------------------------- admin\n// expires_at is a generated")
a = s.index("  // No Renew button unless something"); b = s.index("'renew');\n}", a) + len("'renew');\n")
s = s[:a] + "  host.innerHTML = '<div style=\"font-size:13.5px;color:' + cls + '\">' + esc(line) + '</div>'" + ("\n    + '<button type=\"button\" data-ap-plans style=\"margin-top:12px\">See plans</button>'" if platform == 'ios' else '') + ";\n" + s[b:]
cut("      <button id=\"trialUpgrade\"", "    </div>`;", '      <button type="button" data-ap-plans style="margin-left:auto;flex:0 0 auto;padding:5px 12px;font-size:12.5px">See plans</button>\n' if platform == 'ios' else '')
sub("  $('#trialUpgrade').onclick = () => openPay(MYPROF.email || (PROFILE && PROFILE.email) || '', 'renew');\n", "")
sub("Renew, or plan to finish the bank by the earlier date.", "Plan to finish the bank by the earlier date.")
sub('    <div class="card" id="codeCard"></div>\n', '')
sub("  renderCodeCard();\n", "")
cut("// ---------------------------------------------------------------- activation code", "// ---------------------------------------------------------------- reports (admin)")

# ---------- administration stays on the website
cut("async function renderPayPanel(){", "async function renderDevicePanel(autoGeo){", "async function renderPayPanel(){}\n")
cut("// ---------------------------------------------------------------- business (admin)", "function ago(t){", "async function renderBiz(){}\n")
sub("  if (prof.role === 'admin'){\n    $('#adminSep')", "  if (false){\n    $('#adminSep')")
sub("  if (prof.role === 'admin') $('#tabBiz').classList.remove('hide');\n", "")
# printable consultant report opens inside the app, since an app has no second browser tab
cut("  const w = window.open('', '_blank');", "}\n\n// ====",
    "  const old = document.getElementById('apReport'); if (old) old.remove();\n"
    "  const box = document.createElement('div'); box.id = 'apReport';\n"
    "  box.style.cssText = 'position:fixed;inset:0;z-index:9000;overflow:auto;background:#fff';\n"
    "  const x = document.createElement('button'); x.textContent = 'Close'; x.onclick = () => box.remove();\n"
    "  const page = document.createElement('div');\n"
    "  page.attachShadow({ mode: 'open' }).innerHTML = html.replace(/<p style=\"margin-top:20px\"><button[\\s\\S]*?<\\/p>/, '');\n"
    "  box.append(x, page); document.body.appendChild(box);\n")

# ---------- website-only scripts
cut("<script>\n(function(){\n  // The Supabase client is created in the module above", "<script>\n/* ====")     # landing counter
cut("<script>\n/* ============================================================================\n   Owner control panel", "<!-- ===== Use it like an app")
cut("<!-- ===== Use it like an app", "<!-- ===== Landing, 2027 design")
cut("<!-- ===== Landing, 2027 design", '<style id="local-currency-style">')
a = s.index('<style id="local-currency-style">'); b = s.rindex('</body></html>')
own = ''.join('<script>\n' + rd(here, 'src', f).replace('</script', '<\\/script') + '\n</script>\n' for f in (('app.js', 'store.js') if platform == 'ios' else ('app.js',)))
s = s[:a] + '<script src="./capacitor.js"></script>\n' + own + s[b:]
# landing-only CSS after the sign-in card is dead weight but harmless; keep the card's own rules

# ---------- the promise: no website checkout, no route to one (the iPhone app sells through Apple only: src/store.js)
page = re.sub(r'<style.*?</style>', '', s, flags=re.S)
bad = ['openPay', 'createOpen', 'gatePay', 'miniplan', 'data-choose-plan', 'renewBtn', 'trialUpgrade', 'IBAN', 'SA12800', 'Al Rajhi',
       'tap-confirm', 'redeem-promo', 'redeem_code', 'gatePromo', 'data-plan', 'Choose a plan', 'Get full access', 'cbqFx.open', 'handlePaymentReturn',
       'data-ag-open', 'Add to Home', 'Refund and Cancellation', 'Tap Payments', 'سياسة الاسترجاع', 'Free trial — ', 'sold as a subscription']
left = [b for b in bad if b in page]
if left:
    open('/tmp/fail.html','w').write(page)
    sys.exit('STOP: purchase text or code still present: ' + ', '.join(left))
if platform == 'ios' and re.search(r'on (our|the) website, cerebrobanq', page): sys.exit('STOP: website purchase wording in the iPhone build')

# ---------- which page this is, and the hand-over to a newer one
sub("connect-src 'self'", "connect-src 'self' https://cerebrobanq.com")
who = "window.CBQ_PAGE={v:%d,shell:%d,os:'%s',web:%s};" % (BUILD, SHELL, platform, 'true' if web else 'false')
if web: boot = who + "if(location.hostname==='cerebrobanq.com')location.replace('/');"
else: boot = who + "try{var m=JSON.parse(localStorage.getItem('cbq.page')||'null');if(m){if(m.v<=%d||m.shell!==%d)localStorage.removeItem('cbq.page');else if(m.tries>=3){localStorage.setItem('cbq.page.bad',m.v);localStorage.removeItem('cbq.page')}else location.replace('./next.html')}}catch(e){}" % (BUILD, SHELL)
sub('<meta name="referrer"', '<script>' + boot + '</script>\n' + ('<meta name="robots" content="noindex">\n' if web else '') + '<meta name="referrer"')
if web:
    open(out, 'w', encoding='utf-8').write(s); print(platform, 'web page', len(s), '->', out); sys.exit()
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
open(os.path.join(out, 'next.html'), 'w', encoding='utf-8').write(rd(here, 'src', 'next.html'))
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(s)
for f in ('supabase.js', 'sentry.js', 'logo.svg', 'logo-spin.webp', 'icon-192.png'): shutil.copy(os.path.join(site, f), out)
shutil.copy(os.path.join(here, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js'), out)
print(platform, 'page', len(s), 'bytes ->', out)
