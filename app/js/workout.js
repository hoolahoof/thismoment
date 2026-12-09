// 오늘 운동: 표를 새로 만들지 않고 일정(events)에 하루 종일 '운동' 한 줄을 넣고 빼는 방식.
// 그 줄은 화면 어디에도 '일정'으로 나오지 않는다(recur.js의 eventsOn이 걸러냄).
// 홈 카드에서 체크하면 '오운완'으로 바뀌고, 달력에는 그 날짜 숫자 아래 초록 언더라인이 그어진다.
// 그래서 PC·아이폰 실시간 동기화가 그대로 따라온다. (SQL 실행 필요 없음)
import { eventsOnAll, addDays, isWorkoutEvent } from './recur.js';
import { toISODate, parseDate, todayLocal } from './util.js';

export const EXERCISE_TITLE = '운동';
export const EXERCISE_EMOJI = '💪';
export const EXERCISE_COLOR = 'green';
export const WD = ['일', '월', '화', '수', '목', '금', '토'];

// 운동 체크 줄인지 (저장된 줄을 알아보는 규칙은 recur.js 한 곳에 둔다)
export const isExercise = isWorkoutEvent;

// 그 날의 운동 체크 줄(반복 일정은 그날의 모습으로)
export function exercisesOn(iso, events) {
  return eventsOnAll(iso, events || []).filter(isExercise);
}

// 그 날 운동했는지 (달력 칸의 초록 언더라인)
export function didWorkout(iso, events) {
  return exercisesOn(iso, events).length > 0;
}

// 이번 주 월요일 (앱의 주간 시작 = 월요일)
export function weekStartISO(todayISO = toISODate(todayLocal())) {
  const d = parseDate(todayISO);
  return addDays(todayISO, -((d.getDay() + 6) % 7));
}

// 월~일 7일
export function weekDays(todayISO = toISODate(todayLocal())) {
  const mon = weekStartISO(todayISO);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

// 이번 주(월~오늘) 운동한 날 수 — 앞으로의 날은 아직 하지 않은 것이라 세지 않는다
export function weekDoneCount(events, todayISO = toISODate(todayLocal())) {
  return weekDays(todayISO).filter((iso) => iso <= todayISO && exercisesOn(iso, events).length > 0).length;
}

// 이번 주 진행 표시용: [{iso, dow, done, today, future}]
export function weekPlan(events, todayISO = toISODate(todayLocal())) {
  return weekDays(todayISO).map((iso) => ({
    iso,
    dow: WD[parseDate(iso).getDay()],
    done: exercisesOn(iso, events).length > 0,
    today: iso === todayISO,
    future: iso > todayISO,
  }));
}

// 오늘 체크할 때 넣을 줄 (하루 종일, 날짜만 — 달력의 '일정 추가'와 같은 모양)
export function exerciseRow(todayISO = toISODate(todayLocal())) {
  const at = new Date(`${todayISO}T00:00`);
  return {
    title: EXERCISE_TITLE,
    all_day: true,
    color: EXERCISE_COLOR,
    note: null,
    emoji: EXERCISE_EMOJI,
    starts_at: at.toISOString(),
    ends_at: at.toISOString(),
    recurrence: null,
  };
}
