#!/usr/bin/env python3
"""逗号节奏门禁(与 check.py 并用,每章必跑)。

指标:
  密度   = 逗号数 / 汉字数(全角，为主)   健康区间约 0.06–0.11,> 0.12 判 FAIL
  碎段串 = 连续 3 段以上、每段 ≤ 2 字的逗号切分(如“我，用，钥匙，开，门”)
           纯叠词不计;健康章节 0–3 处,退化章节数十至数百处

用法: python3 rhythm.py ch52 [ch53 ...]     不带参数 = 全书
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # translations/1400/
DENSITY_MAX = 0.12
FRAG = re.compile(r'(?:[^,，。;；:：?？!！“”‘’『』()（）\s]{1,2}[,，]){3,}')


def stats(text):
    han = len(re.findall(r'[一-鿿]', text))
    commas = text.count('，') + text.count(',')   # 全角为主,兼容半角
    # 纯叠词(如“泥，泥，泥”)忠实于原文,不计入
    runs = [m for m in FRAG.findall(text)
            if len(set(m.rstrip('，,').replace('，', ',').split(','))) > 1]
    return han, commas, len(runs)


def main(names):
    bad = 0
    for name in names:
        path = os.path.join(ROOT, name + '.json')
        han, commas, frag = stats(''.join(json.load(open(path, encoding='utf-8'))))
        density = commas / han if han else 0.0
        # 碎段串零星几处多为忠实原文的叠词、排比(如“噢，没有，没有，没有”),只提示人工过目;
        # 退化文本动辄上百处,故 ≥5 处判 FAIL
        state = ('FAIL' if density > DENSITY_MAX or frag >= 5
                 else 'REVIEW' if frag else 'OK')
        bad += state == 'FAIL'
        print(f'{name}  密度={density:.3f}  碎段串={frag}  {state}')
    return 1 if bad else 0


if __name__ == '__main__':
    args = sys.argv[1:]
    names = args or [os.path.basename(f)[:-5]
                     for f in sorted(glob.glob(os.path.join(ROOT, 'ch*.json')))]
    sys.exit(main(args or names) if args else main(names))
