# 목적별 평점 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 다이어트/벌크업/혈당관리 목적별 점수와 단순화한 기록표.

**Architecture:** 메뉴 규칙에 `refill` 표시 → `analyzeOption`이 `o.refill` 합계 → `scoreOptions`가 `PROFILES`마다 표준화해 `o.scores` → `App`이 선택 목적을 `o.score`로 얹어 기존 컴포넌트에 내려보냄.

**Tech Stack:** React 18, Vite 6, Node 24 (`node:assert` — 테스트 러너 없음, `scripts/report.mjs`가 CI에서 실행됨).

**Spec:** `docs/superpowers/specs/2026-11-27-goal-profiles-design.md`

## Global Constraints
- 다이어트 공식·점수는 변경 전과 전 식단 동일.
- 목적 키: `diet`, `bulk`, `glucose` / 표시: `다이어트`, `벌크업`, `혈당관리`. 기본 `diet`, `localStorage` 키 `goal`.
- 무제한 제외 패턴: `/닭다리|닭봉|윙|날개/`. `REFILL_SERVINGS = 1`.

## Review Focus
- 저장된 `goal` 값이 알 수 없는 문자열 → 다이어트로 시작해야 함 (Task 3).
- 공시 칼로리 없는 간편식(보정계수 fallback) → 무제한 합계도 같은 계수로 보정된 값 (Task 1: `o.refill`은 보정 후 item 값 합).
- 휴대폰 폭(≤720px) 기록표 카드 레이아웃에서 삭제한 칸 때문에 빈 자리/깨짐 없음 (Task 3 화면 확인).
- 목적 전환 시 추이 차트·순위·주간표도 바뀜 (Task 3 화면 확인).
- 아침(기숙사 간편식 위주)도 목적별 평균 5.0 유지 (Task 2 assert).

---

### Task 1: 무제한 표시
**Files:** Modify `src/lib/nutrition.js`, `scripts/report.mjs`
**Produces:** `estimateItem(raw).refill: boolean`, `analyzeOption(opt).refill: { protein: number, kcal: number }`

- [ ] `report.mjs`에 assert: `estimateItem('제육볶음'|'돼지김치찜'|'불고기'|'카레'|'수육'|'마파두부'|'오징어볶음').refill === true`, `estimateItem('함박스테이크'|'닭다리구이'|'돈까스'|'제육덮밥'|'돼지김치찌개').refill === false` → 실행해 실패 확인.
- [ ] 규칙 8개에 `{ refill: true }`, `estimateItem`이 `refill: !!rule.refill && !PIECE.test(p.main)` 반환, `analyzeOption`이 보정 후 `refill` item들의 protein·kcal 합을 `refill`로 반환.
- [ ] `npm run report` 통과.

### Task 2: 목적별 점수
**Files:** Modify `src/lib/scoring.js`, `scripts/report.mjs`
**Consumes:** `o.refill`. **Produces:** `PROFILES`, `PROFILE_ORDER`, `scoreOptions(...) → { options: o & { scores: {diet,bulk,glucose} }, baselines: { [time]: { n, from, to, usedFallback, kcal, proteinPct } } }`

- [ ] 변경 전 다이어트 점수 `{id: score}`를 scratchpad에 저장.
- [ ] `PROFILES` (가중치는 spec 그대로), 끼니·목적별 표준화, `contributions`·`z` 삭제.
- [ ] `report.mjs`: 목적·끼니별 기준 기간 평균(|m−5|<0.1)·표준편차(|sd−2|<0.15) assert, 목적별 식당 평균 출력.
- [ ] 저장한 다이어트 점수와 전부 일치 확인.

### Task 3: 화면
**Files:** Modify `src/App.jsx`, `src/components/{Shell,Scoreboard,Notes,Methodology}.jsx`, `src/index.css`, `index.html`, `README.md`
**Consumes:** `PROFILES`, `PROFILE_ORDER`, `o.scores`, `baselines[t].kcal/proteinPct`, `item.refill`

- [ ] `App`: `goal` 상태(localStorage), `options = ds.options.map(o => ({ ...o, score: o.scores[goal] }))`를 view·trend에 사용.
- [ ] `Shell`: 끼니 버튼과 같은 모양의 목적 전환 그룹 (`aria-label="목적"`).
- [ ] `Scoreboard`: 기준·가감점 5칸과 관련 colgroup/헤더 삭제, 펼침 colSpan 맞춤, 메뉴별 표에 `무제한` 표시. 관련 CSS 정리.
- [ ] `Notes` "점수 읽는 법", `Methodology` 3절(세 공식), `index.html` description, `README` 갱신.
- [ ] `npm run build` 성공, 로컬 화면 데스크톱·390px 폭에서 전환·펼침 확인.
