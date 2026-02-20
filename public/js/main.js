/**
 * main.js — Homepage logic
 *  • Fetches prayer / Ramadan data
 *  • Renders Hijri + Gregorian dates (browser Intl API — no library)
 *  • Countdown to next prayer
 *  • Listens to live Azan broadcast via Socket.IO + MediaSource API
 */

/* ================================================================ */
/*  State                                                            */
/* ================================================================ */

let prayerData   = null;      // { fajr, sunrise, dhuhr, asr, maghrib, isha, jumuah }
let ramadanData  = null;      // { enabled, sehriTime, iftarTime }
let countdownRef = null;      // setInterval id
let listening    = false;     // is user listening to broadcast?
let mediaSource  = null;
let sourceBuffer = null;
let audioEl      = null;
let bufferQueue  = [];

// Detect Capacitor (Android app) — if running inside the native shell,
// the server URL is injected by Capacitor config. Otherwise connect to
// the same origin the page was served from.
const isCapacitor = typeof window.Capacitor !== 'undefined';
const socket = io({
  // Enable binary handling
  binary: true,
  transports: ['websocket', 'polling']
});

// Keep screen awake during broadcast (Capacitor only)
async function requestWakeLock() {
  if ('wakeLock' in navigator) {
    try { await navigator.wakeLock.request('screen'); } catch {}
  }
}

/* ================================================================ */
/*  Init                                                             */
/* ================================================================ */

document.addEventListener('DOMContentLoaded', async () => {
  renderDates();
  await fetchData();
  setInterval(renderDates, 60_000);  // refresh dates every minute

  // footer year
  document.getElementById('footerYear').textContent = new Date().getFullYear();
});

/* ================================================================ */
/*  Dates                                                            */
/* ================================================================ */

function renderDates() {
  const now = new Date();

  // Gregorian
  const greg = now.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });
  document.getElementById('gregDate').textContent = greg;

  // Hijri (using browser's built-in Intl with islamic-umalqura calendar)
  try {
    const hijri = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', {
      day:   'numeric',
      month: 'long',
      year:  'numeric'
    }).format(now);
    document.getElementById('hijriDate').textContent = hijri;
  } catch {
    // Fallback for older browsers
    document.getElementById('hijriDate').textContent = 'Hijri date unavailable';
  }
}

/* ================================================================ */
/*  Fetch & render data                                              */
/* ================================================================ */

async function fetchData() {
  try {
    const res  = await fetch('/api/data');
    const data = await res.json();
    prayerData  = data.prayerTimes;
    ramadanData = data.ramadan;

    renderPrayerTimes();
    renderRamadan();
    renderAnnouncement(data.announcement);
    startCountdown();
  } catch (err) {
    console.error('Failed to load data', err);
  }
}

/* ================================================================ */
/*  Prayer times                                                     */
/* ================================================================ */

const PRAYER_NAMES = {
  fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr',
  asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha'
};
const PRAYER_ICONS = {
  fajr: '🌅', sunrise: '☀️', dhuhr: '🌤️',
  asr: '⛅', maghrib: '🌇', isha: '🌙'
};

function renderPrayerTimes() {
  const grid = document.getElementById('prayerGrid');
  const next = getNextPrayer();

  grid.innerHTML = Object.entries(PRAYER_NAMES).map(([key, name]) => {
    const active = next && next.key === key ? ' active' : '';
    return `
      <div class="prayer-item${active}" data-prayer="${key}">
        <span class="prayer-name">${PRAYER_ICONS[key]} ${name}</span>
        <span class="prayer-time">${formatTime(prayerData[key])}</span>
      </div>`;
  }).join('');

  // Jumu'ah
  document.getElementById('jumuahTime').textContent = formatTime(prayerData.jumuah);

  // Last updated
  if (prayerData.updatedAt) {
    const d = new Date(prayerData.updatedAt);
    document.getElementById('prayerUpdated').textContent =
      'Last updated: ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

/* ================================================================ */
/*  Ramadan                                                          */
/* ================================================================ */

function renderRamadan() {
  const card = document.getElementById('ramadanCard');
  if (!ramadanData || !ramadanData.enabled) {
    card.style.display = 'none';
    return;
  }
  card.style.display = '';
  document.getElementById('sehriTime').textContent = formatTime(ramadanData.sehriTime);
  document.getElementById('iftarTime').textContent = formatTime(ramadanData.iftarTime);
}

/* ================================================================ */
/*  Announcement                                                     */
/* ================================================================ */

function renderAnnouncement(text) {
  const bar = document.getElementById('announcementBar');
  const el  = document.getElementById('announcementText');
  if (text && text.trim()) {
    el.textContent = text;
    bar.classList.remove('hidden');
  } else {
    bar.classList.add('hidden');
  }
}

/* ================================================================ */
/*  Countdown                                                        */
/* ================================================================ */

// Prayers used for countdown (not sunrise)
const COUNTDOWN_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function getNextPrayer() {
  if (!prayerData) return null;
  const now = todayMinutes();

  for (const key of COUNTDOWN_PRAYERS) {
    const mins = timeToMinutes(prayerData[key]);
    if (mins > now) return { key, name: PRAYER_NAMES[key], minutes: mins };
  }

  // All prayers passed — next is tomorrow's Fajr
  return {
    key: 'fajr',
    name: PRAYER_NAMES.fajr,
    minutes: timeToMinutes(prayerData.fajr) + 24 * 60   // add a full day
  };
}

function getPreviousPrayer() {
  if (!prayerData) return null;
  const now = todayMinutes();

  for (let i = COUNTDOWN_PRAYERS.length - 1; i >= 0; i--) {
    const key  = COUNTDOWN_PRAYERS[i];
    const mins = timeToMinutes(prayerData[key]);
    if (mins <= now) return { key, name: PRAYER_NAMES[key], minutes: mins };
  }

  // Before Fajr — previous is last night's Isha
  return {
    key: 'isha',
    name: PRAYER_NAMES.isha,
    minutes: timeToMinutes(prayerData.isha) - 24 * 60
  };
}

function startCountdown() {
  if (countdownRef) clearInterval(countdownRef);
  updateCountdown();
  countdownRef = setInterval(updateCountdown, 1000);
}

function updateCountdown() {
  const next = getNextPrayer();
  const prev = getPreviousPrayer();
  if (!next) return;

  document.getElementById('countdownLabel').textContent = 'Next Prayer';
  document.getElementById('countdownName').textContent  = next.name;

  const now   = todayMinutes() + (new Date().getSeconds() / 60);
  let diffMin = next.minutes - now;
  if (diffMin < 0) diffMin += 24 * 60;

  const totalSec = Math.max(0, Math.floor(diffMin * 60));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;

  document.getElementById('cdHours').textContent   = String(h).padStart(2, '0');
  document.getElementById('cdMinutes').textContent  = String(m).padStart(2, '0');
  document.getElementById('cdSeconds').textContent  = String(s).padStart(2, '0');

  // Progress bar: how far we are between prev and next prayer
  const span    = next.minutes - (prev ? prev.minutes : next.minutes - 360);
  const elapsed = now - (prev ? prev.minutes : next.minutes - 360);
  const pct     = Math.min(100, Math.max(0, (elapsed / span) * 100));
  document.getElementById('progressBar').style.width = pct + '%';

  // Highlight active prayer in grid
  renderPrayerTimes();
}

/* ================================================================ */
/*  Live Azan Broadcast — Listener                                   */
/* ================================================================ */

socket.on('broadcast-status', ({ live }) => {
  document.getElementById('broadcastOff').classList.toggle('hidden', live);
  document.getElementById('broadcastOn').classList.toggle('hidden', !live);

  if (live) {
    document.getElementById('btnListen').classList.remove('hidden');
  } else {
    document.getElementById('btnListen').classList.add('hidden');
    document.getElementById('btnStop').classList.add('hidden');
    if (listening) stopListening();
  }
});

function toggleListen() {
  if (listening) stopListening();
  else           startListening();
}

function startListening() {
  listening = true;
  document.getElementById('btnListen').classList.add('hidden');
  document.getElementById('btnStop').classList.remove('hidden');
  document.getElementById('audioVisualizer').classList.remove('hidden');

  // --- MediaSource approach for gapless playback ---
  audioEl = document.createElement('audio');
  audioEl.autoplay = true;

  if (window.MediaSource && MediaSource.isTypeSupported('audio/webm; codecs=opus')) {
    mediaSource  = new MediaSource();
    audioEl.src  = URL.createObjectURL(mediaSource);
    bufferQueue  = [];

    mediaSource.addEventListener('sourceopen', () => {
      try {
        sourceBuffer = mediaSource.addSourceBuffer('audio/webm; codecs=opus');
        sourceBuffer.mode = 'sequence';

        sourceBuffer.addEventListener('updateend', () => {
          if (bufferQueue.length > 0 && !sourceBuffer.updating) {
            sourceBuffer.appendBuffer(bufferQueue.shift());
          }
        });
      } catch (e) {
        console.warn('SourceBuffer error, falling back to blob playback', e);
        useFallback();
      }
    });
  } else {
    // Fallback for browsers without MSE + webm/opus
    useFallback();
  }

  // Draw simple visualizer
  drawVisualizer();
}

/* Fallback: queue blobs and play sequentially */
let fallbackMode = false;
let fallbackChunks = [];

function useFallback() {
  fallbackMode = true;
  mediaSource  = null;
  sourceBuffer = null;
}

socket.on('audio-chunk', (chunk) => {
  if (!listening) return;

  // Ensure we have a valid audio element
  if (!audioEl) {
    console.warn('Audio element not initialized');
    return;
  }

  if (fallbackMode) {
    // Play each chunk as a tiny audio blob
    const blob = new Blob([chunk], { type: 'audio/webm; codecs=opus' });
    const url  = URL.createObjectURL(blob);
    fallbackChunks.push(url);
    if (fallbackChunks.length === 1) playNextFallback();
    return;
  }

  // MSE path - ensure MediaSource is ready
  if (!mediaSource || mediaSource.readyState !== 'open') {
    console.warn('MediaSource not ready, queuing chunk');
    bufferQueue.push(new Uint8Array(chunk));
    return;
  }

  // MSE path
  const data = new Uint8Array(chunk);
  if (sourceBuffer && !sourceBuffer.updating) {
    try { 
      sourceBuffer.appendBuffer(data); 
    } catch (e) {
      console.warn('SourceBuffer append error:', e);
      bufferQueue.push(data);
    }
  } else {
    bufferQueue.push(data);
  }
});

function playNextFallback() {
  if (fallbackChunks.length === 0) return;
  const url = fallbackChunks.shift();
  audioEl.src = url;
  audioEl.play().catch(() => {});
  audioEl.onended = () => {
    URL.revokeObjectURL(url);
    playNextFallback();
  };
}

function stopListening() {
  listening = false;
  document.getElementById('btnListen').classList.remove('hidden');
  document.getElementById('btnStop').classList.add('hidden');
  document.getElementById('audioVisualizer').classList.add('hidden');

  if (audioEl) { audioEl.pause(); audioEl.src = ''; audioEl = null; }
  if (mediaSource && mediaSource.readyState === 'open') {
    try { mediaSource.endOfStream(); } catch {}
  }
  mediaSource  = null;
  sourceBuffer = null;
  bufferQueue  = [];
  fallbackMode = false;
  fallbackChunks = [];
}

/* Simple visualizer bars */
function drawVisualizer() {
  const canvas = document.getElementById('vizCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  function frame() {
    if (!listening) { ctx.clearRect(0, 0, W, H); return; }
    ctx.clearRect(0, 0, W, H);
    const bars = 30;
    const bw   = W / bars - 2;
    for (let i = 0; i < bars; i++) {
      const h = Math.random() * H * .7 + H * .1;
      ctx.fillStyle = `hsl(${150 + i * 2}, 70%, 50%)`;
      ctx.fillRect(i * (bw + 2), H - h, bw, h);
    }
    requestAnimationFrame(frame);
  }
  frame();
}

/* ================================================================ */
/*  Real-time updates from server                                    */
/* ================================================================ */

socket.on('data-update', (data) => {
  prayerData  = data.prayerTimes;
  ramadanData = data.ramadan;
  renderPrayerTimes();
  renderRamadan();
  renderAnnouncement(data.announcement);
});

/* ================================================================ */
/*  Helpers                                                          */
/* ================================================================ */

/** "HH:MM" → total minutes */
function timeToMinutes(t) {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/** Current time as total minutes since midnight */
function todayMinutes() {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
}

/** "HH:MM" → "h:mm AM/PM" */
function formatTime(t) {
  if (!t) return '—';
  const [hh, mm] = t.split(':').map(Number);
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12  = hh % 12 || 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
}
