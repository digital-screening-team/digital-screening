import { schedule } from './backups.mjs';
import { permissions, report, manage } from './access.mjs';
import domain from '../mvp/domain.js';
import { diaryStore } from './state.mjs';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const derive = promisify(scrypt);
const hash = value => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
const sessionAge = 7 * 86400;
const cookieName = 'diary_session';
const namePattern = /^[a-z0-9._-]{3,48}$/;
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  const key = await derive(password, salt, 64);
  return salt + ':' + key.toString('hex');
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function body(req, limit = 8192) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    fail(415, 'Ожидается JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) fail(413, 'Запрос слишком большой.');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString());
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    fail(400, 'Не удалось прочитать запрос.');
  }
}

function credentials(data) {
  const username = typeof data.username === 'string' ? data.username.trim().toLowerCase() : '';
  const password = data.password;
  if (!namePattern.test(username) || typeof password !== 'string' || password.length < 12 || password.length > 128) {
    fail(400, 'Логин: 3–48 латинских букв, цифр или . _ -. Пароль: от 12 до 128 символов.');
  }
  return { username, password };
}

const staticFiles = new Map([
  ...Object.entries({'atlas.css':'text/css','atlas.js':'text/javascript','assets/relief.svg':'image/svg+xml',
    'assets/golos-regular.ttf':'font/ttf','assets/golos-semibold.ttf':'font/ttf','assets/unbounded-medium.ttf':'font/ttf'})
    .map(([name,type])=>['/diary/'+name,['../experiments/atlas/'+name,type]]),
  ['/diary/', ['../mvp/account/diary.html', 'text/html; charset=utf-8']],
  ['/diary/mvp.css', ['../mvp/mvp.css', 'text/css']],
  ['/diary/skin.css', ['../mvp/skin.css', 'text/css']],
  ['/diary/skin.js', ['../mvp/skin.js', 'text/javascript; charset=utf-8']],
  ...['Onest-OFL.txt','Unbounded-OFL.txt','onest-cyrillic-400-normal.woff2','onest-cyrillic-500-normal.woff2','onest-cyrillic-600-normal.woff2','onest-latin-400-normal.woff2','onest-latin-500-normal.woff2','onest-latin-600-normal.woff2','unbounded-cyrillic-300-normal.woff2','unbounded-cyrillic-500-normal.woff2','unbounded-cyrillic-700-normal.woff2','unbounded-latin-300-normal.woff2','unbounded-latin-500-normal.woff2','unbounded-latin-700-normal.woff2'].filter(name => name.endsWith('.woff2'))
    .map(name => ['/diary/fonts/' + name, ['../mvp/fonts/' + name, 'font/woff2']]),
  ...['app.js','data.js','domain.js','vendor/ius-scoring.js','account/sync.js','account/games.js'].map(name =>
    ['/diary/' + name, ['../mvp/' + name, 'text/javascript; charset=utf-8']]),
  ['/account/', ['../mvp/account/index.html', 'text/html; charset=utf-8']],
  ['/account/account.css', ['../mvp/account/account.css', 'text/css']],
  ['/account/mars-emblem.png', ['../mvp/account/mars-emblem.png', 'image/png']],
  ['/account/app.js', ['../mvp/account/app.js', 'text/javascript; charset=utf-8']],
  ['/assets/tokens.css', ['../assets/tokens.css', 'text/css']],
]);

export function createDiaryServer({ dbPath, origin }) {
  const secure = new URL(origin).protocol === 'https:';
  if (!secure && new URL(origin).hostname !== '127.0.0.1') {
    throw new Error('Вне локальной разработки укажи HTTPS в DIARY_ORIGIN.');
  }
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(readFileSync(new URL('./001.sql', import.meta.url), 'utf8'));
  const diaries = diaryStore(db);
  const now = () => Math.floor(Date.now() / 1000);
  const attempts = new Map();
  const cookie = (value, age) => `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;

  function startSession(res, id) {
    const token = secret();
    db.prepare('DELETE FROM sessions WHERE expires <= ?').run(now());
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(hash(token), id, now() + sessionAge);
    res.setHeader('Set-Cookie', cookie(token, sessionAge));
  }

  function identity(req) {
    const token = /(?:^|;\s*)diary_session=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    if (!token) fail(401, 'Войди в аккаунт.');
    const digest = hash(token);
    const account = db.prepare(`
      SELECT accounts.id, accounts.username FROM sessions JOIN accounts ON accounts.id = sessions.account_id
      WHERE sessions.token = ? AND sessions.expires > ?
    `).get(digest, now());
    if (!account) fail(401, 'Войди в аккаунт.');
    return { ...account, digest };
  }

  function limitAuth(req) {
    const time = now();
    const key = req.socket.remoteAddress;
    for (const [ip, bucket] of attempts) if (bucket.until <= time) attempts.delete(ip);
    const bucket = attempts.get(key) || { count: 0, until: time + 60 };
    if (++bucket.count > 30) fail(429, 'Слишком много попыток. Попробуй через минуту.');
    attempts.set(key, bucket);
  }

  async function auth(req, res, path) {
    limitAuth(req);
    const data = await body(req);
    const { username, password } = credentials(data);
    const account = db.prepare('SELECT * FROM accounts WHERE username = ?').get(username);
    if (path === '/api/login') {
      const expected = account?.password ?? '00000000000000000000000000000000:' + '0'.repeat(128);
      const actual = await passwordHash(password, expected.split(':')[0]);
      const matches = timingSafeEqual(Buffer.from(actual), Buffer.from(expected));
      if (!account || !matches) fail(401, 'Проверь логин и пароль.');
      if (db.prepare('SELECT password FROM accounts WHERE id = ?').get(account.id)?.password !== expected) {
        fail(401, 'Попробуй войти снова.');
      }
      startSession(res, account.id);
      return { username };
    }

    if (path === '/api/recover' &&
        (!account || typeof data.recovery !== 'string' || hash(data.recovery.trim()) !== account.recovery)) {
      fail(401, 'Проверь логин и код восстановления.');
    }
    const passwordDigest = await passwordHash(password);
    const recovery = secret();
    if (path === '/api/register') {
      const result = db.prepare('INSERT OR IGNORE INTO accounts(username,password,recovery) VALUES (?,?,?)')
        .run(username, passwordDigest, hash(recovery));
      if (!result.changes) fail(409, 'Такой логин уже занят.');
      startSession(res, result.lastInsertRowid);
    } else {
      db.exec('BEGIN IMMEDIATE');
      try {
        const updated = db.prepare('UPDATE accounts SET password=?, recovery=? WHERE id=? AND recovery=?')
          .run(passwordDigest, hash(recovery), account.id, account.recovery);
        if (!updated.changes) fail(401, 'Код восстановления уже использован.');
        db.prepare('DELETE FROM sessions WHERE account_id=?').run(account.id);
        startSession(res, account.id);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
    return { username, recovery };
  }

  async function api(req, res, path) {
    if (req.method === 'POST' && req.headers.origin !== origin) fail(403, 'Запрос с другого сайта.');
    if (req.method === 'POST' && ['/api/login', '/api/register', '/api/recover'].includes(path)) {
      return auth(req, res, path);
    }
    const account = identity(req);
    if (path === '/api/games' && ['GET','POST'].includes(req.method)) {
      const input = req.method==='POST' ? await body(req) : null;
      return manage(db,identity(req),input);
    }
    if (req.method === 'GET' && path === '/api/report')
      return report(db,diaries,account,new URL(req.url,origin).searchParams.get('game'));
    if (path === '/api/diary') {
      if (req.method === 'GET') return { ...diaries.read(account), rights:permissions(db,account.id) };
      if (req.method === 'POST') {
        const input = await body(req, 2 * 1024 * 1024);
        return diaries.write(identity(req), input);
      }
    }
    if (req.method === 'GET' && path === '/api/me') return { username: account.username };
    if (req.method === 'POST' && path === '/api/logout') {
      db.prepare('DELETE FROM sessions WHERE token=?').run(account.digest);
      res.setHeader('Set-Cookie', cookie('', 0));
      return {};
    }
    if (req.method === 'GET' && path === '/api/measurements') {
      return diaries.read(account).state.entries.filter(e => e.kind === 'measurement')
        .map(e => ({ id: e.id, level: e.anxiety, createdAt: e.createdAt }));
    }
    if (req.method === 'POST' && path === '/api/measurements') {
      const { id, level, username } = await body(req);
      const current = identity(req);
      if (username !== current.username) fail(409, 'Аккаунт сменился. Обнови страницу.');
      if (typeof id !== 'string' || !uuidPattern.test(id) || !Number.isInteger(level) || level < 0 || level > 10)
        fail(400, 'Выбери целое число от 0 до 10.');
      const snapshot = diaries.read(current);
      const existing = snapshot.state.entries.find(e => e.id === id);
      if (existing) {
        if (existing.kind !== 'measurement' || existing.anxiety !== level) fail(409, 'Этот замер уже изменён.');
        return { id, level, createdAt: existing.createdAt };
      }
      const createdAt = new Date().toISOString();
      snapshot.state.entries.unshift(domain.record({ ...domain.newDraft(), kind:'measurement',
        title:'Замер волнения', anxiety:level }, snapshot.state.anchors, snapshot.state.anchorVersion, id, createdAt));
      diaries.write(current, snapshot);
      return { id, level, createdAt };
    }
    fail(404, 'Страница не найдена.');
  }

  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
    try {
      const path = new URL(req.url, origin).pathname;
      if (req.method === 'GET' && (path === '/' || path === '/account')) {
        res.writeHead(302, { Location: '/account/' }).end();
        return;
      }
      const file = staticFiles.get(path);
      if (file && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': file[1] }).end(readFileSync(new URL(file[0], import.meta.url)));
        return;
      }
      if (!path.startsWith('/api/')) fail(404, 'Страница не найдена.');
      const result = await api(req, res, path);
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
    } catch (error) {
      if (!error.status) console.error(error.name, error.code);
      if (!res.headersSent) res.writeHead(error.status || 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.status ? error.message : 'Не удалось выполнить запрос. Попробуй снова.' }));
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  const port = Number(process.env.DIARY_PORT || 53188);
  const origin = process.env.DIARY_ORIGIN || `http://127.0.0.1:${port}`;
  const dbPath=process.env.DIARY_DB || 'private-data/diary.sqlite';
  createDiaryServer({ dbPath, origin })
    .listen(port, '127.0.0.1', () => {
      schedule(dbPath,process.env.DIARY_BACKUPS || resolve(dirname(dbPath),'backups'));
      console.log(`Дневник: ${origin}/account/`);
    });
}
