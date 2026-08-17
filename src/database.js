const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createHash, scryptSync, timingSafeEqual } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

let USER_ID = 1;
const CATEGORY_COLORS = ['#ffd400', '#f15b9b', '#72dfd3', '#a7ef45', '#a982ff', '#ff7849'];

function json(value, fallback = []) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function cleanName(value, fallback = '') {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  return name.slice(0, 40) || fallback;
}

function appError(message, code, status = 400) {
  return Object.assign(new Error(message), { code, status });
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase().slice(0, 120);
}

function passwordDigest(password, salt) {
  return scryptSync(String(password), salt, 64).toString('hex');
}

function sessionDigest(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

function dateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

function createDatabase(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      level TEXT NOT NULL DEFAULT '通勤开口 A2',
      avatar_initial TEXT NOT NULL DEFAULT 'L',
      streak_days INTEGER NOT NULL DEFAULT 0,
      password_hash TEXT NOT NULL DEFAULT '',
      password_salt TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_system INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      source TEXT NOT NULL,
      source_playlist_id TEXT NOT NULL,
      name TEXT NOT NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      track_count INTEGER NOT NULL DEFAULT 0,
      import_status TEXT NOT NULL DEFAULT 'ready',
      source_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, source, source_playlist_id)
    );

    CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
      source_track_id TEXT NOT NULL,
      source_original_id TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      artist TEXT NOT NULL DEFAULT '',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      cover_url TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'en',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS lyrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
      line_index INTEGER NOT NULL,
      start_ms INTEGER NOT NULL DEFAULT 0,
      end_ms INTEGER NOT NULL DEFAULT 0,
      text TEXT NOT NULL,
      translation TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS knowledge_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('word', 'phrase')),
      term TEXT NOT NULL,
      phonetic TEXT NOT NULL DEFAULT '',
      definition TEXT NOT NULL,
      usage TEXT NOT NULL DEFAULT '',
      collocations_json TEXT NOT NULL DEFAULT '[]',
      example TEXT NOT NULL DEFAULT '',
      source_line_index INTEGER NOT NULL DEFAULT 0,
      part_of_speech TEXT NOT NULL DEFAULT 'other',
      definition_source TEXT NOT NULL DEFAULT 'curated'
    );

    CREATE TABLE IF NOT EXISTS favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS learning_checkins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
      checkin_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, item_id, checkin_date)
    );

    CREATE TABLE IF NOT EXISTS exercise_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      question_type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_index INTEGER NOT NULL,
      explanation TEXT NOT NULL DEFAULT '',
      UNIQUE(item_id, position)
    );

    CREATE TABLE IF NOT EXISTS exercise_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES exercise_questions(id) ON DELETE CASCADE,
      selected_index INTEGER NOT NULL,
      is_correct INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS item_progress (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
      answered_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      passed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(user_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS wrong_questions (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES exercise_questions(id) ON DELETE CASCADE,
      wrong_count INTEGER NOT NULL DEFAULT 1,
      resolved INTEGER NOT NULL DEFAULT 0,
      last_answer_index INTEGER NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(user_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map((column) => column.name));
  if (!userColumns.has('password_hash')) db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''");
  if (!userColumns.has('password_salt')) db.exec("ALTER TABLE users ADD COLUMN password_salt TEXT NOT NULL DEFAULT ''");
  const trackColumns = new Set(db.prepare('PRAGMA table_info(tracks)').all().map((column) => column.name));
  if (!trackColumns.has('source_original_id')) db.exec("ALTER TABLE tracks ADD COLUMN source_original_id TEXT NOT NULL DEFAULT ''");
  const knowledgeColumns = new Set(db.prepare('PRAGMA table_info(knowledge_items)').all().map((column) => column.name));
  if (!knowledgeColumns.has('part_of_speech')) db.exec("ALTER TABLE knowledge_items ADD COLUMN part_of_speech TEXT NOT NULL DEFAULT 'other'");
  if (!knowledgeColumns.has('definition_source')) db.exec("ALTER TABLE knowledge_items ADD COLUMN definition_source TEXT NOT NULL DEFAULT 'curated'");
  db.exec(`
    UPDATE knowledge_items SET part_of_speech = 'phrase'
    WHERE type = 'phrase' AND part_of_speech = 'other';
    UPDATE knowledge_items SET part_of_speech = 'preposition'
    WHERE type = 'word' AND part_of_speech = 'other' AND lower(term) IN ('without');
    UPDATE knowledge_items SET part_of_speech = 'adverb'
    WHERE type = 'word' AND part_of_speech = 'other' AND lower(term) IN ('alone', 'forever', 'tonight', 'tomorrow');
    UPDATE knowledge_items SET part_of_speech = 'noun'
    WHERE type = 'word' AND part_of_speech = 'other' AND lower(term) IN ('meaning', 'fire', 'change', 'wish');
    UPDATE knowledge_items SET part_of_speech = 'verb'
    WHERE type = 'word' AND part_of_speech = 'other'
      AND lower(term) IN ('fading', 'regret', 'wish', 'drown', 'believe', 'remember', 'change', 'lie');
  `);
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users(lower(email)) WHERE email <> ''");

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (!userCount) {
    db.prepare(`INSERT INTO users (id, name, email, level, avatar_initial) VALUES (?, ?, ?, ?, ?)`)
      .run(USER_ID, '夜班学习者', '', '通勤开口 A2', 'L');
  }

  const categoryCount = db.prepare('SELECT COUNT(*) AS count FROM categories WHERE user_id = ?').get(USER_ID).count;
  if (!categoryCount) {
    db.prepare(`INSERT INTO categories (user_id, name, color, sort_order, is_system) VALUES (?, ?, ?, ?, 1)`)
      .run(USER_ID, '未分类', CATEGORY_COLORS[0], 0);
  }

  function asUser(userId, operation, ...args) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id < 1) throw appError('请先登录', 'AUTH_REQUIRED', 401);
    const previous = USER_ID;
    USER_ID = id;
    try {
      return operation(...args);
    } finally {
      USER_ID = previous;
    }
  }

  function safeUser(userId) {
    return db.prepare(`
      SELECT id, name, email, level, avatar_initial, streak_days, created_at, updated_at
      FROM users WHERE id = ?
    `).get(userId);
  }

  function ensureSystemCategory(userId) {
    const existing = db.prepare('SELECT id FROM categories WHERE user_id = ? AND is_system = 1 ORDER BY id LIMIT 1').get(userId);
    if (existing) return existing.id;
    return Number(db.prepare(`
      INSERT INTO categories (user_id, name, color, sort_order, is_system) VALUES (?, '未分类', ?, 0, 1)
    `).run(userId, CATEGORY_COLORS[0]).lastInsertRowid);
  }

  function register(input) {
    const name = cleanName(input.name, '下班学习者');
    const email = normalizeEmail(input.email);
    const password = String(input.password || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw appError('请输入有效邮箱', 'INVALID_EMAIL');
    if (password.length < 8) throw appError('密码至少需要 8 位', 'WEAK_PASSWORD');
    if (db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(email)) {
      throw appError('这个邮箱已经注册', 'EMAIL_EXISTS', 409);
    }
    const salt = randomBytes(16).toString('hex');
    const hash = passwordDigest(password, salt);
    const unclaimed = db.prepare("SELECT id FROM users WHERE password_hash = '' ORDER BY id LIMIT 1").get();
    let userId;
    if (unclaimed && db.prepare("SELECT COUNT(*) AS count FROM users WHERE password_hash <> ''").get().count === 0) {
      userId = unclaimed.id;
      db.prepare(`
        UPDATE users SET name = ?, email = ?, password_hash = ?, password_salt = ?, avatar_initial = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(name, email, hash, salt, (name[0] || 'L').toUpperCase(), userId);
    } else {
      userId = Number(db.prepare(`
        INSERT INTO users (name, email, password_hash, password_salt, avatar_initial) VALUES (?, ?, ?, ?, ?)
      `).run(name, email, hash, salt, (name[0] || 'L').toUpperCase()).lastInsertRowid);
    }
    ensureSystemCategory(userId);
    return safeUser(userId);
  }

  function authenticate(input) {
    const email = normalizeEmail(input.email);
    const password = String(input.password || '');
    const user = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email);
    if (!user?.password_hash || !user.password_salt) throw appError('邮箱或密码不正确', 'INVALID_CREDENTIALS', 401);
    const actual = Buffer.from(passwordDigest(password, user.password_salt), 'hex');
    const expected = Buffer.from(user.password_hash, 'hex');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw appError('邮箱或密码不正确', 'INVALID_CREDENTIALS', 401);
    }
    return safeUser(user.id);
  }

  function createSession(userId) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(sessionDigest(token), userId, expiresAt);
    return { token, expiresAt };
  }

  function getUserBySession(token) {
    if (!token) return null;
    const row = db.prepare(`
      SELECT s.user_id, s.expires_at FROM sessions s WHERE s.token_hash = ?
    `).get(sessionDigest(token));
    if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
      if (row) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sessionDigest(token));
      return null;
    }
    return safeUser(row.user_id) || null;
  }

  function deleteSession(token) {
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sessionDigest(token));
    return { loggedOut: true };
  }

  function getSystemCategoryId() {
    return ensureSystemCategory(USER_ID);
  }

  function getStats() {
    const playlistCount = db.prepare('SELECT COUNT(*) AS count FROM playlists WHERE user_id = ?').get(USER_ID).count;
    const favoriteCount = db.prepare('SELECT COUNT(*) AS count FROM favorites WHERE user_id = ?').get(USER_ID).count;
    const wrongCount = db.prepare('SELECT COUNT(*) AS count FROM wrong_questions WHERE user_id = ? AND resolved = 0').get(USER_ID).count;
    const passedCount = db.prepare('SELECT COUNT(*) AS count FROM item_progress WHERE user_id = ? AND passed = 1').get(USER_ID).count;
    const todayCheckins = db.prepare('SELECT COUNT(*) AS count FROM learning_checkins WHERE user_id = ? AND checkin_date = ?').get(USER_ID, dateKey()).count;
    return { playlistCount, favoriteCount, wrongCount, passedCount, todayCheckins };
  }

  function getCategories() {
    const categories = db.prepare(`
      SELECT c.*, COUNT(p.id) AS playlist_count
      FROM categories c
      LEFT JOIN playlists p ON p.category_id = c.id
      WHERE c.user_id = ?
      GROUP BY c.id
      ORDER BY c.sort_order, c.id
    `).all(USER_ID);
    const playlistStmt = db.prepare(`
      SELECT p.*,
        (SELECT COUNT(*) FROM tracks t WHERE t.playlist_id = p.id) AS stored_track_count,
        (SELECT COUNT(*) FROM knowledge_items k JOIN tracks t ON t.id = k.track_id WHERE t.playlist_id = p.id) AS knowledge_count
      FROM playlists p
      WHERE p.user_id = ? AND p.category_id = ?
      ORDER BY p.updated_at DESC, p.id DESC
    `);
    return categories.map((category) => ({
      ...category,
      playlists: playlistStmt.all(USER_ID, category.id),
    }));
  }

  function bootstrap() {
    return {
      user: safeUser(USER_ID),
      categories: getCategories(),
      stats: getStats(),
    };
  }

  function updateProfile(input) {
    const current = safeUser(USER_ID);
    const name = cleanName(input.name, current.name);
    const email = String(input.email ?? current.email).trim().slice(0, 100);
    const level = cleanName(input.level, current.level);
    const initial = (name[0] || 'L').toUpperCase();
    db.prepare(`UPDATE users SET name = ?, email = ?, level = ?, avatar_initial = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(name, email, level, initial, USER_ID);
    return safeUser(USER_ID);
  }

  function createCategory(input) {
    const name = cleanName(input.name);
    if (!name) throw Object.assign(new Error('请输入分类名称'), { status: 400, code: 'INVALID_NAME' });
    const duplicate = db.prepare('SELECT id FROM categories WHERE user_id = ? AND lower(name) = lower(?)').get(USER_ID, name);
    if (duplicate) throw Object.assign(new Error('已有同名分类'), { status: 409, code: 'CATEGORY_EXISTS' });
    const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS value FROM categories WHERE user_id = ?').get(USER_ID).value;
    const color = /^#[0-9a-f]{6}$/i.test(input.color || '') ? input.color : CATEGORY_COLORS[(maxSort + 1) % CATEGORY_COLORS.length];
    const result = db.prepare('INSERT INTO categories (user_id, name, color, sort_order) VALUES (?, ?, ?, ?)')
      .run(USER_ID, name, color, maxSort + 1);
    return db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(result.lastInsertRowid));
  }

  function updateCategory(id, input) {
    const category = db.prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?').get(id, USER_ID);
    if (!category) throw Object.assign(new Error('分类不存在'), { status: 404, code: 'NOT_FOUND' });
    const name = cleanName(input.name, category.name);
    const color = /^#[0-9a-f]{6}$/i.test(input.color || '') ? input.color : category.color;
    db.prepare('UPDATE categories SET name = ?, color = ? WHERE id = ?').run(name, color, id);
    return db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  }

  function deleteCategory(id) {
    const category = db.prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?').get(id, USER_ID);
    if (!category) throw Object.assign(new Error('分类不存在'), { status: 404, code: 'NOT_FOUND' });
    if (category.is_system) throw Object.assign(new Error('“未分类”不能删除'), { status: 400, code: 'SYSTEM_CATEGORY' });
    const fallbackId = getSystemCategoryId();
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE playlists SET category_id = ?, updated_at = CURRENT_TIMESTAMP WHERE category_id = ? AND user_id = ?')
        .run(fallbackId, id, USER_ID);
      db.prepare('DELETE FROM categories WHERE id = ?').run(id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return { movedToCategoryId: fallbackId };
  }

  function updatePlaylist(id, input) {
    const playlist = db.prepare('SELECT * FROM playlists WHERE id = ? AND user_id = ?').get(id, USER_ID);
    if (!playlist) throw Object.assign(new Error('歌单不存在'), { status: 404, code: 'NOT_FOUND' });
    const name = cleanName(input.name, playlist.name);
    const categoryId = Number(input.categoryId ?? playlist.category_id);
    const category = db.prepare('SELECT id FROM categories WHERE id = ? AND user_id = ?').get(categoryId, USER_ID);
    if (!category) throw Object.assign(new Error('目标分类不存在'), { status: 400, code: 'INVALID_CATEGORY' });
    db.prepare('UPDATE playlists SET name = ?, category_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(name, categoryId, id);
    return db.prepare('SELECT * FROM playlists WHERE id = ?').get(id);
  }

  function deletePlaylist(id) {
    const result = db.prepare('DELETE FROM playlists WHERE id = ? AND user_id = ?').run(id, USER_ID);
    if (!result.changes) throw Object.assign(new Error('歌单不存在'), { status: 404, code: 'NOT_FOUND' });
    return { deleted: true };
  }

  function insertLearningContent(trackId, learning) {
    const lyrics = Array.isArray(learning?.lyrics) ? learning.lyrics : [];
    const knowledgeItems = Array.isArray(learning?.knowledgeItems) ? learning.knowledgeItems : [];
    const lyricStmt = db.prepare(`
      INSERT INTO lyrics (track_id, line_index, start_ms, end_ms, text, translation) VALUES (?, ?, ?, ?, ?, ?)
    `);
    lyrics.forEach((line, index) => lyricStmt.run(
      trackId,
      Number(line.lineIndex ?? index),
      Number(line.startMs || 0),
      Number(line.endMs || 0),
      String(line.text || '').trim(),
      String(line.translation || '').trim(),
    ));
    const itemStmt = db.prepare(`
      INSERT INTO knowledge_items
        (track_id, type, term, phonetic, definition, usage, collocations_json, example, source_line_index, part_of_speech, definition_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    knowledgeItems.forEach((item) => {
      const itemId = Number(itemStmt.run(
        trackId,
        item.type === 'phrase' ? 'phrase' : 'word',
        String(item.term || '').trim().slice(0, 240),
        String(item.phonetic || ''),
        String(item.definition || ''),
        String(item.usage || ''),
        JSON.stringify(item.collocations || []),
        String(item.example || ''),
        Number(item.sourceLineIndex ?? item.line ?? 0),
        String(item.partOfSpeech || (item.type === 'phrase' ? 'phrase' : 'other')),
        String(item.source || 'curated'),
      ).lastInsertRowid);
      addQuestions(itemId, item);
    });
    return { lyricCount: lyrics.length, knowledgeCount: knowledgeItems.length };
  }

  function saveImportedPlaylist(payload, categoryId, sourceUrl) {
    const category = db.prepare('SELECT id FROM categories WHERE id = ? AND user_id = ?').get(categoryId, USER_ID);
    if (!category) throw Object.assign(new Error('目标分类不存在'), { status: 400, code: 'INVALID_CATEGORY' });
    if (!payload || !payload.id || !payload.name || !Array.isArray(payload.tracks)) {
      throw Object.assign(new Error('网易云返回的数据结构无法识别，未写入任何内容'), { status: 502, code: 'NCM_OUTPUT_UNSUPPORTED' });
    }
    const source = payload.source === 'netease-song' ? 'netease-song' : 'netease';
    const existing = db.prepare('SELECT id FROM playlists WHERE user_id = ? AND source = ? AND source_playlist_id = ?')
      .get(USER_ID, source, String(payload.id));
    if (existing) throw Object.assign(new Error('这个歌单或单曲已经导入'), { status: 409, code: 'PLAYLIST_EXISTS', playlistId: existing.id });

    db.exec('BEGIN');
    try {
      const insertPlaylist = db.prepare(`
        INSERT INTO playlists (user_id, category_id, source, source_playlist_id, name, cover_url, track_count, import_status, source_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'ready', ?)
      `).run(USER_ID, categoryId, source, String(payload.id), cleanName(payload.name, '网易云歌单'), payload.coverUrl || '', payload.tracks.length, sourceUrl || '');
      const playlistId = Number(insertPlaylist.lastInsertRowid);
      const trackStmt = db.prepare(`
        INSERT INTO tracks (playlist_id, source_track_id, source_original_id, title, artist, duration_ms, cover_url, language, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      let lyricCount = 0;
      let knowledgeCount = 0;
      payload.tracks.forEach((track, index) => {
        const trackId = Number(trackStmt.run(
          playlistId,
          String(track.id),
          String(track.originalId || ''),
          cleanName(track.title, `歌曲 ${index + 1}`),
          cleanName(track.artist, '未知歌手'),
          Number(track.durationMs || 0),
          track.coverUrl || '',
          track.language || 'unknown',
          index,
        ).lastInsertRowid);
        const inserted = insertLearningContent(trackId, track.learning);
        lyricCount += inserted.lyricCount;
        knowledgeCount += inserted.knowledgeCount;
      });
      db.exec('COMMIT');
      return {
        ...db.prepare('SELECT * FROM playlists WHERE id = ?').get(playlistId),
        lyricCount,
        knowledgeCount,
        lyricSync: payload.lyricSync || { attempted: 0, synced: 0 },
      };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function getTrackSyncTarget(id) {
    const target = db.prepare(`
      SELECT t.id, t.source_track_id, t.source_original_id, t.title, p.source
      FROM tracks t JOIN playlists p ON p.id = t.playlist_id
      WHERE t.id = ? AND p.user_id = ?
    `).get(id, USER_ID);
    if (!target) throw appError('歌曲不存在', 'NOT_FOUND', 404);
    if (!String(target.source).startsWith('netease')) throw appError('演示歌曲不需要同步官方歌词', 'NOT_NETEASE_TRACK', 400);
    return target;
  }

  function saveTrackLearning(id, learning) {
    getTrackSyncTarget(id);
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM lyrics WHERE track_id = ?').run(id);
      db.prepare('DELETE FROM knowledge_items WHERE track_id = ?').run(id);
      const result = insertLearningContent(id, learning);
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function addQuestions(itemId, item) {
    const term = item.term;
    const alternatives = item.type === 'word'
      ? ['匆忙地', '安静的', '安排', '逐渐地']
      : ['推迟决定', '匆忙出发', '坚持到底', '偶然发现'];
    const questionSet = [
      {
        type: 'meaning',
        prompt: `“${term}” 在这句歌词中最接近什么意思？`,
        options: [item.definition, ...alternatives.slice(0, 3)],
        correct: 0,
        explanation: item.usage || item.definition,
      },
      {
        type: 'context',
        prompt: `选出最自然的一句：`,
        options: [item.example, `I ${term} the blue yesterday.`, `She is ${term} very table.`, `We did ${term} at quickly.`],
        correct: 0,
        explanation: `结合完整语境记忆：${item.example}`,
      },
      {
        type: 'fill',
        prompt: `哪一个选项能准确补全并复现当前歌词知识点？`,
        options: [term, 'by the way', 'at once', 'in public'],
        correct: 0,
        explanation: `原词块是 “${term}”。`,
      },
      {
        type: 'collocation',
        prompt: `哪一个是 “${term}” 的常见搭配或用法？`,
        options: [item.collocations?.[0] || item.usage || term, 'make a weather', 'do an idea', 'take a blue'],
        correct: 0,
        explanation: item.collocations?.length ? `常见搭配：${item.collocations.join('；')}` : item.usage,
      },
      {
        type: 'transfer',
        prompt: `在工作沟通里，哪句话能正确迁移这个知识点？`,
        options: [item.workExample || item.example, `Please ${term} a coffee yesterday tomorrow.`, `The report ${term} very kind.`, `I am ${term} the meeting blue.`],
        correct: 0,
        explanation: `完成 5/5 后即通过；答错内容会单独进入“我的 → 错题”。`,
      },
    ];
    const stmt = db.prepare(`
      INSERT INTO exercise_questions (item_id, position, question_type, prompt, options_json, correct_index, explanation)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    questionSet.forEach((q, index) => stmt.run(itemId, index + 1, q.type, q.prompt, JSON.stringify(q.options), q.correct, q.explanation));
  }

  function seedDemo() {
    const existing = db.prepare(`SELECT id FROM playlists WHERE user_id = ? AND source = 'demo' AND source_playlist_id = 'safe-demo-v2'`).get(USER_ID);
    if (existing) return db.prepare('SELECT * FROM playlists WHERE id = ?').get(existing.id);

    const systemCategory = getSystemCategoryId();
    db.exec('BEGIN');
    try {
      const playlistId = Number(db.prepare(`
        INSERT INTO playlists (user_id, category_id, source, source_playlist_id, name, track_count, import_status)
        VALUES (?, ?, 'demo', 'safe-demo-v2', '功能演示 · 非网易云歌单', 1, 'demo')
      `).run(USER_ID, systemCategory).lastInsertRowid);
      const trackId = Number(db.prepare(`
        INSERT INTO tracks (playlist_id, source_track_id, title, artist, duration_ms, language, sort_order)
        VALUES (?, 'demo-office-lights', 'Office Lights', '原创功能演示', 176000, 'en', 0)
      `).run(playlistId).lastInsertRowid);

      const lyricLines = [
        ['The office lights are fading one by one.', '办公室的灯一盏接一盏地暗下去。'],
        ['I have been running all day, but I am still on my way.', '我奔波了一整天，但仍在前进。'],
        ['There is no rush; I can take it one step at a time.', '不用着急，我可以一步一步来。'],
        ['I will make up my mind before the morning comes.', '天亮之前，我会作出决定。'],
      ];
      const lyricStmt = db.prepare('INSERT INTO lyrics (track_id, line_index, start_ms, end_ms, text, translation) VALUES (?, ?, ?, ?, ?, ?)');
      lyricLines.forEach((line, index) => lyricStmt.run(trackId, index, index * 11000, (index + 1) * 11000, line[0], line[1]));

      const items = [
        {
          type: 'word', partOfSpeech: 'verb', term: 'fading', phonetic: '/ˈfeɪdɪŋ/', definition: '逐渐变暗；逐渐消失',
          usage: 'fade 是逐渐变弱、褪色或消失；这里描述灯光慢慢暗下去。', collocations: ['fade away', 'fading light'],
          example: 'The office lights are fading one by one.', workExample: 'The initial excitement is fading, so let’s reset the goal.', line: 0,
        },
        {
          type: 'phrase', partOfSpeech: 'phrase', term: 'on my way', phonetic: '', definition: '在路上；正在前往',
          usage: '既可表示正在去某处，也可表示事情正在推进。', collocations: ['be on my way', 'on the way to work'],
          example: 'I am still on my way.', workExample: 'I’m on my way to the client meeting.', line: 1,
        },
        {
          type: 'phrase', partOfSpeech: 'phrase', term: 'no rush', phonetic: '', definition: '不用急；慢慢来',
          usage: '口语中用来告诉对方时间不紧，语气友好。', collocations: ['There is no rush.', 'No rush at all.'],
          example: 'There is no rush; take your time.', workExample: 'No rush—send me the draft tomorrow morning.', line: 2,
        },
        {
          type: 'phrase', partOfSpeech: 'phrase', term: 'make up my mind', phonetic: '', definition: '下定决心；作出决定',
          usage: 'make up one’s mind 后可接 to do something。', collocations: ['make up your mind', 'make up my mind to do'],
          example: 'I will make up my mind before morning.', workExample: 'I made up my mind to accept the offer.', line: 3,
        },
      ];
      const itemStmt = db.prepare(`
        INSERT INTO knowledge_items
          (track_id, type, term, phonetic, definition, usage, collocations_json, example, source_line_index, part_of_speech, definition_source)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'curated')
      `);
      items.forEach((item) => {
        const itemId = Number(itemStmt.run(trackId, item.type, item.term, item.phonetic, item.definition, item.usage, JSON.stringify(item.collocations), item.example, item.line, item.partOfSpeech).lastInsertRowid);
        addQuestions(itemId, item);
      });
      db.exec('COMMIT');
      return db.prepare('SELECT * FROM playlists WHERE id = ?').get(playlistId);
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function getPlaylist(id) {
    const playlist = db.prepare('SELECT * FROM playlists WHERE id = ? AND user_id = ?').get(id, USER_ID);
    if (!playlist) throw Object.assign(new Error('歌单不存在'), { status: 404, code: 'NOT_FOUND' });
    const tracks = db.prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM lyrics l WHERE l.track_id = t.id) AS lyric_count,
        (SELECT COUNT(*) FROM knowledge_items k WHERE k.track_id = t.id) AS knowledge_count
      FROM tracks t WHERE t.playlist_id = ? ORDER BY t.sort_order, t.id
    `).all(id);
    return { ...playlist, tracks };
  }

  function getTrack(id) {
    const track = db.prepare(`
      SELECT t.*, p.name AS playlist_name, p.source AS playlist_source
      FROM tracks t JOIN playlists p ON p.id = t.playlist_id
      WHERE t.id = ? AND p.user_id = ?
    `).get(id, USER_ID);
    if (!track) throw Object.assign(new Error('歌曲不存在'), { status: 404, code: 'NOT_FOUND' });
    const lyrics = db.prepare('SELECT * FROM lyrics WHERE track_id = ? ORDER BY line_index').all(id);
    const items = db.prepare(`
      SELECT k.*, CASE WHEN f.id IS NULL THEN 0 ELSE 1 END AS is_favorite,
        CASE WHEN ci.id IS NULL THEN 0 ELSE 1 END AS checked_in_today,
        (SELECT COUNT(*) FROM learning_checkins lc WHERE lc.user_id = ? AND lc.item_id = k.id) AS checkin_count,
        COALESCE(ip.answered_count, 0) AS answered_count,
        COALESCE(ip.correct_count, 0) AS correct_count,
        COALESCE(ip.passed, 0) AS passed
      FROM knowledge_items k
      LEFT JOIN favorites f ON f.item_id = k.id AND f.user_id = ?
      LEFT JOIN learning_checkins ci ON ci.item_id = k.id AND ci.user_id = ? AND ci.checkin_date = ?
      LEFT JOIN item_progress ip ON ip.item_id = k.id AND ip.user_id = ?
      WHERE k.track_id = ? ORDER BY k.source_line_index, k.id
    `).all(USER_ID, USER_ID, USER_ID, dateKey(), USER_ID, id).map((item) => ({ ...item, collocations: json(item.collocations_json) }));
    return { ...track, lyrics, knowledgeItems: items };
  }

  function getKnowledgeItem(itemId) {
    const item = db.prepare(`
      SELECT k.*, CASE WHEN f.id IS NULL THEN 0 ELSE 1 END AS is_favorite,
        CASE WHEN ci.id IS NULL THEN 0 ELSE 1 END AS checked_in_today,
        (SELECT COUNT(*) FROM learning_checkins lc WHERE lc.user_id = ? AND lc.item_id = k.id) AS checkin_count,
        COALESCE(ip.answered_count, 0) AS answered_count,
        COALESCE(ip.correct_count, 0) AS correct_count,
        COALESCE(ip.passed, 0) AS passed
      FROM knowledge_items k
      JOIN tracks t ON t.id = k.track_id JOIN playlists p ON p.id = t.playlist_id
      LEFT JOIN favorites f ON f.item_id = k.id AND f.user_id = ?
      LEFT JOIN learning_checkins ci ON ci.item_id = k.id AND ci.user_id = ? AND ci.checkin_date = ?
      LEFT JOIN item_progress ip ON ip.item_id = k.id AND ip.user_id = ?
      WHERE k.id = ? AND p.user_id = ?
    `).get(USER_ID, USER_ID, USER_ID, dateKey(), USER_ID, itemId, USER_ID);
    if (!item) throw appError('知识点不存在', 'NOT_FOUND', 404);
    return { ...item, collocations: json(item.collocations_json) };
  }

  function createKnowledgeItem(trackId, item, requestedLineIndex) {
    const track = db.prepare(`
      SELECT t.id FROM tracks t JOIN playlists p ON p.id = t.playlist_id WHERE t.id = ? AND p.user_id = ?
    `).get(trackId, USER_ID);
    if (!track) throw appError('歌曲不存在', 'NOT_FOUND', 404);
    const lineIndex = Number(requestedLineIndex ?? item.sourceLineIndex ?? 0);
    const line = db.prepare('SELECT * FROM lyrics WHERE track_id = ? AND line_index = ?').get(trackId, lineIndex);
    if (!line) throw appError('歌词行不存在', 'LYRIC_LINE_NOT_FOUND', 404);
    const sentence = item.partOfSpeech === 'sentence';
    const term = (sentence ? line.text : String(item.term || '').trim()).slice(0, 240);
    if (!term) throw appError('学习内容不能为空', 'INVALID_TERM');
    if (!sentence && !line.text.toLowerCase().replace(/[’‘]/g, "'").includes(term.toLowerCase().replace(/[’‘]/g, "'"))) {
      throw appError('该单词或短语不在当前歌词中', 'TERM_NOT_IN_LYRIC');
    }
    const existing = db.prepare(`
      SELECT id FROM knowledge_items
      WHERE track_id = ? AND source_line_index = ? AND lower(term) = lower(?) AND type = ?
      LIMIT 1
    `).get(trackId, lineIndex, term, item.type === 'phrase' ? 'phrase' : 'word');
    if (existing) return getKnowledgeItem(existing.id);
    const result = db.prepare(`
      INSERT INTO knowledge_items
        (track_id, type, term, phonetic, definition, usage, collocations_json, example, source_line_index, part_of_speech, definition_source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      trackId,
      item.type === 'phrase' ? 'phrase' : 'word',
      term,
      String(item.phonetic || ''),
      String(item.definition || ''),
      String(item.usage || ''),
      JSON.stringify(item.collocations || []),
      String(item.example || line.text),
      lineIndex,
      String(item.partOfSpeech || (item.type === 'phrase' ? 'phrase' : 'other')),
      String(item.source || 'lyric-context'),
    );
    const itemId = Number(result.lastInsertRowid);
    addQuestions(itemId, { ...item, term, example: item.example || line.text });
    return getKnowledgeItem(itemId);
  }

  function updateTrackOriginalId(id, originalId) {
    const target = getTrackSyncTarget(id);
    const value = String(originalId || '').trim();
    if (!/^\d{5,}$/.test(value)) throw appError('没有找到可播放的网易云歌曲 ID', 'PLAYBACK_ID_UNAVAILABLE', 422);
    db.prepare('UPDATE tracks SET source_original_id = ? WHERE id = ?').run(value, target.id);
    return { ...target, source_original_id: value };
  }

  function toggleFavorite(itemId, enabled) {
    const item = db.prepare(`
      SELECT k.id FROM knowledge_items k JOIN tracks t ON t.id = k.track_id
      JOIN playlists p ON p.id = t.playlist_id WHERE k.id = ? AND p.user_id = ?
    `).get(itemId, USER_ID);
    if (!item) throw Object.assign(new Error('知识点不存在'), { status: 404, code: 'NOT_FOUND' });
    if (enabled) db.prepare('INSERT OR IGNORE INTO favorites (user_id, item_id) VALUES (?, ?)').run(USER_ID, itemId);
    else db.prepare('DELETE FROM favorites WHERE user_id = ? AND item_id = ?').run(USER_ID, itemId);
    return { itemId, favorite: Boolean(enabled) };
  }

  function toggleCheckin(itemId, enabled) {
    getKnowledgeItem(itemId);
    const today = dateKey();
    if (enabled) db.prepare('INSERT OR IGNORE INTO learning_checkins (user_id, item_id, checkin_date) VALUES (?, ?, ?)').run(USER_ID, itemId, today);
    else db.prepare('DELETE FROM learning_checkins WHERE user_id = ? AND item_id = ? AND checkin_date = ?').run(USER_ID, itemId, today);
    const dates = db.prepare('SELECT DISTINCT checkin_date FROM learning_checkins WHERE user_id = ? ORDER BY checkin_date DESC').all(USER_ID).map((row) => row.checkin_date);
    let streak = 0;
    for (let offset = 0; offset < dates.length + 1; offset += 1) {
      const expected = dateKey(new Date(Date.now() - offset * 86400000));
      if (dates.includes(expected)) streak += 1;
      else break;
    }
    db.prepare('UPDATE users SET streak_days = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(streak, USER_ID);
    return { itemId, checkedIn: Boolean(enabled), checkinDate: today, streakDays: streak };
  }

  function getExerciseQueue() {
    return db.prepare(`
      SELECT k.id, k.term, k.type, k.part_of_speech, k.definition, t.title AS track_title, p.name AS playlist_name,
        COALESCE(ip.answered_count, 0) AS answered_count,
        COALESCE(ip.correct_count, 0) AS correct_count,
        COALESCE(ip.passed, 0) AS passed,
        5 AS total_questions
      FROM knowledge_items k
      JOIN tracks t ON t.id = k.track_id
      JOIN playlists p ON p.id = t.playlist_id
      LEFT JOIN item_progress ip ON ip.item_id = k.id AND ip.user_id = ?
      WHERE p.user_id = ?
      ORDER BY passed, p.updated_at DESC, k.id
    `).all(USER_ID, USER_ID);
  }

  function getExercise(itemId) {
    const item = db.prepare(`
      SELECT k.*, t.title AS track_title, p.name AS playlist_name
      FROM knowledge_items k JOIN tracks t ON t.id = k.track_id JOIN playlists p ON p.id = t.playlist_id
      WHERE k.id = ? AND p.user_id = ?
    `).get(itemId, USER_ID);
    if (!item) throw Object.assign(new Error('练习知识点不存在'), { status: 404, code: 'NOT_FOUND' });
    const questions = db.prepare(`
      SELECT q.id, q.position, q.question_type, q.prompt, q.options_json,
        a.selected_index, a.is_correct
      FROM exercise_questions q
      LEFT JOIN exercise_attempts a ON a.question_id = q.id AND a.user_id = ?
      WHERE q.item_id = ? ORDER BY q.position
    `).all(USER_ID, itemId).map((q) => ({ ...q, options: json(q.options_json) }));
    const progress = db.prepare('SELECT * FROM item_progress WHERE user_id = ? AND item_id = ?').get(USER_ID, itemId)
      || { user_id: USER_ID, item_id: itemId, answered_count: 0, correct_count: 0, passed: 0 };
    return { item: { ...item, collocations: json(item.collocations_json) }, questions, progress };
  }

  function answerQuestion(questionId, selectedIndex) {
    const question = db.prepare(`
      SELECT q.*, k.id AS item_id FROM exercise_questions q
      JOIN knowledge_items k ON k.id = q.item_id JOIN tracks t ON t.id = k.track_id
      JOIN playlists p ON p.id = t.playlist_id WHERE q.id = ? AND p.user_id = ?
    `).get(questionId, USER_ID);
    if (!question) throw Object.assign(new Error('题目不存在'), { status: 404, code: 'NOT_FOUND' });
    const existing = db.prepare('SELECT id FROM exercise_attempts WHERE user_id = ? AND question_id = ?').get(USER_ID, questionId);
    if (existing) throw Object.assign(new Error('这道题已经作答，不会重复计入进度'), { status: 409, code: 'QUESTION_ALREADY_ANSWERED' });
    const options = json(question.options_json);
    if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= options.length) {
      throw Object.assign(new Error('答案选项无效'), { status: 400, code: 'INVALID_ANSWER' });
    }
    const correct = selectedIndex === question.correct_index;
    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO exercise_attempts (user_id, question_id, selected_index, is_correct) VALUES (?, ?, ?, ?)')
        .run(USER_ID, questionId, selectedIndex, correct ? 1 : 0);
      if (!correct) {
        db.prepare(`
          INSERT INTO wrong_questions (user_id, question_id, wrong_count, resolved, last_answer_index)
          VALUES (?, ?, 1, 0, ?)
          ON CONFLICT(user_id, question_id) DO UPDATE SET
            wrong_count = wrong_count + 1, resolved = 0, last_answer_index = excluded.last_answer_index, updated_at = CURRENT_TIMESTAMP
        `).run(USER_ID, questionId, selectedIndex);
      }
      const counts = db.prepare(`
        SELECT COUNT(*) AS answered_count, COALESCE(SUM(a.is_correct), 0) AS correct_count
        FROM exercise_attempts a JOIN exercise_questions q ON q.id = a.question_id
        WHERE a.user_id = ? AND q.item_id = ?
      `).get(USER_ID, question.item_id);
      const total = db.prepare('SELECT COUNT(*) AS count FROM exercise_questions WHERE item_id = ?').get(question.item_id).count;
      const passed = counts.answered_count >= total ? 1 : 0;
      db.prepare(`
        INSERT INTO item_progress (user_id, item_id, answered_count, correct_count, passed)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(user_id, item_id) DO UPDATE SET
          answered_count = excluded.answered_count, correct_count = excluded.correct_count,
          passed = excluded.passed, updated_at = CURRENT_TIMESTAMP
      `).run(USER_ID, question.item_id, counts.answered_count, counts.correct_count, passed);
      db.exec('COMMIT');
      return {
        correct,
        correctIndex: question.correct_index,
        explanation: question.explanation,
        progress: { answeredCount: counts.answered_count, correctCount: counts.correct_count, total, passed: Boolean(passed) },
      };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function resetExercise(itemId) {
    const item = db.prepare(`
      SELECT k.id FROM knowledge_items k JOIN tracks t ON t.id = k.track_id
      JOIN playlists p ON p.id = t.playlist_id WHERE k.id = ? AND p.user_id = ?
    `).get(itemId, USER_ID);
    if (!item) throw Object.assign(new Error('练习知识点不存在'), { status: 404, code: 'NOT_FOUND' });
    db.exec('BEGIN');
    try {
      db.prepare(`DELETE FROM exercise_attempts WHERE user_id = ? AND question_id IN (SELECT id FROM exercise_questions WHERE item_id = ?)`)
        .run(USER_ID, itemId);
      db.prepare('DELETE FROM item_progress WHERE user_id = ? AND item_id = ?').run(USER_ID, itemId);
      db.exec('COMMIT');
      return { reset: true };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function resolveWrong(questionId) {
    const result = db.prepare('UPDATE wrong_questions SET resolved = 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND question_id = ?')
      .run(USER_ID, questionId);
    if (!result.changes) throw Object.assign(new Error('错题不存在'), { status: 404, code: 'NOT_FOUND' });
    return { resolved: true };
  }

  function getCollections() {
    const favorites = db.prepare(`
      SELECT k.id, k.term, k.type, k.phonetic, k.part_of_speech, k.definition, k.usage, k.example,
        t.title AS track_title, p.name AS playlist_name, f.created_at,
        CASE WHEN ci.id IS NULL THEN 0 ELSE 1 END AS checked_in_today,
        (SELECT COUNT(*) FROM learning_checkins lc WHERE lc.user_id = ? AND lc.item_id = k.id) AS checkin_count
      FROM favorites f JOIN knowledge_items k ON k.id = f.item_id JOIN tracks t ON t.id = k.track_id
      JOIN playlists p ON p.id = t.playlist_id
      LEFT JOIN learning_checkins ci ON ci.item_id = k.id AND ci.user_id = ? AND ci.checkin_date = ?
      WHERE f.user_id = ? ORDER BY f.created_at DESC
    `).all(USER_ID, USER_ID, dateKey(), USER_ID);
    const wrong = db.prepare(`
      SELECT w.question_id, w.wrong_count, w.last_answer_index, w.updated_at,
        q.prompt, q.options_json, q.correct_index, q.explanation, k.id AS item_id, k.term, k.type
      FROM wrong_questions w JOIN exercise_questions q ON q.id = w.question_id
      JOIN knowledge_items k ON k.id = q.item_id
      WHERE w.user_id = ? AND w.resolved = 0 ORDER BY w.updated_at DESC
    `).all(USER_ID).map((row) => ({ ...row, options: json(row.options_json) }));
    return {
      user: safeUser(USER_ID),
      favorites,
      words: favorites.filter((item) => item.type === 'word'),
      phrases: favorites.filter((item) => item.part_of_speech === 'phrase'),
      sentences: favorites.filter((item) => item.part_of_speech === 'sentence'),
      wrong,
      stats: getStats(),
    };
  }

  return {
    close: () => db.close(),
    register,
    authenticate,
    createSession,
    getUserBySession,
    deleteSession,
    bootstrap: (userId) => asUser(userId, bootstrap),
    updateProfile: (userId, input) => asUser(userId, updateProfile, input),
    getCategories: (userId) => asUser(userId, getCategories),
    createCategory: (userId, input) => asUser(userId, createCategory, input),
    updateCategory: (userId, id, input) => asUser(userId, updateCategory, id, input),
    deleteCategory: (userId, id) => asUser(userId, deleteCategory, id),
    updatePlaylist: (userId, id, input) => asUser(userId, updatePlaylist, id, input),
    deletePlaylist: (userId, id) => asUser(userId, deletePlaylist, id),
    saveImportedPlaylist: (userId, payload, categoryId, sourceUrl) => asUser(userId, saveImportedPlaylist, payload, categoryId, sourceUrl),
    seedDemo: (userId) => asUser(userId, seedDemo),
    getPlaylist: (userId, id) => asUser(userId, getPlaylist, id),
    getTrack: (userId, id) => asUser(userId, getTrack, id),
    getKnowledgeItem: (userId, itemId) => asUser(userId, getKnowledgeItem, itemId),
    createKnowledgeItem: (userId, trackId, item, lineIndex) => asUser(userId, createKnowledgeItem, trackId, item, lineIndex),
    getTrackSyncTarget: (userId, id) => asUser(userId, getTrackSyncTarget, id),
    updateTrackOriginalId: (userId, id, originalId) => asUser(userId, updateTrackOriginalId, id, originalId),
    saveTrackLearning: (userId, id, learning) => asUser(userId, saveTrackLearning, id, learning),
    toggleFavorite: (userId, itemId, enabled) => asUser(userId, toggleFavorite, itemId, enabled),
    toggleCheckin: (userId, itemId, enabled) => asUser(userId, toggleCheckin, itemId, enabled),
    getExerciseQueue: (userId) => asUser(userId, getExerciseQueue),
    getExercise: (userId, itemId) => asUser(userId, getExercise, itemId),
    answerQuestion: (userId, questionId, selectedIndex) => asUser(userId, answerQuestion, questionId, selectedIndex),
    resetExercise: (userId, itemId) => asUser(userId, resetExercise, itemId),
    resolveWrong: (userId, questionId) => asUser(userId, resolveWrong, questionId),
    getCollections: (userId) => asUser(userId, getCollections),
  };
}

module.exports = { createDatabase };

