const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const PROJECT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(PROJECT_DIR, 'data');
const CSV_PATH = path.join(DATA_DIR, 'ecdict.csv');
const DB_PATH = path.join(DATA_DIR, 'ecdict.sqlite');
const SOURCE_URL = 'https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv';

async function download() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(CSV_PATH)) return;
  console.log('正在下载 ECDICT 英汉词典（约 66 MB）…');
  const response = await fetch(SOURCE_URL, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`词典下载失败：HTTP ${response.status}`);
  const temporary = `${CSV_PATH}.partial`;
  const bytes = Buffer.from(await response.arrayBuffer());
  console.log(`已下载 ${Math.round(bytes.length / 1024 / 1024)} MB，正在保存…`);
  fs.writeFileSync(temporary, bytes);
  fs.renameSync(temporary, CSV_PATH);
}

function importDictionary() {
  if (fs.existsSync(DB_PATH) && !process.argv.includes('--force')) {
    console.log(`词典已经准备好：${DB_PATH}`);
    return;
  }
  if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
  console.log('正在建立本地查询索引…');
  const source = fs.readFileSync(CSV_PATH, 'utf8');
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = OFF;
    PRAGMA synchronous = OFF;
    CREATE TABLE dictionary_entries (
      word TEXT PRIMARY KEY COLLATE NOCASE,
      phonetic TEXT NOT NULL DEFAULT '',
      definition TEXT NOT NULL DEFAULT '',
      translation TEXT NOT NULL DEFAULT '',
      pos TEXT NOT NULL DEFAULT '',
      collins INTEGER NOT NULL DEFAULT 0,
      oxford INTEGER NOT NULL DEFAULT 0,
      tag TEXT NOT NULL DEFAULT '',
      exchange TEXT NOT NULL DEFAULT ''
    );
  `);
  const insert = db.prepare(`
    INSERT OR REPLACE INTO dictionary_entries
      (word, phonetic, definition, translation, pos, collins, oxford, tag, exchange)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  let row = [];
  let field = '';
  let quoted = false;
  let headers = null;
  let imported = 0;
  let transactionOpen = false;

  function begin() {
    if (!transactionOpen) { db.exec('BEGIN'); transactionOpen = true; }
  }
  function commit() {
    if (transactionOpen) { db.exec('COMMIT'); transactionOpen = false; }
  }
  function consume(fields) {
    if (!headers) { headers = fields; return; }
    const record = Object.fromEntries(headers.map((name, index) => [name, fields[index] || '']));
    const word = String(record.word || '').trim();
    if (!word || word.length > 120 || (!record.translation && !record.definition)) return;
    begin();
    insert.run(
      word,
      record.phonetic || '',
      record.definition || '',
      record.translation || '',
      record.pos || '',
      Number(record.collins || 0),
      Number(record.oxford || 0),
      record.tag || '',
      record.exchange || '',
    );
    imported += 1;
    if (imported % 10000 === 0) {
      commit();
      console.log(`已索引 ${imported.toLocaleString()} 个词条…`);
    }
  }

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') { field += '"'; index += 1; }
        else quoted = false;
      } else field += char;
      continue;
    }
    if (char === '"' && field.length === 0) quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n') {
      row.push(field.replace(/\r$/, ''));
      consume(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (field || row.length) { row.push(field); consume(row); }
  commit();
  db.exec('PRAGMA optimize;');
  db.close();
  console.log(`完成：${imported.toLocaleString()} 个英汉词条。`);
}

download().then(importDictionary).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

