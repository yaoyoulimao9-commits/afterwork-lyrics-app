const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createNeteaseConnector } = require('../src/netease-connector');

process.env.NCM_ENABLED = process.env.NCM_ENABLED || 'true';

const projectDir = path.resolve(__dirname, '..');
const databasePath = process.env.APP_DATA_PATH || path.join(projectDir, 'data', 'afterwork-lyrics.sqlite');

async function main() {
  const db = new DatabaseSync(databasePath);
  const connector = createNeteaseConnector();
  const tracks = db.prepare(`
    SELECT t.id, t.title, t.source_track_id, t.source_original_id
    FROM tracks t JOIN playlists p ON p.id = t.playlist_id
    WHERE p.source LIKE 'netease%'
  `).all();
  const update = db.prepare('UPDATE tracks SET source_original_id = ? WHERE id = ?');
  const migrated = [];
  try {
    for (const track of tracks) {
      const ids = await connector.resolvePlayback(track.source_track_id, track.source_original_id);
      update.run(ids.originalId, track.id);
      migrated.push({ title: track.title, originalId: ids.originalId });
    }
  } finally {
    db.close();
  }
  console.log(`已补齐 ${migrated.length} 首歌的网易云播放标识。`);
  migrated.forEach((track) => console.log(`- ${track.title}: ${track.originalId}`));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

