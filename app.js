// Smart Habit Tracker v1.0.1 (vanilla JS) with custom modals and DOM-ready guards
(function(){
const VERSION = '1.0.1';
console.log('[HabitTracker] Boot v' + VERSION, { ua: navigator.userAgent });

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

function init() {
  console.log('[HabitTracker] init()');

  const load = (k, def) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? def; }
    catch { return def; }
  };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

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

  const todayStats = $('#todayStats');
  const habitsList = $('#habitsList');
  const studyList = $('#studyList');

  const hName = $('#hName');
  const hGoal = $('#hGoal');
  const hType = $('#hType');
  const hInterval = $('#hInterval');

  const sName = $('#sName');
  const sGoal = $('#sGoal');

  if (!todayStats || !habitsList || !studyList) {
    console.error('[HabitTracker] Missing core elements');
    return;
  }

  function toMinutes(t) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }
  function getAwakeRemainingMinutes() {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const wakeMin = toMinutes(state.wake), sleepMin = toMinutes(state.sleep);
    let rem = sleepMin - nowMin;
    if (nowMin > sleepMin) rem += 24*60;
    if (nowMin < wakeMin) rem = sleepMin - wakeMin;
    return Math.max(0, rem);
  }
  function addMinutes(date, mins) { return new Date(date.getTime() + mins*60000); }
  function fmtTime(date) { return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}); }
  function getISOWeek(d) {
    const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(),0,1));
    return Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
  }

  function render() {
    try {
      $('#wakeTime').value = state.wake;
      $('#sleepTime').value = state.sleep;
    } catch(e) { console.warn('Settings inputs not found', e); }

    todayStats.innerHTML = '';
    for (const h of state.habits) {
      const div = document.createElement('div');
      div.className = 'habit';
      div.innerHTML =
        '<div class="row">' +
          '<div class="title">' + h.name + '</div>' +
          '<div class="meta">' + h.count + '/' + h.goal + ' done</div>' +
        '</div>' +
        '<div class="progress"><div class="bar" style="width:' + Math.min(100, Math.round((h.count/h.goal)*100)) + '%;"></div></div>' +
        '<div class="hint">' + nextHint(h) + '</div>';
      todayStats.appendChild(div);
    }

    habitsList.innerHTML = '';
    for (const h of state.habits) {
      const tpl = document.importNode($('#habitTpl').content, true);
      $('.title', tpl).textContent = h.name;
      $('.meta', tpl).textContent = (h.count || 0) + ' / ' + (h.goal || 0);
      $('.bar', tpl).style.width = Math.min(100, Math.round((h.count/h.goal)*100)) + '%';
      $('.act', tpl).addEventListener('click', () => logHabit(h.id));
      $('.reset', tpl).addEventListener('click', () => resetHabit(h.id));
      $('.hint', tpl).textContent = nextHint(h);
      habitsList.appendChild(tpl);
    }

    studyList.innerHTML = '';
    for (const s of state.study) {
      const tpl = document.importNode($('#studyTpl').content, true);
      $('.title', tpl).textContent = s.name;
      $('.meta', tpl).textContent = (s.count || 0) + ' / ' + (s.weeklyGoal || 0) + ' this week';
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
      const estInterval = Math.max(15, Math.floor(awakeRem / remaining));
      const nextTime = fmtTime(addMinutes(now, estInterval));
      return remaining + ' left · next ~ ' + nextTime;
    } else {
      const interval = h.intervalMins ?? 60;
      if (!h.lastAction) return 'Every ' + interval + ' min';
      const due = addMinutes(new Date(h.lastAction), interval);
      const diff = Math.max(0, Math.floor((due - now)/60000));
      return diff <= 0 ? 'Due now' : 'Next in ' + diff + ' min (' + fmtTime(due) + ')';
    }
  }

  function studyHint(s) {
    const remaining = Math.max(0, s.weeklyGoal - s.count);
    if (remaining === 0) return 'Weekly goal met 🎓';
    const today = new Date();
    const day = today.getDay();
    const daysLeft = 6 - day;
    const spacing = Math.max(1, Math.floor(daysLeft / remaining));
    let suggestIn = 0;
    if (s.lastAction) {
      const last = new Date(s.lastAction);
      const daysSince = Math.floor((today - last)/86400000);
      suggestIn = Math.max(0, spacing - daysSince);
    }
    if (suggestIn === 0) return remaining + ' sessions left · do one today';
    const nextDate = new Date(today.getFullYear(), today.getMonth(), today.getDate()+suggestIn);
    return remaining + ' left · next ~ ' + nextDate.toLocaleDateString();
  }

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

  function openModal(id){
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove('hidden');
    const firstInput = m.querySelector('input,select,button');
    if (firstInput) firstInput.focus();
  }
  function closeModal(id){
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add('hidden');
  }
  document.addEventListener('click', (e) => {
    const closeId = e.target.getAttribute('data-close');
    if (closeId) closeModal(closeId);
  });

  document.getElementById('addHabitBtn')?.addEventListener('click', () => {
    hName.value = ''; hGoal.value = 8; hType.value = 'count'; hInterval.value = 60;
    openModal('habitModal');
  });
  document.getElementById('saveHabit')?.addEventListener('click', () => {
    const id = (hName.value || '').toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g,'');
    if (!id) return alert('Please enter a name');
    const existing = state.habits.find(x => x.id === id);
    const obj = {
      id, name: hName.value.trim(), type: hType.value,
      goal: Number(hGoal.value) || 1, count: existing?.count ?? 0,
      lastAction: existing?.lastAction ?? null
    };
    if (hType.value === 'interval') obj.intervalMins = Number(hInterval.value) || 60;
    if (existing) Object.assign(existing, obj);
    else state.habits.push(obj);
    save('habit-state', state);
    render();
    closeModal('habitModal');
  });

  document.getElementById('addStudyBtn')?.addEventListener('click', () => {
    sName.value=''; sGoal.value=3;
    openModal('studyModal');
  });
  document.getElementById('saveStudy')?.addEventListener('click', () => {
    const id = (sName.value || '').toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g,'');
    if (!id) return alert('Please enter a subject');
    const existing = state.study.find(x => x.id === id);
    const obj = { id, name: sName.value.trim(), weeklyGoal: Number(sGoal.value)||1, count: existing?.count ?? 0, lastAction: existing?.lastAction ?? null };
    if (existing) Object.assign(existing, obj);
    else state.study.push(obj);
    save('habit-state', state);
    render();
    closeModal('studyModal');
  });

  document.getElementById('saveTimes')?.addEventListener('click', () => {
    state.wake = $('#wakeTime').value || state.wake;
    state.sleep = $('#sleepTime').value || state.sleep;
    save('habit-state', state);
    render();
    tapNotify('Settings', 'Wake/Sleep times saved.');
  });

  document.getElementById('enableNotifs')?.addEventListener('click', async () => {
    if (!('Notification' in window)) return alert('Notifications not supported.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return alert('Notifications blocked.');
    new Notification('Notifications enabled', { body: 'I will remind you while the app is open.' });
  });
  function tapNotify(title, body) {
    try { if (Notification.permission === 'granted') new Notification(title, { body }); } catch {}
  }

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
        const dueBase = h.lastAction ? new Date(h.lastAction) : now;
        const delay = (interval*60000 - Math.max(0, now - dueBase));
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
  function scheduleInlineReminder(h) { scheduleAll(); }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleAll(); });

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = document.getElementById('installBtn');
    if (btn) {
      btn.hidden = false;
      btn.addEventListener('click', async () => {
        btn.hidden = true;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
      }, { once:true });
    }
  });

  scheduleAll();
}
})();
