#!/usr/bin/env python3
"""逐章校验 translations/1400/chNN.json 与 works/1400/original.json 的段数与体例红线。
用法: python3 check.py [chNN ...]   不带参数 = 全书。有问题时退出码 1。
查:段数、空段、首尾空白、Markdown 残留(含 | 和 #)、半角标点、叠用标点、分隔段、长度比、引号配对。
引号:跨段引文中间各段不闭合,与原文一致的不算问题。
逗号节奏另见 rhythm.py。"""
import json, os, re, sys, glob

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))  # 仓库根
ORIG = json.load(open(os.path.join(ROOT, 'works', '1400', 'original.json'), encoding='utf-8'))
PS, CHS = ORIG['paragraphs'], ORIG['chapters']


def bounds():
    out = {'ch00': (0, CHS[0]['i'])}
    for k, c in enumerate(CHS):
        end = CHS[k + 1]['i'] if k + 1 < len(CHS) else len(PS)
        out['ch%02d' % c['n']] = (c['i'], end)
    return out


B = bounds()
files = sorted(glob.glob(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'ch*.json')))
only = sys.argv[1:] or None
bad = 0
for f in files:
    name = os.path.basename(f).replace('.json', '')
    if only and name not in only:
        continue
    if name not in B:
        print('%s: 未知章节名' % name); bad += 1; continue
    s, e = B[name]
    zh = json.load(open(f, encoding='utf-8'))
    exp = e - s
    status = 'OK' if len(zh) == exp else '段数不符: 译文%d != 原文%d' % (len(zh), exp)
    if len(zh) != exp:
        bad += 1
        print('%s: %s  [%d..%d)' % (name, status, s, e))
        continue
    issues = []
    for k, z in enumerate(zh):
        i = s + k
        o = PS[i]['t']
        if not isinstance(z, str) or not z.strip():
            issues.append('  空段/非字符串 @%d' % i); continue
        if z != z.strip():
            issues.append('  首尾空白 @%d' % i)
        if re.search(r'\[\d+\]|\*\*|\||#', z):
            issues.append('  Markdown/脚注残留 @%d: %s' % (i, z[:30]))
        if re.search(r'[,;:?!"]', z):
            issues.append('  半角标点 @%d: %s' % (i, z[:30]))
        if re.search(r'，，|。。|！。|？。|：。', z):
            issues.append('  叠用标点 @%d: %s' % (i, z[:30]))
        if set(o) == {'-' } and z != '※ ※ ※':
            issues.append('  分隔段未用※ @%d: %s' % (i, z[:20]))
        if not o.startswith('Chapter') and len(o) > 40 and not PS[i].get('h'):
            r = len(z) / len(o)
            if not 0.18 < r < 1.05:
                issues.append('  长度比异常 @%d r=%.2f: %r -> %r' % (i, r, o[:40], z[:25]))
        # 引号配对:与原文一样"开着口"的跨段引文不算(中间各段段尾不加闭引号)
        if z.count('“') != z.count('”'):
            same = (o.count('“') - o.count('”') == z.count('“') - z.count('”')
                    and o.startswith('“') and not o.endswith('”'))
            if not same:
                issues.append('  引号不配对 @%d: %s' % (i, z[:40]))
    if issues:
        bad += len(issues)
        print('%s: %d段 %s' % (name, len(zh), status))
        print('\n'.join(issues[:15]))
    else:
        print('%s: %d段 OK' % (name, len(zh)))
print('---')
print('问题数:', bad)
sys.exit(1 if bad else 0)
