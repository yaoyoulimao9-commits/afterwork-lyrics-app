const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  if (process.env.SMOKE_ALLOW_REGISTER !== 'true') {
    throw new Error('Browser smoke test requires SMOKE_ALLOW_REGISTER=true and a disposable database.');
  }
  const baseUrl = process.env.SMOKE_URL || 'http://127.0.0.1:4174';
  const email = `qa-${Date.now()}@example.com`;
  const password = 'browser-qa-pass-123';
  const artifactDir = path.join(__dirname, '..', '.artifacts');
  fs.mkdirSync(artifactDir, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  });
  const page = await browser.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.locator('.auth-screen').waitFor();
  await page.screenshot({ path: path.join(artifactDir, 'auth-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: /创建账户/ }).click();
  await page.getByLabel('昵称').fill('浏览器验收用户');
  await page.getByLabel('邮箱').fill(email);
  await page.getByLabel('密码').fill(password);
  await page.getByRole('button', { name: '注册并进入' }).click();
  await page.locator('.hero h2').waitFor();
  const homeTitle = await page.locator('.hero h2').innerText();
  await page.getByRole('button', { name: /导入歌单/ }).first().click();
  const importTitle = await page.locator('.modal-head h2').innerText();
  await page.getByRole('button', { name: '关闭' }).click();
  await page.getByRole('button', { name: /载入功能演示/ }).click();
  await page.getByRole('button', { name: /载入明确演示/ }).click();
  await page.locator('.playlist-card').waitFor();
  await page.getByRole('button', { name: /练习/ }).click();
  await page.waitForLoadState('networkidle');
  const practiceTitle = await page.locator('.page-heading h2').innerText();
  await page.getByRole('button', { name: /我的/ }).click();
  await page.waitForLoadState('networkidle');
  const myName = await page.locator('.profile-card h2').innerText();
  await page.getByRole('button', { name: /首页/ }).click();
  await page.locator('.playlist-card .round-play').first().click();
  const playlistTitle = await page.locator('.page-heading h2').innerText();
  await page.locator('.track-card').first().click();
  await page.locator('.lyric-line').first().waitFor();
  const lyricLineCount = await page.locator('.lyric-line').count();
  await page.locator('.lyric-term').first().click();
  const knowledgeTerm = await page.locator('.knowledge-term').innerText();
  await page.getByRole('button', { name: '关闭' }).click();
  const layout = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bottomNavVisible: getComputedStyle(document.querySelector('.bottom-nav')).display !== 'none',
  }));
  const result = {
    title: await page.title(),
    homeTitle,
    importTitle,
    practiceTitle,
    myName,
    playlistTitle,
    lyricLineCount,
    knowledgeTerm,
    bodyTextLength: (await page.locator('body').innerText()).length,
    layout,
    errors,
  };
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(artifactDir, 'home-desktop.png'), fullPage: true });
  await page.getByRole('button', { name: /我的/ }).click();
  await page.getByRole('button', { name: /用户信息/ }).click();
  await page.getByRole('button', { name: '退出登录' }).click();
  await page.locator('.auth-screen').waitFor();
  await page.getByLabel('邮箱').fill(email);
  await page.getByLabel('密码').fill(password);
  await page.getByRole('button', { name: '登录' }).click();
  await page.locator('.hero h2').waitFor();
  result.reloginWorked = true;
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  if (errors.length) process.exitCode = 1;
})();
