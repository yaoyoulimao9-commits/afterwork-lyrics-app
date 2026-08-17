const GLOSSARY = [
  { type: 'phrase', term: 'make up my mind', definition: '下定决心；作出决定', usage: 'make up one’s mind 后常接 to do，表示决定做某事。', collocations: ['make up your mind', 'make up my mind to do'], workExample: 'I made up my mind to accept the offer.' },
  { type: 'phrase', term: 'on my way', definition: '在路上；正在前往', usage: '既可以表示正在去某处，也可表示事情正在推进。', collocations: ['be on my way', 'on the way to work'], workExample: 'I’m on my way to the client meeting.' },
  { type: 'phrase', term: 'no rush', definition: '不用急；慢慢来', usage: '口语中用来告诉对方时间不紧，语气友好。', collocations: ['There is no rush.', 'No rush at all.'], workExample: 'No rush—send me the draft tomorrow morning.' },
  { type: 'phrase', term: 'in love with', definition: '爱上；非常喜欢', usage: 'be in love with somebody/something，表示爱上某人或十分喜爱某物。', collocations: ['fall in love with', 'be deeply in love'], workExample: 'I’m in love with this new approach.' },
  { type: 'phrase', term: 'think about', definition: '考虑；想起', usage: 'think about 后接名词或动名词，强调认真考虑或反复想到。', collocations: ['think about doing', 'think about the future'], workExample: 'Let me think about your proposal.' },
  { type: 'phrase', term: 'break down', definition: '崩溃；出故障；分解', usage: '可指机器出故障、情绪崩溃，也可指把复杂内容拆解。', collocations: ['break down the problem', 'car breaks down'], workExample: 'Let’s break the project down into smaller tasks.' },
  { type: 'phrase', term: 'have no choice', definition: '别无选择', usage: 'have no choice but to do 表示除了做某事外没有别的选择。', collocations: ['have no choice but to', 'leave no choice'], workExample: 'We have no choice but to move the deadline.' },
  { type: 'phrase', term: 'by my side', definition: '在我身边；支持我', usage: '既可表示空间上的身边，也可表达陪伴与支持。', collocations: ['stay by my side', 'right by your side'], workExample: 'Thanks for staying by my side during the launch.' },
  { type: 'phrase', term: 'let me go', definition: '放开我；让我离开', usage: 'let somebody go 可表示允许离开，也可表示解雇。', collocations: ['let it go', 'let someone go'], workExample: 'Please let me go through the numbers first.' },
  { type: 'phrase', term: 'used to', definition: '过去常常', usage: 'used to + 动词原形，表示过去的习惯或状态现在已改变。', collocations: ['used to work', 'used to be'], workExample: 'We used to meet in person every Monday.' },
  { type: 'phrase', term: 'right now', definition: '现在；此刻', usage: '强调正在发生的此刻，比 now 更有即时感。', collocations: ['do it right now', 'right here, right now'], workExample: 'I’m in a meeting right now.' },
  { type: 'phrase', term: 'one more time', definition: '再一次', usage: '请求或描述某事重复一次，口语中很常见。', collocations: ['try one more time', 'say it one more time'], workExample: 'Could you explain that one more time?' },
  { type: 'phrase', term: 'give up', definition: '放弃', usage: 'give up 后可接名词或动名词，表示停止尝试或戒除。', collocations: ['give up doing', 'never give up'], workExample: 'Don’t give up on the project yet.' },
  { type: 'phrase', term: 'hold on', definition: '等一下；坚持住；抓紧', usage: '电话或对话中表示稍等，也能用于鼓励别人坚持。', collocations: ['hold on a second', 'hold on tight'], workExample: 'Hold on a second while I check the file.' },
  { type: 'phrase', term: 'come back', definition: '回来；恢复', usage: '表示回到某地、重新出现或恢复记忆。', collocations: ['come back home', 'come back to me'], workExample: 'I’ll come back to you with an answer tomorrow.' },
  { type: 'word', term: 'regret', phonetic: '/rɪˈɡret/', definition: '后悔；遗憾', usage: 'regret doing 表示后悔做过某事；regret to do 常用于遗憾地告知。', collocations: ['regret doing', 'deeply regret'], workExample: 'I regret not raising the risk earlier.' },
  { type: 'word', term: 'wish', phonetic: '/wɪʃ/', definition: '希望；愿望', usage: 'wish 常表达与现实有距离的愿望；wish somebody something 可表示祝愿。', collocations: ['wish for', 'I wish I could'], workExample: 'I wish we had more time to test it.' },
  { type: 'word', term: 'drown', phonetic: '/draʊn/', definition: '淹没；溺水', usage: '既可表示在水中溺亡，也可比喻声音或情绪被淹没。', collocations: ['drown out', 'drown in'], workExample: 'Important details can drown in a long email.' },
  { type: 'word', term: 'fading', phonetic: '/ˈfeɪdɪŋ/', definition: '逐渐变暗；逐渐消失', usage: 'fade 表示声音、光线、颜色或感觉逐渐变弱。', collocations: ['fade away', 'fading light'], workExample: 'The initial excitement is fading, so let’s reset the goal.' },
  { type: 'word', term: 'meaning', phonetic: '/ˈmiːnɪŋ/', definition: '意思；意义', usage: '可指词语的含义，也可指事情的价值或目的。', collocations: ['the meaning of', 'a sense of meaning'], workExample: 'Could you clarify the meaning of this metric?' },
  { type: 'word', term: 'without', phonetic: '/wɪˈðaʊt/', definition: '没有；不带', usage: 'without 后接名词、代词或动名词。', collocations: ['without doing', 'go without'], workExample: 'We can’t launch without final approval.' },
  { type: 'word', term: 'believe', phonetic: '/bɪˈliːv/', definition: '相信；认为', usage: 'believe somebody 表示相信某人；believe in 表示信任或信奉。', collocations: ['believe in', 'strongly believe'], workExample: 'I believe this plan can work.' },
  { type: 'word', term: 'remember', phonetic: '/rɪˈmembər/', definition: '记得；想起', usage: 'remember doing 是记得做过；remember to do 是记得去做。', collocations: ['remember doing', 'remember to do'], workExample: 'Remember to attach the updated report.' },
  { type: 'word', term: 'change', phonetic: '/tʃeɪndʒ/', definition: '改变；变化', usage: '既可作动词也可作名词，表示状态、计划或事物发生变化。', collocations: ['change your mind', 'make a change'], workExample: 'We need to change the meeting time.' },
  { type: 'word', term: 'alone', phonetic: '/əˈloʊn/', definition: '独自；单独', usage: 'alone 强调没有他人陪伴；lonely 更强调孤独的感受。', collocations: ['leave alone', 'live alone'], workExample: 'You don’t have to solve this alone.' },
  { type: 'word', term: 'forever', phonetic: '/fərˈevər/', definition: '永远；长久地', usage: '用于强调持续很久，也可在口语中夸张地表示时间很长。', collocations: ['last forever', 'forever young'], workExample: 'This workaround cannot last forever.' },
  { type: 'word', term: 'tonight', phonetic: '/təˈnaɪt/', definition: '今晚', usage: '既可作名词也可作副词，通常不与 in/on 连用。', collocations: ['later tonight', 'tonight at eight'], workExample: 'I’ll finish the draft tonight.' },
  { type: 'word', term: 'tomorrow', phonetic: '/təˈmɑːroʊ/', definition: '明天', usage: '作名词或副词，前面通常不加介词 on。', collocations: ['tomorrow morning', 'by tomorrow'], workExample: 'Let’s continue this discussion tomorrow.' },
  { type: 'word', term: 'fire', phonetic: '/ˈfaɪər/', definition: '火；热情；开除', usage: '除本义外，on fire 可表示燃烧或状态极佳；fire somebody 表示解雇。', collocations: ['on fire', 'catch fire'], workExample: 'The design team is on fire this week.' },
  { type: 'word', term: 'lie', phonetic: '/laɪ/', definition: '说谎；躺', usage: 'lie to somebody 表示对某人说谎；lie down 表示躺下。', collocations: ['lie to someone', 'lie down'], workExample: 'Never lie to a client about the delivery date.' },
];

const CURATED_PARTS_OF_SPEECH = {
  without: 'preposition',
  alone: 'adverb',
  forever: 'adverb',
  tonight: 'adverb',
  tomorrow: 'adverb',
  meaning: 'noun',
  fire: 'noun',
  change: 'verb',
  wish: 'verb',
};

function curatedPartOfSpeech(entry) {
  if (entry.type === 'phrase') return 'phrase';
  return CURATED_PARTS_OF_SPEECH[entry.term.toLowerCase()] || 'verb';
}

function timestampToMs(minutes, seconds, fraction = '') {
  const padded = `${fraction}00`.slice(0, 3);
  return Number(minutes) * 60000 + Number(seconds) * 1000 + Number(padded);
}

function parseTimedLines(raw) {
  const entries = [];
  String(raw || '').split(/\r?\n/).forEach((line) => {
    const tags = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!tags.length) return;
    const text = line.replace(/\[[^\]]+\]/g, '').trim();
    if (!text || /^(作词|作曲|编曲|制作人|混音|母带|演唱|翻译|by\s*:)/i.test(text)) return;
    tags.forEach((tag) => entries.push({
      startMs: timestampToMs(tag[1], tag[2], tag[3]),
      text,
    }));
  });
  return entries.sort((a, b) => a.startMs - b.startMs);
}

function parseLrc(lyric, translatedLyric = '') {
  const original = parseTimedLines(lyric);
  const translations = new Map(parseTimedLines(translatedLyric).map((line) => [line.startMs, line.text]));
  return original.map((line, index) => ({
    lineIndex: index,
    startMs: line.startMs,
    endMs: original[index + 1]?.startMs || line.startMs + 5000,
    text: line.text,
    translation: translations.get(line.startMs) || '',
  }));
}

function containsTerm(text, term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(^|[^a-z])${escaped}(?=$|[^a-z])`, 'i').test(text);
}

function buildKnowledge(lyrics, maxItems = 16) {
  const output = [];
  const used = new Set();
  const ordered = [...GLOSSARY].sort((a, b) => b.term.length - a.term.length);
  for (const line of lyrics) {
    if (!/[a-z]{2}/i.test(line.text)) continue;
    for (const entry of ordered) {
      const key = entry.term.toLowerCase();
      if (used.has(key) || !containsTerm(line.text, entry.term)) continue;
      output.push({
        ...entry,
        phonetic: entry.phonetic || '',
        example: line.text,
        sourceLineIndex: line.lineIndex,
        partOfSpeech: curatedPartOfSpeech(entry),
        source: 'curated',
      });
      used.add(key);
      if (output.length >= maxItems) return output;
    }
  }
  return output;
}

function createLearningContent(payload) {
  if (!payload || payload.noLyric) return { lyrics: [], knowledgeItems: [] };
  const lyrics = parseLrc(payload.lyric, payload.transLyric);
  return { lyrics, knowledgeItems: buildKnowledge(lyrics) };
}

module.exports = { parseLrc, buildKnowledge, createLearningContent };

