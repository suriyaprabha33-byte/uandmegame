# CRICKET AUCTION ARENA

**TWO PLAYERS. TWO TEAMS. ₹100 CRORE EACH. A REALISTIC 3D CRICKET CHAMPIONSHIP.**

Cricket Auction Arena is a browser-based, server-authoritative 1v1 multiplayer cricket auction and 5-over 3D match game built with React, Vite, Three.js / React Three Fiber, Tailwind CSS, Node.js, Express, and Socket.IO, ready for direct deployment on **Render.com**.

## Key Features

- **1v1 Authenticated Multiplayer Rooms**: Unique Room ID, HMAC-signed security token, QR code generation, and browser camera QR scanning (`jsQR`), plus reconnection & session state recovery.
- **IPL-Style Live Auction Engine**: 120 fictional cricket players across Batsmen, Bowlers, All-Rounders, and Wicket Keepers; ₹100 Crore purse per team; AI auctioneer commentary; 15-second countdown; ₹0.5 Crore minimum increment; deterministic server-side bid ordering; overseas limit & budget-reserve validation.
- **Team Management & Toss**: Reorder batting 1–11, configure bowling attack (min 3 bowlers, max 2 overs each), assign Captain, Vice-Captain & Wicketkeeper with backend validation, followed by an interactive coin toss.
- **Realistic 3D Cricket Stadium (Three.js)**: Stadium turf, pitch, creases, stumps & breaking bails, floodlights, crowd, dugouts, giant scoreboard, umpires, AI fielders, and broadcast / batter / aerial cameras.
- **Cricket Physics & AI Fielding**: Gravity, ball velocity, pitch bounce, swing/spin, bat collision & timing, boundary 4/6 detection, catches, run-outs, wides, no-balls, and complete 2-innings 5-over scorecard.
- **PWA & Offline Practice Mode**: Installable Web App Manifest, Service Worker caching for the app shell and player catalog, and an offline-ready solo 5-over Practice Mode vs AI. (Online 1v1 multiplayer requires an active internet connection.)

## Project Structure

- `server.js` — Express web server (serves `dist/`, SPA fallback, `/health`, REST APIs, and Socket.IO authoritative game engine)
- `server/roomManager.js` — Room lifecycle, QR generation, 2-player cap, authentication & cleanup
- `server/auctionEngine.js` — Server-authoritative auction loop, simultaneous bid processing, and squad validation
- `server/teamValidator.js` — Backend Playing XI validation
- `server/db.js` — Optional PostgreSQL (`DATABASE_URL`), local SQLite (`node:sqlite`), or JSON persistence
- `server/data/players.json` & `public/players.json` — 120 fictional cricket players
- `src/shared/cricketEngine.js` — Shared deterministic 3D ball physics, AI fielding, and 5-over match engine
- `src/components/` — Main Menu, Create/Join Room, QR Scanner, Lobby, Auction Room, Team Management, Toss, 3D Stadium, Scorecard, Results, and Practice Mode
- `render.yaml` — Render Blueprint configuration

## Local Development

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3000` in your browser. To run Vite hot-reload dev mode alongside the backend:

```bash
# Terminal 1
npm run dev:server

# Terminal 2
npm run dev
```

## Run Automated Tests

```bash
npm test
```

## Deploy to Render.com

1. Push this repository to **GitHub**.
2. Go to [Render Dashboard](https://dashboard.render.com/) and click **New + → Blueprint** (or **New + → Web Service**).
3. Connect your GitHub repository. If using Blueprint, Render automatically reads `render.yaml`.
4. If configuring manually as a Web Service:
   - **Environment**: `Node`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/health`
   - **Optional Environment Variables**:
     - `NODE_ENV=production`
     - `ROOM_SECRET=<random-secret-string>`
     - `DATABASE_URL=<postgres-connection-url>` (optional; falls back cleanly to SQLite/JSON if omitted)
5. Deploy! Render provides an HTTPS URL with WebSocket support enabled for Socket.IO. Player 1 creates a room and shares the QR code or invite link with Player 2 on any desktop, Android, or iOS browser.
