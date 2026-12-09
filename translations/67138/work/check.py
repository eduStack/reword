#!/usr/bin/env python3
"""逐章校验 translations/67138/chNN.json 与 works/67138/original.json。

用法(在仓库任意位置):
    python3 -I translations/67138/work/check.py            # 全部已译章节
    python3 -I translations/67138/work/check.py ch03 ch04  # 只查指定章节
    python3 -I translations/67138/work/check.py --ratio    # 额外打印长度比分布

硬错误(退出码 1): 段数不符 / 空段或非字符串 / 章题、分部、分隔段不合规
警告(需人工过目): 首尾空白、Markdown 与脚注残留、半角标点、破折号与省略号体例、
    引号不配对、长度比异常、句数比异常、拉丁字母与数字残留、逗号密度偏高
"""
import json, os, re, sys, glob

ID = '67138'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
ORIG = json.load(open(os.path.join(ROOT, 'works', ID, 'original.json'), encoding='utf-8'))
PS = ORIG['paragraphs']
CHS = ORIG['chapters']

CN_NUM = '一二三四五六七八九'

def bounds():
    out = {'ch00': (0, CHS[0]['i'])}
    for k, c in enumerate(CHS):
        end = CHS[k + 1]['i'] if k + 1 < len(CHS) else len(PS)
        out[f"ch{c['n']:02d}"] = (c['i'], end)
    return out

B = bounds()

def cn_number(n):
    if n < 10:
        return CN_NUM[n - 1]
    if n < 20:
        return '十' + (CN_NUM[n - 11] if n > 10 else '')
    return CN_NUM[n // 10 - 1] + '十' + (CN_NUM[n % 10 - 1] if n % 10 else '')

def en_sentences(t):
    t = re.sub(r'\.( \.){2,}', ' ', t)   # 旧式省略号 ". . . ." 不计作句号
    t = re.sub(r'(?<![A-Za-z])[A-Z]\. ?', ' ', t)   # 人名首字母缩写(W. H.)不计作句号
    t = re.sub(r'\b(Mrs?|Ms|Dr|St|Mt|Jr|Sr)\.', lambda m: m.group(1), t)   # 称谓缩写不计作句号
    return len(re.findall(r'[.!?]+[”’"\']*(?=\s|$)', t))

def zh_sentences(t):
    return len(re.findall(r'[。！？]|……(?=[”’\s]|$)', t))

def check(name):
    s, e = B[name]
    path = os.path.join(ROOT, 'translations', ID, name + '.json')
    zh = json.load(open(path, encoding='utf-8'))
    hard, soft, ratios = [], [], []
    exp = e - s
    if not isinstance(zh, list):
        print(f'{name}: 不是字符串数组'); return 1, []
    if len(zh) != exp:
        print(f'{name}: 段数不符: 译文{len(zh)} != 原文{exp}  [{s}..{e})')
        # 定位第一处长度比离谱的地方,便于找错位
        for k in range(min(len(zh), exp)):
            o = PS[s + k]['t']
            if len(o) > 60 and not 0.2 < len(str(zh[k])) / len(o) < 1.1:
                print(f'   首个可疑错位 @{s + k}: {o[:50]!r} -> {str(zh[k])[:30]!r}'); break
        return 1, []
    chars = commas = 0
    for k, z in enumerate(zh):
        i = s + k
        p = PS[i]
        o = p['t']
        if not isinstance(z, str) or not z.strip():
            hard.append(f'空段/非字符串 @{i}'); continue
        if z != z.strip():
            soft.append(f'首尾空白 @{i}: {z[:24]!r}')
        if re.search(r'\[\d+\]|\*\*|^#|^\||_[^_]+_|<[a-z/]', z):
            soft.append(f'Markdown/脚注残留 @{i}: {z[:30]!r}')
        if p.get('h'):
            if z != f'第{cn_number(p["c"])}章':
                hard.append(f'章题不合规 @{i}: {z!r}')
            continue
        if re.fullmatch(r'\* +\*( +\*)*', o):
            if z != '※ ※ ※':
                hard.append(f'分隔段未用※ @{i}: {z[:20]!r}')
            continue
        if o in ('BOOK I', 'BOOK II', 'BOOK III'):
            want = {'BOOK I': '第一部', 'BOOK II': '第二部', 'BOOK III': '第三部'}[o]
            if z != want:
                hard.append(f'分部题不合规 @{i}: {z!r} 应为 {want}')
            continue
        if '\n' in z or '\t' in z:
            soft.append(f'段内换行/制表符 @{i}')
        # 标点体例
        if re.search(r'[,;:!?()\"]', z):
            soft.append(f'半角标点 @{i}: {z[:36]!r}')
        z_body = re.sub(r'(?<![A-Za-z])[A-Z]\. ?', '', z)   # 允许人名首字母缩写(W. H. 哈德逊)
        if re.search(r'(?<!\d)\.|\.(?!\d)', z_body):
            soft.append(f'半角句点 @{i}: {z[:36]!r}')
        for m in re.finditer(r'—+', z):
            run = m.group(0)
            connector = len(run) == 1 and 0 < m.start() and m.end() < len(z) and not z[m.start() - 1].isspace() and not z[m.end()].isspace()
            if len(run) != 2 and not connector:   # 单个"—"只许作连接号(巴黎—里昂铁路)
                soft.append(f'破折号体例 @{i}: {run}'); break
        if re.search(r'(?<![\u4e00-\u9fff])-(?![\u4e00-\u9fff])', z):   # 汉字之间的"-"作连接号放行(威尔逊-哈里斯)
            soft.append(f'半角连字符 @{i}: {z[:36]!r}')
        if '...' in z:
            soft.append(f'半角省略号 @{i}: {z[:36]!r}')
        for run in re.findall(r'…+', z):
            if len(run) != 2:
                soft.append(f'省略号体例 @{i}: {"…" * len(run)}'); break
        for a, b_ in (('“', '”'), ('‘', '’')):
            dz, do = z.count(a) - z.count(b_), o.count(a) - o.count(b_)
            if dz != 0 and dz != do:   # 与原文一样的不配对(跨段引语)不算
                soft.append(f'引号不配对 @{i} ({a}{z.count(a)}/{b_}{z.count(b_)}): {z[:30]!r}')
        # 长度比
        r = len(z) / max(len(o), 1)
        ratios.append(r)
        if len(o) > 40 and not 0.19 < r < 0.9:
            soft.append(f'长度比异常 @{i} r={r:.2f}: {o[:44]!r} -> {z[:26]!r}')
        # 句数比(海明威短句:句界须对齐)
        es, zs = en_sentences(o), zh_sentences(z)
        if es >= 2 and not 0.8 <= zs / es <= 1.25:
            soft.append(f'句数比异常 @{i} 英{es}/中{zs}: {z[:34]!r}')
        # 残留
        for w in re.findall(r"[A-Za-z][A-Za-z’'\-]*", z_body):
            if len(w) == 1:
                continue   # 单个字母(公共汽车线路等)放行
            soft.append(f'拉丁字母 @{i}: {w} | {z[:30]!r}')
        for w in re.findall(r'\d[\d.:]*', z):
            soft.append(f'阿拉伯数字 @{i}: {w} | {z[:30]!r}')
        chars += len(z)
        commas += z.count('，')
    dens = commas / max(chars, 1)
    tag = 'OK' if not hard else 'FAIL'
    print(f'{name}: {len(zh)} 段 / {chars} 字  逗号密度 {dens:.3f}{" ⚠偏高" if dens > 0.2 else ""}  长度比 中位 {sorted(ratios)[len(ratios) // 2]:.2f}  [{tag}]')
    for m in hard:
        print('  ✗', m)
    for m in soft[:int(os.environ.get('CHECK_MAX', '60'))]:
        print('  ?', m)
    if len(soft) > int(os.environ.get('CHECK_MAX', '60')):
        print(f'  … 另有 {len(soft) - int(os.environ.get("CHECK_MAX", "60"))} 条')
    return len(hard), ratios

args = [a for a in sys.argv[1:] if not a.startswith('--')]
files = sorted(os.path.basename(f)[:-5] for f in glob.glob(os.path.join(ROOT, 'translations', ID, 'ch*.json')))
files = [f for f in files if f in B and (not args or f in args)]
bad = 0
allr = []
for name in files:
    n, r = check(name)
    bad += n
    allr += r
if '--ratio' in sys.argv and allr:
    allr.sort()
    q = lambda p: allr[min(len(allr) - 1, int(p * len(allr)))]
    print(f'长度比分位: p5 {q(.05):.2f}  p25 {q(.25):.2f}  p50 {q(.5):.2f}  p75 {q(.75):.2f}  p95 {q(.95):.2f}')
print('---')
print(f'已译 {len(files)}/20 个文件, 合计 {sum(B[f][1] - B[f][0] for f in files)}/{len(PS)} 段; 硬错误 {bad}')
sys.exit(1 if bad else 0)
