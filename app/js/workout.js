// 오늘 운동: 별도 표 없이 일정(events)에 하루 종일 '운동' 일정을 넣고 빼는 방식.
// 그래서 PC·아이폰 실시간 동기화와 달력 표시가 그대로 따라온다. (SQL 실행 필요 없음)
import { eventsOn, addDays } from './recur.js';
import { toISODate, parseDate, todayLocal } from './util.js';

export const EXERCISE_TITLE = '운동';
export const EXERCISE_EMOJI = '💪';
export const EXERCISE_COLOR = 'green';
export const WD = ['일', '월', '화', '수', '목', '금', '토'];

// 운동으로 보는 일정: 이름에 '운동'이 들어가거나 이모티콘이 💪 (휴일 일정은 뺀다)
export function isExercise(ev) {
  return !ev.is_holiday && (/운동/.test(ev.title || '') || ev.emoji === EXERCISE_EMOJI);
}

// 그 날의 운동 일정(반복 일정은 그날의 모습으로)
export function exercisesOn(iso, events) {
  return eventsOn(iso, events || []).filter(isExercise);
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

// 오늘 체크할 때 넣을 일정 한 줄 (달력의 '일정 추가'와 같은 모양: 하루 종일, 날짜만)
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
