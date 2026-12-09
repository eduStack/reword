#!/usr/bin/env python3
"""专名候选扫描:从原文里列出大写开头的词组及出现次数,用来建对照表、查漏译名。只读原文,不改任何文件。
用法: python3 names_scan.py [最少出现次数]"""
import json, os, re, sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(os.path.join(HERE, '..', '..', '..', 'works', '1400', 'original.json'), encoding='utf-8'))
text = '\n'.join(p['t'] for p in d['paragraphs'])
cands = re.findall(r"\b([A-Z][a-z]+(?:[ '-][A-Z]?[a-z]+)*)\b", text)
c = Counter(cands)
stop = set('''The A An And But If It In On At As He She I We They You My His Her Their Our Your This That
These Those There Then When What While With For From By Of To Or So No Not Now Here Yes Ah Oh Well Why How
All One Two Three First Last Mr Mrs Miss Dr St Chapter After Before Because Since Until Though Although
However Nevertheless Moreover Indeed Perhaps Sometimes Once Twice Again Still Even Just Only Also Too Very
Much Many Most More Less Least Few Little Such Same Other Another Any Some Every Each Both Either Neither
Its Itself Himself Herself Themselves Ourselves Myself Yourself Good Goodness Lord Heaven Heavens God Dear
Come Go Let Make Take Look See Know Think Say Said Says Tell Told Ask Asked Answer Answered Reply Replied
Return Returned Call Called Keep Kept Put Set Get Got Give Gave Given Do Did Done Does Have Has Had Having
Be Been Being Was Were Is Are Am Will Would Shall Should Can Could May Might Must Ought Need Dare Used New
Old Young Great Long Short High Low Large Small Big Fine Bad Poor Rich Happy Sorry Glad Sure Certain True
Real Whole Full Half Part Place Time Day Night Morning Evening Afternoon Year Years Week Month Hour Hours
Minute Minutes Moment Way Ways Man Men Woman Women Boy Boys Girl Girls Child Children Lady Ladies Gentleman
Gentlemen People Person Thing Things Something Nothing Anything Everything Somebody Nobody Anybody Everybody
House Home Room Door Window Table Chair Fire Hand Hands Head Face Eye Eyes Heart Word Words Name Names Life
World Country Town City Street Road Water River Sea Land Ground Light Dark Black White Red Blue Green Gold
Golden Silver Nice Right Wrong Hard Soft Strong Weak Open Shut Close Closed Dead Alive Late Early Soon Today
Tomorrow Yesterday Tonight Christmas Sunday Monday Tuesday Wednesday Thursday Friday Saturday January
February March April June July August September October November December Yes No Yes Yes Pooh Bah Hah Ha
Oh Oh-h Hum Hem Tch Hush Hist Lo Hark Well Well Well Why Why Now Now Oh Yes Yes Yes'''.split())
least = int(sys.argv[1]) if len(sys.argv) > 1 else 3
out = [(w, n) for w, n in c.most_common(500) if w not in stop and n >= least]
for w, n in out[:180]:
    print(n, w)
