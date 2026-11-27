// 휴대폰용 앱 화면 (?app). 메인 대시보드와 같은 데이터·점수를 쓰고 화면만 다르다.
// 오늘 탭: 지금 끼니 추천 → 요일 → 끼니 → 식당 카드(누르면 아래에서 상세가 올라온다). 이번 주 탭: 요일별 평균 점수와 식당 순위.
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadDataset } from '../lib/dataset.js';
import { bestOf, byCafeteria, weekDates } from '../lib/aggregate.js';
import { CAFETERIAS, CAFETERIA_ORDER, TIME_ORDER, TIMES, addDays, currentMealTime, weekStartOf } from '../lib/menu.js';
import { PROFILE_ORDER, PROFILES, mean, scoreBand } from '../lib/scoring.js';
import { dayLabel, fmt0, fmt1 } from '../lib/format.js';
import './app.css';

// 점수 구간 → 색 이름. 색만으로 전하지 않도록 언제나 숫자·구간 이름과 함께 쓴다.
const TONE = { great: 'good', good: 'good', avg: 'mid', meh: 'bad', bad: 'bad' };
const toneOf = (score) => TONE[scoreBand(score).key];

const savedGoal = () => {
  const g = window.localStorage.getItem('goal');
  return g in PROFILES ? g : 'diet';
};

const monthDay = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${dayLabel(iso).dow}요일`;
};

const dishes = (o) => o.items.filter((i) => !i.implied);

function Ring({ score, size = 96, stroke = 9 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg className={`ma-ring is-${toneOf(score)}`} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="ma-track" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        strokeWidth={stroke}
        className="ma-arc"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - score / 10)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

function ScorePill({ score }) {
  const band = scoreBand(score);
  return (
    <span className={`ma-pill is-${toneOf(score)}`}>
      <b>{fmt1(score)}</b>
      {band.ko}
    </span>
  );
}

function Segmented({ label, items, value, onChange }) {
  return (
    <div className="ma-seg" role="group" aria-label={label}>
      {items.map((it) => (
        <button key={it.key} type="button" aria-pressed={it.key === value} disabled={it.disabled} onClick={() => onChange(it.key)}>
          {it.ko}
        </button>
      ))}
    </div>
  );
}

function GoalPicker({ goal, onGoal }) {
  return <Segmented label="목적" items={PROFILE_ORDER.map((p) => ({ key: p, ko: PROFILES[p].ko }))} value={goal} onChange={onGoal} />;
}

/** 아래에서 올라오는 식단 상세. 바깥을 누르거나 닫기·Esc로 닫는다. */
function Sheet({ o, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d.open) d.showModal(); // 개발 모드(StrictMode)는 effect를 두 번 돌린다
    d.querySelector('h2').focus(); // 첫 포커스는 닫기 버튼이 아니라 제목에
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- onClose는 setState라 처음 것으로 충분하다
  const n = o.nutrients;
  const pct = o.energyPct;
  return (
    <dialog ref={ref} className="ma-sheet" aria-labelledby="sheet-title" onClick={(e) => e.target === ref.current && onClose()}>
      <div className="ma-sheet-in">
        <span className="ma-grip" aria-hidden="true" />
        <div className="ma-sheet-head">
          <div>
            <h2 id="sheet-title" tabIndex={-1}>
              {CAFETERIAS[o.cafeteria].ko}
            </h2>
            <p>
              {o.variant}
              {o.title ? `, ${o.title}` : ''}
            </p>
          </div>
          <ScorePill score={o.score} />
        </div>
        <dl className="ma-stats">
          <div>
            <dt>칼로리</dt>
            <dd>
              {fmt0(n.kcal)}
              <small>kcal</small>
            </dd>
          </div>
          <div>
            <dt>탄수화물</dt>
            <dd>
              {fmt0(n.carb)}
              <small>g</small>
            </dd>
          </div>
          <div>
            <dt>단백질</dt>
            <dd>
              {fmt0(n.protein)}
              <small>g</small>
            </dd>
          </div>
          <div>
            <dt>지방</dt>
            <dd>
              {fmt0(n.fat)}
              <small>g</small>
            </dd>
          </div>
        </dl>
        <div
          className="ma-mix"
          role="img"
          aria-label={`에너지 구성 탄수화물 ${fmt0(pct.carb)}%, 단백질 ${fmt0(pct.protein)}%, 지방 ${fmt0(pct.fat)}%`}
        >
          <span className="ma-carb" style={{ flexGrow: pct.carb }} />
          <span className="ma-protein" style={{ flexGrow: pct.protein }} />
          <span className="ma-fat" style={{ flexGrow: pct.fat }} />
        </div>
        <p className="ma-mix-legend" aria-hidden="true">
          <span className="ma-carb">탄수화물 {fmt0(pct.carb)}%</span>
          <span className="ma-protein">단백질 {fmt0(pct.protein)}%</span>
          <span className="ma-fat">지방 {fmt0(pct.fat)}%</span>
        </p>
        <ul className="ma-dishes">
          {dishes(o).map((i, k) => (
            <li key={k}>
              <span className="ma-name">
                {i.name}
                {i.refill && <span className="ma-tag">무제한</span>}
              </span>
              <span className="ma-num">{fmt0(i.kcal)} kcal</span>
              <span className="ma-num">단 {fmt1(i.protein)}g</span>
            </li>
          ))}
        </ul>
        <p className="ma-note">
          {o.kcalSource === 'official' ? 'kcal은 식당 공시값이고, ' : 'kcal은 추정값이고, '}
          영양소는 메뉴 이름으로 추정했습니다. UNIST 공식 서비스가 아닙니다.
        </p>
        <button type="button" className="ma-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </dialog>
  );
}

function MealCard({ o, onOpen }) {
  const list = dishes(o);
  const shown = list.slice(0, 4);
  return (
    <button type="button" className="ma-card" onClick={onOpen}>
      <span className="ma-card-head">
        <span>
          <b>{CAFETERIAS[o.cafeteria].ko}</b>
          <span className="ma-sub">{o.variant}</span>
        </span>
        <ScorePill score={o.score} />
      </span>
      <span className="ma-chips">
        {shown.map((i, k) => (
          <span key={k} className="ma-chip">
            {i.name}
          </span>
        ))}
        {list.length > shown.length && <span className="ma-chip ma-more">+{list.length - shown.length}</span>}
      </span>
      <span className="ma-card-foot">
        <span>
          <b>{fmt0(o.nutrients.kcal)}</b> kcal
        </span>
        <span>
          단백질 <b>{fmt0(o.nutrients.protein)}</b>g
        </span>
        <span>
          탄수 <b>{fmt0(o.nutrients.carb)}</b>g
        </span>
      </span>
    </button>
  );
}

const Chevron = ({ dir }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d={dir === 'prev' ? 'M10 3 5 8l5 5' : dir === 'next' ? 'M6 3l5 5-5 5' : 'M3.5 6 8 10.5 12.5 6'} />
  </svg>
);

// 끼니 하나를 "날짜-끼니순서"로 비교한다 (예: 2026-11-27-1 = 그날 점심).
const slotKey = (d, t) => `${d}-${TIME_ORDER.indexOf(t)}`;

/** 이 끼니에 문을 닫은 식당이 가장 가까이 연 끼니. 같은 끼니(점심이면 점심)를 먼저 찾고, 없으면 아무 끼니. 다음이 없으면 지난 것. */
function nearestOpen(options, caf, date, time) {
  const here = slotKey(date, time);
  const mine = options.filter((o) => o.cafeteria === caf);
  const same = mine.filter((o) => o.time === time);
  const pool = same.length ? same : mine;
  const keyed = pool.map((o) => [slotKey(o.date, o.time), o]);
  const after = keyed.filter(([k]) => k > here).sort(([a], [b]) => a.localeCompare(b))[0];
  const before = keyed.filter(([k]) => k < here).sort(([a], [b]) => b.localeCompare(a))[0];
  return (after ?? before)?.[1] ?? null;
}

function TodayTab({ ds, options, goal, onGoal }) {
  const first = ds.weekStarts[0];
  const last = addDays(ds.weekStarts.at(-1), 6);
  const [date, setDate] = useState(() => {
    const today = options.some((o) => o.date === ds.today);
    return today
      ? ds.today
      : (options
          .filter((o) => o.weekStart === ds.weekStarts.at(-1))
          .map((o) => o.date)
          .sort()[0] ?? ds.today);
  });
  const week = weekStartOf(date);
  const weekOpts = options.filter((o) => o.weekStart === week);
  const dates = weekDates(week);
  const withMeals = new Set(weekOpts.map((o) => o.date));
  // 주를 넘기면 같은 요일로 간다. 그 요일에 식단이 없으면 그 주의 첫 식단 날로.
  const moveWeek = (n) => {
    const target = addDays(date, 7 * n);
    const opts = options.filter((o) => o.weekStart === weekStartOf(target));
    setDate(opts.some((o) => o.date === target) ? target : (opts.map((o) => o.date).sort()[0] ?? target));
  };
  const dayOpts = weekOpts.filter((o) => o.date === date);
  const times = new Set(dayOpts.map((o) => o.time));
  const [wantedTime, setTime] = useState(() => currentMealTime());
  const time = times.has(wantedTime) ? wantedTime : (TIME_ORDER.find((t) => times.has(t)) ?? wantedTime);
  const slot = dayOpts.filter((o) => o.time === time).sort((a, b) => b.score - a.score);
  const best = bestOf(slot);
  // 이 끼니에 없는 식당도 "쉬어요" 카드로 보여 줘서, 메뉴가 빠진 게 아니라 문을 닫았다는 걸 알린다.
  const closed = CAFETERIA_ORDER.filter((c) => !slot.some((o) => o.cafeteria === c));
  const weekend = [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
  const jumpTo = (o) => {
    setDate(o.date);
    setTime(o.time);
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const [openId, setOpenId] = useState(null);
  const open = slot.find((o) => o.id === openId);
  const isToday = date === ds.today;

  return (
    <>
      <header className="ma-top">
        <p className="ma-brand">UNIST Diet</p>
        {/* 날짜를 누르면 휴대폰 기본 달력이 열린다 (다른 주로 바로 이동) */}
        <label className="ma-datepick">
          {monthDay(date)}
          <Chevron dir="down" />
          <input
            type="date"
            min={first}
            max={last}
            value={date}
            onClick={(e) => e.currentTarget.showPicker?.()}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            aria-label="날짜 고르기"
          />
        </label>
      </header>

      <div className="ma-week">
        <button type="button" className="ma-wk-nav" disabled={week <= first} onClick={() => moveWeek(-1)} aria-label="이전 주">
          <Chevron dir="prev" />
        </button>
        <div className="ma-days" role="group" aria-label="요일">
          {dates.map((d) => (
            <button key={d} type="button" aria-pressed={d === date} disabled={!withMeals.has(d)} onClick={() => setDate(d)}>
              <span>{dayLabel(d).dow}</span>
              <b>{dayLabel(d).md.split('/')[1]}</b>
              {d === ds.today && <i aria-label="오늘" />}
            </button>
          ))}
        </div>
        <button type="button" className="ma-wk-nav" disabled={addDays(week, 6) >= last} onClick={() => moveWeek(1)} aria-label="다음 주">
          <Chevron dir="next" />
        </button>
      </div>

      <h1 className="ma-hello">{isToday ? `${TIMES[time].ko}, 어디서 먹을까요?` : `${monthDay(date)} ${TIMES[time].ko}`}</h1>
      <GoalPicker goal={goal} onGoal={onGoal} />

      {best ? (
        <section className="ma-hero" aria-label={`${TIMES[time].ko} 추천`}>
          <div className="ma-hero-text">
            <p>{PROFILES[goal].ko}에 가장 맞는 곳</p>
            <h2>{CAFETERIAS[best.cafeteria].ko}</h2>
            <p className="ma-sub">
              {best.variant}, {fmt0(best.nutrients.kcal)} kcal, 단백질 {fmt0(best.nutrients.protein)}g
            </p>
            <button type="button" className="ma-hero-btn" onClick={() => setOpenId(best.id)}>
              메뉴 보기
            </button>
          </div>
          <div className="ma-hero-ring">
            <Ring score={best.score} size={112} stroke={11} />
            <span>
              <b>{fmt1(best.score)}</b>점
            </span>
          </div>
        </section>
      ) : (
        <section className="ma-hero is-empty">
          <h2>이 끼니에는 운영하는 식당이 없어요</h2>
          <p className="ma-sub">위에서 다른 날짜를, 아래에서 다른 끼니를 골라 보세요.</p>
        </section>
      )}

      <Segmented
        label="끼니"
        items={TIME_ORDER.map((t) => ({ key: t, ko: TIMES[t].ko, disabled: !times.has(t) }))}
        value={time}
        onChange={setTime}
      />

      <section className="ma-list" aria-label={`${TIMES[time].ko} 식단 ${slot.length}개, 점수 높은 순`}>
        {slot.map((o) => (
          <MealCard key={o.id} o={o} onOpen={() => setOpenId(o.id)} />
        ))}
        {closed.map((c) => {
          const j = nearestOpen(options, c, date, time);
          return (
            <div key={c} className="ma-closed">
              <span>
                <b>{CAFETERIAS[c].ko}</b>
                <span className="ma-sub">{weekend ? '주말에는 쉬어요' : `이 날 ${TIMES[time].ko}에는 운영하지 않아요`}</span>
              </span>
              {j && (
                <button type="button" onClick={() => jumpTo(j)}>
                  {dayLabel(j.date).md} ({dayLabel(j.date).dow}) {TIMES[j.time].ko} 메뉴 보기
                </button>
              )}
            </div>
          );
        })}
      </section>

      {open && <Sheet o={open} onClose={() => setOpenId(null)} />}
    </>
  );
}

function WeekTab({ ds, options, goal, onGoal }) {
  const weekOpts = options.filter((o) => o.weekStart === ds.thisWeek);
  const dates = weekDates(ds.thisWeek);
  const days = dates.map((d) => ({ d, avg: mean(weekOpts.filter((o) => o.date === d).map((o) => o.score)) }));
  const ranking = byCafeteria(weekOpts).sort((a, b) => b.summary.score - a.summary.score);

  return (
    <>
      <header className="ma-top">
        <p className="ma-brand">UNIST Diet</p>
        <p className="ma-date">
          {dayLabel(dates[0]).md} – {dayLabel(dates[6]).md}
        </p>
      </header>
      <h1 className="ma-hello">이번 주 식단은 어땠을까요?</h1>
      <GoalPicker goal={goal} onGoal={onGoal} />

      <section className="ma-panel" aria-labelledby="bars-title">
        <h2 id="bars-title">요일별 평균 점수</h2>
        <p className="ma-sub">그 날 나온 모든 식단의 {PROFILES[goal].ko} 점수 평균이에요. 5.0이 지난 식단 평균입니다.</p>
        <div className="ma-bars">
          {days.map(({ d, avg }) => (
            <div key={d} className={`ma-bar${d === ds.today ? ' is-today' : ''}`}>
              <span className="ma-val">{avg == null ? '' : fmt1(avg)}</span>
              <span className="ma-col">
                {avg != null && <span className={`ma-fill is-${toneOf(avg)}`} style={{ height: `${avg * 10}%` }} />}
              </span>
              <span className="ma-day">{dayLabel(d).dow}</span>
            </div>
          ))}
          <span className="ma-baseline" aria-hidden="true" />
        </div>
      </section>

      <section className="ma-panel" aria-labelledby="rank-title">
        <h2 id="rank-title">식당 순위</h2>
        <ol className="ma-rank">
          {ranking.map(({ key, summary }, i) => (
            <li key={key}>
              <span className="ma-pos">{i + 1}</span>
              <span className="ma-who">
                <b>{CAFETERIAS[key].ko}</b>
                <span className="ma-sub">
                  한 끼 평균 {fmt0(summary.kcal)} kcal, 단백질 {fmt0(summary.protein)}g
                </span>
              </span>
              <ScorePill score={summary.score} />
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

const TABS = [
  { key: 'today', ko: '오늘', icon: 'M4 11.5 12 5l8 6.5V20h-5v-5H9v5H4z' },
  { key: 'week', ko: '이번 주', icon: 'M5 20V11M10 20V6M15 20v-7M20 20V9' },
];

export default function MobileApp() {
  const [ds, setDs] = useState(null);
  const [error, setError] = useState(null);
  const [goal, setGoal] = useState(savedGoal);
  const [tab, setTab] = useState('today');

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#f2f4ec');
    loadDataset()
      .then(setDs)
      .catch((e) => setError(e.message));
  }, []);

  const options = useMemo(() => (ds ? ds.options.map((o) => ({ ...o, score: o.scores[goal] })) : []), [ds, goal]);
  const onGoal = (g) => {
    setGoal(g);
    window.localStorage.setItem('goal', g);
  };

  return (
    <div className="ma">
      <main className="ma-main">
        {error ? (
          <div className="ma-state" role="alert">
            <h1>식단을 불러오지 못했어요</h1>
            <p>네트워크 연결을 확인한 뒤 다시 시도해 주세요. ({error})</p>
            <button type="button" className="ma-close" onClick={() => window.location.reload()}>
              다시 시도
            </button>
          </div>
        ) : !ds ? (
          <div className="ma-state" role="status">
            <p>식단을 불러오는 중이에요</p>
          </div>
        ) : tab === 'today' ? (
          <TodayTab ds={ds} options={options} goal={goal} onGoal={onGoal} />
        ) : (
          <WeekTab ds={ds} options={options} goal={goal} onGoal={onGoal} />
        )}
      </main>
      <nav className="ma-tabs" aria-label="화면">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-current={tab === t.key ? 'page' : undefined} onClick={() => setTab(t.key)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={t.icon} />
            </svg>
            {t.ko}
          </button>
        ))}
      </nav>
    </div>
  );
}
