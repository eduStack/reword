#!/usr/bin/env python3
"""《太阳照常升起》(PG #67138) 建档脚本。

用法(在仓库根目录): python3 -I translations/67138/work/build_work.py <repo根目录>

做的事:
1. 读 data/books/67138/paras.json(fetch.js + segment.js 的产物,不入库);
2. 剥离卷末 Project Gutenberg《Transcriber's Notes》三段(转录者说明,不是作品内容),
   其余段落原样保留(含书名页、版权页、献词、题词、BOOK I–III、THE END);
3. 写 works/67138/{original.json, meta.json, cover.jpg};
4. 导出章节底本 translations/67138/work/chapters/chNN.txt,每段一行,段号前缀 [NNNN]
   (段号 = original.json 的段落下标)。
"""
import json, os, shutil, sys

ROOT = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else '/home/bistu/gutenberg'
ID = '67138'
src = json.load(open(os.path.join(ROOT, 'data/books', ID, 'paras.json'), encoding='utf-8'))
ps = src['paragraphs']

# 1) 剥离卷末转录者说明
end = next(i for i, p in enumerate(ps) if p['t'] == 'Transcriber’s Notes')
kept = ps[:end]
assert kept[-1]['t'] == 'THE END', kept[-1]['t']
removed = len(ps) - len(kept)

chapters = []
for c in src['chapters']:
    i = c['i']
    assert kept[i]['t'] == f"Chapter {c['n']}" and kept[i]['h'], (i, kept[i])
    chapters.append({'i': i, 'title': c['title'], 'n': c['n']})

original = {
    'paragraphs': kept,
    'chapters': chapters,
    'stats': {'paragraphs': len(kept), 'chars': sum(len(p['t']) for p in kept), 'chapters': len(chapters)},
}

meta = {
    'id': ID,
    'workKey': 'sun-also-rises',
    'title': 'The Sun Also Rises',
    'titleZh': '太阳照常升起',
    'author': 'Hemingway, Ernest',
    'authorDeathYear': 1961,
    'lang': 'en',
    'pubYear': 1926,
    'subjects': [],
    'source': {'id': 'gutenberg', 'ref': ID, 'url': f'https://www.gutenberg.org/ebooks/{ID}'},
    'originalDownloads': [
        ['EPUB', f'https://www.gutenberg.org/ebooks/{ID}.epub.noimages', '无插图,适合大多数阅读器'],
        ['Kindle', f'https://www.gutenberg.org/ebooks/{ID}.kf8.images', 'MOBI / AZW3'],
        ['纯文本', f'https://www.gutenberg.org/cache/epub/{ID}/pg{ID}.txt', 'UTF-8'],
    ],
    'attribution': '英文原文取自 Project Gutenberg 第 67138 号电子书(据 1926 年 Charles Scribner\'s Sons 初版),属公有领域。',
    'copyright': {
        'policy': '美国 ∩ 中国',
        'checkedAt': '2026-12-08',
        'evidence': '出版年 1926(初版);作者卒年 1961(Gutenberg 目录)',
    },
    'published': True,
}

work = os.path.join(ROOT, 'works', ID)
os.makedirs(work, exist_ok=True)
with open(os.path.join(work, 'original.json'), 'w', encoding='utf-8') as f:
    json.dump(original, f, ensure_ascii=False, indent=1)
    f.write('\n')
with open(os.path.join(work, 'meta.json'), 'w', encoding='utf-8') as f:
    json.dump(meta, f, ensure_ascii=False, indent=1)
    f.write('\n')
shutil.copyfile(os.path.join(ROOT, 'data/books', ID, 'cover.jpg'), os.path.join(work, 'cover.jpg'))

# 4) 章节底本
chdir = os.path.join(ROOT, 'translations', ID, 'work', 'chapters')
os.makedirs(chdir, exist_ok=True)
bounds = {'ch00': (0, chapters[0]['i'])}
for k, c in enumerate(chapters):
    e = chapters[k + 1]['i'] if k + 1 < len(chapters) else len(kept)
    bounds[f"ch{c['n']:02d}"] = (c['i'], e)
for name, (s, e) in bounds.items():
    with open(os.path.join(chdir, name + '.txt'), 'w', encoding='utf-8') as f:
        for i in range(s, e):
            f.write(f"[{i:04d}] {kept[i]['t']}\n")

print(f"段落 {len(ps)} -> {len(kept)}(剥离 {removed} 段转录者说明);{len(chapters)} 章")
for name, (s, e) in bounds.items():
    chars = sum(len(p['t']) for p in kept[s:e])
    print(f"  {name} [{s:04d}..{e - 1:04d}] {e - s:4d} 段 {chars:6d} 字符")
