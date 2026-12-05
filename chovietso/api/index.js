'use strict';
/**
 * Hàm serverless của Vercel: đăng nhập / phiên / đăng xuất.
 * Phiên là cookie đã ký (HMAC), không cần lưu gì trên máy chủ.
 * Biến môi trường bắt buộc: SESSION_SECRET (>= 32 ký tự) và AUTH_USERS (JSON).
 */
const crypto = require('crypto');

const SESSION_S = 2 * 60 * 60;          // 2 giờ
const MAX_FAILS = 5, LOCK_MS = 5 * 60 * 1000;
const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store'
};

const b64 = b => Buffer.from(b).toString('base64url');
const sign = (data, secret) => crypto.createHmac('sha256', secret).update(data).digest('base64url');
const eq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

function config() {
  const secret = process.env.SESSION_SECRET || '';
  let users = null;
  try { users = JSON.parse(process.env.AUTH_USERS || ''); } catch (e) {}
  if (secret.length < 32) return { error: 'Thiếu biến môi trường SESSION_SECRET (ít nhất 32 ký tự).' };
  if (!users || typeof users !== 'object' || !Object.keys(users).length) return { error: 'Thiếu hoặc sai biến môi trường AUTH_USERS.' };
  return { secret, users };
}

function checkPassword(pw, stored) {
  const [alg, saltHex, hashHex] = String(stored).split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expect = Buffer.from(hashHex, 'hex');
  const got = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), expect.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(got, expect);
}
const DUMMY = 'scrypt$' + crypto.randomBytes(16).toString('hex') + '$' + crypto.randomBytes(64).toString('hex');

function makeToken(user, role, secret) {
  const body = b64(JSON.stringify({ u: user, r: role, exp: Math.floor(Date.now() / 1000) + SESSION_S }));
  return body + '.' + sign(body, secret);
}
function readToken(req, secret) {
  const m = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const [body, sig] = decodeURIComponent(m[1]).split('.');
  if (!body || !sig || !eq(sig, sign(body, secret))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p.exp > Date.now() / 1000 ? { username: p.u, role: p.r } : null;
  } catch (e) { return null; }
}
function cookie(res, value, maxAge) {
  res.setHeader('Set-Cookie', 'sid=' + value + '; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=' + maxAge);
}
function out(res, status, obj) {
  res.statusCode = status;
  for (const k in SEC) res.setHeader(k, SEC[k]);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}
async function body(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
    return typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : {};
  }
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 100000) return {}; chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { return {}; }
}

// Chống dò mật khẩu (chỉ trong từng bản chạy của hàm, mang tính hỗ trợ)
const fails = new Map();
const ip = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();

module.exports = async function handler(req, res) {
  try {
    const path = new URL(req.url, 'http://x').pathname.replace(/\/+$/, '');
    const method = req.method;
    const cfg = config();

    if (cfg.error) return out(res, 500, { error: 'Máy chủ chưa cấu hình: ' + cfg.error });
    if (method !== 'GET' && req.headers['x-requested-with'] !== 'fetch') return out(res, 403, { error: 'Yêu cầu không hợp lệ' });

    if (path === '/api/me' && method === 'GET') {
      const s = readToken(req, cfg.secret);
      return s ? out(res, 200, { user: s }) : out(res, 401, { user: null, error: 'Chưa đăng nhập' });
    }

    if (path === '/api/login' && method === 'POST') {
      const b = await body(req);
      const username = String(b.username || '').trim().slice(0, 40), password = String(b.password || '').slice(0, 200);
      const key = ip(req) + '|' + username.toLowerCase();
      const f = fails.get(key);
      if (f && f.until > Date.now()) return out(res, 429, { error: 'Sai quá nhiều lần. Thử lại sau ' + Math.ceil((f.until - Date.now()) / 60000) + ' phút.' });
      const u = Object.prototype.hasOwnProperty.call(cfg.users, username) ? cfg.users[username] : null;
      const ok = checkPassword(password, u ? u.hash : DUMMY) && !!u;
      if (!ok) {
        const n = ((f && f.until && f.until <= Date.now()) ? 0 : (f ? f.n : 0)) + 1;
        fails.set(key, { n, until: n >= MAX_FAILS ? Date.now() + LOCK_MS : 0 });
        return out(res, 401, { error: 'Sai tên đăng nhập hoặc mật khẩu' });
      }
      fails.delete(key);
      const role = u.role === 'admin' ? 'admin' : 'analyst';
      cookie(res, encodeURIComponent(makeToken(username, role, cfg.secret)), SESSION_S);
      return out(res, 200, { user: { username, role } });
    }

    if (path === '/api/logout' && method === 'POST') { cookie(res, '', 0); return out(res, 200, { ok: true }); }

    if (!readToken(req, cfg.secret)) return out(res, 401, { error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' });

    if (path.startsWith('/api/runs')) return out(res, 501, { error: 'Bản Vercel chưa bật lưu lần chạy (cần cơ sở dữ liệu). Kết quả vẫn xem và tải được trên trang.' });

    return out(res, 404, { error: 'Không tìm thấy' });
  } catch (e) {
    console.error(e);
    return out(res, 500, { error: 'Lỗi máy chủ' });
  }
};
