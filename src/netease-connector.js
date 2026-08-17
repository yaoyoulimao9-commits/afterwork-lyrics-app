const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const CLI_ENTRY = path.join(__dirname, '..', 'node_modules', '@music163', 'ncm-cli', 'dist', 'index.js');

function connectorError(message, code, status = 503, detail = '') {
  return Object.assign(new Error(message), { code, status, detail });
}

function extractPlaylistId(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  if (/^[0-9a-f]{32}$/i.test(raw)) return raw.toUpperCase();
  if (/^\d{5,}$/.test(raw)) return raw;
  const decoded = decodeURIComponent(raw);
  if (/(?:\/|#\/)song(?:\?|\/)/i.test(decoded)) return null;
  const patterns = [
    /(?:playlist\?id=|playlist\/)(\d{5,})/i,
    /[?&#]id=(\d{5,})/i,
    /\b(\d{8,})\b/,
  ];
  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function extractSongId(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  if (/^[0-9a-f]{32}$/i.test(raw)) return raw.toUpperCase();
  if (/^\d{5,}$/.test(raw)) return raw;
  const decoded = decodeURIComponent(raw);
  const patterns = [
    /(?:song\?id=|song\/)(\d{5,})/i,
    /[?&#]id=(\d{5,})/i,
    /\b(\d{8,})\b/,
  ];
  for (const pattern of patterns) {
    const match = decoded.match(pattern);
    if (match) return match[1];
  }
  return null;
}

function stripAnsi(value) {
  return String(value || '').replace(/\u001b\[[0-?]*[ -\/]*[@-~]/g, '').trim();
}

function findJsonCandidates(output) {
  const clean = stripAnsi(output);
  const candidates = [clean];
  const lines = clean.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) candidates.push(lines[index]);
  const starts = ['{', '['];
  starts.forEach((token) => {
    const start = clean.indexOf(token);
    if (start >= 0) candidates.push(clean.slice(start));
  });
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Official CLI output may include status text around its JSON payload.
    }
  }
  return null;
}

function execCli(args, timeout = 45000) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [CLI_ENTRY, ...args], {
      cwd: path.join(__dirname, '..'),
      windowsHide: true,
      timeout,
      maxBuffer: 12 * 1024 * 1024,
      env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
    }, (error, stdout, stderr) => {
      if (error) {
        const detail = stripAnsi(stderr || stdout || error.message);
        const looksLikeLogin = /登录|login|cookie|二维码|QR/i.test(detail);
        const looksLikeKey = /API key|app.?id|private.?key|configure|配置/i.test(detail);
        const code = looksLikeLogin ? 'NCM_LOGIN_REQUIRED' : looksLikeKey ? 'NCM_NOT_CONFIGURED' : 'NCM_COMMAND_FAILED';
        reject(connectorError(
          looksLikeLogin ? '网易云账号尚未登录，请先扫码登录' : looksLikeKey ? '网易云开发者凭证尚未配置' : '网易云导入命令执行失败',
          code,
          503,
          detail.slice(0, 800),
        ));
        return;
      }
      resolve({ stdout: stripAnsi(stdout), stderr: stripAnsi(stderr) });
    });
  });
}

function deepValues(value, keys) {
  if (!value || typeof value !== 'object') return [];
  const output = [];
  for (const [key, child] of Object.entries(value)) {
    if (keys.includes(key.toLowerCase())) output.push(child);
    if (child && typeof child === 'object') output.push(...deepValues(child, keys));
  }
  return output;
}

function firstString(value, keys) {
  const found = deepValues(value, keys).find((item) => typeof item === 'string' && item.trim());
  return found ? found.trim() : '';
}

function firstNumber(value, keys) {
  const found = deepValues(value, keys).find((item) => Number.isFinite(Number(item)));
  return found === undefined ? 0 : Number(found);
}

function pickTrackArray(payload) {
  if (Array.isArray(payload)) return payload;
  const candidates = deepValues(payload, ['tracks', 'songs', 'items', 'data']);
  return candidates.find((item) => Array.isArray(item) && item.length && typeof item[0] === 'object') || [];
}

function normalizeArtist(track) {
  const list = track.artists || track.ar || track.artist || track.author;
  if (Array.isArray(list)) return list.map((item) => typeof item === 'string' ? item : item.name).filter(Boolean).join(' / ');
  if (typeof list === 'object' && list) return list.name || '';
  return typeof list === 'string' ? list : '';
}

function normalizeTrack(track, index) {
  const album = track.album || track.al || {};
  return {
    id: String(track.id || track.songId || track.song_id || `unknown-${index}`),
    originalId: String(track.originalId || track.original_id || ''),
    title: track.name || track.title || `歌曲 ${index + 1}`,
    artist: normalizeArtist(track) || '未知歌手',
    durationMs: Number(track.duration || track.durationMs || track.dt || 0),
    coverUrl: track.coverImgUrl || track.coverUrl || track.picUrl || album.picUrl || album.coverUrl || '',
    language: 'unknown',
  };
}

async function runJson(args) {
  const result = await execCli(args);
  const payload = findJsonCandidates(result.stdout);
  if (!payload) {
    throw connectorError(
      '网易云命令已返回，但当前版本的输出无法安全解析；没有写入歌单',
      'NCM_OUTPUT_UNSUPPORTED',
      502,
      result.stdout.slice(0, 800),
    );
  }
  if (payload && payload.code !== undefined && Number(payload.code) !== 200) {
    throw connectorError(
      payload.message || '网易云接口返回失败',
      'NCM_API_ERROR',
      502,
      JSON.stringify({ code: payload.code, subCode: payload.subCode || null }).slice(0, 800),
    );
  }
  return payload;
}

function createNeteaseConnector() {
  const installed = fs.existsSync(CLI_ENTRY);

  async function status() {
    if (!installed) return { installed: false, enabled: false, version: null, message: '官方 ncm-cli 未安装' };
    let version = 'unknown';
    try {
      const result = await execCli(['-V'], 8000);
      version = result.stdout || 'unknown';
    } catch {
      // A version failure is informative but should not stop the app itself.
    }
    const enabled = String(process.env.NCM_ENABLED || '').toLowerCase() === 'true';
    return {
      installed,
      enabled,
      version,
      message: enabled ? '连接器已启用；导入时会检查开发者配置与登录状态' : '连接器未启用，导入不会使用演示数据兜底',
    };
  }

  function assertReady() {
    if (!installed) throw connectorError('官方网易云连接器尚未安装', 'NCM_CLI_MISSING');
    if (String(process.env.NCM_ENABLED || '').toLowerCase() !== 'true') {
      throw connectorError(
        '网易云真实导入尚未启用。请按 README 配置开发者 App ID、私钥并扫码登录后，将 NCM_ENABLED 设为 true。',
        'NCM_NOT_CONFIGURED',
      );
    }
  }

  async function getLibraryPlaylists() {
    const commands = [
      ['playlist', 'created', '--limit', '500', '--offset', '0', '--output', 'json'],
      ['playlist', 'collected', '--limit', '500', '--offset', '0', '--output', 'json'],
    ];
    const records = [];
    for (const args of commands) {
      try {
        const payload = await runJson(args);
        if (Array.isArray(payload?.data?.records)) records.push(...payload.data.records);
        else if (Array.isArray(payload?.data)) records.push(...payload.data);
      } catch (error) {
        if (args[1] === 'created') throw error;
      }
    }
    return records;
  }

  async function resolveEncryptedPlaylistId(playlistId) {
    if (/^[0-9a-f]{32}$/i.test(playlistId)) return playlistId.toUpperCase();
    const records = await getLibraryPlaylists();
    const match = records.find((record) => String(record.originalId) === String(playlistId));
    if (!match?.id) {
      throw connectorError(
        '这个歌单还不在当前网易云账号的“创建/收藏”列表中。请先在网易云收藏该歌单，再重新导入。',
        'NCM_PLAYLIST_NOT_IN_LIBRARY',
        404,
      );
    }
    return String(match.id);
  }

  async function getLyric(songId) {
    assertReady();
    const payload = await runJson(['song', 'lyric', '--songId', String(songId), '--output', 'json']);
    const data = payload?.data || {};
    return {
      lyric: typeof data.lyric === 'string' ? data.lyric : '',
      transLyric: typeof data.transLyric === 'string' ? data.transLyric : '',
      noLyric: Boolean(data.noLyric),
    };
  }

  async function findSongInLibrary(songId) {
    if (/^[0-9a-f]{32}$/i.test(songId)) {
      return { id: songId.toUpperCase(), originalId: '', title: '网易云单曲', artist: '未知歌手', durationMs: 0, coverUrl: '', language: 'unknown' };
    }
    const playlists = await getLibraryPlaylists();
    for (const playlist of playlists) {
      if (!playlist?.id) continue;
      try {
        const payload = await runJson(['playlist', 'tracks', '--playlistId', String(playlist.id), '--limit', '500', '--offset', '0', '--output', 'json']);
        const tracks = pickTrackArray(payload);
        const index = tracks.findIndex((track) => String(track.originalId || track.original_id) === String(songId));
        if (index >= 0) return normalizeTrack(tracks[index], index);
      } catch (error) {
        if (error.code === 'NCM_LOGIN_REQUIRED' || error.code === 'NCM_NOT_CONFIGURED') throw error;
      }
    }
    throw connectorError(
      '这首歌还不在当前网易云账号的创建/收藏歌单中。请先把歌曲加入任一歌单，再重新导入单曲链接。',
      'NCM_SONG_NOT_IN_LIBRARY',
      404,
    );
  }

  async function resolvePlayback(encryptedId, knownOriginalId = '') {
    assertReady();
    const encrypted = String(encryptedId || '').trim();
    const known = String(knownOriginalId || '').trim();
    if (/^\d{5,}$/.test(known)) return { encryptedId: encrypted, originalId: known };
    if (/^\d{5,}$/.test(encrypted)) return { encryptedId: encrypted, originalId: encrypted };
    const playlists = await getLibraryPlaylists();
    for (const playlist of playlists) {
      if (!playlist?.id) continue;
      try {
        const payload = await runJson(['playlist', 'tracks', '--playlistId', String(playlist.id), '--limit', '500', '--offset', '0', '--output', 'json']);
        const tracks = pickTrackArray(payload);
        const index = tracks.findIndex((track) => String(track.id || track.songId || track.song_id) === encrypted);
        if (index < 0) continue;
        const track = normalizeTrack(tracks[index], index);
        if (/^\d{5,}$/.test(track.originalId)) return { encryptedId: track.id, originalId: track.originalId };
      } catch (error) {
        if (error.code === 'NCM_LOGIN_REQUIRED' || error.code === 'NCM_NOT_CONFIGURED') throw error;
      }
    }
    throw connectorError('没有找到这首歌的网页播放标识，请重新导入歌单后再试', 'NCM_PLAYBACK_ID_UNAVAILABLE', 422);
  }

  async function attachLyrics(tracks) {
    const limit = Math.max(0, Math.min(Number(process.env.NCM_AUTO_LYRIC_LIMIT || 20), tracks.length));
    const selected = tracks.slice(0, limit);
    const workers = Array.from({ length: Math.min(3, selected.length) }, async (_, workerIndex) => {
      for (let index = workerIndex; index < selected.length; index += 3) {
        try {
          selected[index].lyricPayload = await getLyric(selected[index].id);
        } catch (error) {
          selected[index].lyricError = error.code || 'NCM_LYRIC_FAILED';
        }
      }
    });
    await Promise.all(workers);
    return { tracks, attempted: limit, synced: selected.filter((track) => track.lyricPayload?.lyric).length };
  }

  async function importPlaylist(input) {
    const rawInput = String(input.url || input.playlistId || '').trim();
    if (/(?:\/|#\/)song(?:\?|\/)/i.test(decodeURIComponent(rawInput))) {
      throw connectorError(
        '你粘贴的是单曲链接，不是歌单链接。请进入网易云歌单详情页，选择“分享 → 复制链接”，链接应包含 playlist?id=。',
        'SONG_LINK_NOT_PLAYLIST',
        400,
      );
    }
    const playlistId = extractPlaylistId(rawInput);
    if (!playlistId) throw connectorError('没有识别出有效的网易云歌单 ID', 'INVALID_NETEASE_URL', 400);
    assertReady();

    const encryptedPlaylistId = await resolveEncryptedPlaylistId(playlistId);
    const detail = await runJson(['playlist', 'get', '--playlistId', encryptedPlaylistId, '--output', 'json']);
    const tracksPayload = await runJson(['playlist', 'tracks', '--playlistId', encryptedPlaylistId, '--limit', '500', '--offset', '0', '--output', 'json']);
    const tracks = pickTrackArray(tracksPayload);
    if (!tracks.length) {
      throw connectorError('歌单存在，但没有读到可导入的歌曲；没有写入数据库', 'NCM_EMPTY_PLAYLIST', 422);
    }

    const normalizedTracks = tracks.map(normalizeTrack).filter((track) => !track.id.startsWith('unknown-'));
    if (!normalizedTracks.length) {
      throw connectorError('歌单歌曲缺少可识别 ID；没有写入数据库', 'NCM_OUTPUT_UNSUPPORTED', 502);
    }

    const lyricSync = await attachLyrics(normalizedTracks);
    return {
      id: String(detail?.data?.originalId || playlistId),
      name: detail?.data?.name || firstString(detail, ['name', 'title', 'playlistname']) || `网易云歌单 ${playlistId}`,
      coverUrl: detail?.data?.coverImgUrl || firstString(detail, ['coverimgurl', 'coverurl', 'picurl']),
      tracks: normalizedTracks,
      rawTrackCount: normalizedTracks.length,
      lyricSync: { attempted: lyricSync.attempted, synced: lyricSync.synced },
    };
  }

  async function importSong(input) {
    assertReady();
    const rawInput = String(input.url || input.songId || '').trim();
    const songId = extractSongId(rawInput);
    if (!songId) throw connectorError('没有识别出有效的网易云单曲 ID', 'INVALID_NETEASE_SONG_URL', 400);
    const track = await findSongInLibrary(songId);
    track.lyricPayload = await getLyric(track.id);
    return {
      id: String(track.originalId || songId),
      name: `单曲 · ${track.title}`,
      coverUrl: track.coverUrl,
      tracks: [track],
      rawTrackCount: 1,
      lyricSync: { attempted: 1, synced: track.lyricPayload?.lyric ? 1 : 0 },
      source: 'netease-song',
    };
  }

  return { status, importPlaylist, importSong, getLyric, resolvePlayback, extractPlaylistId, extractSongId };
}

module.exports = { createNeteaseConnector, extractPlaylistId, extractSongId };

