// 홈(대시보드): 오늘 날짜·휴일 여부, 가까운 디데이, 오늘 알람(울림/쉼), 오늘 일정, 오늘 할 일을 한 화면에.
import * as store from './store.js';
import { holidayOn, alarmOn, nextRing } from './holidays.js';
import { weatherOn, nowTemp, placeName, onWeather, loadWeather } from './weather.js';
import { esc, ddayIcon, fmtDate, icons, toISODate, parseDate, todayLocal, ddayLabel, daysUntil } from './util.js';
import { eventsOn, eventTime, addDays } from './recur.js';
import { colorOf, REPEAT_ICON } from './colors.js';
import { setSelected } from './calendar.js';
import { startQuotes } from './quotes.js';
import { emojiTag } from './emoji.js';
import { exercisesOn, weekPlan, weekDoneCount, exerciseRow } from './workout.js';
import { deleteEvent } from './events.js';

const WD = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n) => String(n).padStart(2, '0');
const MAX_TODOS = 8;

const dayWord = (iso, todayISO) => {
  if (iso === todayISO) return '오늘';
  if (iso === addDays(todayISO, 1)) return '내일';
  const d = parseDate(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`;
};

// 켜져 있는 알람 중 가장 먼저 울리는 것 (휴일에 쉬는 알람은 건너뛴 다음 날로 계산됨)
function nextAlarm(alarms, s) {
  let best = null;
  for (const a of alarms) {
    const iso = nextRing(a, s);
    if (!iso) continue;
    const key = `${iso} ${a.time.slice(0, 5)}`;
    if (!best || key < best.key) best = { a, iso, key };
  }
  return best;
}

let timer = null;
let workoutBusy = false; // 체크를 두 번 눌러 같은 일정이 두 개 생기지 않게

// 운동 체크/해제: 일정(events)에 하루 종일 '운동'을 넣고 뺀다. iso를 주면 그 날짜(지난 날도 가능)
async function toggleWorkout(iso = toISODate(todayLocal())) {
  if (workoutBusy) return;
  workoutBusy = true;
  const mine = exercisesOn(iso, store.getState().data.events);
  try {
    if (mine.length) {
      // 그날 운동 일정을 지운다 (반복 일정이면 그날 하루만 빼고, 그날 직접 만든 일정이면 그 일정을 지운다)
      for (const occ of mine) await deleteEvent({ occ, scope: 'one' });
    } else {
      await store.insert('events', exerciseRow(iso));
    }
  } catch (err) {
    alert('저장하지 못했어요: ' + err.message);
  } finally {
    workoutBusy = false;
  }
}

// 이번 주 요일 버튼에 읽어 줄 이름 (예: "12/7 월요일 운동 체크")
const woMD = (iso) => {
  const d = parseDate(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
function woDayLabel(d) {
  const day = `${woMD(d.iso)} ${d.dow}요일`;
  if (d.future) return `${day}, 아직 오지 않은 날`;
  return `${day} 운동 ${d.done ? '체크 해제' : '체크'}`;
}

// 이번 주 월~일 버튼: 날짜가 같으면 다시 만들지 않고 상태만 맞춘다 (누른 버튼의 포커스가 날아가지 않게)
function syncWeek(box, week) {
  const key = week.map((d) => d.iso).join();
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.innerHTML = week
      .map((d) => `<button class="wo-day${d.done ? ' is-done' : ''}${d.today ? ' is-today' : ''}${d.future ? ' is-future' : ''}" type="button" data-wo-date="${d.iso}" aria-pressed="${d.done}" aria-label="${esc(woDayLabel(d))}"${d.future ? ' disabled' : ''}><i class="wo-bar" aria-hidden="true"></i><span class="wo-dw" aria-hidden="true">${d.dow}</span></button>`)
      .join('');
    return;
  }
  for (const d of week) {
    const b = box.querySelector(`[data-wo-date="${d.iso}"]`);
    if (!b) continue;
    b.classList.toggle('is-done', d.done);
    b.classList.toggle('is-today', d.today);
    b.classList.toggle('is-future', d.future);
    b.disabled = d.future;
    b.setAttribute('aria-pressed', String(d.done));
    b.setAttribute('aria-label', woDayLabel(d));
  }
}

export const home = {
  mount(el) {
    el.innerHTML = `
      <div class="since" data-slot="since"></div>
      <div class="home-body">
      <header class="page-head home-head">
        <div class="home-head-text">
          <span class="eyebrow">오늘</span>
          <h1 data-slot="date"></h1>
        </div>
        <span data-slot="chip"></span>
      </header>

      <div class="dday-grid" data-slot="strip"></div>
      <a class="dday-more" href="#/dday">D-Day 전체 보기 ›</a>

      <section class="home-sec" data-sec="workout">
        <div class="section-row">
          <h2 class="section-title">운동</h2>
          <span class="muted small" data-slot="wo-count"></span>
        </div>
        <div class="card wo-card">
          <button class="wo-top" type="button" data-workout aria-pressed="false">
            <span class="wo-emo" aria-hidden="true">💪</span>
            <span class="wo-text">
              <span class="wo-title" data-slot="wo-title">오늘 운동</span>
              <span class="wo-state" data-slot="wo-state">눌러서 체크</span>
            </span>
          </button>
          <div class="wo-week" data-slot="wo-week" role="group" aria-label="이번 주 운동, 지난 날짜도 눌러서 체크"></div>
        </div>
      </section>

      <section class="home-sec" data-sec="events">
        <h2 class="section-title">오늘 일정</h2>
        <ul class="list" data-slot="events"></ul>
      </section>

      <section class="home-sec" data-sec="todos">
        <div class="section-row">
          <h2 class="section-title">오늘 할 일</h2>
          <span class="muted small" data-slot="todo-count"></span>
        </div>
        <ul class="list" data-slot="todos"></ul>
      </section>

      <section class="home-sec" data-sec="diary" hidden>
        <div class="section-row">
          <h2 class="section-title">오늘 하루</h2>
          <a class="home-link" href="#/diary">쓰러 가기 ›</a>
        </div>
        <a class="card diary-home" href="#/diary" data-slot="diary"></a>
      </section>

      <section class="home-sec" data-sec="alarms">
        <h2 class="section-title">알람</h2>
        <section class="card" data-slot="alarms"></section>
      </section>

      <p class="home-all-empty muted" data-slot="all-empty" hidden>오늘은 예정된 일정·할 일·알람이 없어요. <a href="#/calendar">일정 추가하기</a></p>

      <button class="quote" type="button" data-slot="quote" hidden aria-label="오늘의 명언, 누르면 다음 명언">
        <span class="quote-body">
          <span class="quote-text" data-slot="q-text"></span>
          <span class="quote-author" data-slot="q-author"></span>
        </span>
        <span class="quote-timer" aria-hidden="true"></span>
      </button>
      </div>`;

    // 날씨: 위치 권한을 확인해 불러오고, 도착하면 홈을 다시 그린다
    loadWeather();
    const offWx = onWeather(() => { if (el.isConnected) home.update(el, store.getState()); else offWx(); });

    el.addEventListener('click', async (e) => {
      // 디데이 카드: 캘린더에서 그 날짜를 열기
      const dd = e.target.closest('[data-dday-date]');
      if (dd) {
        setSelected(dd.dataset.ddayDate);
        location.hash = '#/calendar';
        return;
      }
      const go = e.target.closest('[data-go]');
      if (go) {
        setSelected(toISODate(todayLocal()));
        location.hash = '#/' + go.dataset.go;
        return;
      }
      if (e.target.closest('[data-workout]')) {
        await toggleWorkout();
        return;
      }
      const woDay = e.target.closest('[data-wo-date]');
      if (woDay) {
        const iso = woDay.dataset.woDate;
        if (iso > toISODate(todayLocal())) return; // 아직 오지 않은 날
        await toggleWorkout(iso);
        return;
      }
      const b = e.target.closest('[data-todo]');
      if (!b) return;
      const t = store.getState().data.todos.find((x) => x.id === b.dataset.todo);
      if (!t) return;
      try {
        await store.update('todos', t.id, { done: !t.done });
      } catch (err) {
        alert('저장하지 못했어요: ' + err.message);
      }
    });

    startQuotes(el.querySelector('[data-slot=quote]'));

    // 시간이 지나면 알람·일정의 "지남" 표시가 바뀌도록 1분마다 다시 그린다
    clearInterval(timer);
    timer = setInterval(() => {
      if (!el.isConnected) return clearInterval(timer);
      home.update(el, store.getState());
    }, 60000);
  },

  update(el, s) {
    const now = new Date();
    const todayISO = toISODate(todayLocal());
    const nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const d = todayLocal();
    const h = holidayOn(todayISO, s);

    // 기념일 세기 (명언 위)
    // 이름과 날짜는 설정 화면에서 입력한 값(서버 저장)을 쓴다. 비어 있으면 숨긴다.
    const st = s.data.settings[0];
    const sinceEl = el.querySelector('[data-slot=since]');
    if (st?.since_date) {
      const passed = Math.round((todayLocal() - parseDate(st.since_date)) / 86400000);
      sinceEl.innerHTML = `
        <svg class="since-crown" viewBox="0 0 48 32" aria-hidden="true"><path d="M4 26 L8 8 L18 18 L24 4 L30 18 L40 8 L44 26 Z"/><rect x="4" y="28" width="40" height="3" rx="1.5"/><circle cx="8" cy="7" r="2.5"/><circle cx="24" cy="3.5" r="2.5"/><circle cx="40" cy="7" r="2.5"/></svg>
        <span class="since-label">${esc(st.since_label || '기념일')}</span>
        <span class="since-rule" aria-hidden="true"><i></i><b>❖</b><i></i></span>
        <strong>D+${passed.toLocaleString('ko-KR')}</strong>`;
      sinceEl.hidden = false;
    } else {
      sinceEl.hidden = true;
    }

    // 머리글
    el.querySelector('[data-slot=date]').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`;
    el.querySelector('[data-slot=chip]').innerHTML = h.kr
      ? `<span class="hol-chip">공휴일 · ${esc(h.kr)}</span>`
      : h.custom ? `<span class="hol-chip">휴일 · ${esc(h.custom)}</span>` : '';

    // 디데이
    const top = [...s.data.ddays]
      .filter((x) => !x.count_up && daysUntil(x.target_date) >= 0)
      .sort((a, b) => a.target_date.localeCompare(b.target_date))
      .slice(0, 3);
    const w = weatherOn(toISODate(todayLocal()));
    const wxCard = w ? `<div class="wx-card" role="group" aria-label="오늘 날씨">
          <span class="wx-place">📍 ${placeName()}</span>
          <span class="wx-emoji" aria-hidden="true">${w.emoji}</span>
          <span class="wx-temp">${nowTemp() != null ? Math.round(nowTemp()) : Math.round(w.max)}°</span>
          <span class="wx-sub">${esc(w.label)} · ${Math.round(w.min)}° / ${Math.round(w.max)}°${w.rain != null ? ` · 💧${w.rain}%` : ''}</span>
        </div>` : '';
    el.querySelector('[data-slot=strip]').classList.toggle('has-wx', !!w);
    el.querySelector('[data-slot=strip]').innerHTML = wxCard + top
      .map((x) => {
        const n = daysUntil(x.target_date);
        return `<button class="dday-card ${n <= 7 ? 'is-near' : ''}" type="button" data-dday-date="${x.target_date}" aria-label="${esc(x.title)} ${ddayLabel(x)}, 캘린더에서 날짜 보기">
          <span class="dday-card-title">${esc(x.title)}</span>
          <span class="dday-card-ic ${x.emoji ? 'has-emo' : ''}">${x.emoji ? esc(x.emoji) : ddayIcon(x.title)}</span>
          <span class="dday-card-count">${ddayLabel(x)}</span>
          <span class="dday-card-date">${fmtDate(x.target_date)}</span>
        </button>`;
      })
      .join('');

    // 오늘 운동 (이번 주 월~일 진행) — 홈에서 바로 체크/해제
    const week = weekPlan(s.data.events, todayISO);
    const doneToday = !!week.find((d) => d.iso === todayISO)?.done;
    const woBtn = el.querySelector('[data-workout]');
    woBtn.setAttribute('aria-pressed', String(doneToday));
    woBtn.setAttribute('aria-label', doneToday ? '오운완, 누르면 오늘 운동 체크 해제' : '오늘 운동 체크');
    el.querySelector('[data-slot=wo-title]').textContent = doneToday ? '오운완' : '오늘 운동';
    el.querySelector('[data-slot=wo-count]').textContent = `이번 주 ${weekDoneCount(s.data.events, todayISO)}회`;
    el.querySelector('[data-slot=wo-state]').textContent = doneToday ? '오늘 운동 완료' : '눌러서 체크';
    syncWeek(el.querySelector('[data-slot=wo-week]'), week);

    // 알람
    const alarms = s.data.alarms.filter((a) => a.enabled).sort((a, b) => a.time.localeCompare(b.time));
    const todayRows = alarms
      .map((a) => ({ a, r: alarmOn(a, todayISO, s) }))
      .filter(({ r }) => r.reason !== 'not_today');
    const next = nextAlarm(alarms, s);
    let html;
    if (!s.data.alarms.length) {
      html = `<div class="home-empty muted">아직 알람이 없어요. <a href="#/alarm">알람 만들기</a></div>`;
    } else if (!alarms.length) {
      html = `<div class="home-empty muted">켜져 있는 알람이 없어요. <a href="#/alarm">알람 보기</a></div>`;
    } else {
      html = `
        <div class="next-alarm">
          <span class="muted small">다음 알람</span>
          ${next
            ? `<strong>${next.a.time.slice(0, 5)}</strong><span class="sub">${dayWord(next.iso, todayISO)} · ${esc(next.a.label)}</span>`
            : '<span class="sub">울릴 알람이 없어요</span>'}
        </div>
        <ul class="home-alarm-list">
          ${todayRows.length ? todayRows.map(({ a, r }) => {
            const time = a.time.slice(0, 5);
            let cls, text;
            if (!r.ring) {
              cls = 'skip';
              text = `${r.reason === 'holiday' ? '공휴일이라 쉼' : '휴일이라 쉼'}${r.name ? ` · ${esc(r.name)}` : ''}`;
            } else if (time < nowHM) {
              cls = 'past';
              text = '울림 완료';
            } else {
              cls = 'ring';
              text = '울림';
            }
            return `<li class="${cls === 'past' ? 'past' : ''}"><span class="ha-time">${time}</span><span class="ha-label">${esc(a.label)}</span><span class="ha-state ${cls}">${text}</span></li>`;
          }).join('') : '<li class="muted">오늘은 울릴 알람이 없어요.</li>'}
        </ul>`;
    }
    el.querySelector('[data-slot=alarms]').innerHTML = html;

    // 오늘 일정 (휴일 일정은 위 머리글에 표시되므로 제외)
    const evs = eventsOn(todayISO, s.data.events).filter((e) => !e.is_holiday);
    el.querySelector('[data-slot=events]').innerHTML = evs.length
      ? evs.map((ev) => {
          const ended = !ev.all_day && ev.ends_at && new Date(ev.ends_at) <= now;
          const ongoing = !ev.all_day && new Date(ev.starts_at) <= now && (!ev.ends_at || now < new Date(ev.ends_at));
          return `
          <li>
            <button class="card ev-row ${ended ? 'past' : ''} ${ongoing ? 'now' : ''}" data-go="day">
              <span class="ev-bar" style="background:${colorOf(ev.color).bar}"></span>
              <span class="ev-text">
                <span class="ev-time">${eventTime(ev)}</span>
                <span class="ev-title"><span>${esc(ev.title)}${ev.recurrence ? REPEAT_ICON : ''}</span>${ev.note ? `<span class="muted small ev-note">${esc(ev.note)}</span>` : ''}</span>
              </span>
              ${emojiTag(ev, 'emo-lg')}
            </button>
          </li>`;
        }).join('')
      : '<li class="empty muted">오늘 일정이 없어요.</li>';

    // 오늘 할 일
    const todos = s.data.todos
      .filter((t) => t.due_date === todayISO)
      .sort((a, b) => (a.done - b.done) || (a.sort - b.sort) || a.created_at.localeCompare(b.created_at));
    const done = todos.filter((t) => t.done).length;
    el.querySelector('[data-slot=todo-count]').textContent = todos.length ? `${done} / ${todos.length} 완료` : '';
    const shown = todos.slice(0, MAX_TODOS);
    el.querySelector('[data-slot=todos]').innerHTML = (shown.length
      ? shown.map((t) => `
          <li class="card todo ${t.done ? 'done' : ''}">
            <button class="todo-check" data-todo="${t.id}" aria-pressed="${t.done}" aria-label="${esc(t.title)} 완료">
              ${icons.check}
            </button>
            <span class="todo-title">${esc(t.title)}</span>
          </li>`).join('')
      : '<li class="empty muted">오늘 할 일이 없어요.</li>')
      + (todos.length > MAX_TODOS ? `<li><button class="btn block-link" data-go="day">할 일 ${todos.length - MAX_TODOS}개 더 보기</button></li>` : '');

    // 내용이 없는 섹션은 접어서 숨기고, 셋 다 비면 한 줄로 알려준다 (빈 상자가 줄줄이 나오면 허해 보임)
    const has = {
      events: evs.length > 0,
      todos: todos.length > 0,
      alarms: alarms.length > 0,
    };
    for (const [k, v] of Object.entries(has)) el.querySelector(`[data-sec=${k}]`).hidden = !v;
    el.querySelector('[data-slot=all-empty]').hidden = Object.values(has).some(Boolean);

    // 오늘 하루(일기): 오늘 쓴 글을 미리 보여주고, 누르면 일기 탭으로. 일기 표가 없으면 숨긴다.
    el.querySelector('[data-sec=diary]').hidden = !s.diaryReady;
    const note = s.data.diary.find((r) => r.entry_date === todayISO);
    el.querySelector('[data-slot=diary]').innerHTML = note?.body.trim()
      ? `<span class="dh-text">${esc(note.body)}</span>`
      : '<span class="dh-empty muted">오늘 하루는 어땠나요? 눌러서 기록해 보세요.</span>';
  },
};
