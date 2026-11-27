// 스냅샷을 분석해 콘솔에 요약한다 (분석 로직 점검용).
// 사용: node scripts/report.mjs [--unmatched] [--items]

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CAFETERIA_ORDER, CAFETERIAS, TIME_ORDER, flattenWeeks, kstToday, weekStartOf } from '../src/lib/menu.js';
import { analyzeAll, estimateItem } from '../src/lib/nutrition.js';
import { PROFILE_ORDER, mean, scoreOptions } from '../src/lib/scoring.js';

// 무제한 배식 판정 (사용자 확인): 고기 요리·수육·해물·마파두부·카레, 탕수육·강정, 미트볼·완자·폭찹, 소시지·햄, 순대,
// 두부·계란 반찬, 덮밥은 무제한. 함박·떡갈비·너비아니, 돈까스, 너겟, 생선구이, 오븐 닭구이, 국·탕·찌개는 정량.
for (const n of ['제육볶음', '돼지김치찜', '불고기', '카레', '수육', '마파두부', '오징어볶음', '닭살계란찜', '닭살당면볶음', '레몬크림탕수육',
  '돈육바베큐폭찹', '미트볼야채볶음', '해물완자조림', '캠핑소시지야채볶음', '순대야채볶음', '양념두부조림', '계란야채스크램블', '제육덮밥'])
  assert.equal(estimateItem(n).refill, true, n);
for (const n of ['함박스테이크', '함박스테이크조림', '너비아니구이', '닭다리구이', '순살오븐닭구이', '돈까스', '치킨너겟&칠리S', '삼치구이',
  '소고기육개장', '돼지김치찌개', '후랑크바', '김말이깐풍기강정'])
  assert.equal(estimateItem(n).refill, false, n);
// 고기가 조금 든 반찬(어묵·건새우·젓갈·전)과 개수 메뉴는 "고기 1인분 더"가 아니다.
for (const n of ['닭살어묵볶음', '건새우마늘종볶음', '오징어젓무무침', '해물김치전', '언양식떡불고기1EA', '언양식떡불고기']) assert.equal(estimateItem(n).refill, false, n);
assert.equal(estimateItem('닭살볶음').refill, true);
// '오리엔탈'은 드레싱이지 오리고기가 아니다.
assert.notEqual(estimateItem('오리엔탈부추무침').rule, '오리 요리');
assert.equal(estimateItem('훈제오리야채볶음').rule, '오리 요리');
// '고갈비'는 고등어, '불닭st.'은 맛 이름이다.
assert.equal(estimateItem('고갈비양념구이').rule, '생선구이');
assert.equal(estimateItem('불닭st.양념순두부').rule, '두부 요리');

const args = new Set(process.argv.slice(2));
const snap = JSON.parse(await readFile(new URL('../public/data/menus.json', import.meta.url), 'utf8'));
const flat = flattenWeeks(snap.weeks);
const { options: analyzed, fallbackFactor } = analyzeAll(flat);
const thisWeek = weekStartOf(kstToday());
const { options, baselines } = scoreOptions(analyzed, thisWeek);

const f1 = (x) => (x == null ? '-' : x.toFixed(1));
console.log(`weeks: ${Object.keys(snap.weeks).length}, options: ${options.length}, fallback factor: ${fallbackFactor.toFixed(2)}`);

const allItems = options.flatMap((o) => o.items.filter((i) => !i.implied));
const unmatched = allItems.filter((i) => !i.matched);
console.log(`menu items: ${allItems.length}, rule coverage: ${(100 - (unmatched.length / allItems.length) * 100).toFixed(1)}%`);
const factors = options.filter((o) => o.rawFactor != null).map((o) => o.rawFactor);
console.log(`residual-filled options: ${options.filter((o) => o.residualKcal > 1).length}`);
console.log(`calibration factor: min ${Math.min(...factors).toFixed(2)} / mean ${mean(factors).toFixed(2)} / max ${Math.max(...factors).toFixed(2)}`);

for (const t of TIME_ORDER) {
  const b = baselines[t];
  if (!b) continue;
  // 목적마다 기준 기간 평균 5.0 · 표준편차 2.0 (0~10 자르기 때문에 약간 작을 수 있다)
  const base = options.filter((o) => o.time === t && (b.usedFallback || o.date < thisWeek));
  const goals = PROFILE_ORDER.map((p) => {
    const xs = base.map((o) => o.scores[p]);
    const m = mean(xs);
    const sd = Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
    assert(Math.abs(m - 5) < 0.1 && Math.abs(sd - 2) < 0.15, `${t} ${p}: mean ${m.toFixed(2)} sd ${sd.toFixed(2)}`);
    return `${p} ${m.toFixed(2)}±${sd.toFixed(2)}`;
  });
  console.log(`baseline ${t}: n=${b.n} ${b.from}~${b.to}${b.usedFallback ? ' (fallback: all)' : ''} | ${goals.join(' ')}`);
}

console.log('\n== by cafeteria / variant (all weeks)');
const groups = {};
for (const o of options) (groups[`${o.cafeteria} ${o.variant} ${o.time}`] ??= []).push(o);
for (const [k, list] of Object.entries(groups).sort()) {
  const m = (fn) => mean(list.map(fn));
  console.log(
    `${k.padEnd(28)} n=${String(list.length).padStart(3)} score ${PROFILE_ORDER.map((p) => f1(m((o) => o.scores[p]))).join('/')}  kcal ${m((o) => o.nutrients.kcal).toFixed(0)}  ` +
      `C ${m((o) => o.nutrients.carb).toFixed(0)}g P ${m((o) => o.nutrients.protein).toFixed(0)}g F ${m((o) => o.nutrients.fat).toFixed(0)}g S ${m((o) => o.nutrients.sugar).toFixed(0)}g  ` +
      `P% ${f1(m((o) => o.energyPct.protein))} F% ${f1(m((o) => o.energyPct.fat))} C% ${f1(m((o) => o.energyPct.carb))}`,
  );
}

console.log('\n== this week by cafeteria');
for (const c of CAFETERIA_ORDER) {
  const list = options.filter((o) => o.cafeteria === c && o.weekStart === thisWeek);
  console.log(`${CAFETERIAS[c].ko}: n=${list.length} avg score ${PROFILE_ORDER.map((p) => `${p} ${f1(mean(list.map((o) => o.scores[p])))}`).join(' ')}`);
}

if (args.has('--unmatched')) {
  const counts = {};
  for (const i of unmatched) counts[i.name] = (counts[i.name] ?? 0) + 1;
  console.log('\n== unmatched');
  console.log(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${c} ${n}`).join('\n'));
}
if (args.has('--items')) {
  const seen = new Map();
  for (const i of allItems) if (!seen.has(i.name)) seen.set(i.name, i);
  console.log('\n== item → rule');
  for (const i of seen.values()) console.log(`${i.name} → ${i.parts.map((p) => p.rule).join(' + ')}`);
}
