const DEFAULT_CLIENT_ID = 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com';
const SCOPES = 'https://www.googleapis.com/auth/fitness.activity.read https://www.googleapis.com/auth/fitness.location.read';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

// --- PWA Install Prompt ---
let deferredPrompt = null;
const installBtn = document.getElementById('installBtn');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.style.display = 'block';
});
installBtn.onclick = async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.style.display = 'none';
};

// --- 1. Notifications Helper ---
async function notifyUser(title, body) {
  if (Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) reg.showNotification(title, { body, vibrate: [300, 150, 300] });
    else new Notification(title, { body });
  }
}

document.getElementById('notifBtn').onclick = async () => {
  const perm = await Notification.requestPermission();
  alert(perm === 'granted' ? 'Notifications enabled!' : 'Notification permission denied.');
};

// --- 2. Daily God Photos (Darshan) + Devotional Music ---
function createSacredCardSvg(title, mantra, bg1, bg2, symbol) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="480" viewBox="0 0 800 480">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="480" fill="url(#g)"/>
    <circle cx="400" cy="195" r="95" fill="rgba(255,255,255,0.18)"/>
    <text x="400" y="220" text-anchor="middle" font-size="96" fill="#fff">${symbol}</text>
    <text x="400" y="340" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="bold" fill="#fff">${title}</text>
    <text x="400" y="385" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#fef3c7">${mantra}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Each deity has a unique calm meditative frequency set (tanpura/bell harmonic pattern)
const DEFAULT_DARSHANS = [
  { id: 'sun', name: 'Sunday - Surya Narayana', blessing: 'Om Suryaya Namaha — Radiant health and clarity.', musicName: 'Surya Dawn Chime', freqs: [261.63, 329.63, 392.00, 523.25], img: createSacredCardSvg('Sri Surya Narayana', 'Om Suryaya Namaha', '#ea580c', '#f59e0b', '☀️') },
  { id: 'shiva', name: 'Monday - Lord Shiva', blessing: 'Om Namah Shivaya — Peace, strength, and stillness.', musicName: 'Shiva Deep Om Drone', freqs: [130.81, 196.00, 261.63, 311.13], img: createSacredCardSvg('Lord Shiva', 'Om Namah Shivaya', '#1e3a8a', '#0284c7', '🔱') },
  { id: 'hanuman', name: 'Tuesday - Lord Hanuman', blessing: 'Om Hanumate Namaha — Courage, devotion, and energy.', musicName: 'Hanuman Temple Bell', freqs: [196.00, 246.94, 293.66, 392.00], img: createSacredCardSvg('Sri Anjaneya Swamy', 'Om Hanumate Namaha', '#b91c1c', '#ea580c', '🙏') },
  { id: 'ganesha', name: 'Wednesday - Lord Ganesha', blessing: 'Om Gam Ganapataye Namaha — Wisdom and auspicious beginnings.', musicName: 'Ganesha Morning Flute', freqs: [220.00, 277.18, 329.63, 440.00], img: createSacredCardSvg('Sri Maha Ganapathi', 'Om Gam Ganapataye Namaha', '#9a3412', '#d97706', '🕉️') },
  { id: 'guru', name: 'Thursday - Sri Venkateswara & Guru', blessing: 'Om Namo Venkatesaya — Grace and steady progress.', musicName: 'Venkateswara Suprabhatam Tone', freqs: [174.61, 220.00, 261.63, 349.23], img: createSacredCardSvg('Sri Venkateswara Swamy', 'Om Namo Venkatesaya', '#78350f', '#ca8a04', '🪔') },
  { id: 'lakshmi', name: 'Friday - Goddess Lakshmi & Durga', blessing: 'Om Sri Mahalakshmyai Namaha — Prosperity and harmony.', musicName: 'Mahalakshmi Peaceful Veena', freqs: [246.94, 293.66, 369.99, 493.88], img: createSacredCardSvg('Sri Mahalakshmi Devi', 'Om Sri Mahalakshmyai Namaha', '#9d174d', '#e11d48', '🪷') },
  { id: 'balaji', name: 'Saturday - Sri Venkateswara & Hanuman', blessing: 'Govinda Govinda — Protection and discipline on your journey.', musicName: 'Balaji Sanctum Chime', freqs: [146.83, 220.00, 293.66, 440.00], img: createSacredCardSvg('Sri Balaji Darshan', 'Om Namo Narayanaya', '#312e81', '#4f46e5', '✨') }
];

// Built-in Offline Devotional Synthesizer
let devAudioCtx = null;
let devDroneNodes = [];
let devMelodyTimer = null;
let customAudioMap = {}; // in-memory URLs for session MP3 uploads

function stopDevotionalMusic() {
  if (devMelodyTimer) { clearInterval(devMelodyTimer); devMelodyTimer = null; }
  devDroneNodes.forEach(n => { try { n.stop(); } catch (_) {} });
  devDroneNodes = [];
  const audioEl = document.getElementById('customAudioPlayer');
  audioEl.pause();
  document.getElementById('stopMusicBtn').style.display = 'none';
  document.getElementById('playMusicBtn').style.display = 'inline-block';
  document.getElementById('musicStatus').textContent = 'Devotional Music: Stopped';
}

function playTempleChime(ctx, freq) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.14, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 2.9);
}

function playDevotionalMusic(deity) {
  stopDevotionalMusic();
  const audioEl = document.getElementById('customAudioPlayer');
  if (customAudioMap[deity.id]) {
    audioEl.src = customAudioMap[deity.id];
    audioEl.style.display = 'block';
    audioEl.loop = true;
    audioEl.play();
    document.getElementById('playMusicBtn').style.display = 'none';
    document.getElementById('stopMusicBtn').style.display = 'inline-block';
    document.getElementById('musicStatus').textContent = `Playing Custom MP3: ${deity.name}`;
    return;
  }

  audioEl.style.display = 'none';
  devAudioCtx = devAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
  if (devAudioCtx.state === 'suspended') devAudioCtx.resume();

  const freqs = deity.freqs || [196, 261.63, 329.63, 392];
  // Soft continuous Om / tanpura drone
  const drone = devAudioCtx.createOscillator();
  const droneGain = devAudioCtx.createGain();
  drone.type = 'sine';
  drone.frequency.value = freqs[0] / 2;
  droneGain.gain.value = 0.06;
  drone.connect(droneGain);
  droneGain.connect(devAudioCtx.destination);
  drone.start();
  devDroneNodes.push(drone);

  // Soft temple chime loop
  let step = 0;
  playTempleChime(devAudioCtx, freqs[step % freqs.length]);
  devMelodyTimer = setInterval(() => {
    step++;
    playTempleChime(devAudioCtx, freqs[step % freqs.length]);
  }, 2400);

  document.getElementById('playMusicBtn').style.display = 'none';
  document.getElementById('stopMusicBtn').style.display = 'inline-block';
  document.getElementById('musicStatus').textContent = `Playing: ${deity.musicName || 'Devotional Tone'}`;
}

function initDailyDarshan() {
  const savedCustom = JSON.parse(localStorage.getItem('journeyCustomDarshans') || '[]');
  const gallery = [...savedCustom, ...DEFAULT_DARSHANS];
  let currentIndex = savedCustom.length > 0 ? 0 : new Date().getDay();

  const getCurrentDeity = () => gallery[currentIndex % gallery.length];

  const renderDarshan = () => {
    const item = getCurrentDeity();
    document.getElementById('godPhoto').src = item.img;
    document.getElementById('godName').textContent = item.name;
    document.getElementById('godBlessing').textContent = item.blessing;
    stopDevotionalMusic();
    if (customAudioMap[item.id]) {
      document.getElementById('musicHint').textContent = 'Custom MP3 ready for this deity. Click Play Music.';
    } else {
      document.getElementById('musicHint').textContent = `Built-in "${item.musicName || 'Devotional Tone'}" ready (offline). Or upload your own MP3.`;
    }
  };
  renderDarshan();

  document.getElementById('prevGodBtn').onclick = () => {
    currentIndex = (currentIndex - 1 + gallery.length) % gallery.length;
    renderDarshan();
  };
  document.getElementById('nextGodBtn').onclick = () => {
    currentIndex = (currentIndex + 1) % gallery.length;
    renderDarshan();
  };
  document.getElementById('playMusicBtn').onclick = () => playDevotionalMusic(getCurrentDeity());
  document.getElementById('stopMusicBtn').onclick = stopDevotionalMusic;

  document.getElementById('uploadMusicBtn').onclick = () => {
    document.getElementById('customMusicInput').click();
  };
  document.getElementById('customMusicInput').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const deity = getCurrentDeity();
    customAudioMap[deity.id] = URL.createObjectURL(file);
    playDevotionalMusic(deity);
  };

  document.getElementById('uploadGodBtn').onclick = () => {
    document.getElementById('customGodInput').click();
  };
  document.getElementById('customGodInput').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const entry = {
        id: 'custom_' + Date.now(),
        name: file.name.replace(/\.[^.]+$/, ''),
        blessing: 'Personal Daily Darshan',
        musicName: 'Sacred Bell Tone',
        freqs: [220, 277.18, 329.63, 440],
        img: reader.result
      };
      savedCustom.unshift(entry);
      localStorage.setItem('journeyCustomDarshans', JSON.stringify(savedCustom.slice(0, 10)));
      gallery.unshift(entry);
      currentIndex = 0;
      renderDarshan();
    };
    reader.readAsDataURL(file);
  };
}

// --- 3. Google Fit ---
let tokenClient = null;
function getClientId() {
  return (localStorage.getItem('journeyGoogleClientId') || DEFAULT_CLIENT_ID).trim();
}

function initGoogleFit() {
  const input = document.getElementById('clientIdInput');
  const status = document.getElementById('fitStatus');
  const saved = localStorage.getItem('journeyGoogleClientId') || '';
  input.value = saved;

  const setupClient = () => {
    const cid = getClientId();
    if (cid === DEFAULT_CLIENT_ID || !cid.endsWith('.apps.googleusercontent.com')) {
      status.textContent = 'Paste your Google OAuth Client ID above and click Save Client ID to connect Google Fit.';
      return;
    }
    if (window.google?.accounts?.oauth2) {
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: cid,
        scope: SCOPES,
        callback: (resp) => {
          if (resp.access_token) {
            status.textContent = 'Connected! Syncing today\'s activity...';
            fetchTodayFitness(resp.access_token);
          } else {
            status.textContent = 'Authorization failed. Check your Test Users & Origins in Google Cloud Console.';
          }
        }
      });
      status.textContent = 'Client ID saved. Click Connect Google Fit.';
    }
  };

  setupClient();

  document.getElementById('saveClientIdBtn').onclick = () => {
    const val = input.value.trim();
    if (!val.endsWith('.apps.googleusercontent.com')) {
      alert('Please enter a valid Google Client ID ending with .apps.googleusercontent.com');
      return;
    }
    localStorage.setItem('journeyGoogleClientId', val);
    setupClient();
    alert('Client ID saved!');
  };

  document.getElementById('loginBtn').onclick = () => {
    if (!tokenClient) setupClient();
    if (tokenClient) tokenClient.requestAccessToken();
    else alert('First paste and save your Google OAuth Client ID below.');
  };
}

async function fetchTodayFitness(accessToken) {
  const status = document.getElementById('fitStatus');
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const res = await fetch('https://www.googleapis.com/fitness/v1/users/me/dataset:aggregate', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        aggregateBy: [
          { dataTypeName: 'com.google.step_count.delta', dataSourceId: 'derived:com.google.step_count.delta:com.google.android.gms:estimated_steps' },
          { dataTypeName: 'com.google.distance.delta', dataSourceId: 'derived:com.google.distance.delta:com.google.android.gms:merge_distance_delta' },
          { dataTypeName: 'com.google.calories.expended', dataSourceId: 'derived:com.google.calories.expended:com.google.android.gms:merge_calories_expended' }
        ],
        bucketByTime: { durationMillis: Date.now() - startOfDay.getTime() },
        startTimeMillis: startOfDay.getTime(),
        endTimeMillis: Date.now()
      })
    });
    const data = await res.json();
    const ds = data.bucket?.[0]?.dataset || [];
    document.getElementById('steps').textContent = (ds[0]?.point?.[0]?.value?.[0]?.intVal || 0).toLocaleString();
    document.getElementById('distance').textContent = ((ds[1]?.point?.[0]?.value?.[0]?.fpVal || 0) / 1000).toFixed(2);
    document.getElementById('calories').textContent = Math.round(ds[2]?.point?.[0]?.value?.[0]?.fpVal || 0);
    status.textContent = 'Last synced: ' + new Date().toLocaleTimeString();
  } catch (err) {
    status.textContent = 'Could not fetch Google Fit data. Try reconnecting.';
  }
}

// --- 4. Water Reminder ---
function initWaterTracker() {
  const todayKey = 'water_' + new Date().toISOString().slice(0, 10);
  let ml = Number(localStorage.getItem(todayKey) || 0);
  let timerId = null;

  const render = () => {
    document.getElementById('waterMl').textContent = ml;
    document.getElementById('waterGlasses').textContent = Math.floor(ml / 250);
    localStorage.setItem(todayKey, String(ml));
  };
  render();

  document.getElementById('addWaterBtn').onclick = () => { ml += 250; render(); };
  document.getElementById('resetWaterBtn').onclick = () => { ml = 0; render(); };

  const scheduleWater = () => {
    if (timerId) clearInterval(timerId);
    if (!document.getElementById('waterReminderToggle').checked) return;
    const mins = Number(document.getElementById('waterInterval').value);
    timerId = setInterval(() => {
      notifyUser('Time to Drink Water!', 'Have a glass (250 ml) of water.');
    }, mins * 60 * 1000);
  };

  document.getElementById('waterReminderToggle').onchange = scheduleWater;
  document.getElementById('waterInterval').onchange = scheduleWater;
}

// --- 5. Early Morning Alarm ---
let alarmLoop = null;
let audioCtx = null;

function playBeep() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 880;
  gain.gain.value = 0.3;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  setTimeout(() => osc.stop(), 600);
}

function triggerAlarm() {
  document.getElementById('stopAlarmBtn').style.display = 'inline-block';
  notifyUser('Good Morning!', 'Time to wake up and start your Journey!');
  if (!alarmLoop) alarmLoop = setInterval(playBeep, 1200);
}

function stopAlarm() {
  if (alarmLoop) { clearInterval(alarmLoop); alarmLoop = null; }
  document.getElementById('stopAlarmBtn').style.display = 'none';
}

function initMorningAlarm() {
  const timeInput = document.getElementById('alarmTime');
  const toggle = document.getElementById('alarmToggle');
  const status = document.getElementById('alarmStatus');

  timeInput.value = localStorage.getItem('morningAlarmTime') || '05:30';
  toggle.checked = localStorage.getItem('morningAlarmOn') === 'true';

  const updateStatus = () => {
    localStorage.setItem('morningAlarmTime', timeInput.value);
    localStorage.setItem('morningAlarmOn', String(toggle.checked));
    status.textContent = toggle.checked
      ? `Alarm set for ${timeInput.value} (rings while app is open).`
      : 'Alarm is off.';
  };
  updateStatus();

  timeInput.onchange = updateStatus;
  toggle.onchange = updateStatus;
  document.getElementById('testAlarmBtn').onclick = triggerAlarm;
  document.getElementById('stopAlarmBtn').onclick = stopAlarm;

  let lastTriggeredDate = '';
  setInterval(() => {
    if (!toggle.checked) return;
    const now = new Date();
    const hhmm = now.toTimeString().slice(0, 5);
    const today = now.toISOString().slice(0, 10);
    if (hhmm === timeInput.value && lastTriggeredDate !== today) {
      lastTriggeredDate = today;
      triggerAlarm();
    }
  }, 5000);

  document.getElementById('exportIcsBtn').onclick = () => {
    const [hh, mm] = timeInput.value.split(':');
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT',
      `DTSTART:${ymd}T${hh}${mm}00`,
      `DTEND:${ymd}T${hh}${mm}00`,
      'SUMMARY:Journey Early Morning Alarm',
      'RRULE:FREQ=DAILY',
      'BEGIN:VALARM', 'TRIGGER:-PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Wake up!', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'morning-alarm.ics';
    a.click();
  };
}

window.onload = () => {
  initDailyDarshan();
  initGoogleFit();
  initWaterTracker();
  initMorningAlarm();
};
