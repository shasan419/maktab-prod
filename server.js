/**
 * server.js — Maktab / Madrasa main server
 * Express + Socket.IO for real-time Azan broadcast
 */

const path    = require('path');
const express = require('express');
const http    = require('http');
const session = require('express-session');
const bcrypt  = require('bcryptjs');
const { Server } = require('socket.io');
const store   = require('./store');

const app    = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  // Ensure binary data is handled correctly
  perMessageDeflate: false
});

const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'maktab-secret-key-change-in-prod';

/* ------------------------------------------------------------------ */
/*  Middleware                                                         */
/* ------------------------------------------------------------------ */

const sessionMiddleware = session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }   // 24 hours
});

app.use(sessionMiddleware);
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Share session with Socket.IO
io.engine.use(sessionMiddleware);

/* ------------------------------------------------------------------ */
/*  Bootstrap — create default admin password on first run             */
/* ------------------------------------------------------------------ */

(async function bootstrap() {
  const admin = store.getAdmin();
  if (!admin.passwordHash) {
    const hash = await bcrypt.hash('admin123', 10);
    store.setAdminPassword(hash);
    console.log('✅  Default admin created  →  username: admin  |  password: admin123');
  }
})();

/* ------------------------------------------------------------------ */
/*  Auth helpers                                                       */
/* ------------------------------------------------------------------ */

function requireAuth(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

/* ------------------------------------------------------------------ */
/*  API routes                                                         */
/* ------------------------------------------------------------------ */

// --- Public ---

app.get('/api/data', (_req, res) => {
  res.json(store.getPublicData());
});

app.get('/api/broadcast-status', (_req, res) => {
  res.json({ live: broadcastLive });
});

// --- Auth ---

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const admin = store.getAdmin();
  if (username !== admin.username) return res.status(401).json({ error: 'Invalid credentials' });

  const match = await bcrypt.compare(password, admin.passwordHash);
  if (!match) return res.status(401).json({ error: 'Invalid credentials' });

  req.session.isAdmin = true;
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  res.json({ isAdmin: !!(req.session && req.session.isAdmin) });
});

// --- Admin ---

app.put('/api/prayer-times', requireAuth, (req, res) => {
  const updated = store.setPrayerTimes(req.body);
  io.emit('data-update', store.getPublicData());      // push to all clients
  res.json(updated);
});

app.put('/api/ramadan', requireAuth, (req, res) => {
  const updated = store.setRamadan(req.body);
  io.emit('data-update', store.getPublicData());
  res.json(updated);
});

app.put('/api/announcement', requireAuth, (req, res) => {
  store.setAnnouncement(req.body.text || '');
  io.emit('data-update', store.getPublicData());
  res.json({ ok: true });
});

app.put('/api/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const admin = store.getAdmin();
  const match = await bcrypt.compare(currentPassword, admin.passwordHash);
  if (!match) return res.status(400).json({ error: 'Current password is wrong' });
  const hash = await bcrypt.hash(newPassword, 10);
  store.setAdminPassword(hash);
  res.json({ ok: true });
});

// --- SPA fallbacks ---

app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/login', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));

/* ------------------------------------------------------------------ */
/*  Socket.IO — real-time data + Azan broadcast                        */
/* ------------------------------------------------------------------ */

let broadcastLive = false;
let adminSocket   = null;

io.on('connection', (socket) => {
  const sess = socket.request.session;

  // Send current broadcast status on connect
  socket.emit('broadcast-status', { live: broadcastLive });

  // --- Admin: start broadcast ---
  socket.on('broadcast-start', () => {
    if (!sess || !sess.isAdmin) return;
    broadcastLive = true;
    adminSocket   = socket;
    io.emit('broadcast-status', { live: true });
    console.log('🔴  Azan broadcast started');
  });

  // --- Admin: audio chunk ---
  socket.on('audio-chunk', (chunk) => {
    if (!sess || !sess.isAdmin) return;
    // Relay binary audio to every client EXCEPT admin
    socket.broadcast.emit('audio-chunk', chunk);
  });

  // --- Admin: stop broadcast ---
  socket.on('broadcast-stop', () => {
    if (!sess || !sess.isAdmin) return;
    broadcastLive = false;
    adminSocket   = null;
    io.emit('broadcast-status', { live: false });
    console.log('⬛  Azan broadcast stopped');
  });

  socket.on('disconnect', () => {
    // If the broadcasting admin disconnects, end the broadcast
    if (socket === adminSocket) {
      broadcastLive = false;
      adminSocket   = null;
      io.emit('broadcast-status', { live: false });
      console.log('⬛  Admin disconnected — broadcast ended');
    }
  });
});

/* ------------------------------------------------------------------ */
/*  Start                                                              */
/* ------------------------------------------------------------------ */

server.listen(PORT, () => {
  console.log(`\n🕌  Maktab server running at  http://localhost:${PORT}\n`);
});
