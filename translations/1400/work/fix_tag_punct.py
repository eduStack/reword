#!/usr/bin/env python3
"""提示语标点统一(指南 §6.4):全书定"提示语后的标点随原文"。
  原文 said X, / said X; → 逗号;  said X. → 句号;  said X: → 冒号。引号内(提示语前)的标点按中文句子结构,不动。
  西式的 “……”——动作——“……” 改成 “……,”动作,“……”(引语里夹动作用逗号,不用破折号)。
  跨段引文:中间各段段尾不加闭引号,与英文惯例一致。
  提示语在前(某某说,“……”)按中文惯例用冒号,本脚本不管。
做法:逐段把原文与译文的"闭引号—提示语—开引号"事件按出现顺序配对;事件数不等的段落不自动改,列出来人工看。
安全网:原文提示语里有人名而译文提示语里对不上这个人的,也不自动改。
用法: python3 fix_tag_punct.py [--dry]    可重复运行;--dry 只报告不落盘。
2026-12-09 全书跑过一遍(随原文改 273 处、破折号 42 处、人工 8 处、跨段引文去闭引号 28 段);之后的译文改动按需再跑。
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # translations/1400/
COMMA = '，'          # 全角逗号。脚本里的替换串一律用它拼,免得混进半角逗号
def c(s): return s.replace(',', COMMA).replace('!', '！').replace('?', '？')
SE = re.compile(r'([,.!?;])”([^“”]{1,260}?)([,.!?;:])\s“')
ZE = re.compile(r'([，。！？；])”([^“”]{1,160}?)([，。：！？；])“')
DASH = re.compile(r'”([^“”。！？：]{1,120}?)——“')
TARGET = {',': COMMA, ';': COMMA, '.': '。', ':': '：'}
NAMES = {'Joe': '乔', 'Pip': '皮普', 'Wemmick': '文米克', 'Herbert': '赫伯特', 'Jaggers': '贾格斯',
         'Estella': '艾丝黛拉', 'Havisham': '郝薇香', 'Biddy': '毕蒂', 'Pumblechook': '潘波趣',
         'Skiffins': '斯基芬斯', 'Pocket': '朴凯特', 'Drummle': '德鲁姆勒', 'Startop': '史达普',
         'Clara': '克拉拉', 'Molly': '莫莉', 'Orlick': '奥立克', 'Wopsle': '伍普赛', 'Trabb': '特拉布',
         'Camilla': '卡米拉', 'Sarah': '萨拉', 'Georgiana': '乔治安娜', 'Aged': '老父亲大人',
         'Mike': '迈克', 'Compeyson': '康培生', 'Mrs. Joe': '乔大嫂', 'my sister': '我姐姐|乔大嫂',
         'Mrs. Gargery': '乔大嫂', 'Waldengarver': '沃尔登加弗', 'Bill Barley': '比尔·巴利'}

# 机扫改不了、逐处对照原文手工定的(章, 旧串, 新串)。只认旧串,已改过的再跑不命中。
HAND = [
    # 西式破折号里套着同位说明的,前一截的破折号也得改,否则一截有、一截没有
    (4, c('潘波趣舅舅说——他是个'), c('潘波趣舅舅说,他是个')),
    (4, c('伍普赛先生接话——话没出口'), c('伍普赛先生接话,话没出口')),
    (13, c('乔说——我浑身'), c('乔说,我浑身')),
    (18, c('吃晚饭的时候我说——晚饭是'), c('吃晚饭的时候我说,晚饭是')),
    # 引语以句末标点收尾后再接动作,动作前不该再拖一个破折号
    (8, c('去吧,去吧!”——右手的手指'), c('去吧,去吧!”右手的手指')),
    (18, c('监护人。哦!”——我正要道谢'), c('监护人。哦!”我正要道谢')),
    (24, c('做派。——哦!”——因为我一脸惊讶'), c('做派。——哦!”因为我一脸惊讶')),
    (3, c('而且”——我急于把这个措辞'), c('而且”我急于把这个措辞')),
    (17, c('短草,——就像当年'), c('短草,就像当年')),
    (18, c('条件说完了。”——他虽然叫我'), c('条件说完了。”他虽然叫我')),
    # 接下来的引语里多出的一个“——”(原文的破折号只是恢复引语的记号)
    (18, c('“不过,要是我受托,”贾格斯先生晃着钱包说,“——要是我受托,赠你一笔钱'),
         c('“不过,”贾格斯先生晃着钱包说,“要是我受托,赠你一笔钱')),
    # 跨段引文的头一段里另有一句短引语,机扫认不出,手工去掉段尾闭引号(原文本段未闭合,下一段接着引)
    (42, c('只剩身上这一身,才请得起贾格斯。”'), c('只剩身上这一身,才请得起贾格斯。')),
    # 漏掉提示语 said Wemmick
    (37, c('“只要他不时从报纸上抬起眼,你们就冲他点点头'), c('“只要他不时从报纸上抬起眼,”文米克说,“你们就冲他点点头')),
]


def fix_para(o, z, log, where):
    if '”' not in o:
        return z, None
    n_dash = 0
    def sub(m):
        nonlocal n_dash
        n_dash += 1
        return '”' + m.group(1) + COMMA + '“'
    z2 = DASH.sub(sub, z)
    if n_dash:
        # 提示语前已是逗号/分号,或引语以句末标点收尾:去掉动作前多出来的那个破折号
        z2 = z2.replace(COMMA + '”——', COMMA + '”').replace('；”——', '；”')
        z2 = re.sub(r'([！？。”])”——', r'\1”', z2).replace(COMMA * 2 + '“', COMMA + '“')
        log.append(('破折号→逗号', where, n_dash, ''))
    se, ze = SE.findall(o), ZE.findall(z2)
    if len(se) != len(ze):
        return z2, ('manual', where, len(se), len(ze))
    for i, (_, tag_en, post) in enumerate(se):
        want = TARGET[post]
        m = list(ZE.finditer(z2))[i]
        if m.group(3) == want:
            continue
        names = [v for k, vs in NAMES.items() if k in tag_en for v in vs.split('|')]
        if names and not any(n in m.group(2) for n in names):
            log.append(('name-check 跳过', where, tag_en[:40], m.group(2)[:30]))
            continue
        z2 = z2[:m.start(3)] + want + z2[m.end(3):]
        log.append(('改', where, m.group(2)[-16:], m.group(3) + '→' + want))
    return z2.replace(',', COMMA), None


def main(dry):
    O = json.load(open(os.path.join(ROOT, '..', '..', 'works', '1400', 'original.json'), encoding='utf-8'))
    orig, st = O['paragraphs'], {c['n']: c['i'] for c in O['chapters']}
    log, manual, changed, out, hand, cross = [], [], 0, {}, 0, 0
    for n in range(60):
        paras = json.load(open(os.path.join(ROOT, 'ch%02d.json' % n), encoding='utf-8'))
        for hn, old, new in HAND:
            if hn != n:
                continue
            got = sum(p.count(old) for p in paras)
            if got == 1:
                paras = [p.replace(old, new) for p in paras]; hand += 1
                log.append(('人工', 'ch%02d' % n, old[:24], ''))
            elif got > 1:
                print('人工条目在 ch%02d 命中 %d 次,中止' % (n, got)); return 1
        off = st.get(n, 0)
        for k, z in enumerate(paras):
            z = paras[k] = z.replace(',', COMMA)   # 正文只用全角逗号
            o = orig[off + k]
            if o['h'] or set(o['t']) == {'-'}:
                continue
            z2, m = fix_para(o['t'], z, log, 'ch%02d.%d' % (n, k))
            while COMMA * 2 in z2:          # 破折号改逗号后可能连出两个逗号
                z2 = z2.replace(COMMA * 2, COMMA)
            paras[k] = z2
            if m:
                manual.append(m)
            # 跨段引文(每段以开引号起、原文本段不闭合、下一段又以开引号起):中间各段段尾不加闭引号
            txt, nxt = o['t'], (orig[off + k + 1]['t'] if off + k + 1 < len(orig) else '')
            if (txt.startswith('“') and txt.count('“') == 1 and txt.count('”') == 0 and not txt.endswith('”')
                    and nxt.startswith('“') and z2.endswith('”')):
                z2 = paras[k] = z2[:-1]; cross += 1
                log.append(('跨段引文去闭引号', 'ch%02d.%d' % (n, k), '', ''))
            if z2 != z:
                paras[k] = z2; changed += 1
        out[n] = paras
    for kind in ('人工', '改', '破折号→逗号', '跨段引文去闭引号', 'name-check 跳过'):
        rows = [x for x in log if x[0] == kind]
        print('%s:%s 处' % (kind, sum(x[2] if isinstance(x[2], int) else 1 for x in rows)))
        if dry:
            for x in rows[:400]: print('   ', *x[1:])
    print('事件数不等、需人工看:%d 段(2026-12-09 已逐段看过,剩的都是引号里带句读、嵌套引语等机扫认不出的情形)' % len(manual))
    if dry:
        print('(试跑)将改动段落 %d' % changed); return 0
    for n, paras in out.items():
        with open(os.path.join(ROOT, 'ch%02d.json' % n), 'w', encoding='utf-8') as f:
            json.dump(paras, f, ensure_ascii=False, indent=2); f.write('\n')
    print('已写入,改动段落 %d' % changed)
    return 0


if __name__ == '__main__':
    sys.exit(main('--dry' in sys.argv))
