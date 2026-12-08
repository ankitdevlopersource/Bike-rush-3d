import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import {
  getIsoWeekKey,
  validateLeaderboardSubmission,
} from './src/game/leaderboardValidation';
import { migrateSaveData } from './src/game/storage';
import { MapId, OnlineLeaderboardEntry, SaveData } from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_FILE = path.resolve(DATA_DIR, 'online-store.json');

interface ServerOnlineStore {
  leaderboard: OnlineLeaderboardEntry[];
  profiles: Record<
    string,
    {
      updatedAt: string;
      save: SaveData;
    }
  >;
}

function loadServerStore(): ServerOnlineStore {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      return { leaderboard: [], profiles: {} };
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ServerOnlineStore>;
    return {
      leaderboard: Array.isArray(parsed.leaderboard) ? parsed.leaderboard : [],
      profiles:
        parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
    };
  } catch {
    return { leaderboard: [], profiles: {} };
  }
}

function saveServerStore(store: ServerOnlineStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Ignore disk write errors on read-only mounts
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Allow Capacitor Android WebView origins when an APK points to this server
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health & connectivity check (zero AI keys or external services)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'bike-rush-3d-server',
      aiRequired: false,
      serverTime: new Date().toISOString(),
      weekKey: getIsoWeekKey(),
    });
  });

  // Real online leaderboard (empty unless genuine players submit verified runs)
  app.get('/api/leaderboard', (req, res) => {
    const store = loadServerStore();
    const mapFilter = typeof req.query.mapId === 'string' ? (req.query.mapId as MapId | 'all') : 'all';
    const scope = req.query.scope === 'weekly' ? 'weekly' : 'all';
    const currentWeek = getIsoWeekKey();

    let rows = store.leaderboard;
    if (mapFilter !== 'all') {
      rows = rows.filter((r) => r.mapId === mapFilter);
    }
    if (scope === 'weekly') {
      rows = rows.filter((r) => r.weekKey === currentWeek);
    }

    const sorted = [...rows]
      .sort((a, b) => a.finishTimeSec - b.finishTimeSec)
      .slice(0, 50);

    res.json({
      ok: true,
      scope,
      weekKey: currentWeek,
      entries: sorted,
    });
  });

  // Server-validated score submission
  app.post('/api/leaderboard/submit', (req, res) => {
    const check = validateLeaderboardSubmission(req.body);
    if (!check.valid || !check.sanitized) {
      res.status(400).json({ ok: false, error: check.error || 'Invalid submission' });
      return;
    }

    const s = check.sanitized;
    const store = loadServerStore();
    const weekKey = getIsoWeekKey();
    const entry: OnlineLeaderboardEntry = {
      id: `on_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      playerId: s.playerId,
      mapId: s.mapId,
      mode: s.mode,
      bikeId: s.bikeId,
      playerName: s.playerName,
      racingNumber: s.racingNumber,
      finishTimeSec: s.finishTimeSec,
      laps: s.laps,
      weekKey,
      verifiedAt: new Date().toISOString(),
    };

    // Keep player's best weekly record per map+mode or append verified run
    store.leaderboard.push(entry);
    store.leaderboard = store.leaderboard
      .sort((a, b) => a.finishTimeSec - b.finishTimeSec)
      .slice(0, 500);
    saveServerStore(store);

    res.json({ ok: true, entry });
  });

  // Cloud save profile sync
  app.post('/api/profile/sync', (req, res) => {
    const body = req.body as { save?: unknown };
    if (!body || !body.save) {
      res.status(400).json({ ok: false, error: 'Missing save payload' });
      return;
    }

    const sanitized = migrateSaveData(body.save);
    const store = loadServerStore();
    const now = new Date().toISOString();
    store.profiles[sanitized.playerId] = {
      updatedAt: now,
      save: sanitized,
    };
    saveServerStore(store);

    res.json({
      ok: true,
      playerId: sanitized.playerId,
      updatedAt: now,
    });
  });

  app.get('/api/profile/:playerId', (req, res) => {
    const playerId = req.params.playerId;
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(playerId)) {
      res.status(400).json({ ok: false, error: 'Invalid player ID' });
      return;
    }
    const store = loadServerStore();
    const record = store.profiles[playerId];
    if (!record) {
      res.status(404).json({ ok: false, error: 'No cloud profile stored yet' });
      return;
    }
    res.json({
      ok: true,
      updatedAt: record.updatedAt,
      save: record.save,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bike Rush 3D server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
