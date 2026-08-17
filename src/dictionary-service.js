const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const BUILTIN = new Map(Object.entries({
  "i'm": { phonetic: '/aɪm/', translation: '我是；我正在', pos: 'pron' },
  "i've": { phonetic: '/aɪv/', translation: '我已经', pos: 'pron' },
  "i'll": { phonetic: '/aɪl/', translation: '我将会', pos: 'pron' },
  "i'd": { phonetic: '/aɪd/', translation: '我会；我曾经', pos: 'pron' },
  "you're": { phonetic: '/jʊr/', translation: '你是；你正在', pos: 'pron' },
  "don't": { phonetic: '/doʊnt/', translation: '不要；不', pos: 'verb' },
  "can't": { phonetic: '/kænt/', translation: '不能；不会', pos: 'verb' },
  "won't": { phonetic: '/woʊnt/', translation: '将不会', pos: 'verb' },
  "it's": { phonetic: '/ɪts/', translation: '它是；这是', pos: 'pron' },
  "that's": { phonetic: '/ðæts/', translation: '那是；那就是', pos: 'pron' },
  "on my way": { translation: '在路上；正在前往', pos: 'phrase' },
  "right now": { translation: '现在；此刻', pos: 'phrase' },
  "wait a minute": { translation: '等一下；稍等', pos: 'phrase' },
  "think about": { translation: '考虑；想起', pos: 'phrase' },
  "make up my mind": { translation: '下定决心', pos: 'phrase' },
}));

const POS_LABELS = {
  verb: '动词',
  noun: '名词',
  adjective: '形容词',
  adverb: '副词',
  preposition: '介词',
  pronoun: '代词',
  conjunction: '连词',
  determiner: '限定词',
  numeral: '数词',
  interjection: '感叹词',
  phrase: '短语',
  sentence: '句子',
  other: '其他',
};

const POS_OVERRIDES = new Map([
  ...'am are is was were be been being have has had do does did can could shall should will would may might must'.split(' ').map((word) => [word, 'verb']),
  ...'i me we us you he him she her it they them mine yours ours theirs who whom whose'.split(' ').map((word) => [word, 'pronoun']),
  ...'the a an this that these those my your his her its our their each every some any no'.split(' ').map((word) => [word, 'determiner']),
  ...'and but or so yet nor because although though if unless while'.split(' ').map((word) => [word, 'conjunction']),
  ...'in on at by for from to with without of about over under into through before after between among'.split(' ').map((word) => [word, 'preposition']),
]);

function normalizeTerm(value) {
  return String(value || '')
    .replace(/[’‘]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function compact(value, limit = 480) {
  return String(value || '')
    .replace(/\\n/g, '；')
    .replace(/[\r\n]+/g, '；')
    .replace(/\s*；\s*/g, '；')
    .replace(/；{2,}/g, '；')
    .trim()
    .slice(0, limit);
}

function formatPhonetic(value) {
  const phonetic = compact(value, 80).replace(/^'/, 'ˈ');
  if (!phonetic) return '';
  return phonetic.startsWith('/') && phonetic.endsWith('/') ? phonetic : `/${phonetic}/`;
}

function mapPartOfSpeech(raw, term, requestedType = 'word') {
  if (requestedType === 'sentence') return 'sentence';
  if (requestedType === 'phrase' || /\s/.test(term)) return 'phrase';
  const value = String(raw || '').toLowerCase();
  const first = (value.split(/[\s/,:;]+/).find(Boolean) || '').replace(/[^a-z]/g, '');
  if (/^(v|vi|vt|verb)/.test(first)) return 'verb';
  if (/^(n|noun)/.test(first)) return 'noun';
  if (/^(adj|a)$/.test(first)) return 'adjective';
  if (/^(adv|ad)$/.test(first)) return 'adverb';
  if (/^(prep|preposition)$/.test(first)) return 'preposition';
  if (/^(pron|pronoun)$/.test(first)) return 'pronoun';
  if (/^(conj|conjunction)$/.test(first)) return 'conjunction';
  if (/^(det|art|determiner)$/.test(first)) return 'determiner';
  if (/^(num|numeral)$/.test(first)) return 'numeral';
  if (/^(int|interj|interjection)$/.test(first)) return 'interjection';
  return 'other';
}

function tokensWithOffsets(text) {
  const output = [];
  const pattern = /[A-Za-z]+(?:['’][A-Za-z]+)*|\d+(?:st|nd|rd|th)/gi;
  let match;
  while ((match = pattern.exec(String(text || '')))) {
    output.push({ value: match[0], start: match.index, end: match.index + match[0].length });
  }
  return output;
}

function createDictionaryService(projectDir) {
  const dictionaryPath = process.env.ECDICT_PATH || path.join(projectDir, 'data', 'ecdict.sqlite');
  let dictionary = null;
  let lookupStatement = null;
  const cache = new Map();

  if (fs.existsSync(dictionaryPath)) {
    try {
      dictionary = new DatabaseSync(dictionaryPath, { readOnly: true });
      lookupStatement = dictionary.prepare(`
        SELECT word, phonetic, definition, translation, pos, collins, oxford, tag, exchange
        FROM dictionary_entries WHERE word = ? COLLATE NOCASE LIMIT 1
      `);
    } catch (error) {
      console.warn(`英汉词典载入失败：${error.message}`);
      dictionary = null;
      lookupStatement = null;
    }
  }

  function rawLookup(term) {
    const normalized = normalizeTerm(term);
    if (!normalized) return null;
    if (cache.has(normalized)) return cache.get(normalized);
    let row = lookupStatement?.get(normalized) || null;
    if (!row && normalized.endsWith("'s")) row = lookupStatement?.get(normalized.slice(0, -2)) || null;
    if (!row) row = BUILTIN.get(normalized) || null;
    cache.set(normalized, row);
    return row;
  }

  function lookup(term, context = {}) {
    const normalized = normalizeTerm(term);
    const requestedType = context.type === 'sentence' ? 'sentence' : context.type === 'phrase' ? 'phrase' : 'word';
    if (!normalized && requestedType !== 'sentence') return null;
    if (requestedType === 'sentence') {
      const sentence = String(term || '').trim().slice(0, 240);
      return {
        type: 'phrase',
        term: sentence,
        phonetic: '',
        definition: compact(context.translation || '收藏的歌词原句'),
        usage: '整句收藏。可以反复跟读，并从句子中继续点选单词或短语学习。',
        collocations: [],
        example: sentence,
        partOfSpeech: 'sentence',
        partOfSpeechLabel: POS_LABELS.sentence,
        source: 'lyric-context',
      };
    }
    const row = rawLookup(normalized);
    let partOfSpeech = POS_OVERRIDES.get(normalized)
      || mapPartOfSpeech(row?.pos || row?.translation || row?.definition, normalized, requestedType);
    if (partOfSpeech === 'other' && row?.exchange && lookupStatement) {
      const roots = [...String(row.exchange).matchAll(/(?:^|\/)[a-z0-9]+:([^/]+)/gi)]
        .flatMap((match) => match[1].split(','))
        .map(normalizeTerm)
        .filter((root) => root && root !== normalized);
      for (const root of roots) {
        const rootRow = lookupStatement.get(root);
        const inferred = mapPartOfSpeech(rootRow?.pos || rootRow?.translation || rootRow?.definition, root, requestedType);
        if (inferred !== 'other') { partOfSpeech = inferred; break; }
      }
    }
    const contextualMeaning = context.translation ? `歌词语境：${compact(context.translation, 220)}` : '';
    const definition = compact(row?.translation || row?.definition || contextualMeaning || '该词暂时没有收录中文释义');
    const englishDefinition = compact(row?.definition, 360);
    const usage = englishDefinition
      ? `英英解释：${englishDefinition}`
      : contextualMeaning || `${POS_LABELS[partOfSpeech]}，建议结合当前歌词上下文理解。`;
    const collocations = Array.isArray(context.collocations) ? context.collocations.filter(Boolean).slice(0, 5) : [];
    return {
      type: requestedType === 'phrase' ? 'phrase' : 'word',
      term: String(term || '').trim().slice(0, 80),
      phonetic: formatPhonetic(row?.phonetic),
      definition,
      usage,
      collocations,
      example: String(context.example || '').trim().slice(0, 260),
      partOfSpeech,
      partOfSpeechLabel: POS_LABELS[partOfSpeech] || POS_LABELS.other,
      source: row ? 'ecdict' : 'lyric-context',
    };
  }

  function detectPhrases(text, max = 6) {
    const tokens = tokensWithOffsets(text);
    const candidates = [];
    for (let size = Math.min(5, tokens.length); size >= 2; size -= 1) {
      for (let index = 0; index <= tokens.length - size; index += 1) {
        const slice = tokens.slice(index, index + size);
        const term = slice.map((token) => token.value).join(' ');
        const row = rawLookup(term);
        if (!row || !compact(row.translation || row.definition)) continue;
        candidates.push({
          term,
          start: slice[0].start,
          end: slice[slice.length - 1].end,
          definition: compact(row.translation || row.definition, 140),
          score: size * 100 + Number(row.collins || 0) * 5 + Number(row.oxford || 0) * 3,
        });
      }
    }
    candidates.sort((a, b) => b.score - a.score || a.start - b.start);
    const selected = [];
    for (const candidate of candidates) {
      if (selected.some((item) => candidate.start >= item.start && candidate.end <= item.end)) continue;
      selected.push(candidate);
      if (selected.length >= max) break;
    }
    return selected.sort((a, b) => a.start - b.start).map(({ score, ...item }) => item);
  }

  return {
    lookup,
    detectPhrases,
    tokenize: tokensWithOffsets,
    status: () => ({ ready: Boolean(dictionary), source: dictionary ? 'ECDICT' : '内置语境词典', path: dictionaryPath }),
    close: () => dictionary?.close(),
  };
}

module.exports = { createDictionaryService, normalizeTerm, tokensWithOffsets, POS_LABELS };

