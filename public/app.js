const app = document.querySelector('#app');
const modalRoot = document.querySelector('#modalRoot');
const toastRegion = document.querySelector('#toastRegion');

const state = {
  authMode: 'login',
  registrationEnabled: true,
  view: 'home',
  homeMode: 'library',
  bootstrap: null,
  playlist: null,
  track: null,
  exerciseQueue: [],
  exercise: null,
  answerFeedback: null,
  collections: null,
  myTab: 'words',
  categoryFilter: 'all',
  theme: localStorage.getItem('afterwork-theme') || 'comic-night',
};

const themes = {
  'comic-night': { label: '夜班霓虹', paper: '#fff9ea', yellow: '#ffd400', pink: '#f15b9b', cyan: '#72dfd3', lime: '#a7ef45', purple: '#a982ff' },
  'matcha-break': { label: '抹茶休息', paper: '#f5ffe5', yellow: '#ffcf25', pink: '#ff7d9b', cyan: '#66d3bb', lime: '#a7ef45', purple: '#8d75d8' },
  'pink-radio': { label: '粉红电台', paper: '#fff1f6', yellow: '#ffe037', pink: '#ec3f7b', cyan: '#68d8ea', lime: '#bcf05d', purple: '#9f75ed' },
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function applyTheme() {
  const theme = themes[state.theme] || themes['comic-night'];
  const root = document.documentElement;
  Object.entries(theme).forEach(([key, value]) => {
    if (key !== 'label') root.style.setProperty(`--${key}`, value);
  });
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let payload;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok || !payload?.ok) {
    const error = new Error(payload?.error?.message || `请求失败（${response.status}）`);
    error.code = payload?.error?.code || 'REQUEST_FAILED';
    error.detail = payload?.error?.detail || '';
    error.status = response.status;
    throw error;
  }
  return payload.data;
}

function toast(message, type = '') {
  const node = document.createElement('div');
  node.className = `toast ${type}`;
  node.textContent = message;
  toastRegion.append(node);
  window.setTimeout(() => node.remove(), 3200);
}

function setLoading(label = '正在读取…') {
  document.querySelector('.content-area')?.replaceChildren();
  const area = document.querySelector('.content-area');
  if (area) area.innerHTML = `<section class="loading-state"><div class="logo-sticker">下班<br>说</div><p>${escapeHtml(label)}</p></section>`;
}

function navMarkup() {
  const items = [
    ['home', '⌂', '首页'],
    ['practice', '✦', '练习'],
    ['review', '↻', '复习'],
    ['my', '●', '我的'],
  ];
  return `<nav class="bottom-nav" aria-label="主导航">${items.map(([id, icon, label]) => `
    <button class="nav-btn ${state.view === id ? 'active' : ''}" data-nav="${id}">
      <span class="nav-icon" aria-hidden="true">${icon}</span>${label}
    </button>`).join('')}</nav>`;
}

function renderShell(content) {
  const ready = state.bootstrap?.connector?.enabled;
  app.innerHTML = `
    <div class="app-layout">
      <header class="topbar">
        <div class="brand">
          <div class="logo-sticker">下班<br>说</div>
          <div><h1>下班说</h1><p>从你的歌单，练到真正开口</p></div>
        </div>
        <div class="top-actions">
          <span class="connector-pill ${ready ? 'ready' : ''}"><i></i>${ready ? '网易云连接器已启用' : '网易云待配置'}</span>
          <button class="icon-btn" data-action="theme" aria-label="切换视觉主题" title="视觉主题">✣</button>
        </div>
      </header>
      ${navMarkup()}
      <div class="content-area">${content}</div>
    </div>`;
}

function sourceLabel(source) {
  if (source === 'netease') return '网易云';
  if (source === 'netease-song') return '网易云单曲';
  if (source === 'demo') return '明确演示';
  return source || '本地';
}

function homeMarkup() {
  const categories = state.bootstrap.categories;
  const playlists = categories.flatMap((category) => category.playlists);
  const visibleCategories = state.categoryFilter === 'all'
    ? categories
    : categories.filter((category) => String(category.id) === String(state.categoryFilter));
  const connector = state.bootstrap.connector;
  return `
    <section class="page">
      <div class="hero">
        <div class="hero-copy">
          <p class="eyebrow">YOUR PLAYLIST · YOUR ENGLISH</p>
          <h2>把喜欢的歌，<br>唱成会说的英语。</h2>
          <p>导入你自己的网易云歌单或单曲，按风格分类。自动同步官方歌词，点击词汇学习，再用 5 道不重复练习完成通关。</p>
        </div>
        <div class="hero-actions">
          <button class="primary-btn" data-action="import">＋ 导入歌单 / 单曲</button>
          <button class="secondary-btn" data-action="add-category">新建分类</button>
        </div>
        <div class="truth-note">
          <span aria-hidden="true">ⓘ</span>
          <span>${connector.enabled
            ? '连接器已启用。只有网易云真实返回成功后才会写入歌单。'
            : '真实导入尚未配置；失败时不会载入任何替代音乐。你可以单独点“功能演示”验证学习流程。'}</span>
        </div>
      </div>

      <div class="section-head">
        <div><h3>歌单分类</h3><p>按通勤、摇滚、爵士或任何你喜欢的方式整理</p></div>
        <button class="tiny-btn" data-action="add-category">＋ 分类</button>
      </div>
      <div class="category-rail">
        <button class="category-chip ${state.categoryFilter === 'all' ? 'active' : ''}" data-category-filter="all" style="--chip-color:var(--yellow)">全部 · ${playlists.length}</button>
        ${categories.map((category) => `<button class="category-chip ${String(state.categoryFilter) === String(category.id) ? 'active' : ''}" data-category-filter="${category.id}" style="--chip-color:${category.color}">${escapeHtml(category.name)} · ${category.playlists.length}</button>`).join('')}
      </div>

      <div class="category-stack">
        ${playlists.length ? visibleCategories.map(categoryMarkup).join('') : emptyLibraryMarkup()}
      </div>
    </section>`;
}

function categoryMarkup(category) {
  return `<section class="category-block">
    <div class="category-title">
      <div class="category-title-main"><i class="category-dot" style="--category-color:${category.color}"></i><div><h3>${escapeHtml(category.name)}</h3><span>${category.playlists.length} 个歌单</span></div></div>
      <div class="row-actions">
        <button class="tiny-btn" data-action="edit-category" data-id="${category.id}">重命名</button>
        ${category.is_system ? '' : `<button class="tiny-btn" data-action="delete-category" data-id="${category.id}">删除</button>`}
      </div>
    </div>
    ${category.playlists.length ? `<div class="playlist-grid">${category.playlists.map((playlist) => playlistMarkup(playlist, category.color)).join('')}</div>` : `<div class="empty-state"><h3>这个分类还是空的</h3><p>导入歌单时选择“${escapeHtml(category.name)}”，或把已有歌单移动过来。</p><button class="secondary-btn" data-action="import" data-category-id="${category.id}">导入到这里</button></div>`}
  </section>`;
}

function playlistMarkup(playlist, color) {
  return `<article class="playlist-card ${playlist.source === 'demo' ? 'demo' : ''}" style="--card-color:${color}">
    <div class="playlist-top">
      <div>
        <span class="source-badge">${sourceLabel(playlist.source)}</span>
        <h4>${escapeHtml(playlist.name)}</h4>
        <p>${playlist.source === 'demo' ? '非网易云数据，仅用于验证交互' : '已保存到本地数据库'}</p>
      </div>
      <button class="icon-btn" data-action="edit-playlist" data-id="${playlist.id}" aria-label="编辑歌单">•••</button>
    </div>
    <div class="playlist-bottom">
      <div class="playlist-meta"><span>${playlist.stored_track_count} 首歌</span><span>${playlist.knowledge_count} 个知识点</span></div>
      <button class="round-play" data-action="open-playlist" data-id="${playlist.id}" aria-label="打开歌单">▶</button>
    </div>
  </article>`;
}

function emptyLibraryMarkup() {
  return `<div class="empty-state">
    <div class="empty-illustration" aria-hidden="true"></div>
    <h3>这里不会再出现“不是你的音乐”</h3>
    <p>你的书架现在是真实空状态。配置网易云连接器后导入自己的歌单；或者明确载入一份标有“功能演示”的原创数据。</p>
    <div class="hero-actions" style="justify-content:center">
      <button class="primary-btn" data-action="import">导入我的歌单</button>
      <button class="secondary-btn" data-action="load-demo">载入功能演示</button>
    </div>
  </div>`;
}

function playlistPageMarkup() {
  const playlist = state.playlist;
  return `<section class="page">
    <div class="page-heading">
      <div><p class="eyebrow">${sourceLabel(playlist.source)} PLAYLIST</p><h2>${escapeHtml(playlist.name)}</h2><p>${playlist.tracks.length} 首歌曲 · 点击歌曲进入逐句学习</p></div>
      <button class="secondary-btn" data-action="back-home">← 返回歌单</button>
    </div>
    ${playlist.tracks.length ? `<div class="track-list">${playlist.tracks.map((track, index) => `
      <article class="track-card" data-action="open-track" data-id="${track.id}" tabindex="0">
        <div class="track-number">${String(index + 1).padStart(2, '0')}</div>
        <div><h3>${escapeHtml(track.title)}</h3><p>${escapeHtml(track.artist)} · ${track.lyric_count ? `${track.lyric_count} 句歌词` : '歌词尚未同步'} · ${track.knowledge_count} 个知识点</p></div>
        <span aria-hidden="true">→</span>
      </article>`).join('')}</div>` : `<div class="empty-state"><h3>歌单已导入，但还没有歌曲</h3><p>这通常表示网易云接口没有返回曲目；系统没有伪造替代数据。</p></div>`}
  </section>`;
}

function renderLyricLine(line, items) {
  const targets = items.filter((item) => item.source_line_index === line.line_index);
  if (!targets.length) return escapeHtml(line.text);
  const matches = [];
  targets.forEach((item) => {
    const index = line.text.toLowerCase().indexOf(item.term.toLowerCase());
    if (index >= 0) matches.push({ index, length: item.term.length, item });
  });
  matches.sort((a, b) => a.index - b.index);
  let cursor = 0;
  let output = '';
  matches.forEach((match) => {
    if (match.index < cursor) return;
    output += escapeHtml(line.text.slice(cursor, match.index));
    output += `<button class="lyric-term" data-action="knowledge" data-id="${match.item.id}">${escapeHtml(line.text.slice(match.index, match.index + match.length))}</button>`;
    cursor = match.index + match.length;
  });
  return output + escapeHtml(line.text.slice(cursor));
}

function lyricsPageMarkup() {
  const track = state.track;
  return `<section class="page"><div class="lyrics-page">
    <div class="lyrics-header">
      <button class="icon-btn" data-action="back-playlist" aria-label="返回歌单">←</button>
      <div><p class="eyebrow">LYRIC LAB · ${track.playlist_source === 'demo' ? '明确功能演示' : '网易云歌单'}</p><h2>${escapeHtml(track.title)}</h2><p>${escapeHtml(track.artist)} · ${escapeHtml(track.playlist_name)}</p></div>
    </div>
    <div class="player-strip">
      <button class="round-play" aria-label="播放演示">▶</button>
      <div class="timeline"><span></span></div>
      <small>${Math.floor(track.duration_ms / 60000)}:${String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, '0')}</small>
    </div>
    <p class="lyrics-hint">带粉色下划线的是可学习词汇或短语。点击即可查看意思、用法、搭配，并跳转练习。</p>
    ${track.lyrics.length ? `<div class="lyrics-list">${track.lyrics.map((line) => `<p class="lyric-line">${renderLyricLine(line, track.knowledgeItems)}<span class="lyric-translation">${escapeHtml(line.translation)}</span></p>`).join('')}</div>` : `<div class="empty-state lyric-empty"><h3>还没有可用歌词</h3><p>点击下面的按钮，从网易云官方接口同步这首歌的歌词。纯音乐或受版权限制的歌曲可能仍无法获取。</p>${String(track.playlist_source).startsWith('netease') ? `<button class="primary-btn" data-action="sync-lyrics" data-id="${track.id}">同步官方歌词</button>` : ''}</div>`}
  </div></section>`;
}

function practiceMarkup() {
  const pending = state.exerciseQueue.filter((item) => !item.passed);
  const passed = state.exerciseQueue.filter((item) => item.passed);
  return `<section class="page">
    <div class="page-heading"><div><p class="eyebrow">5 QUESTIONS · THEN PASS</p><h2>练到刚刚好</h2><p>每个单词或短语固定 5 题，答完即通过；答错的留给错题复习。</p></div></div>
    <div class="stats-grid">
      <div class="stat-card" style="--stat-color:var(--yellow)"><strong>${pending.length}</strong><span>待通关</span></div>
      <div class="stat-card" style="--stat-color:var(--lime)"><strong>${passed.length}</strong><span>已通过</span></div>
      <div class="stat-card" style="--stat-color:var(--pink)"><strong>${state.bootstrap.stats.wrongCount}</strong><span>待复习错题</span></div>
      <div class="stat-card" style="--stat-color:var(--cyan)"><strong>5</strong><span>每项固定题数</span></div>
    </div>
    ${state.exerciseQueue.length ? `<div class="queue-list">${state.exerciseQueue.map((item) => `
      <article class="queue-card">
        <div><span class="type-tag">${item.type === 'word' ? '单词' : '短语'}</span><h3>${escapeHtml(item.term)}</h3><p>${escapeHtml(item.definition)} · ${escapeHtml(item.track_title)}</p></div>
        <button class="progress-pill ${item.passed ? 'passed' : ''}" data-action="open-exercise" data-id="${item.id}">${item.passed ? '已通过 ✓' : `${item.answered_count}/5 →`}</button>
      </article>`).join('')}</div>` : `<div class="empty-state"><h3>还没有练习内容</h3><p>导入带英文歌词的歌单，或载入明确标记的功能演示后再开始。</p><button class="secondary-btn" data-nav="home">去歌单</button></div>`}
  </section>`;
}

function exerciseMarkup() {
  const exercise = state.exercise;
  const progress = exercise.progress;
  const current = state.answerFeedback
    ? exercise.questions.find((q) => q.id === state.answerFeedback.questionId)
    : exercise.questions.find((q) => q.selected_index === null);
  if (!current && progress.passed) return passMarkup(exercise);
  if (!current) return `<section class="page"><div class="empty-state"><h3>题目状态需要刷新</h3><button class="secondary-btn" data-action="back-practice">返回练习列表</button></div></section>`;
  const feedback = state.answerFeedback?.questionId === current.id ? state.answerFeedback : null;
  const pct = Math.min(100, ((progress.answered_count + (feedback ? 0 : 0)) / 5) * 100);
  return `<section class="page"><div class="question-shell">
    <div class="question-top">
      <button class="tiny-btn" data-action="back-practice">← 退出</button>
      <div class="progress-bar" style="--progress:${pct}%"><span></span></div>
      <strong>${progress.answered_count}/5</strong>
    </div>
    <article class="question-card">
      <span class="term-label">${escapeHtml(exercise.item.term)} · 第 ${current.position} 题</span>
      <h2>${escapeHtml(current.prompt)}</h2>
      <div class="option-list">${current.options.map((option, index) => {
        let status = '';
        if (feedback) {
          if (index === feedback.correctIndex) status = 'correct';
          else if (index === feedback.selectedIndex) status = 'wrong';
        }
        return `<button class="option-btn ${status}" data-action="answer" data-question-id="${current.id}" data-index="${index}" ${feedback ? 'disabled' : ''}>${String.fromCharCode(65 + index)}. ${escapeHtml(option)}</button>`;
      }).join('')}</div>
      ${feedback ? `<div class="answer-note"><strong>${feedback.correct ? '答对了！' : '这题先记进错题。'}</strong><br>${escapeHtml(feedback.explanation)}</div><div style="margin-top:14px"><button class="primary-btn wide" data-action="next-question">${feedback.progress.passed ? '完成并查看结果' : '下一题'}</button></div>` : ''}
    </article>
  </div></section>`;
}

function passMarkup(exercise) {
  return `<section class="page"><div class="question-shell"><article class="pass-card">
    <div class="pass-burst">★</div><p class="eyebrow">PASSED · 5/5 COMPLETED</p>
    <h2>${escapeHtml(exercise.item.term)} 已通过</h2>
    <p>答对 ${exercise.progress.correct_count}/5。答错的题已进入“我的 → 错题”，这里不会继续循环。</p>
    <div class="hero-actions" style="justify-content:center"><button class="primary-btn" data-action="back-practice">回练习列表</button><button class="secondary-btn" data-action="reset-exercise" data-id="${exercise.item.id}">主动重练</button></div>
  </article></div></section>`;
}

function reviewMarkup() {
  const collections = state.collections;
  const wrong = collections.wrong;
  const saved = [...collections.words, ...collections.phrases].slice(0, 6);
  return `<section class="page">
    <div class="page-heading"><div><p class="eyebrow">REVIEW WITHOUT THE LOOP</p><h2>复习有去处</h2><p>这里只处理真正需要回看的内容，不把已通过题目无限塞回来。</p></div></div>
    <div class="section-head"><div><h3>待解决错题</h3><p>${wrong.length} 道</p></div><button class="tiny-btn" data-nav="my" data-my-tab="wrong">查看全部</button></div>
    ${wrong.length ? `<div class="collection-list">${wrong.slice(0, 4).map(wrongMarkup).join('')}</div>` : `<div class="empty-state"><h3>目前没有待处理错题</h3><p>新练习中的错误会自动汇总到这里。</p></div>`}
    <div class="section-head"><div><h3>最近收藏</h3><p>随时重温想留住的表达</p></div></div>
    ${saved.length ? `<div class="collection-list">${saved.map(collectionMarkup).join('')}</div>` : `<div class="empty-state"><h3>还没有收藏</h3><p>在歌词知识卡里点击“收藏”即可加入。</p></div>`}
  </section>`;
}

function collectionMarkup(item) {
  return `<article class="collection-card"><div><span class="type-tag">${item.type === 'word' ? '单词' : '短语'}</span><h3>${escapeHtml(item.term)}</h3><p>${escapeHtml(item.definition)} · 来自 ${escapeHtml(item.track_title)}</p></div><button class="tiny-btn" data-action="open-exercise" data-id="${item.id}">练习</button></article>`;
}

function wrongMarkup(item) {
  return `<article class="collection-card wrong-card"><div><span class="type-tag">错 ${item.wrong_count} 次</span><h3>${escapeHtml(item.term)}</h3><p>${escapeHtml(item.prompt)}</p></div><button class="tiny-btn" data-action="resolve-wrong" data-id="${item.question_id}">标为已掌握</button></article>`;
}

function myMarkup() {
  const data = state.collections;
  const tabs = [['words', '收藏单词', data.words.length], ['phrases', '收藏短语', data.phrases.length], ['wrong', '错题', data.wrong.length], ['account', '用户信息', '']];
  let content = '';
  if (state.myTab === 'words') content = data.words.length ? `<div class="collection-list">${data.words.map(collectionMarkup).join('')}</div>` : emptyCollection('还没有收藏单词', '点击歌词里的单词，在知识卡中收藏。');
  if (state.myTab === 'phrases') content = data.phrases.length ? `<div class="collection-list">${data.phrases.map(collectionMarkup).join('')}</div>` : emptyCollection('还没有收藏短语', '歌词里的固定表达和搭配可以单独收藏。');
  if (state.myTab === 'wrong') content = data.wrong.length ? `<div class="collection-list">${data.wrong.map(wrongMarkup).join('')}</div>` : emptyCollection('错题本是空的', '答错题目后会自动出现，不影响知识点 5 题通关。');
  if (state.myTab === 'account') content = `
    <div class="collection-card"><div><h3>昵称</h3><p>${escapeHtml(data.user.name)}</p></div></div>
    <div class="collection-card"><div><h3>邮箱</h3><p>${escapeHtml(data.user.email || '尚未填写')}</p></div></div>
    <div class="collection-card"><div><h3>学习目标</h3><p>${escapeHtml(data.user.level)}</p></div></div>
    <div class="account-actions"><button class="primary-btn" data-action="edit-profile">编辑用户信息</button><button class="danger-btn" data-action="logout">退出登录</button></div>`;
  return `<section class="page">
    <article class="profile-card"><div class="avatar">${escapeHtml(data.user.avatar_initial)}</div><div><h2>${escapeHtml(data.user.name)}</h2><p>${escapeHtml(data.user.level)} · 数据保存在本地 SQLite</p></div><button class="tiny-btn" data-action="edit-profile">编辑</button></article>
    <div class="stats-grid">
      <div class="stat-card" style="--stat-color:var(--yellow)"><strong>${data.stats.playlistCount}</strong><span>歌单</span></div>
      <div class="stat-card" style="--stat-color:var(--pink)"><strong>${data.stats.favoriteCount}</strong><span>收藏</span></div>
      <div class="stat-card" style="--stat-color:var(--lime)"><strong>${data.stats.passedCount}</strong><span>已通过</span></div>
      <div class="stat-card" style="--stat-color:var(--cyan)"><strong>${data.stats.wrongCount}</strong><span>错题</span></div>
    </div>
    <div class="tabs">${tabs.map(([id, label, count]) => `<button class="tab-btn ${state.myTab === id ? 'active' : ''}" data-my-tab="${id}">${label}${count === '' ? '' : ` · ${count}`}</button>`).join('')}</div>
    ${content}
  </section>`;
}

function emptyCollection(title, description) {
  return `<div class="empty-state"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(description)}</p></div>`;
}

function renderAuth(mode = state.authMode) {
  if (!state.registrationEnabled && mode === 'register') mode = 'login';
  state.authMode = mode;
  const registering = mode === 'register';
  app.innerHTML = `<section class="auth-screen">
    <div class="auth-poster" aria-hidden="true">
      <div class="auth-burst">SPEAK!</div>
      <div class="auth-record"><span>下班<br>说</span></div>
      <p>YOUR SONGS<br>YOUR ENGLISH</p>
    </div>
    <div class="auth-panel">
      <div class="brand auth-brand"><div class="logo-sticker">下班<br>说</div><div><h1>下班说</h1><p>让喜欢的歌，变成说得出口的英语</p></div></div>
      <p class="eyebrow">${registering ? 'CREATE YOUR LISTENING ROOM' : 'WELCOME BACK'}</p>
      <h2>${registering ? '创建你的学习账户' : '登录继续学习'}</h2>
      <p class="auth-copy">歌单分类、歌词知识点、收藏和练习进度都会保存在你的账户中。</p>
      <form id="authForm" class="auth-form" data-mode="${mode}">
        ${registering ? `<div class="field"><label for="authName">昵称</label><input id="authName" name="name" maxlength="40" autocomplete="name" placeholder="下班学习者" required></div>` : ''}
        <div class="field"><label for="authEmail">邮箱</label><input id="authEmail" name="email" type="email" maxlength="120" autocomplete="email" placeholder="you@example.com" required></div>
        <div class="field"><label for="authPassword">密码</label><input id="authPassword" name="password" type="password" minlength="8" autocomplete="${registering ? 'new-password' : 'current-password'}" placeholder="至少 8 位" required></div>
        <div id="authError"></div>
        <button class="primary-btn wide" type="submit">${registering ? '注册并进入' : '登录'}</button>
      </form>
      ${state.registrationEnabled ? `<button class="auth-switch" data-action="auth-mode" data-mode="${registering ? 'login' : 'register'}">${registering ? '已有账户？返回登录' : '第一次使用？创建账户'}</button>` : `<p class="auth-closed">公开访问模式 · 仅限已有账户登录</p>`}
      <p class="auth-footnote">密码只以加盐摘要保存在后端，浏览器使用 HttpOnly 安全会话。</p>
    </div>
  </section>`;
  app.querySelector('input')?.focus();
}

function render() {
  if (!state.bootstrap) return;
  let content;
  if (state.view === 'home' && state.homeMode === 'playlist' && state.playlist) content = playlistPageMarkup();
  else if (state.view === 'home' && state.homeMode === 'lyrics' && state.track) content = lyricsPageMarkup();
  else if (state.view === 'home') content = homeMarkup();
  else if (state.view === 'practice' && state.exercise) content = exerciseMarkup();
  else if (state.view === 'practice') content = practiceMarkup();
  else if (state.view === 'review') content = reviewMarkup();
  else content = myMarkup();
  renderShell(content);
}

function openModal(content, extraClass = '') {
  modalRoot.innerHTML = `<div class="modal-overlay"><section class="modal-card ${extraClass}" role="dialog" aria-modal="true">${content}</section></div>`;
  const overlay = modalRoot.querySelector('.modal-overlay');
  overlay.addEventListener('click', (event) => { if (event.target === overlay) closeModal(); });
  modalRoot.querySelector('input, select, button')?.focus();
}

function closeModal() { modalRoot.innerHTML = ''; }

function modalHeader(title, description = '') {
  return `<div class="modal-head"><div><h2>${escapeHtml(title)}</h2>${description ? `<p>${escapeHtml(description)}</p>` : ''}</div><button class="close-btn" data-action="close-modal" aria-label="关闭">×</button></div>`;
}

function categoryOptions(selected) {
  return state.bootstrap.categories.map((category) => `<option value="${category.id}" ${String(selected) === String(category.id) ? 'selected' : ''}>${escapeHtml(category.name)}</option>`).join('');
}

function openImportModal(selectedCategory) {
  const connector = state.bootstrap.connector;
  openModal(`${modalHeader('导入网易云歌单或单曲', '粘贴歌单 / 单曲分享链接，系统会自动识别并同步官方歌词。')}
    <form id="importForm">
      <div class="field"><label for="playlistUrl">歌单或单曲链接 / ID</label><input id="playlistUrl" name="url" inputmode="url" placeholder="https://music.163.com/playlist?id=... 或 /song?id=..." required></div>
      <div class="field"><label for="importCategory">保存到分类</label><select id="importCategory" name="categoryId">${categoryOptions(selectedCategory || state.bootstrap.categories[0]?.id)}</select></div>
      <p class="form-note"><strong>单曲需要先存在于你创建或收藏的任一网易云歌单中。</strong><br>歌单导入会自动同步前 20 首歌词，其余歌曲可在歌词页按需同步。当前连接器：${escapeHtml(connector.message)}。</p>
      <div id="importError"></div>
      <div class="modal-actions"><button type="button" class="secondary-btn" data-action="close-modal">取消</button><button class="primary-btn" type="submit">开始真实导入</button></div>
    </form>`);
  document.querySelector('#importForm').addEventListener('submit', submitImport);
}

async function submitImport(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('#importError');
  button.disabled = true;
  button.textContent = '正在连接网易云…';
  errorBox.innerHTML = '';
  try {
    const values = Object.fromEntries(new FormData(form));
    const decodedUrl = decodeURIComponent(String(values.url || ''));
    const isSong = /(?:\/|#\/)song(?:\?|\/)/i.test(decodedUrl);
    const result = await api(isSong ? '/api/songs/import/netease' : '/api/playlists/import/netease', { method: 'POST', body: JSON.stringify(values) });
    closeModal();
    await refreshBootstrap();
    toast(`${isSong ? '单曲' : '歌单'}已导入，已同步 ${result.lyricSync?.synced || 0} 首歌词`);
  } catch (error) {
    errorBox.innerHTML = `<p class="form-error"><strong>${escapeHtml(error.message)}</strong>${error.detail ? `<br><small>${escapeHtml(error.detail)}</small>` : ''}</p>`;
  } finally {
    button.disabled = false;
    button.textContent = '开始真实导入';
  }
}

function openCategoryModal(category = null) {
  openModal(`${modalHeader(category ? '重命名分类' : '新建歌单分类', category ? '重命名不会影响分类中的歌单。' : '例如：通勤醒脑、摇滚、轻爵士、睡前。')}
    <form id="categoryForm">
      <div class="field"><label for="categoryName">分类名称</label><input id="categoryName" name="name" maxlength="40" value="${escapeHtml(category?.name || '')}" required></div>
      <div class="field"><label for="categoryColor">标签颜色</label><select id="categoryColor" name="color">
        ${['#ffd400|电光黄','#f15b9b|唱片粉','#72dfd3|薄荷蓝','#a7ef45|荧光绿','#a982ff|舞台紫','#ff7849|落日橙'].map((item) => { const [value,label] = item.split('|'); return `<option value="${value}" ${category?.color === value ? 'selected' : ''}>${label}</option>`; }).join('')}
      </select></div>
      <div class="modal-actions"><button type="button" class="secondary-btn" data-action="close-modal">取消</button><button class="primary-btn" type="submit">保存</button></div>
    </form>`);
  document.querySelector('#categoryForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      await api(category ? `/api/categories/${category.id}` : '/api/categories', { method: category ? 'PATCH' : 'POST', body: JSON.stringify(values) });
      closeModal();
      await refreshBootstrap();
      toast(category ? '分类已重命名' : '分类已创建');
    } catch (error) { toast(error.message, 'error'); }
  });
}

function openPlaylistModal(playlist) {
  openModal(`${modalHeader('编辑歌单', '可以重命名或移动到其他风格分类。')}
    <form id="playlistForm">
      <div class="field"><label for="playlistName">歌单名称</label><input id="playlistName" name="name" maxlength="40" value="${escapeHtml(playlist.name)}" required></div>
      <div class="field"><label for="playlistCategory">所属分类</label><select id="playlistCategory" name="categoryId">${categoryOptions(playlist.category_id)}</select></div>
      <div class="modal-actions"><button type="button" class="danger-btn" data-action="delete-playlist" data-id="${playlist.id}">删除歌单</button><button class="primary-btn" type="submit">保存修改</button></div>
    </form>`);
  document.querySelector('#playlistForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await api(`/api/playlists/${playlist.id}`, { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      closeModal(); await refreshBootstrap(); toast('歌单名称与分类已更新');
    } catch (error) { toast(error.message, 'error'); }
  });
}

function openConfirm({ title, description, confirmLabel = '确定', danger = false, onConfirm }) {
  openModal(`${modalHeader(title, description)}<div class="modal-actions"><button class="secondary-btn" data-action="close-modal">取消</button><button class="${danger ? 'danger-btn' : 'primary-btn'}" id="confirmAction">${escapeHtml(confirmLabel)}</button></div>`);
  document.querySelector('#confirmAction').addEventListener('click', async () => {
    try { await onConfirm(); closeModal(); } catch (error) { toast(error.message, 'error'); }
  });
}

function openKnowledge(item) {
  openModal(`${modalHeader(item.type === 'word' ? '歌词单词' : '歌词短语', item.phonetic || '来自当前歌词语境')}
    <div class="knowledge-term">${escapeHtml(item.term)}</div>
    <div class="knowledge-detail"><h4>在歌词里的意思</h4><p>${escapeHtml(item.definition)}</p></div>
    <div class="knowledge-detail"><h4>怎么用</h4><p>${escapeHtml(item.usage)}</p></div>
    <div class="knowledge-detail"><h4>常见搭配</h4><div class="collocation-list">${item.collocations.map((value) => `<span>${escapeHtml(value)}</span>`).join('')}</div></div>
    <div class="knowledge-detail"><h4>例句</h4><p>${escapeHtml(item.example)}</p></div>
    <div class="modal-actions"><button class="secondary-btn" data-action="favorite" data-id="${item.id}" data-enabled="${item.is_favorite ? 'false' : 'true'}">${item.is_favorite ? '取消收藏' : '♡ 收藏'}</button><button class="primary-btn" data-action="practice-item" data-id="${item.id}">去做 5 题</button></div>`, 'knowledge-card');
}

function openProfileModal() {
  const user = state.collections.user;
  openModal(`${modalHeader('编辑用户信息', '这些信息保存在本地数据库中。')}
    <form id="profileForm">
      <div class="field"><label for="profileName">昵称</label><input id="profileName" name="name" maxlength="40" value="${escapeHtml(user.name)}" required></div>
      <div class="field"><label for="profileEmail">邮箱</label><input id="profileEmail" name="email" type="email" maxlength="100" value="${escapeHtml(user.email)}" placeholder="可选"></div>
      <div class="field"><label for="profileLevel">学习目标</label><input id="profileLevel" name="level" maxlength="40" value="${escapeHtml(user.level)}"></div>
      <div class="modal-actions"><button type="button" class="secondary-btn" data-action="close-modal">取消</button><button class="primary-btn" type="submit">保存</button></div>
    </form>`);
  document.querySelector('#profileForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await api('/api/me', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      closeModal(); await refreshBootstrap(); await loadCollections(); render(); toast('用户信息已保存');
    } catch (error) { toast(error.message, 'error'); }
  });
}

function openThemeModal() {
  openModal(`${modalHeader('换一张下班唱片', '三套视觉只是界面偏好，不影响数据。')}
    <div class="theme-grid">${Object.entries(themes).map(([id, theme]) => `<button class="theme-choice ${state.theme === id ? 'active' : ''}" style="--theme-bg:${theme.paper}" data-theme="${id}">${theme.label}</button>`).join('')}</div>`);
}

async function refreshBootstrap() {
  state.bootstrap = await api('/api/bootstrap');
  render();
}

async function loadPractice() {
  state.exerciseQueue = await api('/api/exercises');
  state.exercise = null;
  state.answerFeedback = null;
}

async function loadCollections() { state.collections = await api('/api/me/collections'); }

async function switchView(view, requestedTab) {
  state.view = view;
  state.homeMode = 'library';
  if (view === 'practice') { setLoading('正在整理 5 题练习…'); await loadPractice(); }
  if (view === 'review' || view === 'my') { setLoading('正在读取收藏与错题…'); await loadCollections(); }
  if (requestedTab) state.myTab = requestedTab;
  render();
}

document.addEventListener('click', async (event) => {
  const nav = event.target.closest('[data-nav]');
  if (nav) {
    event.preventDefault();
    try { await switchView(nav.dataset.nav, nav.dataset.myTab); } catch (error) { toast(error.message, 'error'); }
    return;
  }

  const themeButton = event.target.closest('[data-theme]');
  if (themeButton) {
    state.theme = themeButton.dataset.theme;
    localStorage.setItem('afterwork-theme', state.theme);
    applyTheme(); openThemeModal();
    return;
  }

  const tab = event.target.closest('[data-my-tab]');
  if (tab) { state.myTab = tab.dataset.myTab; render(); return; }
  const filter = event.target.closest('[data-category-filter]');
  if (filter) { state.categoryFilter = filter.dataset.categoryFilter; render(); return; }

  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;
  const action = trigger.dataset.action;
  const id = Number(trigger.dataset.id);

  try {
    if (action === 'auth-mode') return renderAuth(trigger.dataset.mode);
    if (action === 'logout') {
      await api('/api/auth/logout', { method: 'POST' });
      state.bootstrap = null;
      state.collections = null;
      state.playlist = null;
      state.track = null;
      renderAuth('login');
      toast('已安全退出登录');
      return;
    }
    if (action === 'close-modal') return closeModal();
    if (action === 'theme') return openThemeModal();
    if (action === 'import') return openImportModal(trigger.dataset.categoryId);
    if (action === 'add-category') return openCategoryModal();
    if (action === 'edit-category') return openCategoryModal(state.bootstrap.categories.find((item) => item.id === id));
    if (action === 'delete-category') {
      const category = state.bootstrap.categories.find((item) => item.id === id);
      return openConfirm({ title: `删除“${category.name}”？`, description: '分类里的歌单会移动到“未分类”，不会删除歌单。', confirmLabel: '删除分类', danger: true, onConfirm: async () => { await api(`/api/categories/${id}`, { method: 'DELETE' }); await refreshBootstrap(); toast('分类已删除，歌单已移到未分类'); } });
    }
    if (action === 'edit-playlist') {
      const playlist = state.bootstrap.categories.flatMap((category) => category.playlists).find((item) => item.id === id);
      return openPlaylistModal(playlist);
    }
    if (action === 'delete-playlist') return openConfirm({ title: '删除这个歌单？', description: '将同时删除本地保存的曲目、学习内容与练习进度，无法撤销。', confirmLabel: '确认删除', danger: true, onConfirm: async () => { await api(`/api/playlists/${id}`, { method: 'DELETE' }); await refreshBootstrap(); toast('歌单已删除'); } });
    if (action === 'load-demo') return openConfirm({ title: '载入功能演示？', description: '这是一首原创占位歌曲，会清楚标记为“非网易云数据”，仅用于体验歌词点击、收藏和 5 题通关。', confirmLabel: '载入明确演示', onConfirm: async () => { await api('/api/demo', { method: 'POST' }); await refreshBootstrap(); toast('已载入明确标记的功能演示'); } });
    if (action === 'open-playlist') { setLoading('正在打开歌单…'); state.playlist = await api(`/api/playlists/${id}`); state.homeMode = 'playlist'; return render(); }
    if (action === 'back-home') { state.homeMode = 'library'; state.playlist = null; return render(); }
    if (action === 'open-track') { setLoading('正在展开歌词…'); state.track = await api(`/api/tracks/${id}`); state.homeMode = 'lyrics'; return render(); }
    if (action === 'sync-lyrics') {
      trigger.disabled = true;
      trigger.textContent = '正在同步…';
      const result = await api(`/api/tracks/${id}/sync-lyrics`, { method: 'POST' });
      state.track = result.track;
      render();
      toast(`已同步 ${result.lyricCount} 句歌词，生成 ${result.knowledgeCount} 个学习点`);
      return;
    }
    if (action === 'back-playlist') { state.homeMode = 'playlist'; state.track = null; return render(); }
    if (action === 'knowledge') return openKnowledge(state.track.knowledgeItems.find((item) => item.id === id));
    if (action === 'favorite') {
      const enabled = trigger.dataset.enabled === 'true';
      await api(`/api/favorites/${id}`, { method: enabled ? 'POST' : 'DELETE' });
      const item = state.track?.knowledgeItems.find((entry) => entry.id === id);
      if (item) item.is_favorite = enabled ? 1 : 0;
      closeModal(); toast(enabled ? '已收藏到“我的”' : '已取消收藏');
      return;
    }
    if (action === 'practice-item' || action === 'open-exercise') {
      closeModal(); state.view = 'practice'; setLoading('正在准备固定 5 题…'); state.exercise = await api(`/api/exercises/items/${id}`); state.answerFeedback = null; return render();
    }
    if (action === 'back-practice') { await loadPractice(); return render(); }
    if (action === 'answer') {
      const questionId = Number(trigger.dataset.questionId);
      const selectedIndex = Number(trigger.dataset.index);
      const result = await api(`/api/exercises/questions/${questionId}/answer`, { method: 'POST', body: JSON.stringify({ selectedIndex }) });
      state.exercise.progress = { ...state.exercise.progress, answered_count: result.progress.answeredCount, correct_count: result.progress.correctCount, passed: result.progress.passed ? 1 : 0 };
      const question = state.exercise.questions.find((item) => item.id === questionId);
      question.selected_index = selectedIndex;
      question.is_correct = result.correct ? 1 : 0;
      state.answerFeedback = { ...result, questionId, selectedIndex };
      return render();
    }
    if (action === 'next-question') { state.answerFeedback = null; return render(); }
    if (action === 'reset-exercise') return openConfirm({ title: '主动重练这 5 题？', description: '会清除这个知识点的作答进度；错题本记录仍保留，除非你单独标记已掌握。', confirmLabel: '重新开始', onConfirm: async () => { await api(`/api/exercises/items/${id}`, { method: 'DELETE' }); state.exercise = await api(`/api/exercises/items/${id}`); state.answerFeedback = null; render(); } });
    if (action === 'resolve-wrong') { await api(`/api/wrong-questions/${id}/resolve`, { method: 'POST' }); await refreshBootstrap(); await loadCollections(); render(); toast('已从待复习错题中移除'); return; }
    if (action === 'edit-profile') return openProfileModal();
  } catch (error) {
    toast(error.message, 'error');
  }
});

document.addEventListener('submit', async (event) => {
  if (event.target.id !== 'authForm') return;
  event.preventDefault();
  const form = event.target;
  const button = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector('#authError');
  const mode = form.dataset.mode;
  button.disabled = true;
  button.textContent = mode === 'register' ? '正在创建账户…' : '正在登录…';
  errorBox.innerHTML = '';
  try {
    const values = Object.fromEntries(new FormData(form));
    await api(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify(values) });
    state.bootstrap = await api('/api/bootstrap');
    state.view = 'home';
    state.homeMode = 'library';
    render();
    toast(mode === 'register' ? '账户已创建，原有本地数据已保留' : '登录成功');
  } catch (error) {
    errorBox.innerHTML = `<p class="form-error"><strong>${escapeHtml(error.message)}</strong></p>`;
  } finally {
    button.disabled = false;
    button.textContent = mode === 'register' ? '注册并进入' : '登录';
  }
});

document.addEventListener('keydown', async (event) => {
  if (event.key === 'Escape' && modalRoot.innerHTML) closeModal();
  const track = event.target.closest?.('.track-card');
  if (track && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault(); track.querySelector('[data-action="open-track"]')?.click();
    if (!track.querySelector('[data-action="open-track"]')) {
      try { setLoading('正在展开歌词…'); state.track = await api(`/api/tracks/${track.dataset.id}`); state.homeMode = 'lyrics'; render(); } catch (error) { toast(error.message, 'error'); }
    }
  }
});

(async function init() {
  applyTheme();
  try {
    const auth = await api('/api/auth/status');
    state.registrationEnabled = auth.registrationEnabled !== false;
    if (!auth.authenticated) return renderAuth('login');
    state.bootstrap = await api('/api/bootstrap');
    return render();
  } catch (error) {
    app.innerHTML = `<section class="loading-state"><div class="logo-sticker">下班<br>说</div><h2>后端还没有启动</h2><p>${escapeHtml(error.message)}</p><p><code>npm start</code> 后刷新此页面。</p></section>`;
  }
})();
