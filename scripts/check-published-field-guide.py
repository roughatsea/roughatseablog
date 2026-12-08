#!/usr/bin/env python3
"""Read-only checks of the live published replacements; save evidence for review."""
import argparse
from pathlib import Path
import json
import runpy
import time
from urllib.request import Request, urlopen

gate = runpy.run_path(str(Path(__file__).with_name('test-field-guide-complete.py')))
articles = gate['load_inventory']()
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('slugs', nargs='*', help='Canonical article slugs to check on the published site')
slugs = parser.parse_args().slugs or ['open-closed-principle', 'switch-statements', 'deadlocks-and-lock-discipline']
if set(slugs) - set(articles):
    parser.error('Unknown article: ' + ', '.join(sorted(set(slugs) - set(articles))))
out = Path('verification/field-guide/production')
out.mkdir(parents=True, exist_ok=True)
report = []
for slug in slugs:
    url = 'https://roughatsea.com/guides/software-engineering/' + slug + '/'
    request = Request(url + '?verify=' + str(int(time.time())), headers={'User-Agent': 'RoughAtSea-publication-check', 'Cache-Control': 'no-cache'})
    with urlopen(request, timeout=40) as response:
        body = response.read().decode('utf-8')
        status = response.status
        final_url = response.url
    (out / (slug + '.html')).write_text(body, encoding='utf-8')
    assert status == 200, (slug, status)
    result = gate['check_article'](body, slug, articles[slug])
    report.append(result | {'url': url, 'resolved_url': final_url, 'status': status})
(out / 'report.json').write_text(json.dumps(report, indent=2))
print(f'PASS live production: {len(report)} sampled articles match their canonical metadata and displayed examples')
