// 목적별 적합도 점수 (0.0 ~ 10.0)
//
// 1) 식단마다 목적(PROFILES)의 지표를 계산한다.
// 2) 지표마다 "이전 식단(기준 기간)"의 같은 식사시간(아침/점심/저녁) 분포로 z-점수를 내고,
//    부호를 맞춰 가중합한 값을 원점수로 쓴다.
// 3) 원점수를 다시 기준 기간 분포로 표준화해 5 + 2·z 로 옮긴다.
//    → 목적마다 기준 기간의 평균 식단 = 5.0점, 표준편차 = 2점. 0~10으로 자르고 소수점 한 자리로 반올림.
//
// 같은 식사시간끼리 비교하는 이유: 아침은 기숙사식당만 운영하고 구성도 달라 점심·저녁과 섞으면 왜곡된다.
//
// 가중치 근거 (정확한 수치는 판단값, 순서는 문헌):
//  - 벌크업: 단백질 한 끼 0.4–0.55 g/kg·20–40 g 권장(Schoenfeld 2018, ISSN 2017), 많을수록 반응이 큼(Trommelen 2023).
//    잉여 에너지는 300–500 kcal/일이면 충분하고 과잉은 지방으로 감(Larson-Meyer 2022, Helms 2023).
//    칼로리는 추가밥으로 채울 수 있고 데이터상 탄수화물 g과 r≈0.8이라 단백질보다 낮게 둔다.
//  - 혈당관리: 식후 혈당은 탄수화물 양 × GI로 ~90% 설명(Wolever 2006). GI 대신 당류 비율, 단백질은 대량일 때만 소폭(Meng 2017).

// 무제한 배식 메뉴는 1인분을 더 퍼 간다고 본다 (벌크업 점수에만 반영).
export const REFILL_SERVINGS = 1;

const kcal = { key: 'kcal', label: '칼로리', get: (o) => o.nutrients.kcal, unit: 'kcal' };
const sugarPct = { key: 'sugar', label: '당류 비율', get: (o) => o.energyPct.sugar, unit: '%' };

export const PROFILES = {
  diet: {
    ko: '다이어트',
    features: [
      { ...kcal, weight: 0.35, dir: -1 },
      { key: 'protein', label: '단백질 비율', weight: 0.3, dir: 1, get: (o) => o.energyPct.protein, unit: '%' },
      { ...sugarPct, weight: 0.2, dir: -1 },
      { key: 'fat', label: '지방 비율', weight: 0.15, dir: -1, get: (o) => o.energyPct.fat, unit: '%' },
    ],
  },
  bulk: {
    ko: '벌크업',
    features: [
      { key: 'protein', label: '단백질(무제한 1인분 추가)', weight: 0.45, dir: 1, get: (o) => o.nutrients.protein + REFILL_SERVINGS * o.refill.protein, unit: 'g' },
      { key: 'kcal', label: '칼로리(무제한 1인분 추가)', weight: 0.35, dir: 1, get: (o) => o.nutrients.kcal + REFILL_SERVINGS * o.refill.kcal, unit: 'kcal' },
      { ...sugarPct, weight: 0.2, dir: -1 },
    ],
  },
  glucose: {
    ko: '혈당관리',
    features: [
      { key: 'carb', label: '탄수화물', weight: 0.55, dir: -1, get: (o) => o.nutrients.carb, unit: 'g' },
      { ...sugarPct, weight: 0.3, dir: -1 },
      { key: 'protein', label: '단백질', weight: 0.15, dir: 1, get: (o) => o.nutrients.protein, unit: 'g' },
    ],
  },
};
export const PROFILE_ORDER = ['diet', 'bulk', 'glucose'];

const MIN_BASELINE = 20;

const stats = (xs) => {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1)) || 1;
  return { mean, sd, n };
};

const rawScore = (o, features, featStats) =>
  features.reduce((acc, f) => acc + f.weight * f.dir * ((f.get(o) - featStats[f.key].mean) / featStats[f.key].sd), 0);

export const clampScore = (x) => Math.round(Math.min(10, Math.max(0, x)) * 10) / 10;

/**
 * @param options analyzeAll()로 영양 분석이 끝난 옵션들
 * @param baselineEnd 이 날짜(미포함) 이전 식단을 기준 기간으로 쓴다 (보통 이번 주 월요일)
 * @returns options: 각 옵션에 scores = { diet, bulk, glucose } / baselines: 식사시간별 기준 기간 정보
 */
export function scoreOptions(options, baselineEnd) {
  const byTime = {};
  for (const o of options) (byTime[o.time] ??= []).push(o);

  const baselines = {};
  const scored = [];
  for (const [time, list] of Object.entries(byTime)) {
    let base = list.filter((o) => o.date < baselineEnd);
    const usedFallback = base.length < MIN_BASELINE;
    if (usedFallback) base = list;

    baselines[time] = {
      n: base.length,
      from: base[0]?.date,
      to: base[base.length - 1]?.date,
      usedFallback,
      kcal: stats(base.map((o) => o.nutrients.kcal)).mean,
      proteinPct: stats(base.map((o) => o.energyPct.protein)).mean,
    };

    const scorers = PROFILE_ORDER.map((p) => {
      const { features } = PROFILES[p];
      const featStats = Object.fromEntries(features.map((f) => [f.key, stats(base.map(f.get))]));
      const rawStats = stats(base.map((o) => rawScore(o, features, featStats)));
      return [p, (o) => clampScore(5 + 2 * ((rawScore(o, features, featStats) - rawStats.mean) / rawStats.sd))];
    });
    for (const o of list) scored.push({ ...o, scores: Object.fromEntries(scorers.map(([p, score]) => [p, score(o)])) });
  }
  return { options: scored, baselines };
}

export function scoreBand(score) {
  if (score >= 7) return { key: 'great', ko: '매우 적합', icon: '▲▲' };
  if (score >= 5.5) return { key: 'good', ko: '적합', icon: '▲' };
  if (score > 4.5) return { key: 'avg', ko: '보통', icon: '●' };
  if (score > 3) return { key: 'meh', ko: '주의', icon: '▼' };
  return { key: 'bad', ko: '부적합', icon: '▼▼' };
}

export const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
