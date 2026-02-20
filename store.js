/**
 * store.js — Lightweight JSON file-based storage
 * No native modules needed; works everywhere Node runs.
 */

const fs   = require('fs');
const path = require('path');

const DATA_DIR  = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');

/* ---------- default seed data ---------- */
const DEFAULTS = {
  admin: {
    username: 'admin',
    // default password: "admin123"  — bcryptjs hash generated at first run
    passwordHash: null
  },
  prayerTimes: {
    fajr:    '05:15',
    sunrise: '06:30',
    dhuhr:   '12:30',
    asr:     '15:45',
    maghrib: '18:15',
    isha:    '19:45',
    jumuah:  '13:15',
    updatedAt: null
  },
  ramadan: {
    enabled: false,
    sehriTime:  '04:45',
    iftarTime:  '18:20',
    updatedAt: null
  },
  announcement: ''
};

/* ---------- helpers ---------- */

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function read() {
  ensureDir();
  if (!fs.existsSync(DATA_FILE)) {
    write(DEFAULTS);
    return JSON.parse(JSON.stringify(DEFAULTS));
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
}

function write(data) {
  ensureDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

/* ---------- public API ---------- */

/** Get the full store object */
function getStore()       { return read(); }

/** Get only public data (no password hash) */
function getPublicData() {
  const s = read();
  return {
    prayerTimes: s.prayerTimes,
    ramadan:     s.ramadan,
    announcement: s.announcement
  };
}

/** Update prayer times */
function setPrayerTimes(times) {
  const s = read();
  s.prayerTimes = { ...s.prayerTimes, ...times, updatedAt: new Date().toISOString() };
  write(s);
  return s.prayerTimes;
}

/** Update Ramadan settings */
function setRamadan(settings) {
  const s = read();
  s.ramadan = { ...s.ramadan, ...settings, updatedAt: new Date().toISOString() };
  write(s);
  return s.ramadan;
}

/** Update announcement */
function setAnnouncement(text) {
  const s = read();
  s.announcement = text;
  write(s);
}

/** Get admin record */
function getAdmin() {
  return read().admin;
}

/** Set admin password hash */
function setAdminPassword(hash) {
  const s = read();
  s.admin.passwordHash = hash;
  write(s);
}

module.exports = {
  getStore,
  getPublicData,
  setPrayerTimes,
  setRamadan,
  setAnnouncement,
  getAdmin,
  setAdminPassword
};
