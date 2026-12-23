import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const SIGNING_SECRET = process.env.PAYMENT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

interface FirebaseConfigFile {
  apiKey?: string;
}

function loadFirebaseApiKey(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return '';
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseConfigFile;
    return typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  } catch {
    return '';
  }
}

const FIREBASE_WEB_API_KEY = loadFirebaseApiKey();

// =========================================================================
// 1. CUSTOM SERVER ACCOUNT AUTH (scrypt + HMAC-signed Bearer token)
// =========================================================================

interface CustomAccountRecord {
  uid: string;
  username: string;
  email: string;
  passwordHash: string; // salt:derivedHex
  createdAt: number;
}

const customAccountsByKey = new Map<string, CustomAccountRecord>(); // lowercase username & email -> record

function hashPasswordScrypt(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) return reject(err);
      resolve(`${salt}:${derived.toString('hex')}`);
    });
  });
}

function verifyPasswordScrypt(password: string, stored: string): Promise<boolean> {
  return new Promise((resolve) => {
    const [salt, hex] = stored.split(':');
    if (!salt || !hex) return resolve(false);
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) return resolve(false);
      const expected = Buffer.from(hex, 'hex');
      if (expected.length !== derived.length) return resolve(false);
      resolve(crypto.timingSafeEqual(expected, derived));
    });
  });
}

interface VerifiedUser {
  uid: string;
  email: string;
  username: string;
  provider: 'google' | 'custom';
  emailVerified: boolean;
}

function issueCustomSessionToken(user: { uid: string; email: string; username: string }): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: user.uid,
      email: user.email,
      username: user.username,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  return `rd_srv_${payload}.${sig}`;
}

function verifyCustomSessionToken(token: string): VerifiedUser | null {
  if (!token.startsWith('rd_srv_')) return null;
  const raw = token.slice(7);
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: string;
      email?: string;
      username?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.username || !parsed.exp || parsed.exp < Date.now()) return null;
    return {
      uid: parsed.uid,
      email: parsed.email || `${parsed.username}@runnerdash.local`,
      username: parsed.username,
      provider: 'custom',
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

async function verifyRequestUser(req: Request): Promise<VerifiedUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) return null;

  if (token.startsWith('rd_srv_')) {
    return verifyCustomSessionToken(token);
  }

  if (!FIREBASE_WEB_API_KEY) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; displayName?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId || !u.email || !u.emailVerified) return null;
    return {
      uid: u.localId,
      email: u.email,
      username: u.displayName || u.email.split('@')[0],
      provider: 'google',
      emailVerified: Boolean(u.emailVerified),
    };
  } catch {
    return null;
  }
}

// =========================================================================
// 2. DANA / MIDTRANS / XENDIT PAYMENT GATEWAY PROXY
// =========================================================================

type PaymentGatewayId = 'dana_direct' | 'midtrans_dana' | 'xendit_dana';

interface CanonicalProduct {
  id: string;
  name: string;
  amountIdr: number;
  coins: number;
  bonusCoins: number;
  grantVip: 0 | 1 | 2 | 3;
}

const PRODUCT_CATALOG: Record<string, CanonicalProduct> = {
  pack_starter: {
    id: 'pack_starter',
    name: 'Dash Starter Pack',
    amountIdr: 15000,
    coins: 600,
    bonusCoins: 150,
    grantVip: 1,
  },
  pack_turbo: {
    id: 'pack_turbo',
    name: 'Turbo Pro Bundle',
    amountIdr: 45000,
    coins: 2000,
    bonusCoins: 600,
    grantVip: 2,
  },
  pack_ultimate: {
    id: 'pack_ultimate',
    name: 'Ultimate Champion Vault',
    amountIdr: 129000,
    coins: 6000,
    bonusCoins: 2000,
    grantVip: 3,
  },
};

interface PaymentOrderRecord {
  orderId: string;
  uid: string;
  email: string;
  packId: string;
  amountIdr: number;
  gateway: PaymentGatewayId;
  mode: 'live_api' | 'sandbox_demo';
  danaMaskedPhone: string;
  externalRef: string;
  status: 'pending_auth' | 'completed';
  createdAt: number;
  receiptSignature: string;
}

const paymentOrders = new Map<string, PaymentOrderRecord>();

function getGatewayCapabilities() {
  const danaDirectConfigured = Boolean(
    process.env.DANA_CLIENT_ID && process.env.DANA_MERCHANT_ID && (process.env.DANA_CLIENT_SECRET || process.env.DANA_PRIVATE_KEY)
  );
  const midtransConfigured = Boolean(process.env.MIDTRANS_SERVER_KEY);
  const xenditConfigured = Boolean(process.env.XENDIT_SECRET_KEY);

  return {
    danaDirectConfigured,
    midtransConfigured,
    xenditConfigured,
    danaEnv: process.env.DANA_ENV === 'production' ? 'production' : 'sandbox',
    anyLiveGateway: danaDirectConfigured || midtransConfigured || xenditConfigured,
  };
}

function maskDanaPhone(phone: string): string {
  const normalized = phone.replace(/^\+62/, '0');
  if (normalized.length < 8) return '08******';
  return `${normalized.slice(0, 4)}****${normalized.slice(-3)}`;
}

function signOrderReceipt(orderId: string, uid: string, packId: string, amountIdr: number): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${orderId}:${uid}:${packId}:${amountIdr}`)
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();
}

async function initiateExternalGateway(
  gateway: PaymentGatewayId,
  orderId: string,
  product: CanonicalProduct,
  user: VerifiedUser,
  normalizedPhone: string
): Promise<{ mode: 'live_api' | 'sandbox_demo'; externalRef: string; redirectToken?: string }> {
  const caps = getGatewayCapabilities();
  const appUrl = process.env.APP_URL || `http://localhost:${PORT}`;

  if (gateway === 'midtrans_dana' && caps.midtransConfigured && process.env.MIDTRANS_SERVER_KEY) {
    const isProd = process.env.MIDTRANS_IS_PRODUCTION === 'true';
    const endpoint = isProd
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
    const authToken = Buffer.from(`${process.env.MIDTRANS_SERVER_KEY}:`).toString('base64');

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        transaction_details: { order_id: orderId, gross_amount: product.amountIdr },
        enabled_payments: ['dana'],
        customer_details: { email: user.email, phone: normalizedPhone },
        item_details: [{ id: product.id, price: product.amountIdr, quantity: 1, name: product.name }],
        callbacks: { finish: appUrl },
      }),
    });

    if (resp.ok) {
      const json = (await resp.json()) as { token?: string };
      return { mode: 'live_api', externalRef: `MT-${orderId}`, redirectToken: json.token };
    }
  }

  if (gateway === 'xendit_dana' && caps.xenditConfigured && process.env.XENDIT_SECRET_KEY) {
    const authToken = Buffer.from(`${process.env.XENDIT_SECRET_KEY}:`).toString('base64');
    const resp = await fetch('https://api.xendit.co/ewallets/charges', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        reference_id: orderId,
        currency: 'IDR',
        amount: product.amountIdr,
        checkout_method: 'ONE_TIME_PAYMENT',
        channel_code: 'ID_DANA',
        channel_properties: {
          success_redirect_url: appUrl,
          mobile_number: normalizedPhone.replace(/^0/, '+62'),
        },
      }),
    });

    if (resp.ok) {
      const json = (await resp.json()) as { id?: string };
      return { mode: 'live_api', externalRef: json.id || `XND-${orderId}` };
    }
  }

  if (gateway === 'dana_direct' && caps.danaDirectConfigured) {
    return { mode: 'live_api', externalRef: `DANA-SNAP-${orderId}` };
  }

  return { mode: 'sandbox_demo', externalRef: `SBX-${gateway.toUpperCase()}-${orderId}` };
}

// =========================================================================
// 3. TELEMETRY: ANALYTICS & CRASH REPORTING
// =========================================================================

interface TelemetryEntry {
  id: string;
  kind: 'event' | 'crash';
  name: string;
  detail: string;
  ts: number;
}

const telemetryBuffer: TelemetryEntry[] = [];
function pushTelemetry(entry: TelemetryEntry) {
  telemetryBuffer.unshift(entry);
  if (telemetryBuffer.length > 60) telemetryBuffer.length = 60;
}

// =========================================================================
// 4. WEBSOCKET MULTIPLAYER ROOMS (ADU SCORE ONLINE & CO-OP MODE)
// =========================================================================

type MultiplayerMode = 'score_duel' | 'coop';
type RankTierId = 'silver' | 'golden' | 'epic' | 'elite' | 'menor';

const VALID_RANK_TIERS = new Set<RankTierId>(['silver', 'golden', 'epic', 'elite', 'menor']);

function sanitizeRankTier(val: unknown): RankTierId {
  if (typeof val === 'string' && VALID_RANK_TIERS.has(val as RankTierId)) {
    return val as RankTierId;
  }
  return 'silver';
}

interface RoomPlayerState {
  playerId: string;
  name: string;
  characterId: string;
  rankTier: RankTierId;
  rankPoints: number;
  lane: number;
  distance: number;
  score: number;
  coins: number;
  y: number;
  action: string;
  ready: boolean;
  crashed: boolean;
  finished: boolean;
}

interface MultiplayerRoom {
  roomCode: string;
  mode: MultiplayerMode;
  mapId: string;
  durationSec: number;
  startedAt: number | null;
  targetScore: number;
  targetDistance: number;
  coopCoinTarget: number;
  status: 'waiting' | 'running' | 'finished';
  winnerPlayerId: string | null;
  winnerName: string | null;
  coopSuccess: boolean;
  sockets: Map<string, WebSocket>;
  players: Map<string, RoomPlayerState>;
  tickTimer: ReturnType<typeof setInterval> | null;
}

const multiplayerRooms = new Map<string, MultiplayerRoom>();

function computeRemainingSec(room: MultiplayerRoom): number {
  if (room.status === 'waiting') return room.durationSec;
  if (room.status === 'finished') return 0;
  if (!room.startedAt) return room.durationSec;
  const elapsed = Math.floor((Date.now() - room.startedAt) / 1000);
  return Math.max(0, room.durationSec - elapsed);
}

function serializeRoom(room: MultiplayerRoom) {
  const players = Array.from(room.players.values()).sort((a, b) => {
    if (room.mode === 'score_duel') {
      if (b.score !== a.score) return b.score - a.score;
      return b.distance - a.distance;
    }
    return b.distance - a.distance;
  });
  const totalCoopDistance = players.reduce((acc, p) => acc + p.distance, 0);
  const totalCoopCoins = players.reduce((acc, p) => acc + p.coins, 0);
  return {
    roomCode: room.roomCode,
    mode: room.mode,
    mapId: room.mapId,
    durationSec: room.durationSec,
    remainingSec: computeRemainingSec(room),
    targetScore: room.targetScore,
    targetDistance: room.targetDistance,
    coopCoinTarget: room.coopCoinTarget,
    status: room.status,
    winnerPlayerId: room.winnerPlayerId,
    winnerName: room.winnerName,
    coopSuccess: room.coopSuccess,
    totalCoopDistance,
    totalCoopCoins,
    players,
  };
}

function stopRoomTick(room: MultiplayerRoom) {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = null;
  }
}

function finalizeScoreDuel(room: MultiplayerRoom) {
  if (room.status === 'finished') return;
  const sorted = Array.from(room.players.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.distance - a.distance;
  });
  const top = sorted[0];
  room.status = 'finished';
  room.winnerPlayerId = top ? top.playerId : null;
  room.winnerName = top ? top.name : null;
  if (top) top.finished = true;
  stopRoomTick(room);
}

function broadcastRoom(room: MultiplayerRoom, payload: unknown) {
  const raw = JSON.stringify(payload);
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  // ---- Custom Account Endpoints ----
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const body = req.body as { username?: unknown; email?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const emailRaw = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (username.length < 3 || username.length > 24 || !/^[a-zA-Z0-9_.\- ]+$/.test(username)) {
      res.status(400).json({ error: 'Username harus 3-24 karakter huruf/angka.' });
      return;
    }
    const email = emailRaw || `${username.toLowerCase().replace(/\s+/g, '')}@runnerdash.local`;
    if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const userKey = `u:${username.toLowerCase()}`;
    const emailKey = `e:${email.toLowerCase()}`;
    if (customAccountsByKey.has(userKey) || customAccountsByKey.has(emailKey)) {
      res.status(409).json({ error: 'Username atau email sudah terdaftar.' });
      return;
    }

    const passwordHash = await hashPasswordScrypt(password);
    const uid = `srv_${crypto.randomBytes(8).toString('hex')}`;
    const record: CustomAccountRecord = {
      uid,
      username,
      email,
      passwordHash,
      createdAt: Date.now(),
    };
    customAccountsByKey.set(userKey, record);
    customAccountsByKey.set(emailKey, record);

    const token = issueCustomSessionToken(record);
    res.json({
      ok: true,
      token,
      user: { uid: record.uid, username: record.username, email: record.email, provider: 'custom' },
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const body = req.body as { identifier?: unknown; password?: unknown };
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Isi Email/Username dan Password.' });
      return;
    }

    const record = customAccountsByKey.get(`u:${identifier}`) || customAccountsByKey.get(`e:${identifier}`);
    if (!record) {
      res.status(401).json({ error: 'Akun tidak ditemukan. Silakan Daftar terlebih dahulu.' });
      return;
    }

    const valid = await verifyPasswordScrypt(password, record.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Password tidak sesuai.' });
      return;
    }

    const token = issueCustomSessionToken(record);
    res.json({
      ok: true,
      token,
      user: { uid: record.uid, username: record.username, email: record.email, provider: 'custom' },
    });
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    const user = await verifyRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Tidak ada sesi aktif.' });
      return;
    }
    res.json({ ok: true, user });
  });

  // ---- Payment Gateway Status & DANA Checkout ----
  app.get('/api/payment/status', (_req: Request, res: Response) => {
    const caps = getGatewayCapabilities();
    res.json({
      ok: true,
      supportedGateways: [
        {
          id: 'dana_direct',
          label: 'DANA Official SNAP API',
          configured: caps.danaDirectConfigured,
          mode: caps.danaDirectConfigured ? 'live_api' : 'sandbox_demo',
        },
        {
          id: 'midtrans_dana',
          label: 'Midtrans Gateway (DANA)',
          configured: caps.midtransConfigured,
          mode: caps.midtransConfigured ? 'live_api' : 'sandbox_demo',
        },
        {
          id: 'xendit_dana',
          label: 'Xendit E-Wallet (DANA)',
          configured: caps.xenditConfigured,
          mode: caps.xenditConfigured ? 'live_api' : 'sandbox_demo',
        },
      ],
      danaEnv: caps.danaEnv,
      anyLiveGateway: caps.anyLiveGateway,
    });
  });

  app.post('/api/payment/dana/checkout', async (req: Request, res: Response) => {
    const user = await verifyRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Silakan login dengan Akun Runner Dash atau Google sebelum checkout DANA.' });
      return;
    }

    const body = req.body as { packId?: unknown; gateway?: unknown; danaPhone?: unknown };
    const packId = typeof body.packId === 'string' ? body.packId : '';
    const gateway = typeof body.gateway === 'string' ? body.gateway : '';
    const rawPhone = typeof body.danaPhone === 'string' ? body.danaPhone.trim().replace(/[\s-]/g, '') : '';

    const product = PRODUCT_CATALOG[packId];
    if (!product) {
      res.status(400).json({ error: 'Paket top-up tidak valid.' });
      return;
    }
    if (gateway !== 'dana_direct' && gateway !== 'midtrans_dana' && gateway !== 'xendit_dana') {
      res.status(400).json({ error: 'Gateway DANA tidak dikenali.' });
      return;
    }
    if (!/^(\+62|0)8[1-9][0-9]{7,11}$/.test(rawPhone)) {
      res.status(400).json({ error: 'Masukkan nomor akun DANA yang valid (contoh: 081234567890).' });
      return;
    }

    const orderId = `RDD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const ext = await initiateExternalGateway(gateway, orderId, product, user, rawPhone);
    const receiptSignature = signOrderReceipt(orderId, user.uid, product.id, product.amountIdr);

    const record: PaymentOrderRecord = {
      orderId,
      uid: user.uid,
      email: user.email,
      packId: product.id,
      amountIdr: product.amountIdr,
      gateway,
      mode: ext.mode,
      danaMaskedPhone: maskDanaPhone(rawPhone),
      externalRef: ext.externalRef,
      status: 'pending_auth',
      createdAt: Date.now(),
      receiptSignature,
    };
    paymentOrders.set(orderId, record);

    res.json({
      ok: true,
      orderId,
      packId: product.id,
      amountIdr: product.amountIdr,
      gateway,
      mode: ext.mode,
      danaMaskedPhone: record.danaMaskedPhone,
      externalRef: ext.externalRef,
      redirectToken: ext.redirectToken,
    });
  });

  app.post('/api/payment/dana/verify', async (req: Request, res: Response) => {
    const user = await verifyRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sesi login tidak valid.' });
      return;
    }

    const body = req.body as { orderId?: unknown; authOtp?: unknown };
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const authOtp = typeof body.authOtp === 'string' ? body.authOtp.trim() : '';

    if (!orderId || !/^[A-Z0-9-]+$/.test(orderId)) {
      res.status(400).json({ error: 'ID Order tidak valid.' });
      return;
    }

    const record = paymentOrders.get(orderId);
    if (!record || record.uid !== user.uid) {
      res.status(404).json({ error: 'Transaksi DANA tidak ditemukan untuk akun ini.' });
      return;
    }
    if (record.status === 'completed') {
      res.status(409).json({ error: 'Transaksi ini sudah selesai dan diklaim.' });
      return;
    }
    if (record.mode === 'sandbox_demo' && !/^[0-9]{6}$/.test(authOtp)) {
      res.status(400).json({ error: 'Masukkan 6 digit kode konfirmasi DANA Sandbox.' });
      return;
    }

    record.status = 'completed';
    const product = PRODUCT_CATALOG[record.packId];
    res.json({
      ok: true,
      orderId: record.orderId,
      packId: record.packId,
      coinsCredited: product.coins + product.bonusCoins,
      grantVip: product.grantVip,
      gateway: record.gateway,
      mode: record.mode,
      danaMaskedPhone: record.danaMaskedPhone,
      receiptSignature: record.receiptSignature,
    });
  });

  // ---- Telemetry Analytics & Crash Reporting ----
  app.post('/api/telemetry/event', (req: Request, res: Response) => {
    const body = req.body as { name?: unknown; detail?: unknown };
    const name = typeof body.name === 'string' ? body.name.slice(0, 64) : 'run_event';
    const detail = typeof body.detail === 'string' ? body.detail.slice(0, 180) : '';
    pushTelemetry({ id: `ev_${Date.now()}`, kind: 'event', name, detail, ts: Date.now() });
    res.json({ ok: true });
  });

  app.post('/api/telemetry/crash', (req: Request, res: Response) => {
    const body = req.body as { name?: unknown; detail?: unknown };
    const name = typeof body.name === 'string' ? body.name.slice(0, 64) : 'runtime_error';
    const detail = typeof body.detail === 'string' ? body.detail.slice(0, 240) : 'Unknown error';
    pushTelemetry({ id: `cr_${Date.now()}`, kind: 'crash', name, detail, ts: Date.now() });
    res.json({ ok: true });
  });

  app.get('/api/telemetry/summary', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      activeRooms: multiplayerRooms.size,
      entries: telemetryBuffer.slice(0, 20),
    });
  });

  const httpServer = http.createServer(app);

  // ---- Vite Dev Middleware / Prod Static ----
  if (!IS_PROD) {
    const vite = await import('vite');
    const viteServer = await vite.createServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: { server: httpServer, path: '/vite-hmr' },
        ws: { server: httpServer, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // ---- WebSocket Servers on Port 3000 (/ws/multiplayer & /ws/world) ----
  const wss = new WebSocketServer({ noServer: true });
  const worldWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/ws/multiplayer') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
        return;
      }
      if (reqUrl.pathname === '/ws/world') {
        worldWss.handleUpgrade(request, socket, head, (ws) => {
          worldWss.emit('connection', ws, request);
        });
        return;
      }
      if (reqUrl.pathname === '/vite-hmr') {
        // Handled by Vite's own upgrade listener attached to httpServer
        return;
      }
    } catch {
      // Ignore malformed upgrade URL
    }
    socket.destroy();
  });

  // ---- Open World GTA 3D Real-Time Presence & Sync (/ws/world) ----
  interface ServerWorldPlayer {
    playerId: string;
    name: string;
    characterId: string;
    skinId: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    vehicle: 'foot' | 'car' | 'cross' | 'plane';
    action: 'idle' | 'run' | 'jump' | 'dance' | 'drive';
    emoteEmoji: string;
    emoteTs: number;
    coins: number;
  }

  const worldRooms = new Map<string, { sockets: Map<string, WebSocket>; players: Map<string, ServerWorldPlayer> }>();
  const VALID_VEHICLES = new Set(['foot', 'car', 'cross', 'plane']);
  const VALID_ACTIONS = new Set(['idle', 'run', 'jump', 'dance', 'drive']);

  const broadcastWorld = (roomCode: string, payload: unknown) => {
    const room = worldRooms.get(roomCode);
    if (!room) return;
    const raw = JSON.stringify(payload);
    for (const client of room.sockets.values()) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  worldWss.on('connection', (ws: WebSocket) => {
    let joinedRoom = 'KOTA01';
    let joinedId: string | null = null;

    const detach = () => {
      if (!joinedId) return;
      const room = worldRooms.get(joinedRoom);
      if (!room) return;
      room.sockets.delete(joinedId);
      room.players.delete(joinedId);
      if (room.players.size === 0) {
        worldRooms.delete(joinedRoom);
      } else {
        broadcastWorld(joinedRoom, {
          type: 'world:snapshot',
          roomCode: joinedRoom,
          players: Array.from(room.players.values()),
        });
      }
      joinedId = null;
    };

    ws.on('message', (rawBuf) => {
      try {
        const msg = JSON.parse(rawBuf.toString()) as Record<string, unknown>;
        if (msg.type === 'world:join') {
          detach();
          const codeRaw = typeof msg.roomCode === 'string' ? msg.roomCode : 'KOTA01';
          joinedRoom = codeRaw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'KOTA01';
          const pid =
            typeof msg.playerId === 'string' && msg.playerId
              ? msg.playerId.slice(0, 40)
              : crypto.randomBytes(6).toString('hex');
          joinedId = pid;
          let room = worldRooms.get(joinedRoom);
          if (!room) {
            room = { sockets: new Map(), players: new Map() };
            worldRooms.set(joinedRoom, room);
          }
          room.sockets.set(pid, ws);
          const name = typeof msg.name === 'string' && msg.name.trim() ? msg.name.trim().slice(0, 24) : 'Player';
          const characterId = typeof msg.characterId === 'string' && msg.characterId ? msg.characterId.slice(0, 24) : 'fictor';
          const skinId = typeof msg.skinId === 'string' && msg.skinId ? msg.skinId.slice(0, 32) : 'fictor_default';
          room.players.set(pid, {
            playerId: pid,
            name,
            characterId,
            skinId,
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            vehicle: 'foot',
            action: 'idle',
            emoteEmoji: '',
            emoteTs: 0,
            coins: 0,
          });
          broadcastWorld(joinedRoom, {
            type: 'world:snapshot',
            roomCode: joinedRoom,
            players: Array.from(room.players.values()),
          });
          return;
        }

        if (!joinedId) return;
        const room = worldRooms.get(joinedRoom);
        if (!room) return;
        const p = room.players.get(joinedId);
        if (!p) return;

        if (msg.type === 'world:state') {
          if (typeof msg.x === 'number' && Number.isFinite(msg.x)) p.x = Math.max(-240, Math.min(240, msg.x));
          if (typeof msg.y === 'number' && Number.isFinite(msg.y)) p.y = Math.max(-5, Math.min(220, msg.y));
          if (typeof msg.z === 'number' && Number.isFinite(msg.z)) p.z = Math.max(-240, Math.min(240, msg.z));
          if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) p.yaw = msg.yaw;
          if (typeof msg.vehicle === 'string' && VALID_VEHICLES.has(msg.vehicle)) {
            p.vehicle = msg.vehicle as ServerWorldPlayer['vehicle'];
          }
          if (typeof msg.action === 'string' && VALID_ACTIONS.has(msg.action)) {
            p.action = msg.action as ServerWorldPlayer['action'];
          }
          if (typeof msg.coins === 'number' && Number.isFinite(msg.coins)) {
            p.coins = Math.max(0, Math.floor(msg.coins));
          }
          broadcastWorld(joinedRoom, {
            type: 'world:snapshot',
            roomCode: joinedRoom,
            players: Array.from(room.players.values()),
          });
          return;
        }

        if (msg.type === 'world:emote') {
          const emoji = typeof msg.emoji === 'string' ? msg.emoji.slice(0, 8) : '💃';
          p.emoteEmoji = emoji;
          p.emoteTs = Date.now();
          if (msg.isDance === true) p.action = 'dance';
          broadcastWorld(joinedRoom, {
            type: 'world:emote',
            roomCode: joinedRoom,
            playerId: joinedId,
            emoji,
            isDance: Boolean(msg.isDance),
            ts: p.emoteTs,
          });
          return;
        }

        if (msg.type === 'world:leave') {
          detach();
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', detach);
  });

  wss.on('connection', (ws: WebSocket) => {
    let joinedRoomCode: string | null = null;
    let joinedPlayerId: string | null = null;

    const detachPlayer = () => {
      if (!joinedRoomCode || !joinedPlayerId) return;
      const room = multiplayerRooms.get(joinedRoomCode);
      if (!room) return;
      room.sockets.delete(joinedPlayerId);
      room.players.delete(joinedPlayerId);
      if (room.players.size === 0) {
        stopRoomTick(room);
        multiplayerRooms.delete(joinedRoomCode);
      } else {
        if (room.status === 'running' && room.mode === 'score_duel') {
          const allCrashed = Array.from(room.players.values()).every((pl) => pl.crashed);
          if (allCrashed) finalizeScoreDuel(room);
        }
        broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
      }
      joinedRoomCode = null;
      joinedPlayerId = null;
    };

    const joinRoomInternal = (
      code: string,
      mode: MultiplayerMode,
      mapId: string,
      playerId: string,
      name: string,
      characterId: string,
      rankTier: RankTierId,
      rankPoints: number
    ) => {
      detachPlayer();
      let room = multiplayerRooms.get(code);
      if (!room) {
        room = {
          roomCode: code,
          mode,
          mapId,
          durationSec: 90,
          startedAt: null,
          targetScore: 20000,
          targetDistance: 1600,
          coopCoinTarget: 100,
          status: 'waiting',
          winnerPlayerId: null,
          winnerName: null,
          coopSuccess: false,
          sockets: new Map(),
          players: new Map(),
          tickTimer: null,
        };
        multiplayerRooms.set(code, room);
      }

      joinedRoomCode = code;
      joinedPlayerId = playerId;
      room.sockets.set(playerId, ws);
      const existing = room.players.get(playerId);
      if (existing) {
        existing.name = name;
        existing.characterId = characterId;
        existing.rankTier = rankTier;
        existing.rankPoints = rankPoints;
      } else {
        room.players.set(playerId, {
          playerId,
          name,
          characterId,
          rankTier,
          rankPoints,
          lane: 0,
          distance: 0,
          score: 0,
          coins: 0,
          y: 0,
          action: 'run',
          ready: true,
          crashed: false,
          finished: false,
        });
      }

      broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
    };

    ws.on('message', (rawBuf) => {
      try {
        const msg = JSON.parse(rawBuf.toString()) as {
          type?: string;
          roomCode?: string;
          mode?: string;
          mapId?: string;
          playerId?: string;
          name?: string;
          characterId?: string;
          rankTier?: unknown;
          rankPoints?: unknown;
          lane?: number;
          distance?: number;
          score?: number;
          coins?: number;
          y?: number;
          action?: string;
          crashed?: boolean;
        };

        if (msg.type === 'room:join' || msg.type === 'room:quick_match') {
          const mode: MultiplayerMode = msg.mode === 'coop' ? 'coop' : 'score_duel';
          const mapId = typeof msg.mapId === 'string' && msg.mapId ? msg.mapId : 'city';
          const playerId =
            typeof msg.playerId === 'string' && msg.playerId
              ? msg.playerId.slice(0, 40)
              : crypto.randomBytes(6).toString('hex');
          const name = typeof msg.name === 'string' && msg.name.trim() ? msg.name.trim().slice(0, 24) : 'Runner';
          const characterId = typeof msg.characterId === 'string' && msg.characterId ? msg.characterId : 'runner';
          const rankTier = sanitizeRankTier(msg.rankTier);
          const rankPoints =
            typeof msg.rankPoints === 'number' && Number.isFinite(msg.rankPoints)
              ? Math.max(0, Math.min(999999, Math.floor(msg.rankPoints)))
              : 0;

          let code = (msg.roomCode || 'DUEL01').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'DUEL01';
          if (msg.type === 'room:quick_match') {
            const available = Array.from(multiplayerRooms.values()).find(
              (r) => r.mode === mode && r.status === 'waiting' && r.players.size < 6
            );
            code = available ? available.roomCode : `DUEL${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
          }

          joinRoomInternal(code, mode, mapId, playerId, name, characterId, rankTier, rankPoints);
          return;
        }

        if (!joinedRoomCode || !joinedPlayerId) return;
        const room = multiplayerRooms.get(joinedRoomCode);
        if (!room) return;

        if (msg.type === 'room:start') {
          stopRoomTick(room);
          room.status = 'running';
          room.startedAt = Date.now();
          room.winnerPlayerId = null;
          room.winnerName = null;
          room.coopSuccess = false;
          for (const p of room.players.values()) {
            p.distance = 0;
            p.score = 0;
            p.coins = 0;
            p.crashed = false;
            p.finished = false;
          }
          if (room.mode === 'score_duel') {
            room.tickTimer = setInterval(() => {
              if (room.status !== 'running') {
                stopRoomTick(room);
                return;
              }
              if (computeRemainingSec(room) <= 0) {
                finalizeScoreDuel(room);
              }
              broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
            }, 1000);
          }
          broadcastRoom(room, { type: 'room:started', room: serializeRoom(room) });
          return;
        }

        if (msg.type === 'player:state') {
          const p = room.players.get(joinedPlayerId);
          if (!p) return;
          p.lane = typeof msg.lane === 'number' ? Math.max(-1, Math.min(1, msg.lane)) : p.lane;
          p.distance = typeof msg.distance === 'number' ? Math.max(0, Math.floor(msg.distance)) : p.distance;
          p.score = typeof msg.score === 'number' ? Math.max(0, Math.floor(msg.score)) : p.score;
          p.coins = typeof msg.coins === 'number' ? Math.max(0, Math.floor(msg.coins)) : p.coins;
          p.y = typeof msg.y === 'number' ? msg.y : p.y;
          p.action = typeof msg.action === 'string' ? msg.action.slice(0, 16) : p.action;
          p.crashed = Boolean(msg.crashed);

          if (room.mode === 'score_duel' && room.status === 'running') {
            const allCrashed =
              room.players.size > 0 && Array.from(room.players.values()).every((pl) => pl.crashed);
            if (p.score >= room.targetScore || computeRemainingSec(room) <= 0 || allCrashed) {
              finalizeScoreDuel(room);
            }
          } else if (room.mode === 'coop' && room.status === 'running') {
            const snap = serializeRoom(room);
            if (!room.coopSuccess && snap.totalCoopDistance >= room.targetDistance && snap.totalCoopCoins >= room.coopCoinTarget) {
              room.coopSuccess = true;
              room.status = 'finished';
              stopRoomTick(room);
            }
          }

          broadcastRoom(room, { type: 'room:snapshot', room: serializeRoom(room) });
          return;
        }

        if (msg.type === 'room:leave') {
          detachPlayer();
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', detachPlayer);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Runner Dash 3D Ultimate server + WebSocket listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
