// ワークマネージャー API（Node.js / Netlify Functions）【第3版：認証＋データ】
// ブラウザ → /api/* → このファイル → Supabase Auth（/auth/v1）・Database（/rest/v1、このアプリ専用のテーブル）
// 環境変数: SUPABASE_URL, SUPABASE_ANON_KEY（Netlify の環境変数、またはローカルの .env）
// 外部パッケージは使わず、Node.js 18 以上の標準機能（fetch / Request / Response）だけで動く。
// 全アプリ共通のファイルで、APP_ID だけが異なる。テーブルの定義は ../shared/tables.mjs。

import { TABLES, tableByName } from '../shared/tables.mjs';
import { checkRow, fillDefaults } from '../shared/schema.mjs';

export const config = { path: '/api/*' };

const APP_ID = 'work-management';
const MAX_BODY_BYTES = 64 * 1024; // 認証の入力は小さいので 64KB まで
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 画面に表示するエラー文言（基本設計書 第2版 2章 MSG-A2x） */
export const API_MSG = {
  BAD_REQUEST: '入力内容が正しくありません',
  EMAIL: 'メールアドレスを正しく入力してください',
  PASSWORD: 'パスワードは8〜72文字で入力してください',
  INVALID_LOGIN: 'メールアドレスまたはパスワードが正しくありません',
  NOT_CONFIRMED: 'メールアドレスの確認が済んでいません。届いたメールのリンクを開いてからログインしてください',
  USER_EXISTS: 'このメールアドレスはすでに登録されています',
  WEAK_PASSWORD: 'パスワードが簡単すぎます。英字と数字を組み合わせて8文字以上にしてください',
  RATE_LIMIT: '操作の回数が多すぎます。しばらく待ってからやり直してください',
  UNAUTHORIZED: 'ログインの有効期限が切れました。もう一度ログインしてください',
  NOT_CONFIGURED: 'サーバーの設定が完了していません（SUPABASE_URL・SUPABASE_ANON_KEY）',
  UPSTREAM: 'データベースに接続できませんでした。時間をおいてやり直してください',
  NOT_FOUND: '指定されたAPIはありません',
};

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (status, code, message) => json(status, { error: { code, message } });

function env() {
  const url = (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_ANON_KEY ?? '';
  return url && key ? { url, key } : null;
}

async function readJson(req) {
  const text = await req.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) return { tooLarge: true };
  if (!text) return { body: {} };
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? { body } : { invalid: true };
  } catch {
    return { invalid: true };
  }
}

function bearer(req) {
  const h = req.headers.get('authorization') ?? '';
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  return m ? m[1] : null;
}

async function supa(cfg, path, { method = 'GET', token, body, headers = {} } = {}) {
  let res;
  try {
    res = await fetch(`${cfg.url}${path}`, {
      method,
      headers: {
        apikey: cfg.key,
        authorization: `Bearer ${token ?? cfg.key}`,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { status: 0, data: null };
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

/** Supabase Auth のエラーを画面用のコード・文言に変換する */
export function mapAuthError(status, data) {
  const code = String(data?.error_code ?? data?.code ?? data?.error ?? '');
  const msg = String(data?.msg ?? data?.message ?? data?.error_description ?? '');
  if (status === 0 || status >= 500) return [502, 'upstream', API_MSG.UPSTREAM];
  if (status === 429 || /rate_limit/.test(code)) return [429, 'rate_limit', API_MSG.RATE_LIMIT];
  if (/email_not_confirmed/.test(code) || /not confirmed/i.test(msg)) return [403, 'email_not_confirmed', API_MSG.NOT_CONFIRMED];
  if (/user_already_exists|email_exists/.test(code) || /already registered/i.test(msg)) return [409, 'user_exists', API_MSG.USER_EXISTS];
  if (/weak_password/.test(code) || /password should/i.test(msg)) return [400, 'weak_password', API_MSG.WEAK_PASSWORD];
  if (/invalid_grant|invalid_credentials|refresh_token/.test(code) || status === 400 || status === 401) return [401, 'invalid_login', API_MSG.INVALID_LOGIN];
  return [400, 'bad_request', API_MSG.BAD_REQUEST];
}

function sessionOf(d) {
  if (!d?.access_token) return null;
  const expiresAt = d.expires_at ? d.expires_at * 1000 : Date.now() + (d.expires_in ?? 3600) * 1000;
  return {
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    expiresAt,
    user: { id: d.user?.id ?? '', email: d.user?.email ?? '' },
  };
}

function checkCredentials(body) {
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { error: fail(400, 'invalid_email', API_MSG.EMAIL) };
  if (password.length < 8 || password.length > 72) return { error: fail(400, 'invalid_password', API_MSG.PASSWORD) };
  return { email, password };
}

async function signup(cfg, body) {
  const c = checkCredentials(body);
  if (c.error) return c.error;
  const r = await supa(cfg, '/auth/v1/signup', { method: 'POST', body: { email: c.email, password: c.password } });
  if (r.status < 200 || r.status >= 300) {
    const [s, code, m] = mapAuthError(r.status, r.data);
    return fail(s === 401 ? 400 : s, code, m);
  }
  // メール確認が有効な場合はセッションが返らない（user のみ）
  const session = sessionOf(r.data);
  // 既存アドレスでもメール確認が有効だと 200 で identities が空になる（存在を隠す仕様）
  if (!session && Array.isArray(r.data?.identities) && r.data.identities.length === 0) {
    return fail(409, 'user_exists', API_MSG.USER_EXISTS);
  }
  return json(201, { session, needsConfirmation: !session });
}

async function login(cfg, body) {
  const c = checkCredentials(body);
  if (c.error) return c.error;
  const r = await supa(cfg, '/auth/v1/token?grant_type=password', { method: 'POST', body: { email: c.email, password: c.password } });
  if (r.status !== 200) {
    const [s, code, m] = mapAuthError(r.status, r.data);
    return fail(s, code, m);
  }
  return json(200, { session: sessionOf(r.data) });
}

async function refresh(cfg, body) {
  const token = typeof body.refreshToken === 'string' ? body.refreshToken : '';
  if (!token) return fail(401, 'unauthorized', API_MSG.UNAUTHORIZED);
  const r = await supa(cfg, '/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: token } });
  if (r.status !== 200) {
    if (r.status === 0 || r.status >= 500) return fail(502, 'upstream', API_MSG.UPSTREAM);
    return fail(401, 'unauthorized', API_MSG.UNAUTHORIZED);
  }
  return json(200, { session: sessionOf(r.data) });
}

async function logout(cfg, token) {
  if (token) await supa(cfg, '/auth/v1/logout', { method: 'POST', token });
  return json(200, { ok: true });
}

// ===================== データAPI【第3版】（詳細設計書 第3版 7章 G-03〜G-14） =====================
// ブラウザ → /api/data… → このファイル → Supabase /rest/v1/<このアプリのテーブル>
// 利用者のアクセストークンで問い合わせるので、Supabase 側の RLS により本人の行しか読み書きできない。
const MAX_DATA_BODY_BYTES = 4 * 1024 * 1024;
const UPSERT_CHUNK = 500;
const DELETE_CHUNK = 100;
const PAGE_SIZE = 1000;

Object.assign(API_MSG, {
  INVALID_DATA: '保存できない値が含まれています。入力内容を確認してください',
  TOO_LARGE: 'データが大きすぎるため保存できません',
  FORBIDDEN: 'このデータを保存する権限がありません。ログインし直してください',
  NOT_EMPTY: 'アカウントにすでにデータがあるため、このブラウザのデータは引き継ぎませんでした',
});

/** G-03 Authorization のトークンと、その中のユーザーID（sub） */
export function requireUser(req) {
  const token = bearer(req);
  if (!token) return { error: fail(401, 'unauthorized', API_MSG.UNAUTHORIZED) };
  try {
    const part = token.split('.')[1] ?? '';
    const payload = JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('no sub');
    return { token, userId: payload.sub };
  } catch {
    return { error: fail(401, 'unauthorized', API_MSG.UNAUTHORIZED) };
  }
}

/** G-04 データAPIの本文（4MB まで） */
async function readDataJson(req) {
  const text = await req.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_DATA_BODY_BYTES) return { error: fail(413, 'too_large', API_MSG.TOO_LARGE) };
  try {
    const body = text ? JSON.parse(text) : {};
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('x');
    return { body };
  } catch {
    return { error: fail(400, 'bad_request', API_MSG.BAD_REQUEST) };
  }
}

/** G-08 Supabase（PostgREST）のエラー → [HTTP, code, 文言] */
export function mapDbError(status, data) {
  const code = String(data?.code ?? '');
  if (status === 0 || status >= 500 || status === 540) return [502, 'upstream', API_MSG.UPSTREAM];
  if (status === 401 || code === 'PGRST301' || code === 'PGRST303' || code === '23503') return [401, 'unauthorized', API_MSG.UNAUTHORIZED];
  if (status === 403 || code === '42501') return [403, 'forbidden', API_MSG.FORBIDDEN];
  if (status === 413) return [413, 'too_large', API_MSG.TOO_LARGE];
  if (['23514', '23502', '22P02', '22007', '22008', '22003', '23505'].includes(code)) return [400, 'invalid_data', API_MSG.INVALID_DATA];
  return [400, 'bad_request', API_MSG.BAD_REQUEST];
}
const dbFail = (r, extra = {}) => {
  const [s, code, m] = mapDbError(r.status, r.data);
  return json(s, { error: { code, message: m, ...extra } });
};

/** G-06 行を確かめ、user_id を入れた送信用の行にする */
function normalizeRows(def, rows, userId) {
  if (!Array.isArray(rows)) return { error: { http: 400, code: 'bad_request', message: API_MSG.BAD_REQUEST } };
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r && typeof r === 'object' && !Array.isArray(r)) {
      delete r.user_id;
      delete r.saved_at;
    }
    const e = checkRow(def, r);
    if (e) {
      if (e.tooLarge) return { error: { http: 413, code: 'too_large', message: API_MSG.TOO_LARGE, detail: { table: def.table, index: i } } };
      return { error: { http: 400, code: 'invalid_data', message: `${API_MSG.INVALID_DATA}（${def.label}・${e.column ?? ''}：${e.message}）`, detail: { table: def.table, index: i, column: e.column } } };
    }
    for (const c of def.pk) {
      if (r[c] === undefined || r[c] === null) return { error: { http: 400, code: 'invalid_data', message: API_MSG.INVALID_DATA, detail: { table: def.table, index: i, column: c } } };
    }
    out.push({ user_id: userId, ...fillDefaults(def, r) });
  }
  return { rows: out };
}

const q = (s) => encodeURIComponent(s);
const inList = (vals) => `in.(${vals.map((v) => (typeof v === 'number' ? String(v) : `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)).map(q).join(',')})`;
const selectCols = (def) => def.columns.map((c) => c.name).join(',');
const conflict = (def) => ['user_id', ...def.pk].join(',');

/** G-09 1テーブルの本人の行をすべて読む（1,000行ずつ） */
async function selectAll(cfg, token, def) {
  const order = def.order ? `&order=${def.order}.asc` : '';
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const r = await supa(cfg, `/rest/v1/${def.table}?select=${selectCols(def)}${order}`, {
      token,
      headers: { 'range-unit': 'items', range: `${from}-${from + PAGE_SIZE - 1}` },
    });
    if (r.status !== 200 && r.status !== 206) return { error: r };
    const list = Array.isArray(r.data) ? r.data : [];
    rows.push(...list);
    if (list.length < PAGE_SIZE) return { rows };
  }
}

async function upsertRows(cfg, token, def, rows) {
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    const r = await supa(cfg, `/rest/v1/${def.table}?on_conflict=${conflict(def)}`, {
      method: 'POST',
      token,
      body: rows.slice(i, i + UPSERT_CHUNK),
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
    });
    if (r.status < 200 || r.status >= 300) return r;
  }
  return null;
}

async function deleteKeys(cfg, token, def, keys, userId) {
  if (def.pk.length === 0) {
    const r = await supa(cfg, `/rest/v1/${def.table}?user_id=eq.${q(userId)}`, { method: 'DELETE', token, headers: { prefer: 'return=minimal' } });
    return r.status < 200 || r.status >= 300 ? r : null;
  }
  const col = def.pk[0];
  const vals = keys.map((k) => (k && typeof k === 'object' ? k[col] : undefined));
  if (vals.some((v) => v === undefined || v === null || (typeof v !== 'string' && typeof v !== 'number'))) return { status: 400, data: { code: 'bad_request' } };
  for (let i = 0; i < vals.length; i += DELETE_CHUNK) {
    const r = await supa(cfg, `/rest/v1/${def.table}?user_id=eq.${q(userId)}&${col}=${inList(vals.slice(i, i + DELETE_CHUNK))}`, {
      method: 'DELETE',
      token,
      headers: { prefer: 'return=minimal' },
    });
    if (r.status < 200 || r.status >= 300) return r;
  }
  return null;
}

async function deleteAllRows(cfg, token, def, userId) {
  const r = await supa(cfg, `/rest/v1/${def.table}?user_id=eq.${q(userId)}&select=user_id`, { method: 'DELETE', token, headers: { prefer: 'return=representation' } });
  if (r.status < 200 || r.status >= 300) return { error: r };
  return { count: Array.isArray(r.data) ? r.data.length : 0 };
}

/** G-10 GET /api/data */
async function getData(cfg, user) {
  const results = await Promise.all(TABLES.map((d) => selectAll(cfg, user.token, d)));
  const bad = results.find((x) => x.error);
  if (bad) return dbFail(bad.error);
  const tables = {};
  TABLES.forEach((d, i) => (tables[d.table] = results[i].rows));
  const empty = Object.values(tables).every((rows) => rows.length === 0);
  return json(200, { tables, empty, serverTime: new Date().toISOString() });
}

/** G-11 POST /api/data/save { changes } */
async function saveData(cfg, user, body) {
  const changes = body.changes;
  if (!Array.isArray(changes)) return fail(400, 'bad_request', API_MSG.BAD_REQUEST);
  const plan = [];
  for (const c of changes) {
    const def = c && tableByName(c.table);
    if (!def || (c.op !== 'upsert' && c.op !== 'delete')) return fail(400, 'bad_request', API_MSG.BAD_REQUEST);
    if (c.op === 'upsert') {
      const n = normalizeRows(def, c.rows, user.userId);
      if (n.error) return json(n.error.http, { error: { code: n.error.code, message: n.error.message, done: 0, detail: n.error.detail } });
      plan.push({ def, op: 'upsert', rows: n.rows });
    } else {
      if (!Array.isArray(c.keys)) return fail(400, 'bad_request', API_MSG.BAD_REQUEST);
      plan.push({ def, op: 'delete', keys: c.keys });
    }
  }
  const results = [];
  for (let i = 0; i < plan.length; i++) {
    const p = plan[i];
    const err = p.op === 'upsert' ? await upsertRows(cfg, user.token, p.def, p.rows) : await deleteKeys(cfg, user.token, p.def, p.keys, user.userId);
    if (err) return dbFail(err, { done: i });
    results.push({ table: p.def.table, op: p.op, count: p.op === 'upsert' ? p.rows.length : p.keys.length });
  }
  return json(200, { results, savedAt: new Date().toISOString() });
}

/** G-12 POST /api/data/replace { tables, onlyIfEmpty }（引き継ぎ・復元） */
async function replaceData(cfg, user, body) {
  const src = body.tables;
  if (!src || typeof src !== 'object' || Array.isArray(src)) return fail(400, 'bad_request', API_MSG.BAD_REQUEST);
  const plan = [];
  for (const [name, rows] of Object.entries(src)) {
    const def = tableByName(name);
    if (!def) return fail(400, 'bad_request', API_MSG.BAD_REQUEST);
    const n = normalizeRows(def, rows, user.userId);
    if (n.error) return json(n.error.http, { error: { code: n.error.code, message: n.error.message, detail: n.error.detail } });
    plan.push({ def, rows: n.rows });
  }
  if (body.onlyIfEmpty) {
    const results = await Promise.all(TABLES.map((d) => selectAll(cfg, user.token, d)));
    const bad = results.find((x) => x.error);
    if (bad) return dbFail(bad.error);
    if (results.some((x) => x.rows.length > 0)) return fail(409, 'not_empty', API_MSG.NOT_EMPTY);
  } else {
    for (const d of TABLES) {
      const r = await deleteAllRows(cfg, user.token, d, user.userId);
      if (r.error) return dbFail(r.error);
    }
  }
  const counts = {};
  for (const p of plan) {
    const err = await upsertRows(cfg, user.token, p.def, p.rows);
    if (err) return dbFail(err);
    counts[p.def.table] = p.rows.length;
  }
  return json(200, { counts });
}

/** G-13 DELETE /api/data（このアプリのテーブルの本人の行をすべて削除） */
async function deleteData(cfg, user) {
  const counts = {};
  for (const d of TABLES) {
    const r = await deleteAllRows(cfg, user.token, d, user.userId);
    if (r.error) return dbFail(r.error);
    counts[d.table] = r.count;
  }
  return json(200, { counts });
}

export default async function handler(req) {
  const url = new URL(req.url);
  const route = `${req.method} ${url.pathname.replace(/\/+$/, '')}`;
  const known = [
    'GET /api/health', 'POST /api/auth/signup', 'POST /api/auth/login', 'POST /api/auth/refresh', 'POST /api/auth/logout',
    'GET /api/data', 'POST /api/data/save', 'POST /api/data/replace', 'DELETE /api/data',
  ];
  if (!known.includes(route)) return fail(404, 'not_found', API_MSG.NOT_FOUND);

  const cfg = env();
  if (route === 'GET /api/health') return json(200, { ok: true, app: APP_ID, configured: !!cfg, tables: TABLES.map((t) => t.table) });
  if (!cfg) return fail(500, 'not_configured', API_MSG.NOT_CONFIGURED);

  // 【第3版】データAPI
  if (route.endsWith(' /api/data') || route.includes(' /api/data/')) {
    const user = requireUser(req);
    if (user.error) return user.error;
    if (route === 'GET /api/data') return getData(cfg, user);
    if (route === 'DELETE /api/data') return deleteData(cfg, user);
    const r = await readDataJson(req);
    if (r.error) return r.error;
    return route === 'POST /api/data/save' ? saveData(cfg, user, r.body) : replaceData(cfg, user, r.body);
  }

  const r = await readJson(req);
  if (r.tooLarge || r.invalid) return fail(400, 'bad_request', API_MSG.BAD_REQUEST);
  const body = r.body;

  switch (route) {
    case 'POST /api/auth/signup':
      return signup(cfg, body);
    case 'POST /api/auth/login':
      return login(cfg, body);
    case 'POST /api/auth/refresh':
      return refresh(cfg, body);
    default:
      return logout(cfg, bearer(req));
  }
}
