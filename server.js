const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { createDatabase } = require('./src/database');
const { createNeteaseConnector } = require('./src/netease-connector');
const { createLearningContent } = require('./src/learning-engine');
const { createDictionaryService } = require('./src/dictionary-service');

const PROJECT_DIR = __dirname;
const ENV_PATH = path.join(PROJECT_DIR, '.env');
if (fs.existsSync(ENV_PATH)) {
  fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const separator = trimmed.indexOf('=');
    if (separator < 1) return;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) process.env[key] = value;
  });
}
const PUBLIC_DIR = path.join(PROJECT_DIR, 'public');
const DB_PATH = process.env.APP_DATA_PATH || path.join(PROJECT_DIR, 'data', 'afterwork-lyrics.sqlite');
const PORT = Number(process.env.APP_PORT || 4173);
const HOST = process.env.APP_HOST || '127.0.0.1';
const REGISTRATION_ENABLED = String(process.env.ALLOW_REGISTRATION ?? 'true').toLowerCase() !== 'false';
const CORS_ORIGINS = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  ...String(process.env.APP_CORS_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean),
]);

const db = createDatabase(DB_PATH);
const netease = createNeteaseConnector();
const dictionary = createDictionaryService(PROJECT_DIR);

function enrichTrack(track) {
  return {
    ...track,
    lyrics: track.lyrics.map((line) => ({ ...line, phrases: dictionary.detectPhrases(line.text) })),
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function parseCookies(req) {
  return String(req.headers.cookie || '').split(';').reduce((cookies, pair) => {
    const separator = pair.indexOf('=');
    if (separator < 1) return cookies;
    const key = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1).trim();
    try { cookies[key] = decodeURIComponent(value); } catch { cookies[key] = value; }
    return cookies;
  }, {});
}

function sessionToken(req) {
  const authorization = String(req.headers.authorization || '');
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  return bearer || parseCookies(req).aw_session || '';
}

function isCapacitorClient(req) {
  return String(req.headers['x-afterwork-client'] || '').toLowerCase() === 'capacitor';
}

function sessionCookie(token, req, maxAge = 30 * 24 * 60 * 60) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const secure = forwardedProto === 'https' ? '; Secure' : '';
  return `aw_session=${encodeURIComponent(token || '')}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function sendSession(res, req, user, token, status = 200) {
  const body = JSON.stringify({
    ok: true,
    data: { user, ...(isCapacitorClient(req) ? { sessionToken: token } : {}) },
  });
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Set-Cookie': sessionCookie(token, req),
  });
  res.end(body);
}

function success(res, data, status = 200) {
  sendJson(res, status, { ok: true, data });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(Object.assign(new Error('请求内容过大'), { status: 413, code: 'PAYLOAD_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        return resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        return reject(Object.assign(new Error('请求 JSON 格式错误'), { status: 400, code: 'INVALID_JSON' }));
      }
    });
    req.on('error', reject);
  });
}

function routeMatch(pathname, pattern) {
  const match = pathname.match(pattern);
  return match ? match.slice(1).map(Number) : null;
}

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const pathname = url.pathname;

  if (method === 'GET' && pathname === '/api/health') {
    const connector = await netease.status();
    return success(res, { status: 'ok', database: 'sqlite', connector });
  }

  if (method === 'GET' && pathname === '/api/auth/status') {
    const user = db.getUserBySession(sessionToken(req));
    return success(res, { authenticated: Boolean(user), user, registrationEnabled: REGISTRATION_ENABLED });
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    if (!REGISTRATION_ENABLED) {
      throw Object.assign(new Error('公开访问模式已关闭新用户注册'), { status: 403, code: 'REGISTRATION_DISABLED' });
    }
    const user = db.register(await readJson(req));
    const session = db.createSession(user.id);
    return sendSession(res, req, user, session.token, 201);
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const user = db.authenticate(await readJson(req));
    const session = db.createSession(user.id);
    return sendSession(res, req, user, session.token);
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    db.deleteSession(sessionToken(req));
    const body = JSON.stringify({ ok: true, data: { loggedOut: true } });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'Set-Cookie': sessionCookie('', req, 0),
    });
    res.end(body);
    return;
  }

  const user = db.getUserBySession(sessionToken(req));
  if (!user) return sendJson(res, 401, { ok: false, error: { code: 'AUTH_REQUIRED', message: '请先登录后继续' } });
  const userId = user.id;

  if (method === 'GET' && pathname === '/api/bootstrap') {
    const data = db.bootstrap(userId);
    data.connector = await netease.status();
    data.dictionary = dictionary.status();
    return success(res, data);
  }

  if (method === 'PATCH' && pathname === '/api/me') {
    return success(res, db.updateProfile(userId, await readJson(req)));
  }

  if (method === 'GET' && pathname === '/api/categories') return success(res, db.getCategories(userId));
  if (method === 'POST' && pathname === '/api/categories') return success(res, db.createCategory(userId, await readJson(req)), 201);

  let params = routeMatch(pathname, /^\/api\/categories\/(\d+)$/);
  if (params && method === 'PATCH') return success(res, db.updateCategory(userId, params[0], await readJson(req)));
  if (params && method === 'DELETE') return success(res, db.deleteCategory(userId, params[0]));

  if (method === 'POST' && pathname === '/api/playlists/import/netease') {
    const body = await readJson(req);
    const playlist = await netease.importPlaylist(body);
    playlist.tracks.forEach((track) => { track.learning = createLearningContent(track.lyricPayload); });
    return success(res, db.saveImportedPlaylist(userId, playlist, Number(body.categoryId), body.url), 201);
  }

  if (method === 'POST' && pathname === '/api/songs/import/netease') {
    const body = await readJson(req);
    const song = await netease.importSong(body);
    song.tracks.forEach((track) => { track.learning = createLearningContent(track.lyricPayload); });
    return success(res, db.saveImportedPlaylist(userId, song, Number(body.categoryId), body.url), 201);
  }

  if (method === 'POST' && pathname === '/api/demo') {
    return success(res, db.seedDemo(userId), 201);
  }

  params = routeMatch(pathname, /^\/api\/playlists\/(\d+)$/);
  if (params && method === 'GET') return success(res, db.getPlaylist(userId, params[0]));
  if (params && method === 'PATCH') return success(res, db.updatePlaylist(userId, params[0], await readJson(req)));
  if (params && method === 'DELETE') return success(res, db.deletePlaylist(userId, params[0]));

  params = routeMatch(pathname, /^\/api\/tracks\/(\d+)$/);
  if (params && method === 'GET') {
    return success(res, enrichTrack(db.getTrack(userId, params[0])));
  }

  params = routeMatch(pathname, /^\/api\/tracks\/(\d+)\/knowledge$/);
  if (params && method === 'POST') {
    const body = await readJson(req);
    const track = db.getTrack(userId, params[0]);
    const line = track.lyrics.find((entry) => entry.line_index === Number(body.lineIndex));
    if (!line) throw Object.assign(new Error('歌词行不存在'), { status: 404, code: 'LYRIC_LINE_NOT_FOUND' });
    const requestedType = body.type === 'sentence' ? 'sentence' : body.type === 'phrase' ? 'phrase' : 'word';
    const phraseTerms = dictionary.detectPhrases(line.text)
      .filter((phrase) => phrase.term.toLowerCase().includes(String(body.term || '').toLowerCase()))
      .map((phrase) => phrase.term);
    const item = dictionary.lookup(requestedType === 'sentence' ? line.text : body.term, {
      type: requestedType,
      translation: line.translation,
      example: line.text,
      collocations: phraseTerms,
    });
    if (!item) throw Object.assign(new Error('没有识别出可学习的英文内容'), { status: 422, code: 'DICTIONARY_MISS' });
    return success(res, db.createKnowledgeItem(userId, params[0], item, line.line_index), 201);
  }

  params = routeMatch(pathname, /^\/api\/tracks\/(\d+)\/playback$/);
  if (params && method === 'GET') {
    const target = db.getTrackSyncTarget(userId, params[0]);
    const ids = await netease.resolvePlayback(target.source_track_id, target.source_original_id);
    db.updateTrackOriginalId(userId, params[0], ids.originalId);
    return success(res, {
      available: true,
      originalId: ids.originalId,
      audioUrl: `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(ids.originalId)}.mp3`,
      embedUrl: `https://music.163.com/outchain/player?type=2&id=${encodeURIComponent(ids.originalId)}&auto=0&height=66`,
      webUrl: `https://music.163.com/song?id=${encodeURIComponent(ids.originalId)}`,
      notice: '音频是否可播取决于网易云账号权限与歌曲版权。',
    });
  }

  params = routeMatch(pathname, /^\/api\/tracks\/(\d+)\/sync-lyrics$/);
  if (params && method === 'POST') {
    const target = db.getTrackSyncTarget(userId, params[0]);
    const lyricPayload = await netease.getLyric(target.source_track_id);
    const learning = createLearningContent(lyricPayload);
    if (!learning.lyrics.length) {
      throw Object.assign(new Error('网易云暂未返回这首歌的可用歌词，可能受版权或纯音乐限制'), { status: 422, code: 'NCM_LYRIC_UNAVAILABLE' });
    }
    const saved = db.saveTrackLearning(userId, params[0], learning);
    return success(res, { ...saved, track: enrichTrack(db.getTrack(userId, params[0])) });
  }

  params = routeMatch(pathname, /^\/api\/favorites\/(\d+)$/);
  if (params && method === 'POST') return success(res, db.toggleFavorite(userId, params[0], true), 201);
  if (params && method === 'DELETE') return success(res, db.toggleFavorite(userId, params[0], false));

  params = routeMatch(pathname, /^\/api\/knowledge\/(\d+)$/);
  if (params && method === 'GET') return success(res, db.getKnowledgeItem(userId, params[0]));

  params = routeMatch(pathname, /^\/api\/checkins\/(\d+)$/);
  if (params && method === 'POST') return success(res, db.toggleCheckin(userId, params[0], true), 201);
  if (params && method === 'DELETE') return success(res, db.toggleCheckin(userId, params[0], false));

  if (method === 'GET' && pathname === '/api/exercises') return success(res, db.getExerciseQueue(userId));
  params = routeMatch(pathname, /^\/api\/exercises\/items\/(\d+)$/);
  if (params && method === 'GET') return success(res, db.getExercise(userId, params[0]));
  if (params && method === 'DELETE') return success(res, db.resetExercise(userId, params[0]));

  params = routeMatch(pathname, /^\/api\/exercises\/questions\/(\d+)\/answer$/);
  if (params && method === 'POST') {
    const body = await readJson(req);
    return success(res, db.answerQuestion(userId, params[0], Number(body.selectedIndex)));
  }

  params = routeMatch(pathname, /^\/api\/wrong-questions\/(\d+)\/resolve$/);
  if (params && method === 'POST') return success(res, db.resolveWrong(userId, params[0]));

  if (method === 'GET' && pathname === '/api/me/collections') return success(res, db.getCollections(userId));

  return sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '接口不存在' } });
}

function serveStatic(res, pathname) {
  const requested = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, requested);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) && filePath !== path.join(PUBLIC_DIR, 'index.html')) {
    return sendJson(res, 403, { ok: false, error: { code: 'FORBIDDEN', message: '禁止访问' } });
  }
  let finalPath = filePath;
  if (!fs.existsSync(finalPath) || !fs.statSync(finalPath).isFile()) finalPath = path.join(PUBLIC_DIR, 'index.html');
  const body = fs.readFileSync(finalPath);
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(finalPath).toLowerCase()] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': finalPath.endsWith('.html') ? 'no-store' : 'public, max-age=300',
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const origin = String(req.headers.origin || '');
    if (CORS_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Afterwork-Client');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      res.writeHead(CORS_ORIGINS.has(origin) ? 204 : 403);
      res.end();
      return;
    }
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return serveStatic(res, url.pathname);
  } catch (error) {
    const status = Number(error.status || 500);
    const payload = {
      ok: false,
      error: {
        code: error.code || 'INTERNAL_ERROR',
        message: status >= 500 && !error.code ? '服务器处理失败' : error.message,
      },
    };
    if (error.detail) payload.error.detail = error.detail;
    if (error.playlistId) payload.error.playlistId = error.playlistId;
    if (status >= 500 && !error.code) console.error(error);
    return sendJson(res, status, payload);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`下班说 v5 已启动：http://${HOST}:${PORT}`);
  console.log(`数据库：${DB_PATH}`);
});

function shutdown() {
  server.close(() => {
    dictionary.close();
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
