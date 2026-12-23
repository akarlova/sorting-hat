import { QUESTIONS, QUESTIONS_PER_PERSON, HOUSES, GREETING, NAME_PROMPT, ALREADY,
         THINK_WITH_NAME, THINK, DESCRIPTIONS } from './data.js';

const tg = window.Telegram?.WebApp;
const $ = (id) => document.getElementById(id);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const KEY = 'sorting_v1';
const APP_LINK = 'https://t.me/wizard_sorting_hat_bot?startapp';
const SITE = 'https://akarlova.github.io/sorting-hat/';
const EMOJI = { G: '🦁', S: '🐍', R: '🦅', H: '🦡' };

// Моменти у відео (секунди): репліки-роздуми і вигук факультету
const T = { think1: 0.3, think2: 2.7, shout: 5.1, desc: 6.3, after: 7.2 };

// ---------- сховище: хмара Telegram (запам'ятовує рішення назавжди), запасне — localStorage ----------
const cloudOk = () => tg && tg.isVersionAtLeast?.('6.9') && tg.CloudStorage;
function loadResult() {
  return new Promise((resolve) => {
    let local = null;
    try { local = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    if (!cloudOk()) return resolve(local);
    const timer = setTimeout(() => resolve(local), 2500);
    tg.CloudStorage.getItem(KEY, (err, val) => {
      clearTimeout(timer);
      try { resolve(!err && val ? JSON.parse(val) : local); } catch { resolve(local); }
    });
  });
}
function saveResult(r) {
  const s = JSON.stringify(r);
  try { localStorage.setItem(KEY, s); } catch {}
  if (cloudOk()) tg.CloudStorage.setItem(KEY, s, () => {});
}
function resetResult() {
  try { localStorage.removeItem(KEY); } catch {}
  if (cloudOk()) tg.CloudStorage.removeItem(KEY, () => {});
}

// ---------- екрани ----------
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  window.scrollTo(0, 0);
}
const haptic = (kind) => { try {
  if (kind === 'tap') tg?.HapticFeedback?.selectionChanged();
  else if (kind === 'ok') tg?.HapticFeedback?.notificationOccurred('success');
  else tg?.HapticFeedback?.impactOccurred('medium');
} catch {} };

let state = { name: '', questions: [], step: 0, score: { G: 0, S: 0, R: 0, H: 0 } };

function startQuiz() {
  state.questions = shuffle(QUESTIONS).slice(0, QUESTIONS_PER_PERSON);
  state.step = 0;
  state.score = { G: 0, S: 0, R: 0, H: 0 };
  $('dots').innerHTML = state.questions.map(() => '<i></i>').join('');
  show('s-quiz');
  renderQuestion();
}

function renderQuestion() {
  const q = state.questions[state.step];
  $('progress').textContent = `Питання ${state.step + 1} з ${state.questions.length}`;
  [...$('dots').children].forEach((d, i) => d.classList.toggle('done', i < state.step));
  $('question').textContent = q.q;
  const box = $('options');
  box.innerHTML = '';
  for (const h of shuffle(Object.keys(q.a))) {
    const b = document.createElement('button');
    b.className = 'opt';
    b.textContent = q.a[h];
    b.onclick = () => answer(h, b);
    box.appendChild(b);
  }
}

function answer(h, btn) {
  if (state.locked) return;
  state.locked = true;
  btn.classList.add('picked');
  haptic('tap');
  state.score[h]++;
  if (state.step + 1 < state.questions.length) {
    setTimeout(() => { state.step++; state.locked = false; renderQuestion(); }, 220);
  } else {
    // останню відповідь обробляємо одразу в обробнику натиску — тоді відео зі звуком дозволено запустити
    finish();
  }
}

function decideHouse(score) {
  const max = Math.max(...Object.values(score));
  return pick(Object.keys(score).filter(h => score[h] === max));
}

function finish() {
  const h = decideHouse(state.score);
  const result = {
    h, v: 1 + Math.floor(Math.random() * 2), name: state.name,
    d: Math.floor(Math.random() * DESCRIPTIONS[h].length),
    t1: Math.floor(Math.random() * THINK_WITH_NAME.length),
    t2: Math.floor(Math.random() * THINK.length),
    at: Date.now(),
  };
  saveResult(result);            // рішення фіксується одразу — навіть якщо закрити застосунок посеред відео
  state.locked = false;
  playSorting(result, false);
}

// ---------- сцена розподілу ----------
function fillResult(r) {
  const H = HOUSES[r.h];
  document.documentElement.style.setProperty('--house', H.color);
  $('house-name').textContent = H.latin;
  $('banner').src = `img/${H.id}.webp`;
  $('desc-text').textContent = DESCRIPTIONS[r.h][r.d % DESCRIPTIONS[r.h].length];
  $('who').textContent = r.name;
}

function setRevealed(on) {
  for (const id of ['house', 'who', 'desc', 'after']) $(id).classList.toggle('on', on);
}

function playSorting(r, isReplay) {
  fillResult(r);
  show('s-sort');
  setRevealed(false);
  $('note').textContent = '';
  const v = $('video'), sub = $('subtitle');
  const lines = [THINK_WITH_NAME[r.t1 % THINK_WITH_NAME.length].replaceAll('{name}', r.name), THINK[r.t2 % THINK.length]];
  let fired = {};
  const at = (key, fn) => { if (!fired[key]) { fired[key] = true; fn(); } };
  const subtitle = (text) => { sub.classList.remove('on'); setTimeout(() => { sub.textContent = text; if (text) sub.classList.add('on'); }, text ? 250 : 0); };

  const tick = (t) => {
    if (t >= T.think1) at('t1', () => subtitle(lines[0]));
    if (t >= T.think2) at('t2', () => subtitle(lines[1]));
    if (t >= T.shout) at('shout', () => { subtitle(''); $('house').classList.add('on'); haptic('ok'); });
    if (t >= T.desc) at('desc', () => { $('who').classList.add('on'); $('desc').classList.add('on'); });
    if (t >= T.after) at('after', () => { $('after').classList.add('on'); if (isReplay) $('note').textContent = ALREADY; });
  };
  v.ontimeupdate = () => tick(v.currentTime);
  v.onended = () => tick(99);

  // запасний таймер: якщо відео не грає (повільний інтернет), сцена все одно відбудеться
  const t0 = performance.now();
  clearInterval(playSorting.timer);
  playSorting.timer = setInterval(() => {
    const t = v.paused || v.readyState < 2 ? (performance.now() - t0) / 1000 : v.currentTime;
    if (v.paused && !$('tapplay').classList.contains('on')) tick(t);
    if (fired.after) clearInterval(playSorting.timer);
  }, 100);

  v.src = `video/${HOUSES[r.h].id}_${r.v}.mp4`;
  v.currentTime = 0;
  v.muted = false;
  const p = v.play();
  if (p?.catch) p.catch(() => {
    // браузер заборонив звук без натиску — показуємо кнопку
    clearInterval(playSorting.timer);
    $('tapplay').classList.add('on');
    $('tapplay').onclick = () => { $('tapplay').classList.remove('on'); fired = {}; v.currentTime = 0; v.play(); };
  });
}

function showStored(r) {
  fillResult(r);
  show('s-sort');
  setRevealed(true);
  $('who').textContent = r.name;
  $('note').textContent = ALREADY;
  $('subtitle').classList.remove('on');
  $('video').src = `video/${HOUSES[r.h].id}_${r.v}.mp4`;
}

// ---------- старт ----------
async function init() {
  try {
    tg?.ready(); tg?.expand();
    tg?.setHeaderColor?.('#0e0b14'); tg?.setBackgroundColor?.('#0e0b14');
    tg?.disableVerticalSwipes?.();
  } catch {}
  $('greeting').textContent = GREETING;
  $('name-prompt').textContent = NAME_PROMPT;

  // службове скидання для перевірки: t.me/<бот>?startapp=perezapusk  або  ?reset=1 у браузері
  const sp = tg?.initDataUnsafe?.start_param;
  if (sp === 'perezapusk' || new URLSearchParams(location.search).has('reset')) resetResult();

  const stored = await loadResult();
  if (stored && HOUSES[stored.h]) { showStored(stored); }
  else show('s-intro');

  $('b-start').onclick = () => {
    haptic('tap');
    show('s-name');
    setTimeout(() => $('name').focus(), 300);
  };
  const submitName = () => {
    const n = $('name').value.replace(/\s+/g, ' ').trim();
    if (n.length < 2) { $('name-err').textContent = 'Капелюх не розчув… Напиши ім’я, будь ласка.'; return; }
    $('name-err').textContent = '';
    state.name = n;
    $('name').blur();
    haptic('tap');
    startQuiz();
  };
  $('b-name').onclick = submitName;
  $('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitName(); });
  $('b-share').onclick = async () => {
    const r = await loadResult(); if (!r) return;
    haptic('tap');
    const text = `🎩 Розподільчий Капелюх відправив мене до ${EMOJI[r.h]} ${HOUSES[r.h].latin}! А куди потрапиш ти?`;
    const url = `https://t.me/share/url?url=${encodeURIComponent(APP_LINK)}&text=${encodeURIComponent(text)}`;
    if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, '_blank');
  };
  // історія: лише в мобільному Telegram, який це вміє
  if (tg?.shareToStory && tg.isVersionAtLeast?.('7.8') && ['ios', 'android', 'android_x'].includes(tg.platform)) {
    $('b-story').hidden = false;
    $('b-story').onclick = async () => {
      const r = await loadResult(); if (!r) return;
      haptic('tap');
      try {
        tg.shareToStory(`${SITE}video/${HOUSES[r.h].id}_${r.v}.mp4`,
          { text: `${EMOJI[r.h]} Капелюх сказав: ${HOUSES[r.h].latin}! А тебе куди? t.me/wizard_sorting_hat_bot` });
      } catch (e) { $('note').textContent = 'Не вдалося відкрити історії в цій версії Telegram.'; }
    };
  }
  $('b-replay').onclick = async () => { const r = await loadResult(); if (r) playSorting(r, true); };
}

init();
window.__hat = { state, decideHouse, resetResult };
