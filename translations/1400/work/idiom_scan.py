#!/usr/bin/env python3
"""成语词典机扫(指南 §6.2):用四字成语词表扫译文,报告每千段命中数,并列出命中明细供人工取舍。
词表不入库(约十兆),自行下载后把路径传进来,例如 chinese-xinhua 的 data/idiom.json:
  curl -x http://100.99.74.105:7890 -o /tmp/idiom.json https://raw.githubusercontent.com/pwxcoo/chinese-xinhua/master/data/idiom.json
用法: python3 idiom_scan.py /tmp/idiom.json [章号 ...] [-v]   不带章号 = 全书;-v 列出每章命中明细
      python3 idiom_scan.py /tmp/idiom.json --other 67138   顺带打印站内另一本书的密度,用来校准尺度
尺度(2026-12-09 实测,每千段):《了不起的盖茨比》258,《太阳照常升起》18。普通白话四字词(不知不觉、一模一样)保留;
中国诗文典故、俗谚、江湖腔的成语要改。段 = chNN.json 里的一个字符串。
"""
import glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))          # translations/1400/
REPO = os.path.dirname(os.path.dirname(ROOT))                              # 仓库根


def load_words(path):
    data = json.load(open(path, encoding='utf-8'))
    if isinstance(data, dict):                      # 词 → 释义
        return {w for w in data if re.fullmatch(r'[一-鿿]{4}', w)}
    words = set()                                   # [{word, ...}, ...]
    for item in data:
        w = item.get('word') or item.get('idiom') or ''
        if re.fullmatch(r'[一-鿿]{4}', w):
            words.add(w)
    return words


RX = None


def scan(words, chapters):
    """返回 {章: {词: 次数}}, 以及 (命中总数, 段数, 命中段数)。用前瞻式正则一次扫完,允许重叠命中。"""
    global RX
    if RX is None:
        RX = re.compile('(?=(' + '|'.join(sorted(words, key=len, reverse=True)) + '))')
    hits, total, paras, hit_paras = {}, 0, 0, 0
    for name, texts in chapters.items():
        paras += len(texts)
        h = {}
        for t in texts:
            for w in RX.findall(t):
                h[w] = h.get(w, 0) + 1
        hit_paras += len(texts) and sum(1 for t in texts if RX.search(t))
        if h:
            hits[name] = h; total += sum(h.values())
    return hits, (total, paras, hit_paras)


def read_book(bid, only=None):
    out = {}
    for f in sorted(glob.glob(os.path.join(REPO, 'translations', bid, 'ch*.json'))):
        name = os.path.basename(f)[:-5]
        if only and name not in only:
            continue
        out[name] = [t for t in json.load(open(f, encoding='utf-8')) if isinstance(t, str)]
    return out


def main(argv):
    if not argv:
        print(__doc__); return 2
    words = load_words(argv[0])
    args, other = [a for a in argv[1:] if a not in ('-v', '--detail')], []
    while '--other' in args:
        i = args.index('--other'); other.append(args[i + 1]); del args[i:i + 2]
    chapters = read_book('1400', args or None)
    hits, (total, paras, hp) = scan(words, chapters)
    print('词表:%d 条四字成语 | 本书 %d 章 %d 段 | 命中 %d 次,分布在 %d 段 | 每千段 %.1f 段有命中、%.1f 次'
          % (len(words), len(chapters), paras, total, hp, 1000 * hp / paras, 1000 * total / paras))
    for bid in other:
        oc = read_book(bid)
        if oc:
            _, (t2, p2, h2) = scan(words, oc)
            print('对照 %s:%d 段,每千段 %.1f 段有命中、%.1f 次' % (bid, p2, 1000 * h2 / p2, 1000 * t2 / p2))
    if '--detail' in argv or '-v' in argv:
        for name in sorted(hits, key=lambda x: -sum(hits[x].values())):
            print('%s: %s' % (name, ' '.join('%s×%d' % kv for kv in sorted(hits[name].items(), key=lambda kv: -kv[1]))))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
