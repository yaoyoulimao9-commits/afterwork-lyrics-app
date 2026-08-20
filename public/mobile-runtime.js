(function createMobileRuntime(global) {
  const core = global.capacitorExports || {};
  const capacitor = core.Capacitor || global.Capacitor || {};
  const preferences = global.capacitorPreferences?.Preferences;
  const nativeApp = global.capacitorApp?.App;
  const haptics = global.capacitorHaptics?.Haptics;
  const statusBar = global.capacitorStatusBar?.StatusBar;
  const splashScreen = global.capacitorSplashScreen?.SplashScreen;
  const nativeAudio = core.registerPlugin ? core.registerPlugin('AfterworkAudio') : null;

  const API_BASE_KEY = 'afterwork.apiBase';
  const SESSION_KEY = 'afterwork.sessionToken';
  const isNative = Boolean(capacitor.isNativePlatform?.());
  const platform = capacitor.getPlatform?.() || 'web';
  let apiBase = '';
  let sessionToken = '';

  function normalizeApiBase(value) {
    const raw = String(value || '').trim().replace(/\/+$/, '');
    if (!raw) return '';
    let parsed;
    try { parsed = new URL(raw); } catch { throw new Error('请输入完整的网址，例如 https://api.example.com'); }
    const localDevelopment = ['localhost', '127.0.0.1', '10.0.2.2'].includes(parsed.hostname);
    if (parsed.protocol !== 'https:' && !localDevelopment) throw new Error('移动端服务器必须使用 HTTPS');
    return parsed.origin + parsed.pathname.replace(/\/$/, '');
  }

  async function readPreference(key) {
    if (!isNative || !preferences) return '';
    const result = await preferences.get({ key });
    return result.value || '';
  }

  async function writePreference(key, value) {
    if (!isNative || !preferences) return;
    if (value) await preferences.set({ key, value });
    else await preferences.remove({ key });
  }

  async function initialize() {
    if (isNative) {
      apiBase = normalizeApiBase(await readPreference(API_BASE_KEY));
      sessionToken = await readPreference(SESSION_KEY);
      document.documentElement.classList.add('capacitor-app', `capacitor-${platform}`);
      try { await statusBar?.setStyle({ style: 'DARK' }); } catch {}
      try { await splashScreen?.hide(); } catch {}
    }
    return snapshot();
  }

  function snapshot() {
    return { isNative, platform, apiBase, hasApiBase: Boolean(apiBase), hasSession: Boolean(sessionToken) };
  }

  function apiUrl(path) {
    if (/^https?:\/\//i.test(path)) return path;
    return apiBase ? `${apiBase}${path.startsWith('/') ? path : `/${path}`}` : path;
  }

  function requestHeaders() {
    return {
      ...(isNative ? { 'X-Afterwork-Client': 'capacitor' } : {}),
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    };
  }

  async function setApiBase(value) {
    apiBase = normalizeApiBase(value);
    await writePreference(API_BASE_KEY, apiBase);
    return snapshot();
  }

  async function setSessionToken(value) {
    sessionToken = String(value || '');
    await writePreference(SESSION_KEY, sessionToken);
    return snapshot();
  }

  async function clearSessionToken() {
    return setSessionToken('');
  }

  async function impact(style = 'Light') {
    if (!isNative || !haptics) return;
    try { await haptics.impact({ style: String(style).toUpperCase() }); } catch {}
  }

  function supportsNativeAudio() {
    return Boolean(isNative && nativeAudio && capacitor.isPluginAvailable?.('AfterworkAudio'));
  }

  function onBackButton(callback) {
    if (!isNative || !nativeApp) return Promise.resolve({ remove() {} });
    return nativeApp.addListener('backButton', callback);
  }

  async function exitApp() {
    if (isNative && nativeApp) await nativeApp.exitApp();
  }

  const ready = initialize();
  global.AfterworkNative = {
    ready,
    snapshot,
    apiUrl,
    requestHeaders,
    setApiBase,
    setSessionToken,
    clearSessionToken,
    impact,
    onBackButton,
    exitApp,
    supportsNativeAudio,
    nativeAudio,
  };
})(window);
