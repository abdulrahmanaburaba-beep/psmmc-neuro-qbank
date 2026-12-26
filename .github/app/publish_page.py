#!/usr/bin/env python3
"""Publish the app's version of the website page, so apps already installed pick it up at their next launch.
   python3 publish_page.py <site folder>       writes app/ios.* and app/android.* there, only if something changed"""
import sys, os, re, json, hashlib, subprocess, datetime
site = os.path.abspath(sys.argv[1]); here = os.path.dirname(os.path.abspath(__file__)); d = os.path.join(site, 'app'); os.makedirs(d, exist_ok=True)
v = int(datetime.datetime.now(datetime.timezone.utc).strftime('%y%m%d%H%M'))
plain = lambda t: re.sub(r'CBQ_PAGE=\{v:\d+,', 'CBQ_PAGE={v:0,', t)
for p in ('ios', 'android'):
    tmp = os.path.join(d, p + '.new'); live = os.path.join(d, p + '.html')
    subprocess.run([sys.executable, os.path.join(here, 'build_www.py'), site, p, '--web', tmp], check=True, env={**os.environ, 'CBQ_BUILD': str(v)})
    t = open(tmp, encoding='utf-8').read(); os.remove(tmp)
    if os.path.exists(live) and plain(open(live, encoding='utf-8').read()) == plain(t): print(p, 'unchanged'); continue
    open(live, 'w', encoding='utf-8').write(t)
    json.dump({'v': v, 'shell': int(re.search(r'shell:(\d+)', t).group(1)), 'length': len(t.encode('utf-16-le')) // 2, 'sha256': hashlib.sha256(t.encode()).hexdigest()}, open(os.path.join(d, p + '.json'), 'w'))
    print(p, 'published as', v)
