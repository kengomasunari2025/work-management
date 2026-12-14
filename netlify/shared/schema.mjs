// テーブル定義の共通処理【第3版】（詳細設計書 第3版 3章・4章）
// Node.js の API（netlify/functions/api.mjs）と画面（src/data/）の両方から読み込む。外部パッケージなし。
// 全アプリ共通のファイル。アプリごとのテーブルは tables.mjs に書く。

/** 1行を JSON にしたときの上限（UTF-8 のバイト数） */
export const MAX_ROW_BYTES = 1048576;

const enc = new TextEncoder();
export const rowBytes = (row) => enc.encode(JSON.stringify(row)).length;

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** 1つの値を確かめる。問題なければ null、あれば理由（日本語） */
export function checkValue(col, v) {
  if (v === null || v === undefined) return col.nullable ? null : '値がありません';
  switch (col.type) {
    case 'text':
      if (typeof v !== 'string') return '文字列ではありません';
      break;
    case 'integer':
      if (!Number.isInteger(v) || v < -2147483648 || v > 2147483647) return '整数ではありません';
      break;
    case 'bigint':
      if (!Number.isSafeInteger(v)) return '整数ではありません';
      break;
    case 'numeric':
      if (typeof v !== 'number' || !Number.isFinite(v)) return '数値ではありません';
      break;
    case 'boolean':
      if (typeof v !== 'boolean') return 'true／false ではありません';
      break;
    case 'date':
      if (!validDate(v)) return '日付の形（YYYY-MM-DD）ではありません';
      break;
    case 'timestamptz':
      if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) return '日時の形ではありません';
      break;
    case 'jsonb_array':
      if (!Array.isArray(v)) return '配列ではありません';
      break;
    case 'jsonb_object':
      if (!isObj(v)) return 'オブジェクトではありません';
      break;
    case 'jsonb':
      break;
    default:
      return '型が不明です';
  }
  if (col.enum && !col.enum.includes(v)) return `次のどれかにしてください：${col.enum.join('／')}`;
  if (col.min !== undefined && v < col.min) return `${col.min} 以上にしてください`;
  if (col.max !== undefined && v > col.max) return `${col.max} 以下にしてください`;
  if (col.minLen !== undefined && [...v].length < col.minLen) return `${col.minLen} 文字以上にしてください`;
  if (col.maxLen !== undefined && [...v].length > col.maxLen) return `${col.maxLen} 文字以下にしてください`;
  if (col.pattern && !new RegExp(col.pattern).test(v)) return '形が正しくありません';
  return null;
}

/** 行を確かめる（user_id・saved_at を含まない行）。問題なければ null */
export function checkRow(def, row) {
  if (!isObj(row)) return { message: '行の形が正しくありません' };
  for (const k of Object.keys(row)) {
    if (!def.columns.some((c) => c.name === k)) return { column: k, message: '知らない列です' };
  }
  for (const c of def.columns) {
    const v = row[c.name];
    if (v === undefined && c.default !== undefined) continue;
    const e = checkValue(c, v);
    if (e) return { column: c.name, message: e };
  }
  if (rowBytes(row) > MAX_ROW_BYTES) return { tooLarge: true, message: 'データが大きすぎるため保存できません' };
  return null;
}

/** 送られていない列を既定値で埋めた行を返す（1回の保存で列をそろえるため） */
export function fillDefaults(def, row) {
  const out = {};
  for (const c of def.columns) {
    const v = row[c.name];
    out[c.name] = v === undefined ? (c.default === undefined ? v : JSON.parse(JSON.stringify(c.default))) : v;
  }
  return out;
}

/** 主キー（user_id を除く）の値を並べた文字列。single は "[]" */
export const rowKey = (def, row) => JSON.stringify(def.pk.map((c) => row[c]));
