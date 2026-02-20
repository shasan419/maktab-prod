/**
 * admin.js — Admin dashboard logic
 *  • Load / save prayer times, Ramadan settings, announcement
 *  • Live Azan broadcast via microphone → Socket.IO
 *  • Change password
 */

const socket = io({
  // Enable binary handling
  binary: true,
  transports: ['websocket', 'polling']
});

/* ================================================================ */
/*  Auth guard — redirect if not logged in                           */
/* ================================================================ */

(async () => {
  const res = await fetch('/api/me');
  const { isAdmin } = await res.json();
  if (!isAdmin) window.location.href = '/login';
})();

/* ================================================================ */
/*  Load existing data into forms                                    */
/* ================================================================ */

document.addEventListener('DOMContentLoaded', loadData);

async function loadData() {
  try {
    const res  = await fetch('/api/data');
    const data = await res.json();
    const pt   = data.prayerTimes;
    const rm   = data.ramadan;

    // Prayer times
    ['fajr','sunrise','dhuhr','asr','maghrib','isha','jumuah'].forEach(k => {
      const el = document.getElementById(k);
      if (el && pt[k]) el.value = pt[k];
    });

    // Ramadan
    document.getElementById('ramadanEnabled').checked = rm.enabled;
    document.getElementById('sehriTime').value = rm.sehriTime || '';
    document.getElementById('iftarTime').value = rm.iftarTime || '';
    toggleRamadanFields();

    // Announcement
    document.getElementById('announcement').value = data.announcement || '';
  } catch (err) {
    console.error('Failed to load data', err);
  }
}

/* ================================================================ */
/*  Save prayer times                                                */
/* ================================================================ */

document.getElementById('prayerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {};
  ['fajr','sunrise','dhuhr','asr','maghrib','isha','jumuah'].forEach(k => {
    body[k] = document.getElementById(k).value;
  });

  const res = await fetch('/api/prayer-times', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  flashMsg('prayerMsg', res.ok ? '✓ Saved!' : '✗ Error');
});

/* ================================================================ */
/*  Ramadan settings                                                 */
/* ================================================================ */

document.getElementById('ramadanEnabled').addEventListener('change', toggleRamadanFields);

function toggleRamadanFields() {
  const on = document.getElementById('ramadanEnabled').checked;
  document.getElementById('ramadanFields').style.opacity = on ? '1' : '.4';
}

document.getElementById('ramadanForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    enabled:   document.getElementById('ramadanEnabled').checked,
    sehriTime: document.getElementById('sehriTime').value,
    iftarTime: document.getElementById('iftarTime').value
  };

  const res = await fetch('/api/ramadan', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  flashMsg('ramadanMsg', res.ok ? '✓ Saved!' : '✗ Error');
});

/* ================================================================ */
/*  Announcement                                                     */
/* ================================================================ */

document.getElementById('announcementForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = document.getElementById('announcement').value;

  const res = await fetch('/api/announcement', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text })
  });

  flashMsg('announceMsg', res.ok ? '✓ Updated!' : '✗ Error');
});

/* ================================================================ */
/*  Change password                                                  */
/* ================================================================ */

document.getElementById('passwordForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    currentPassword: document.getElementById('currentPassword').value,
    newPassword:     document.getElementById('newPassword').value
  };

  const res  = await fetch('/api/change-password', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();

  if (res.ok) {
    flashMsg('passwordMsg', '✓ Password changed!');
    document.getElementById('passwordForm').reset();
  } else {
    flashMsg('passwordMsg', '✗ ' + (data.error || 'Error'), true);
  }
});

/* ================================================================ */
/*  Logout                                                           */
/* ================================================================ */

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/login';
}

/* ================================================================ */
/*  Live Azan Broadcast — Admin (Transmitter)                        */
/* ================================================================ */

let mediaRecorder = null;
let micStream     = null;
let broadcasting  = false;

async function startBroadcast() {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    alert('Microphone access is required to broadcast Azan.\n\n' + err.message);
    return;
  }

  // Determine best supported mime type
  const mimeType = getSupportedMime();
  if (!mimeType) {
    alert('Your browser does not support audio recording. Please use Chrome or Edge.');
    micStream.getTracks().forEach(t => t.stop());
    return;
  }

  mediaRecorder = new MediaRecorder(micStream, { mimeType });

  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) {
      e.data.arrayBuffer().then(buf => {
        socket.emit('audio-chunk', buf);
      });
    }
  };

  mediaRecorder.start(250);   // send a chunk every 250 ms
  broadcasting = true;

  socket.emit('broadcast-start');

  document.getElementById('btnStartBroadcast').classList.add('hidden');
  document.getElementById('btnStopBroadcast').classList.remove('hidden');
  document.getElementById('broadcastIndicator').classList.remove('hidden');

  drawAdminVisualizer();
}

function stopBroadcast() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop());
  }
  broadcasting  = false;
  mediaRecorder = null;
  micStream     = null;

  socket.emit('broadcast-stop');

  document.getElementById('btnStartBroadcast').classList.remove('hidden');
  document.getElementById('btnStopBroadcast').classList.add('hidden');
  document.getElementById('broadcastIndicator').classList.add('hidden');
}

function getSupportedMime() {
  const types = [
    'audio/webm; codecs=opus',
    'audio/webm',
    'audio/ogg; codecs=opus',
    'audio/mp4'
  ];
  for (const t of types) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return null;
}

/* Simple admin visualizer */
function drawAdminVisualizer() {
  const canvas = document.getElementById('adminVizCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  // Connect analyser
  const audioCtx  = new AudioContext();
  const source    = audioCtx.createMediaStreamSource(micStream);
  const analyser  = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  source.connect(analyser);
  const dataArr = new Uint8Array(analyser.frequencyBinCount);

  function frame() {
    if (!broadcasting) { ctx.clearRect(0, 0, W, H); audioCtx.close(); return; }
    analyser.getByteFrequencyData(dataArr);
    ctx.clearRect(0, 0, W, H);
    const bars = dataArr.length;
    const bw   = W / bars - 1;
    for (let i = 0; i < bars; i++) {
      const h = (dataArr[i] / 255) * H;
      ctx.fillStyle = `hsl(${120 + i * 4}, 80%, 50%)`;
      ctx.fillRect(i * (bw + 1), H - h, bw, h);
    }
    requestAnimationFrame(frame);
  }
  frame();
}

/* ================================================================ */
/*  Helpers                                                          */
/* ================================================================ */

function flashMsg(id, text, isError) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.style.color = isError ? 'var(--clr-danger)' : 'var(--clr-success)';
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3000);
}
