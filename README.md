# 下班说 v3

一款面向打工人的“网易云歌单 / 单曲驱动英语学习”全栈应用。导入自己的音乐，按风格分类，逐句阅读官方歌词；点击歌词中的单词或短语查看中文释义、用法、搭配和例句，再完成固定 5 道练习题。

## 已实现

- 网易云歌单与单曲导入：接受分享链接或 ID，只在官方接口真实返回成功后写入。
- 官方歌词同步：歌单导入默认同步前 20 首，单曲导入立即同步；未同步歌曲可在歌词页一键补同步。
- 歌词学习：LRC 时间轴解析、翻译行对齐、可点击的高频单词 / 短语知识卡。
- 歌单分类：新建、重命名、删除分类；歌单可重命名、移动分类和删除。
- 固定练习：每个知识点恰好 5 题，每题只计一次，完成后显示通过，不再无限循环。
- 我的：收藏单词、收藏短语、错题、账户资料与学习统计。
- 登录与数据隔离：邮箱密码注册 / 登录，密码使用加盐 `scrypt` 摘要，浏览器使用 HttpOnly 会话 Cookie。
- 数据持久化：Node.js HTTP API + 内置 SQLite，默认数据库为 `data/afterwork-lyrics.sqlite`。
- 美漫唱片视觉：移动端与桌面端自适应，提供夜班霓虹、抹茶休息、粉红电台三套主题。

## 本地启动

需要 Node.js 22 或更高版本。

```powershell
cd D:\CODEX\英语\afterwork-lyrics-app
npm install
npm start
```

也可直接运行：

```powershell
.\start.ps1
```

浏览器打开 <http://127.0.0.1:4173>。首次进入请选择“创建账户”；首次注册会保留并归入当前已有的本地歌单、收藏和练习数据。

## 网易云官方连接器

项目使用网易云官方 `@music163/ncm-cli`，不保存账号 Cookie，也不调用未授权的第三方音乐接口。

1. 在网易云音乐开放平台创建应用，准备完整 App ID 与 Private Key。
2. 在项目目录运行 `.\configure-ncm.ps1`，按提示完成配置和扫码登录。
3. 将 `.env.example` 复制为 `.env`，设置：

```dotenv
APP_PORT=4173
NCM_ENABLED=true
NCM_AUTO_LYRIC_LIMIT=20
```

4. 重启后端。

### 为什么单曲需要先加入歌单

公开分享链接中是原始数字 ID，而当前官方 CLI 的歌词命令需要登录账号返回的加密歌曲 ID。应用会在你“创建 / 收藏”的歌单中查找对应歌曲并转换 ID；因此导入单曲前，请先把它加入任一自己的网易云歌单。

### 歌词为空时怎么处理

进入歌曲后点击“同步官方歌词”。如果仍为空，通常是纯音乐、版权限制或网易云没有返回可用歌词；应用不会用其他歌曲或 AI 编造歌词替代。

## 账户与安全

- 密码只保存随机盐值与 `scrypt` 摘要，API 不返回密码字段。
- 会话令牌只通过 HttpOnly、SameSite=Lax Cookie 下发，数据库只保存令牌的 SHA-256 摘要。
- `.env`、`.secrets/`、SQLite 数据库、日志与验收截图均已加入 `.gitignore`。
- 上线部署时应使用 HTTPS，并为登录接口增加反向代理限流、备份和数据导出 / 删除能力。

## 主要 API

- `GET /api/auth/status`
- `POST /api/auth/register`、`POST /api/auth/login`、`POST /api/auth/logout`
- `GET /api/bootstrap`
- `POST /api/categories`、`PATCH/DELETE /api/categories/:id`
- `POST /api/playlists/import/netease`
- `POST /api/songs/import/netease`
- `PATCH/DELETE /api/playlists/:id`
- `GET /api/tracks/:id`
- `POST /api/tracks/:id/sync-lyrics`
- `POST/DELETE /api/favorites/:itemId`
- `GET /api/exercises`、`GET/DELETE /api/exercises/items/:itemId`
- `POST /api/exercises/questions/:questionId/answer`
- `GET /api/me/collections`、`PATCH /api/me`

## 验证

语法检查：

```powershell
npm run check
```

浏览器验收脚本 `scripts/browser-smoke.js` 只应连接一次性测试数据库：

```powershell
$env:SMOKE_ALLOW_REGISTER='true'
$env:SMOKE_URL='http://127.0.0.1:4174'
node scripts/browser-smoke.js
```

验收覆盖移动端无横向溢出、注册、退出 / 重新登录、歌单 / 单曲导入入口、演示歌词、知识卡、练习和“我的”。

## 版权边界

歌词来自用户授权登录后的网易云官方接口。公开部署前仍需确认歌词展示及基于歌词生成教学内容的授权范围；“用于学习”不自动等于可以公开分发歌词全文。

