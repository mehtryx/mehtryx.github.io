// Smart Habit Tracker (vanilla JS)
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

// --- Persistence helpers
const load = (k, def) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? def; }
  catch { return def; }
};
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// --- Default state
const defaultState = {
  wake: '07:30',
  sleep: '23:00',
  habits: [
    { id: 'water', name: 'Drink Water', type: 'count', goal: 8, count: 0, lastAction: null },
    { id: 'stand', name: 'Stand Up', type: 'interval', goal: 10, count: 0, intervalMins: 60, lastAction: null }
  ],
  study: [
    { id: 'study_ai', name: 'AI', weeklyGoal: 3, count: 0, lastAction: null },
    { id: 'study_jp', name: 'Japanese', weeklyGoal: 3, count: 0, lastAction: null }
  ],
  lastDay: new Date().toDateString(),
  lastWeek: getISOWeek(new Date())
};

let state = load('habit-state', defaultState);

// Reset daily/weekly counters if day/week changed
function rollovers() {
  const todayStr = new Date().toDateString();
  const wk = getISOWeek(new Date());
  if (state.lastDay !== todayStr) {
    state.habits = state.habits.map(h => ({...h, count: 0}));
    state.lastDay = todayStr;
  }
  if (state.lastWeek !== wk) {
    state.study = state.study.map(s => ({...s, count: 0}));
    state.lastWeek = wk;
  }
  save('habit-state', state);
}
rollovers();

// --- DOM elements
const todayStats = $('#todayStats');
const habitsList = $('#habitsList');
const studyList = $('#studyList');

const habitDlg = $('#habitDialog');
const hName = $('#hName');
const hGoal = $('#hGoal');
const hType = $('#hType');
const hInterval = $('#hInterval');

const studyDlg = $('#studyDialog');
const sName = $('#sName');
const sGoal = $('#sGoal');

// --- Time helpers
function toMinutes(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}
function minutesUntil(nowMin, targetMin) {
  let d = targetMin - nowMin;
  if (d < 0) d += 24 * 60;
  return d;
}
function getAwakeRemainingMinutes() {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const sleepMin = toMinutes(state.wake) < toMinutes(state.sleep) ? toMinutes(state.sleep) : toMinutes(state.sleep) + 24*60;
  const cur = toMinutes(state.wake) <= nowMin && nowMin < toMinutes(state.sleep) ? nowMin : nowMin + 24*60; // simple wrap
  const rem = Math.max(0, sleepMin - cur);
  return rem;
}
function addMinutes(date, mins) {
  return new Date(date.getTime() + mins*60000);
}
function fmtTime(date) {
  return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
}
function getISOWeek(d) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1));
  return Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
}

// --- Render
function render() {
  // Settings
  $('#wakeTime').value = state.wake;
  $('#sleepTime').value = state.sleep;

  // Today stats
  todayStats.innerHTML = '';
  for (const h of state.habits) {
    const left = Math.max(0, (h.goal ?? 0) - (h.count ?? 0));
    const div = document.createElement('div');
    div.className = 'habit';
    div.innerHTML = \`
      <div class="row">
        <div class="title">\${h.name}</div>
        <div class="meta">\${h.count}/\${h.goal} done</div>
      </div>
      <div class="progress"><div class="bar" style="width: \${Math.min(100, Math.round((h.count/h.goal)*100))}%;"></div></div>
      <div class="hint">\${nextHint(h)}</div>
    \`;
    todayStats.appendChild(div);
  }

  // Habit buttons
  habitsList.innerHTML = '';
  for (const h of state.habits) {
    const tpl = document.importNode($('#habitTpl').content, true);
    $('.title', tpl).textContent = h.name;
    $('.meta', tpl).textContent = \`\${h.count}/\${h.goal}\`;
    $('.bar', tpl).style.width = Math.min(100, Math.round((h.count/h.goal)*100)) + '%';
    $('.act', tpl).addEventListener('click', () => logHabit(h.id));
    $('.reset', tpl).addEventListener('click', () => resetHabit(h.id));
    $('.hint', tpl).textContent = nextHint(h);
    habitsList.appendChild(tpl);
  }

  // Study
  studyList.innerHTML = '';
  for (const s of state.study) {
    const tpl = document.importNode($('#studyTpl').content, true);
    $('.title', tpl).textContent = s.name;
    $('.meta', tpl).textContent = \`\${s.count}/\${s.weeklyGoal} this week\`;
    $('.act', tpl).addEventListener('click', () => logStudy(s.id));
    $('.reset', tpl).addEventListener('click', () => resetStudy(s.id));
    $('.hint', tpl).textContent = studyHint(s);
    studyList.appendChild(tpl);
  }
}
render();

function nextHint(h) {
  const now = new Date();
  if (h.type === 'count') {
    const remaining = Math.max(0, (h.goal ?? 0) - (h.count ?? 0));
    if (remaining === 0) return 'Goal met 🎉';
    const awakeRem = getAwakeRemainingMinutes();
    const estInterval = Math.max(15, Math.floor(awakeRem / remaining)); // spread evenly, min 15m
    const nextTime = fmtTime(addMinutes(now, estInterval));
    return \`\${remaining} left · next ~ \${nextTime}\`;
  } else {
    const interval = h.intervalMins ?? 60;
    if (!h.lastAction) return \`Every \${interval} min\`;
    const due = addMinutes(new Date(h.lastAction), interval);
    const diff = Math.max(0, Math.floor((due - now)/60000));
    return diff <= 0 ? 'Due now' : \`Next in \${diff} min (\${fmtTime(due)})\`;
  }
}

function studyHint(s) {
  const remaining = Math.max(0, s.weeklyGoal - s.count);
  if (remaining === 0) return 'Weekly goal met 🎓';
  // distribute sessions across remaining days of week
  const today = new Date();
  const day = today.getDay(); // 0 Sun .. 6 Sat
  const daysLeft = 7 - (day === 0 ? 7 : day);
  const spacing = Math.max(1, Math.floor(daysLeft / remaining));
  // suggest today if enough spacing passed since last
  let suggestIn = 0;
  if (s.lastAction) {
    const last = new Date(s.lastAction);
    const daysSince = Math.floor((today - last)/86400000);
    suggestIn = Math.max(0, spacing - daysSince);
  }
  if (suggestIn === 0) return \`\${remaining} sessions left · do one today\`;
  const nextDate = new Date(today.getFullYear(), today.getMonth(), today.getDate()+suggestIn);
  return \`\${remaining} left · next ~ \${nextDate.toLocaleDateString()}\`;
}

// --- Actions
function logHabit(id) {
  const h = state.habits.find(x => x.id === id);
  if (!h) return;
  h.count = (h.count ?? 0) + 1;
  h.lastAction = new Date().toISOString();
  tapNotify(h.name, h.type === 'interval' ? 'Nice! Timer restarted.' : 'Logged.');
  save('habit-state', state);
  render();
  scheduleInlineReminder(h);
}

function resetHabit(id) {
  const h = state.habits.find(x => x.id === id);
  if (!h) return;
  h.count = 0;
  h.lastAction = null;
  save('habit-state', state);
  render();
}

function logStudy(id) {
  const s = state.study.find(x => x.id === id);
  if (!s) return;
  s.count = (s.count ?? 0) + 1;
  s.lastAction = new Date().toISOString();
  tapNotify(s.name, 'Study logged ✅');
  save('habit-state', state);
  render();
}

function resetStudy(id) {
  const s = state.study.find(x => x.id === id);
  if (!s) return;
  s.count = 0;
  s.lastAction = null;
  save('habit-state', state);
  render();
}

// --- Settings & dialogs
$('#addHabitBtn').addEventListener('click', () => {
  hName.value = ''; hGoal.value = 8; hType.value = 'count'; hInterval.value = 60;
  habitDlg.showModal();
});
$('#saveHabit').addEventListener('click', () => {
  const id = hName.value.toLowerCase().replace(/\s+/g, '_');
  const existing = state.habits.find(x => x.id === id);
  const obj = {
    id, name: hName.value.trim(), type: hType.value,
    goal: Number(hGoal.value) || 1, count: existing?.count ?? 0,
    lastAction: existing?.lastAction ?? null
  };
  if (hType.value === 'interval') obj.intervalMins = Number(hInterval.value) || 60;
  if (existing) {
    Object.assign(existing, obj);
  } else {
    state.habits.push(obj);
  }
  save('habit-state', state);
  render();
});

$('#addStudyBtn').addEventListener('click', () => {
  sName.value=''; sGoal.value=3;
  studyDlg.showModal();
});
$('#saveStudy').addEventListener('click', () => {
  const id = sName.value.toLowerCase().replace(/\s+/g, '_');
  const existing = state.study.find(x => x.id === id);
  const obj = { id, name: sName.value.trim(), weeklyGoal: Number(sGoal.value)||1, count: existing?.count ?? 0, lastAction: existing?.lastAction ?? null };
  if (existing) Object.assign(existing, obj);
  else state.study.push(obj);
  save('habit-state', state);
  render();
});

$('#saveTimes').addEventListener('click', () => {
  state.wake = $('#wakeTime').value || state.wake;
  state.sleep = $('#sleepTime').value || state.sleep;
  save('habit-state', state);
  render();
  tapNotify('Settings', 'Wake/Sleep times saved.');
});

// --- Notifications (inline – app must be open)
$('#enableNotifs').addEventListener('click', async () => {
  if (!('Notification' in window)) return alert('Notifications not supported.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return alert('Notifications blocked.');
  new Notification('Notifications enabled', { body: 'I will remind you while the app is open.' });
});

function tapNotify(title, body) {
  if (document.hidden) return; // avoid rude popups
  try {
    if (Notification.permission === 'granted') new Notification(title, { body });
  } catch {}
}

// Schedule soft reminders with setTimeout while the tab is open
let timers = [];
function clearTimers(){ timers.forEach(t=>clearTimeout(t)); timers = []; }
function scheduleAll() {
  clearTimers();
  const now = new Date();
  for (const h of state.habits) {
    const hint = nextHint(h);
    if (/Due now/.test(hint) || /Goal met/.test(hint)) continue;
    let delayMins = 0;
    if (h.type === 'count') {
      const remaining = Math.max(0, (h.goal ?? 0) - (h.count ?? 0));
      if (remaining === 0) continue;
      const awakeRem = getAwakeRemainingMinutes();
      delayMins = Math.max(15, Math.floor(awakeRem / remaining));
    } else {
      const interval = h.intervalMins ?? 60;
      const due = h.lastAction ? new Date(h.lastAction) : now;
      const delay = (due ? (interval*60000 - Math.max(0, now - due)) : interval*60000);
      delayMins = Math.max(1, Math.floor(delay/60000));
    }
    const delayMs = delayMins * 60000;
    const id = setTimeout(() => {
      tapNotify(h.name, 'Reminder');
      render();
      scheduleAll();
    }, delayMs);
    timers.push(id);
  }
}
function scheduleInlineReminder(h) {
  scheduleAll();
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) scheduleAll();
});

// PWA install prompt
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btn = document.getElementById('installBtn');
  btn.hidden = false;
  btn.addEventListener('click', async () => {
    btn.hidden = true;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
  }, { once:true });
});

// Initial schedule
scheduleAll();
