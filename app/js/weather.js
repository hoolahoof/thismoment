// 날씨(서울): Open-Meteo 무료 예보를 불러와 날짜별 이모티콘으로 보여준다 (키·가입 없음).
// 지난 60일 ~ 앞으로 16일까지. 1시간 동안은 저장해 둔 값을 쓰고, 실패해도 앱은 그대로 동작한다.
const URL = 'https://api.open-meteo.com/v1/forecast?latitude=37.5665&longitude=126.978&timezone=Asia%2FSeoul'
  + '&daily=weather_code,temperature_2m_max,temperature_2m_min&past_days=60&forecast_days=16';
const KEY = 'tm.weather.v1';
const FRESH_MS = 60 * 60 * 1000;

let days = new Map(); // 'YYYY-MM-DD' → { code, max, min }
const subs = new Set();

export function emojiOf(code) {
  if (code === 0) return '☀️';
  if (code === 1) return '🌤️';
  if (code === 2) return '⛅';
  if (code === 3) return '☁️';
  if (code === 45 || code === 48) return '🌫️';
  if ((code >= 51 && code <= 57) || (code >= 80 && code <= 82)) return '🌦️';
  if (code >= 61 && code <= 67) return '🌧️';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return '🌨️';
  if (code >= 95) return '⛈️';
  return '';
}

export function weatherOn(iso) {
  const w = days.get(iso);
  if (!w) return null;
  const emoji = emojiOf(w.code);
  return emoji ? { emoji, max: w.max, min: w.min } : null;
}

export const onWeather = (fn) => { subs.add(fn); return () => subs.delete(fn); };

function set(daily) {
  const m = new Map();
  (daily.time || []).forEach((t, i) => m.set(t, { code: daily.weather_code[i], max: daily.temperature_2m_max[i], min: daily.temperature_2m_min[i] }));
  days = m;
  subs.forEach((fn) => { try { fn(); } catch { /* 화면 갱신 실패는 무시 */ } });
}

let started = false;
export async function loadWeather() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* 저장이 막혀도 계속 */ }
  if (saved?.daily && !days.size) set(saved.daily);
  if (started && saved && Date.now() - saved.at < FRESH_MS) return;
  started = true;
  if (saved && Date.now() - saved.at < FRESH_MS) return;
  try {
    const res = await fetch(URL);
    if (!res.ok) return;
    const { daily } = await res.json();
    if (!daily?.time) return;
    set(daily);
    try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), daily })); } catch { /* 무시 */ }
  } catch { /* 오프라인 등: 저장해 둔 값으로 */ }
}
