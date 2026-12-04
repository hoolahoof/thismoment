// 날씨: Open-Meteo 무료 예보(키·가입 없음). 위치 권한을 허용하면 현재 위치, 아니면 서울.
// 지난 60일 ~ 앞으로 16일(무료 예보가 주는 최대치). 1시간 동안은 저장해 둔 값을 쓰고, 실패해도 앱은 그대로 동작한다.
const SEOUL = { lat: 37.57, lon: 126.98, mine: false };
const KEY = 'tm.weather.v2';
const LOC = 'tm.weather.loc';
const FRESH_MS = 60 * 60 * 1000;

const LABEL = (c) => {
  if (c === 0) return '맑음';
  if (c === 1) return '대체로 맑음';
  if (c === 2) return '구름 조금';
  if (c === 3) return '흐림';
  if (c === 45 || c === 48) return '안개';
  if ((c >= 51 && c <= 57)) return '이슬비';
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return '비';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return '눈';
  if (c >= 95) return '뇌우';
  return '';
};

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

let days = new Map(); // 'YYYY-MM-DD' → { code, max, min, rain }
let place = SEOUL;
let now = null; // 지금 기온
const subs = new Set();

export function weatherOn(iso) {
  const w = days.get(iso);
  if (!w) return null;
  const emoji = emojiOf(w.code);
  return emoji ? { emoji, label: LABEL(w.code), max: w.max, min: w.min, rain: w.rain } : null;
}
export const nowTemp = () => now;
export const placeName = () => (place.mine ? '내 위치' : '서울');
export const onWeather = (fn) => { subs.add(fn); return () => subs.delete(fn); };

function set(data) {
  const d = data.daily;
  const m = new Map();
  (d.time || []).forEach((t, i) => m.set(t, { code: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], rain: d.precipitation_probability_max?.[i] ?? null }));
  days = m;
  now = data.current?.temperature_2m ?? null;
  subs.forEach((fn) => { try { fn(); } catch { /* 화면 갱신 실패는 무시 */ } });
}

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장이 막혀도 계속 */ } };

// 위치 권한: 거부했으면 다시 묻지 않고 서울. 허용하면 좌표를 저장(소수 둘째 자리, 약 1km)
function askLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2), mine: true }),
      () => resolve(null),
      { timeout: 8000, maximumAge: 6 * 60 * 60 * 1000 }
    );
  });
}

async function locate() {
  const saved = read(LOC);
  if (saved?.mine && Date.now() - saved.at < 6 * 60 * 60 * 1000) return saved;
  let denied = false;
  try { denied = (await navigator.permissions?.query({ name: 'geolocation' }))?.state === 'denied'; } catch { /* 지원 안 함 */ }
  if (!denied) {
    const p = await askLocation();
    if (p) { write(LOC, { ...p, at: Date.now() }); return p; }
  }
  return saved?.mine ? saved : SEOUL;
}

let started = false;
export async function loadWeather() {
  if (started) return;
  started = true;
  const cached = read(KEY);
  if (cached?.data) { place = cached.place || SEOUL; set(cached.data); }
  if (cached && Date.now() - cached.at < FRESH_MS) return;
  place = await locate();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&timezone=auto`
    + '&current=temperature_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&past_days=60&forecast_days=16';
  try {
    const res = await fetch(url);
    if (!res.ok) return;
    const data = await res.json();
    if (!data?.daily?.time) return;
    set(data);
    write(KEY, { at: Date.now(), place, data });
  } catch { /* 오프라인 등: 저장해 둔 값으로 */ }
}
