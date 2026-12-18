const CLIENT_ID = 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com';
const SCOPES = 'https://www.googleapis.com/auth/fitness.activity.read https://www.googleapis.com/auth/fitness.location.read';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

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

// --- 2. Daily God Photos (Darshan) ---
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

const DEFAULT_DARSHANS = [
  { name: 'Sunday - Surya Narayana', blessing: 'Om Suryaya Namaha — Radiant health and clarity.', img: createSacredCardSvg('Sri Surya Narayana', 'Om Suryaya Namaha', '#ea580c', '#f59e0b', '☀️') },
  { name: 'Monday - Lord Shiva', blessing: 'Om Namah Shivaya — Peace, strength, and stillness.', img: createSacredCardSvg('Lord Shiva', 'Om Namah Shivaya', '#1e3a8a', '#0284c7', '🔱') },
  { name: 'Tuesday - Lord Hanuman', blessing: 'Om Hanumate Namaha — Courage, devotion, and energy.', img: createSacredCardSvg('Sri Anjaneya Swamy', 'Om Hanumate Namaha', '#b91c1c', '#ea580c', '🙏') },
  { name: 'Wednesday - Lord Ganesha', blessing: 'Om Gam Ganapataye Namaha — Wisdom and auspicious beginnings.', img: createSacredCardSvg('Sri Maha Ganapathi', 'Om Gam Ganapataye Namaha', '#9a3412', '#d97706', '🕉️') },
  { name: 'Thursday - Sri Venkateswara & Guru', blessing: 'Om Namo Venkatesaya — Grace and steady progress.', img: createSacredCardSvg('Sri Venkateswara Swamy', 'Om Namo Venkatesaya', '#78350f', '#ca8a04', '🪔') },
  { name: 'Friday - Goddess Lakshmi & Durga', blessing: 'Om Sri Mahalakshmyai Namaha — Prosperity and harmony.', img: createSacredCardSvg('Sri Mahalakshmi Devi', 'Om Sri Mahalakshmyai Namaha', '#9d174d', '#e11d48', '🪷') },
  { name: 'Saturday - Sri Venkateswara & Hanuman', blessing: 'Govinda Govinda — Protection and discipline on your journey.', img: createSacredCardSvg('Sri Balaji Darshan', 'Om Namo Narayanaya', '#312e81', '#4f46e5', '✨') }
];

function initDailyDarshan() {
  const savedCustom = JSON.parse(localStorage.getItem('journeyCustomDarshans') || '[]');
  const gallery = [...savedCustom, ...DEFAULT_DARSHANS];
  let currentIndex = savedCustom.length > 0 ? 0 : new Date().getDay();

  const renderDarshan = () => {
    const item = gallery[currentIndex % gallery.length];
    document.getElementById('godPhoto').src = item.img;
    document.getElementById('godName').textContent = item.name;
    document.getElementById('godBlessing').textContent = item.blessing;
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
  document.getElementById('uploadGodBtn').onclick = () => {
    document.getElementById('customGodInput').click();
  };
  document.getElementById('customGodInput').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const entry = {
        name: file.name.replace(/\.[^.]+$/, ''),
        blessing: 'Personal Daily Darshan',
        img: reader.result
      };
      savedCustom.unshift(entry);
      localStorage.setItem('journeyCustomDarshans', JSON.stringify(savedCustom.slice(0, 15)));
      gallery.unshift(entry);
      currentIndex = 0;
      renderDarshan();
    };
    reader.readAsDataURL(file);
  };
}

// --- 3. Google Fit ---
let tokenClient;
window.onload = () => {
  if (window.google) {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: (resp) => { if (resp.access_token) fetchTodayFitness(resp.access_token); }
    });
  }
  document.getElementById('loginBtn').onclick = () => tokenClient?.requestAccessToken();
  initDailyDarshan();
  initWaterTracker();
  initMorningAlarm();
};

async function fetchTodayFitness(accessToken) {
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
      notifyUser('💧 Time to Drink Water!', 'Have a glass (250 ml) of water.');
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
  notifyUser('⏰ Good Morning!', 'Time to wake up and start your Journey!');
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
