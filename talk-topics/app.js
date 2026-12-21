// Talk Topics: a shared conversation-starter for Free4Talk rooms.
//
// How syncing works
// - One person is the "host": the OWNER (who opened the app). If the OWNER
//   leaves, the participant with the smallest id takes over automatically.
// - The host holds the shared state (topic, filters, speaker, timer).
// - When anyone presses a button, the action goes to the host. The host
//   applies it and sends the new state to everyone (reliable TCP messages).
// - New people ask the host for the current state when they join.
//
// Protocol reference: https://github.com/daoquangphuong/app-store

(() => {
  'use strict';

  const DEV = ['localhost', '127.0.0.1'].includes(location.hostname);
  const F4T_ORIGIN = 'https://www.free4talk.com';
  // In local development the simulator page plays the role of Free4Talk.
  const PARENT_ORIGIN = DEV ? location.origin : F4T_ORIGIN;
  const PROFILE_URL = DEV
    ? `${location.origin}/dev/external-app-client.html`
    : `${F4T_ORIGIN}/external-app-client.html`;
  const EMBEDDED = window.parent !== window;

  const APP = 'talk-topics';
  const VERSION = 1;
  const DURATIONS = [30, 60, 90, 120, 180];
  const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
  const TOPICS = window.TALK_TOPICS;
  const CATEGORIES = window.TALK_CATEGORIES;
  const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  // ---------- State ----------

  const local = {
    me: { id: '', role: '' },
    participants: [], // [{ id, role }]
    displayMode: 'NORMAL',
    connected: false,
    solo: false, // opened outside Free4Talk (preview)
    soundOn: true,
    timerEndsAt: 0, // performance.now() value when the running timer hits 0
    beepedRev: -1,
    renderedSpeaker: null,
  };

  let shared = {
    rev: 0,
    topicId: -1,
    category: 'all',
    level: 'all',
    speakerId: '',
    duration: 60,
    running: false,
    remainingMs: 60000,
    used: [],
    locked: false,
  };

  // ---------- Participants & host ----------

  function participantIds() {
    const ids = local.participants.map((p) => p.id);
    if (local.me.id && !ids.includes(local.me.id)) ids.push(local.me.id);
    return ids;
  }

  function ownerPresent() {
    return local.me.role === 'OWNER' || local.participants.some((p) => p.role === 'OWNER');
  }

  function hostId() {
    if (local.me.role === 'OWNER') return local.me.id;
    const owner = local.participants.find((p) => p.role === 'OWNER');
    if (owner) return owner.id;
    return participantIds().sort()[0] || '';
  }

  const isHost = () => local.solo || (local.me.id !== '' && hostId() === local.me.id);
  const others = () => participantIds().filter((id) => id !== local.me.id);

  function roleOf(id) {
    if (id === local.me.id) return local.me.role;
    const p = local.participants.find((x) => x.id === id);
    return p ? p.role : '';
  }

  function canControl(id) {
    return !shared.locked || !ownerPresent() || roleOf(id) === 'OWNER';
  }

  // ---------- Messaging ----------

  function post(msg) {
    if (EMBEDDED) window.parent.postMessage(msg, PARENT_ORIGIN);
  }

  function send(to, data) {
    const ids = (Array.isArray(to) ? to : [to]).filter((id) => id && id !== local.me.id);
    if (!ids.length || local.solo) return;
    post({
      cmd: 'MESSAGE',
      protocol: 'TCP',
      to: ids.join('|'),
      data: Object.assign({ app: APP, v: VERSION }, data),
    });
  }

  function broadcast(to) {
    send(to || others(), { t: 'STATE', s: Object.assign({}, shared, { remainingMs: remainingMs() }) });
  }

  // ---------- Timer ----------

  function remainingMs() {
    if (!shared.running) return shared.remainingMs;
    return Math.max(0, local.timerEndsAt - performance.now());
  }

  function resetTimer(s) {
    s.running = false;
    s.remainingMs = s.duration * 1000;
  }

  // ---------- Topics ----------

  function pool(s) {
    const out = [];
    for (let i = 0; i < TOPICS.length; i++) {
      const [cat, level] = TOPICS[i];
      if ((s.category === 'all' || cat === s.category) && (s.level === 'all' || String(level) === s.level)) {
        out.push(i);
      }
    }
    return out;
  }

  function pickTopic(s) {
    const p = pool(s);
    if (!p.length) return -1;
    let fresh = p.filter((i) => !s.used.includes(i) && i !== s.topicId);
    if (!fresh.length) {
      s.used = [];
      fresh = p.filter((i) => i !== s.topicId);
      if (!fresh.length) fresh = p;
    }
    const id = fresh[Math.floor(Math.random() * fresh.length)];
    s.used.push(id);
    if (s.used.length > 200) s.used = s.used.slice(-200);
    return id;
  }

  // ---------- Applying actions (host only) ----------

  function apply(action, fromId) {
    if (!action || typeof action.type !== 'string') return false;
    const { type, value } = action;
    if (type === 'TIMER_DONE' && fromId !== local.me.id) return false;
    if (type !== 'TIMER_DONE' && type !== 'TOGGLE_LOCK' && !canControl(fromId)) return false;

    const s = Object.assign({}, shared, { used: shared.used.slice(), remainingMs: remainingMs() });

    switch (type) {
      case 'NEXT_TOPIC':
        s.topicId = pickTopic(s);
        resetTimer(s);
        break;
      case 'SET_CATEGORY':
        if (value !== 'all' && !has(CATEGORIES, value)) return false;
        s.category = value;
        s.topicId = pickTopic(s);
        resetTimer(s);
        break;
      case 'SET_LEVEL':
        if (!['all', '1', '2', '3'].includes(String(value))) return false;
        s.level = String(value);
        s.topicId = pickTopic(s);
        resetTimer(s);
        break;
      case 'PICK_SPEAKER': {
        const ids = participantIds();
        const choices = ids.length > 1 ? ids.filter((id) => id !== s.speakerId) : ids;
        s.speakerId = choices[Math.floor(Math.random() * choices.length)] || '';
        resetTimer(s);
        break;
      }
      case 'SET_DURATION':
        if (!DURATIONS.includes(value)) return false;
        s.duration = value;
        resetTimer(s);
        break;
      case 'TIMER_START':
        if (s.remainingMs <= 0) s.remainingMs = s.duration * 1000;
        s.running = true;
        break;
      case 'TIMER_PAUSE':
        s.running = false;
        break;
      case 'TIMER_RESET':
        resetTimer(s);
        break;
      case 'TIMER_DONE':
        if (!s.running) return false;
        s.running = false;
        s.remainingMs = 0;
        break;
      case 'TOGGLE_LOCK':
        if (roleOf(fromId) !== 'OWNER') return false;
        s.locked = !s.locked;
        break;
      case 'SPEAKER_LEFT':
        if (fromId !== local.me.id) return false;
        s.speakerId = '';
        break;
      default:
        return false;
    }

    s.rev = shared.rev + 1;
    setShared(s);
    broadcast();
    return true;
  }

  // Called by the buttons. The host applies directly; others ask the host.
  function act(type, value) {
    unlockAudio();
    if (isHost()) apply({ type, value }, local.me.id);
    else send(hostId(), { t: 'ACTION', a: { type, value } });
  }

  function setShared(s) {
    shared = s;
    if (s.running) local.timerEndsAt = performance.now() + s.remainingMs;
    render();
  }

  // Never trust incoming data: rebuild the state from checked values only.
  function sanitize(s) {
    if (!s || typeof s !== 'object') return null;
    const num = (v, min, max, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
    const validTopic = (i) => Number.isInteger(i) && i >= 0 && i < TOPICS.length;
    return {
      rev: num(s.rev, 0, 1e9, 0),
      topicId: validTopic(s.topicId) ? s.topicId : -1,
      category: s.category === 'all' || (typeof s.category === 'string' && has(CATEGORIES, s.category)) ? s.category : 'all',
      level: ['all', '1', '2', '3'].includes(String(s.level)) ? String(s.level) : 'all',
      speakerId: typeof s.speakerId === 'string' ? s.speakerId.slice(0, 128) : '',
      duration: DURATIONS.includes(s.duration) ? s.duration : 60,
      running: s.running === true,
      remainingMs: num(s.remainingMs, 0, 180000, 60000),
      used: Array.isArray(s.used) ? s.used.filter(validTopic).slice(-200) : [],
      locked: s.locked === true,
    };
  }

  // ---------- Free4Talk events ----------

  function onParticipants(list) {
    if (!Array.isArray(list)) return;
    const before = participantIds();
    local.participants = list
      .filter((p) => p && typeof p.id === 'string')
      .map((p) => ({ id: p.id, role: p.role === 'OWNER' ? 'OWNER' : 'GUEST' }));

    if (local.connected && isHost()) {
      const newcomers = others().filter((id) => !before.includes(id));
      if (newcomers.length) broadcast(newcomers);
      if (shared.speakerId && !participantIds().includes(shared.speakerId)) {
        apply({ type: 'SPEAKER_LEFT' }, local.me.id);
      }
    }
    render();
  }

  function onReady() {
    if (local.connected) return;
    local.connected = true;
    if (isHost()) {
      if (shared.topicId === -1) apply({ type: 'NEXT_TOPIC' }, local.me.id);
      else broadcast();
    } else {
      send(hostId(), { t: 'SYNC' });
    }
    render();
  }

  function onPeer(from, data) {
    if (typeof from !== 'string' || !data || data.app !== APP) return;
    switch (data.t) {
      case 'STATE': {
        if (isHost() || from !== hostId()) return;
        const s = sanitize(data.s);
        if (s) setShared(s);
        break;
      }
      case 'ACTION':
        if (isHost() && data.a && typeof data.a === 'object') {
          apply({ type: String(data.a.type), value: data.a.value }, from);
        }
        break;
      case 'SYNC':
        if (isHost()) broadcast([from]);
        break;
      default:
        break;
    }
  }

  function setDisplayMode(mode) {
    local.displayMode = mode === 'MINIMIZED' ? 'MINIMIZED' : 'NORMAL';
    document.body.classList.toggle('minimized', local.displayMode === 'MINIMIZED');
    // Free4Talk rule: no sound while minimized.
    if (audioCtx) {
      if (local.displayMode === 'MINIMIZED') audioCtx.suspend();
      else audioCtx.resume();
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== PARENT_ORIGIN) return;
    const m = event.data;
    if (!m || typeof m !== 'object') return;
    switch (m.cmd) {
      case 'ME':
        if (m.data && typeof m.data.id === 'string') {
          local.me = { id: m.data.id, role: m.data.role === 'OWNER' ? 'OWNER' : 'GUEST' };
          render();
        }
        break;
      case 'PARTICIPANT_LIST':
        onParticipants(m.data);
        break;
      case 'DISPLAY_MODE':
        setDisplayMode(m.data);
        break;
      case 'READY':
        onReady();
        break;
      case 'MESSAGE':
        onPeer(m.from, m.data);
        break;
      default:
        break;
    }
  });

  // ---------- Sound ----------

  let audioCtx = null;

  function unlockAudio() {
    if (audioCtx || !window.AudioContext) return;
    try {
      audioCtx = new AudioContext();
      if (local.displayMode === 'MINIMIZED') audioCtx.suspend();
    } catch (e) {
      audioCtx = null;
    }
  }

  function beep() {
    if (!local.soundOn || !audioCtx || local.displayMode === 'MINIMIZED') return;
    const t = audioCtx.currentTime;
    [0, 0.25].forEach((offset) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, t + offset);
      gain.gain.exponentialRampToValueAtTime(0.2, t + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.2);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t + offset);
      osc.stop(t + offset + 0.22);
    });
  }

  // ---------- Rendering ----------

  const $ = (id) => document.getElementById(id);

  function fmt(ms) {
    const total = Math.ceil(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  function profileFrame(type, id, styles) {
    const params = new URLSearchParams(Object.assign({ type, id }, styles));
    const f = document.createElement('iframe');
    f.src = `${PROFILE_URL}?${params.toString()}`;
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    f.className = type === 'avatar' ? 'avatar' : 'name';
    f.title = type === 'avatar' ? 'Speaker avatar' : 'Speaker name';
    return f;
  }

  function renderSpeaker() {
    const id = shared.speakerId;
    if (local.renderedSpeaker === id) return;
    local.renderedSpeaker = id;
    const box = $('speaker');
    box.textContent = '';
    if (!id) {
      const span = document.createElement('span');
      span.className = 'muted';
      span.textContent = 'Nobody picked yet';
      box.append(span);
      return;
    }
    if (local.solo) {
      const span = document.createElement('strong');
      span.textContent = 'You';
      box.append(span);
    } else {
      box.append(
        profileFrame('avatar', id, { width: '40px', height: '40px' }),
        profileFrame('name', id, { fontSize: '16px', fontWeight: '600', color: '#1d2433', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' })
      );
    }
    if (id === local.me.id) {
      const badge = document.createElement('span');
      badge.className = 'your-turn';
      badge.textContent = 'Your turn!';
      box.append(badge);
    }
  }

  function renderTimer() {
    const ms = remainingMs();
    const el = $('timer');
    el.textContent = fmt(ms);
    el.classList.toggle('done', ms <= 0);
    $('timerBar').style.width = `${Math.max(0, Math.min(100, (ms / (shared.duration * 1000)) * 100))}%`;
    $('timerToggle').textContent = shared.running ? '⏸ Pause' : '▶ Start';
  }

  function render() {
    const topic = TOPICS[shared.topicId];
    if (topic) {
      $('topic').textContent = topic[2];
      $('topicCategory').textContent = CATEGORIES[topic[0]];
      $('topicLevel').textContent = LEVELS[topic[1]];
    } else {
      $('topic').textContent = local.connected ? 'Waiting for the host…' : 'Connecting to Free4Talk…';
      $('topicCategory').textContent = '…';
      $('topicLevel').textContent = '…';
    }

    $('category').value = shared.category;
    $('level').value = shared.level;
    $('duration').value = String(shared.duration);

    const allowed = local.connected && canControl(local.me.id);
    ['nextTopic', 'category', 'level', 'pickSpeaker', 'duration', 'timerToggle', 'timerReset'].forEach((id) => {
      $(id).disabled = !allowed;
    });

    const lock = $('lock');
    lock.hidden = local.solo || local.me.role !== 'OWNER';
    lock.textContent = shared.locked ? '🔒 Only you can control' : '🔓 Everyone can control';

    const count = participantIds().length;
    let people = local.solo ? 'Preview mode' : `${count} ${count === 1 ? 'person' : 'people'} using Talk Topics`;
    if (shared.locked && ownerPresent() && local.me.role !== 'OWNER') people += ' · controls locked by the owner';
    $('people').textContent = people;
    $('sound').textContent = local.soundOn ? '🔔 Sound on' : '🔕 Sound off';

    renderSpeaker();
    renderTimer();
  }

  function setStatus(text) {
    const el = $('status');
    el.textContent = text || '';
    el.hidden = !text;
  }

  // ---------- Timer loop ----------

  setInterval(() => {
    if (!shared.running) return;
    renderTimer();
    if (remainingMs() <= 0 && local.beepedRev !== shared.rev) {
      local.beepedRev = shared.rev;
      beep();
      if (isHost()) apply({ type: 'TIMER_DONE' }, local.me.id);
    }
  }, 200);

  // ---------- Buttons ----------

  const categorySelect = $('category');
  categorySelect.append(new Option('All categories', 'all'));
  Object.keys(CATEGORIES).forEach((id) => categorySelect.append(new Option(CATEGORIES[id], id)));

  $('nextTopic').addEventListener('click', () => act('NEXT_TOPIC'));
  $('category').addEventListener('change', (e) => act('SET_CATEGORY', e.target.value));
  $('level').addEventListener('change', (e) => act('SET_LEVEL', e.target.value));
  $('pickSpeaker').addEventListener('click', () => act('PICK_SPEAKER'));
  $('duration').addEventListener('change', (e) => act('SET_DURATION', Number(e.target.value)));
  $('timerToggle').addEventListener('click', () => act(shared.running ? 'TIMER_PAUSE' : 'TIMER_START'));
  $('timerReset').addEventListener('click', () => act('TIMER_RESET'));
  $('lock').addEventListener('click', () => act('TOGGLE_LOCK'));
  $('sound').addEventListener('click', () => {
    unlockAudio();
    local.soundOn = !local.soundOn;
    render();
  });

  // ---------- Start ----------

  render();

  if (EMBEDDED) {
    // Handshake: listeners are ready, tell Free4Talk.
    post({ cmd: 'READY' });
    setTimeout(() => {
      if (!local.connected) setStatus('Still connecting… Open Talk Topics from the App Store inside a Free4Talk room.');
    }, 6000);
  } else {
    // Opened directly (e.g. on GitHub Pages): solo preview.
    local.solo = true;
    local.me = { id: 'you', role: 'OWNER' };
    local.participants = [{ id: 'you', role: 'OWNER' }];
    setStatus('Preview mode: open Talk Topics from the App Store inside a Free4Talk room to use it with other people.');
    onReady();
  }
})();
