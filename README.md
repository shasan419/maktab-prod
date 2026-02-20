# 🕌 Maktab — Madrasa Homepage

A beautiful, real-time web application for your Maktab/Madrasa featuring:

- **Namaz (Prayer) Times** — updated by admin only
- **Ramadan Timings** — Sehri & Iftar (toggle on/off)
- **Hijri & Gregorian Dates** — auto-calculated using the browser
- **Live Countdown** — time remaining until the next prayer
- **Live Azan Broadcast** — admin transmits from microphone, everyone listens in real time via Socket.IO

---

## 📋 Prerequisites

| Requirement | Version |
|-------------|---------|
| **Node.js** | 18 or later |
| **npm**     | comes with Node.js |

👉 Download Node.js: <https://nodejs.org>

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start

# 3. Open in browser
#    Homepage  →  http://localhost:3000
#    Admin     →  http://localhost:3000/login
```

### Default Admin Credentials

| Field    | Value      |
|----------|------------|
| Username | `admin`    |
| Password | `admin123` |

> ⚠️ Change the password immediately after first login!

---

## 🗂 Project Structure

```
maktab/
├── server.js            # Express + Socket.IO server
├── store.js             # JSON file-based storage
├── package.json
├── data/
│   └── store.json       # auto-created on first run
└── public/
    ├── index.html       # Homepage
    ├── login.html       # Admin login
    ├── admin.html       # Admin dashboard
    ├── css/
    │   └── style.css    # Islamic-themed styles
    └── js/
        ├── main.js      # Homepage logic
        └── admin.js     # Admin logic
```

---

## ✨ Features in Detail

### 🕐 Prayer Times
- Six daily prayers: Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha
- Separate Jumu'ah time
- Real-time countdown with progress bar
- Current/next prayer is highlighted

### 🌙 Ramadan Mode
- Toggle on/off from admin panel
- Shows Sehri (Suhoor) and Iftar times
- Beautiful cards with themed colors

### 📅 Hijri Date
- Uses the browser's built-in `Intl.DateTimeFormat` with `islamic-umalqura` calendar
- Zero dependencies — works in all modern browsers
- Displays alongside the Gregorian date

### 📻 Live Azan Broadcast
- **Technology**: Socket.IO for real-time audio relay
- **Admin side**: Captures microphone via `MediaRecorder API`, sends audio chunks every 250ms
- **Listener side**: Receives chunks and plays via `MediaSource Extensions` (with fallback)
- **Free & reliable**: No third-party streaming service needed — runs entirely on your server
- Real-time audio visualizer on both admin and listener sides

### 📢 Announcements
- Admin can post announcements that appear as a banner on the homepage
- Clear the text to hide the banner

---

## 🔧 Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `PORT`              | `3000`  | Server port |
| `SESSION_SECRET`    | (built-in) | Session cookie secret — change in production |

---

## 📱 PWA — Install on Any Phone

The app is a **Progressive Web App**. On Android Chrome, tap the ⋮ menu → **"Install app"** or **"Add to home screen"**. It will look and feel like a native app — no Play Store needed!

---

## 📱 Android App (Capacitor)

Want a real `.apk` / Play Store listing? The project includes a [Capacitor](https://capacitorjs.com) setup.

### Prerequisites

| Tool | Notes |
|------|-------|
| **Node.js 18+** | [nodejs.org](https://nodejs.org) |
| **Android Studio** | [developer.android.com/studio](https://developer.android.com/studio) |
| **Java 17+** | Comes bundled with Android Studio |

### Build steps

```bash
# 1. Install all dependencies
npm install

# 2. Generate PWA icons
npm run icons

# 3. Add the Android platform (only once)
npm run android:init

# 4. Configure Android project for your server
#    For local dev (emulator → host machine):
node setup-android.js

#    For production (your public server URL):
node setup-android.js https://maktab.yourserver.com

# 5. Sync web assets into Android project
npm run android:sync

# 6. Open in Android Studio (build & run from there)
npm run android:open
```

> **How it works:** The Android app is a WebView that loads your Node.js server. You host the server somewhere (VPS, Render, Railway, etc.) and the app connects to it. All features — prayer times, Azan broadcast — work exactly like the web version.

---

## 🔧 Configuration

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `PORT`              | `3000`  | Server port |
| `SESSION_SECRET`    | (built-in) | Session cookie secret — change in production |

---

## 📱 Responsive Design

The app is fully responsive and works great on:
- 📱 Mobile phones
- 📟 Tablets  
- 🖥️ Desktops

---

## License

ISC
