/**
 * copyright.js — 公版判定规则引擎
 *
 * 依据 docs/public-domain-sources.md §4(截至 2026 年的规则):
 *   美国:出版后 95 年 → 出版年 ≤ 当年-96 为公版(2026 年即 ≤1930)
 *   中国:作者卒后 50 年 → 卒年 ≤ 当年-51 为公版
 *   欧盟:作者卒后 70 年(参考;法国战时延长等特例未计入)
 *   日本:2018 年起卒后 70 年,不溯及 → 1967 年及以前去世者仍按旧法已公版
 *   加拿大:2022 年起卒后 70 年,不溯及 → 1971 年及以前去世者仍公版
 *
 * 本站口径(reword 决策):取"美国 ∩ 中国"。
 *
 * 注意:这里只按卒年与出版年做机械计算。译者的权利、 digitized 版本的许可、
 * 平台使用规约需另行核验,不在本引擎范围内。
 */
'use strict';

const JP_OLD_LAW_LAST_DEATH = 1967;
const CA_OLD_LAW_LAST_DEATH = 1971;

function evaluate({ deathYear, pubYear }, nowYear = new Date().getFullYear()) {
  const out = { checkedYear: nowYear };

  out.us =
    pubYear == null
      ? { status: 'unknown', basis: '缺少出版年' }
      : pubYear <= nowYear - 96
      ? { status: 'pd', basis: `出版年 ${pubYear} ≤ ${nowYear - 96}`, pdYear: pubYear + 96 }
      : { status: 'protected', basis: `出版年 ${pubYear} > ${nowYear - 96}`, pdYear: pubYear + 96 };

  const byLife = (years, name) =>
    deathYear == null
      ? { status: 'unknown', basis: '缺少作者卒年' }
      : deathYear + years + 1 <= nowYear
      ? { status: 'pd', basis: `作者卒年 ${deathYear},${name}卒后 ${years} 年`, pdYear: deathYear + years + 1 }
      : { status: 'protected', basis: `作者卒年 ${deathYear},${name}卒后 ${years} 年`, pdYear: deathYear + years + 1 };

  out.cn = byLife(50, '中国');
  out.eu = byLife(70, '欧盟');
  out.ca =
    deathYear == null
      ? { status: 'unknown', basis: '缺少作者卒年' }
      : deathYear <= CA_OLD_LAW_LAST_DEATH
      ? { status: 'pd', basis: `作者卒年 ${deathYear},加拿大旧法下已公版`, pdYear: deathYear + 51 }
      : byLife(70, '加拿大');
  out.jp =
    deathYear == null
      ? { status: 'unknown', basis: '缺少作者卒年' }
      : deathYear <= JP_OLD_LAW_LAST_DEATH
      ? { status: 'pd', basis: `作者卒年 ${deathYear},日本旧法(卒后 50 年)下已公版`, pdYear: deathYear + 51 }
      : byLife(70, '日本');

  const list = [out.us, out.cn];
  if (list.some((x) => x.status === 'unknown')) {
    out.status = 'unknown';
    out.basis = '信息不全,无法判定';
  } else if (list.every((x) => x.status === 'pd')) {
    out.status = 'pd';
    out.basis = `${out.us.basis};${out.cn.basis}`;
  } else {
    out.status = 'protected';
    out.basis = [out.us, out.cn].filter((x) => x.status !== 'pd').map((x) => x.basis).join(';');
  }
  out.availableYear = list.every((x) => Number.isInteger(x.pdYear)) ? Math.max(out.us.pdYear, out.cn.pdYear) : null;
  return out;
}

module.exports = { evaluate };
