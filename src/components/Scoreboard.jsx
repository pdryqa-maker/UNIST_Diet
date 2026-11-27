import { Fragment, useEffect, useRef, useState } from 'react';
import { CAFETERIAS, TIMES } from '../lib/menu.js';
import { CATEGORY_KO } from '../lib/nutrition.js';
import { scoreBand } from '../lib/scoring.js';
import { dateLong, fmt0, fmt1 } from '../lib/format.js';
import { MACROS } from '../lib/macros.js';
import MixBar from './MixBar.jsx';

function Caret() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M2.5 5.5 8 11l5.5-5.5" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

function Lineup({ o }) {
  return (
    <div className="lineup">
      <div className="lineup-in">
        <div className="lineup-body">
          <div className="mix-row">
            <MixBar pct={o.energyPct} />
            <p className="mix-legend">
              {MACROS.map((m) => (
                <span key={m.key}>
                  <span className="key" style={{ background: `var(--m-${m.key})` }} aria-hidden="true" />
                  {m.ko} {fmt0(o.energyPct[m.key])}%
                </span>
              ))}
              <span>에너지 기준</span>
            </p>
          </div>
          <table className="lines">
            <thead>
              <tr>
                <th scope="col">메뉴별 추정 · 분류 규칙</th>
                <th scope="col">kcal</th>
                <th scope="col">탄수화물</th>
                <th scope="col">단백질</th>
                <th scope="col">지방</th>
                <th scope="col">당류</th>
              </tr>
            </thead>
            <tbody>
              {o.items.map((i, idx) => {
                const rule = `${CATEGORY_KO[i.cat] ?? i.cat} · ${i.parts.length ? i.parts.map((p) => p.rule).join(' + ') : i.rule}`;
                return (
                  <tr key={idx} className={i.implied ? 'implied' : undefined}>
                    <td>
                      <div className="item">
                        <span className="name">{i.name}</span>
                        {i.refill && <span className="refill">무제한</span>}
                        <span className="rule" title={rule}>
                          {rule}
                        </span>
                      </div>
                    </td>
                    <td>{fmt0(i.kcal)}</td>
                    <td>{fmt1(i.carb)}</td>
                    <td>{fmt1(i.protein)}</td>
                    <td>{fmt1(i.fat)}</td>
                    <td>{fmt1(i.sugar)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="calib">
            {o.kcalSource === 'official'
              ? `메뉴 추정 합계 ${fmt0(o.estKcal)}kcal을 식당 공시 ${fmt0(o.officialKcal)}kcal에 맞춰 ×${o.factor.toFixed(2)} 보정한 값입니다.`
              : `공시 칼로리가 없어 전체 보정계수 중앙값 ×${o.factor.toFixed(2)}를 적용한 값입니다.`}
          </p>
        </div>
      </div>
    </div>
  );
}

const G_LABELS = [...MACROS.map((m) => m.short), '당'];

/** 급식표의 세로 칸 하나: 머리(순위·식당·점수) / 메뉴 / kcal / 탄·단·지·당. 칸 전체가 펼침 버튼이다. */
function Column({ o, rank, col, isBest, open, onToggle }) {
  const caf = CAFETERIAS[o.cafeteria];
  const n = o.nutrients;
  const band = scoreBand(o.score);
  const scoreText = fmt1(o.score);
  return (
    <button
      type="button"
      className={`mb-col${open ? ' is-open' : ''}`}
      style={{ '--col': col }}
      aria-expanded={open}
      aria-controls="lineup"
      onClick={onToggle}
    >
      <span className="mb-head">
        <span className="mb-who">
          <span className="rank">
            {rank}
            <span className="sr-only">위</span>
          </span>
          <span className="mb-name">
            {caf.ko}
            <Caret />
          </span>
        </span>
        <span className="who-meta">
          <span>
            {o.variant}
            {o.title ? ` · ${o.title}` : ''}
          </span>
          {isBest && <span className="pick">추천</span>}
        </span>
        <span className={`mb-score${scoreText.length > 3 ? ' is-wide' : ''}`} title={`${scoreText}점 · ${band.ko}`}>
          {scoreText}
          <span className="sr-only">점, {band.ko}</span>
        </span>
      </span>
      <span className="mb-menu">
        {o.items
          .filter((i) => !i.implied)
          .map((i, k) => (
            <span key={k} className="mb-item">
              {i.name}
              {i.refill && <span className="refill">무제한</span>}
            </span>
          ))}
      </span>
      <span className="mb-kcal" data-label="kcal">
        <span className="v">{fmt0(n.kcal)}</span>
        {o.kcalSource !== 'official' && <span className="est">추정</span>}
      </span>
      <span className="mb-g">
        {[n.carb, n.protein, n.fat, n.sugar].map((v, k) => (
          <span key={k} className="v" data-label={G_LABELS[k]}>
            {fmt0(v)}
          </span>
        ))}
      </span>
    </button>
  );
}

/**
 * 한 끼의 급식표. 식단마다 세로 칸 하나이고, 칸 머리에 선택한 목적의 점수가 있다.
 * 칸을 누르면 아래에 메뉴별 추정 기록이 펼쳐진다. 태블릿 폭 이상에서는 처음에 1위 행이 펼쳐져 있고,
 * 펼친 기록이 화면 한 장을 넘는 휴대폰 폭에서는 식단끼리의 비교가 먼저 보이도록 모두 접어 둔다.
 * (부모가 key로 날짜·끼니를 넘겨, 끼니가 바뀌면 펼침 상태가 초기화된다.)
 */
const WIDE = '(min-width: 720px)';

// 친구들용 주소(?friends)에서만: 점수 4.0 이하(💀)·7.0 이상(👑) 칸에 스티커가 붙고, 누르면 public/friends/의 사진이 무작위로 튀어나온다.
const FRIENDS = new URLSearchParams(window.location.search).has('friends');
const BAD_SCORE = 4;
const GOOD_SCORE = 7;
const BAD_PHOTOS = Array.from({ length: 13 }, (_, i) => `${i + 1}`);
const GOOD_PHOTOS = Array.from({ length: 9 }, (_, i) => `good-${i + 1}`);
const shuffled = (names) => names.map((n) => `${import.meta.env.BASE_URL}friends/${n}.jpg`).sort(() => Math.random() - 0.5);

function stickerFor(o, i, photos) {
  if (!photos) return null;
  if (o.score <= BAD_SCORE) return { icon: '💀', kind: 'bad', src: photos.bad[i % photos.bad.length] };
  if (o.score >= GOOD_SCORE) return { icon: '👑', kind: 'good', src: photos.good[i % photos.good.length] };
  return null;
}

/** 해골 효과음: 파일 없이 Web Audio로 만든다. "쾅"(잡음) + 낮게 떨어지는 톱니파. 누르는 순간에만 울린다. */
function playDoom() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const tone = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(330, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + 1.1);
  tone.gain.setValueAtTime(0.0001, t);
  tone.gain.exponentialRampToValueAtTime(0.25, t + 0.03);
  tone.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  osc.connect(tone).connect(ctx.destination);
  const noise = ctx.createBufferSource();
  noise.buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.45), ctx.sampleRate);
  const d = noise.buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const boom = ctx.createGain();
  boom.gain.value = 0.35;
  noise.connect(boom).connect(ctx.destination);
  osc.onended = () => ctx.close();
  osc.start(t);
  noise.start(t);
  osc.stop(t + 1.2);
}

/** 왕관 효과음: 도-미-솔-도 팡파르 뒤에 반짝이는 높은 소리. */
function playFanfare() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const t = ctx.currentTime;
  const note = (type, freq, at, len, vol) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(g).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + len);
  };
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note('triangle', f, t + i * 0.11, i === 3 ? 0.7 : 0.16, 0.3));
  for (let k = 0; k < 6; k++) note('sine', 1800 + Math.random() * 1700, t + 0.45 + k * 0.06, 0.12, 0.08);
  setTimeout(() => ctx.close(), 1600);
}

/** 튀어나오는 사진. 바깥이나 사진을 누르거나 Esc로 닫는다. 해골은 빨갛게 번쩍이며 흔들리고, 왕관은 금빛으로 반짝이며 튄다. */
function PhotoPop({ src, kind, onClose }) {
  const ref = useRef(null);
  // React 18은 dialog의 close 이벤트를 onClose로 넘겨주지 않아 직접 듣는다 (Esc·클릭 모두 close로 모인다).
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal(); // 개발 모드(StrictMode)는 effect를 두 번 돌린다
    dialog.addEventListener('close', onClose);
    return () => dialog.removeEventListener('close', onClose);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- onClose는 setState라 처음 것으로 충분하다
  return (
    <dialog ref={ref} className={`pop is-${kind}`} onClick={onClose}>
      <img src={src} alt="" />
    </dialog>
  );
}

export default function Scoreboard({ options, date, time, best, goalKo }) {
  const [openId, setOpenId] = useState(() => (window.matchMedia(WIDE).matches ? (best?.id ?? null) : null));
  // 끼니가 바뀌면(부모가 key로 다시 마운트) 사진 순서도 새로 섞는다. 같은 끼니 안에서는 칸마다 다른 사진.
  const [photos] = useState(() => (FRIENDS ? { bad: shuffled(BAD_PHOTOS), good: shuffled(GOOD_PHOTOS) } : null));
  const [pop, setPop] = useState(null);
  const hasChoice = options.length > 1;

  return (
    <section className="board" aria-labelledby="board-title">
      <div className="board-head">
        <h1 id="board-title">
          {date ? dateLong(date) : ''} {TIMES[time]?.ko}
        </h1>
        {options.length > 0 && (
          <p>
            식단 {options.length}개{hasChoice ? ` · ${goalKo} 점수 높은 순` : ''}
          </p>
        )}
        <p className="board-note">영양은 메뉴명 기반 추정치 · UNIST 비공식 서비스</p>
      </div>

      {options.length ? (
        <div className="mb" style={{ '--n': options.length }}>
          <span className="mb-label" style={{ gridRow: 2 }}>
            메뉴
          </span>
          <span className="mb-label" style={{ gridRow: 3 }}>
            kcal
          </span>
          <span className="mb-label" style={{ gridRow: 4 }}>
            탄단지당 g
          </span>
          {options.map((o, i) => {
            const sticker = stickerFor(o, i, photos);
            return (
              <Fragment key={o.id}>
                <Column
                  o={o}
                  rank={i + 1}
                  col={i + 2}
                  isBest={hasChoice && best?.id === o.id}
                  open={openId === o.id}
                  onToggle={() => setOpenId((cur) => (cur === o.id ? null : o.id))}
                />
                {sticker && (
                  <button
                    type="button"
                    className="mb-sticker"
                    style={{ '--col': i + 2 }}
                    onClick={() => {
                      (sticker.kind === 'bad' ? playDoom : playFanfare)();
                      setPop(sticker);
                    }}
                    aria-label="사진 보기"
                  >
                    {sticker.icon}
                  </button>
                )}
                {openId === o.id && (
                  <div className="mb-lineup" id="lineup">
                    <Lineup o={o} />
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      ) : (
        <p className="empty">
          <b>이 끼니에는 운영하는 식당이 없습니다.</b>
          위에서 다른 요일이나 끼니를 골라 보세요.
        </p>
      )}
      {pop && <PhotoPop src={pop.src} kind={pop.kind} onClose={() => setPop(null)} />}
    </section>
  );
}
