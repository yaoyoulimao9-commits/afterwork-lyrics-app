# 下班说 v5

一款面向打工人的“网易云歌单 / 单曲驱动英语学习”全栈应用。导入自己的音乐，按风格分类，逐句阅读官方歌词；点击歌词中的单词或短语查看中文释义、用法、搭配和例句，再完成固定 5 道练习题。

## 已实现

- 网易云歌单与单曲导入：接受分享链接或 ID，只在官方接口真实返回成功后写入。
- 官方歌词同步：歌单导入默认同步前 20 首，单曲导入立即同步；未同步歌曲可在歌词页一键补同步。
- 全词歌词学习：每个英文单词都可点击，并自动识别常用短语；支持释义、词性、音标、用法、搭配与例句。
- 边听边学：歌词时间轴跟随播放高亮，可从某句跳播，支持 0.75× / 1× / 1.25× 语速；版权受限时明确提示并提供网易云打开入口。
- 多类收藏与打卡：按动词、名词、形容词、副词、介词、代词、连词、短语和句子分类，支持整句收藏与每日打卡。
- 单词发音：使用浏览器的英语语音合成，可切换美音 / 英音。
- 歌单分类：新建、重命名、删除分类；歌单可重命名、移动分类和删除。
- 固定练习：每个知识点恰好 5 题，每题只计一次，完成后显示通过，不再无限循环。
- 我的：词性 / 短语 / 句子收藏分类、当日打卡、错题、账户资料与学习统计。
- 登录与数据隔离：邮箱密码注册 / 登录，密码使用加盐 `scrypt` 摘要，浏览器使用 HttpOnly 会话 Cookie。
- Capacitor App 基础：已生成 Android 原生工程，支持首次配置 HTTPS 后端、移动端 Bearer 会话、原生偏好存储、触感反馈、状态栏 / 启动画面与系统媒体会话。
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

## Capacitor 移动端

当前仓库已经包含 `android/` 工程。App 内的界面会打包进安装包，账户、歌单、歌词、收藏和练习数据继续由公开部署的 Node/SQLite 后端保存。

首次打开 App 会要求填写后端 HTTPS 地址；验证 `/api/health` 成功后进入登录页。不要把 Cloudflare Quick Tunnel 的临时地址当作正式地址，发布测试包前应先部署一个稳定 HTTPS 域名。

### Android

先安装 Android Studio 2025.2.1 或更高版本，并在 SDK Manager 安装 Android SDK 36；Android Studio 会附带合适的 JDK。若使用命令行构建，请确保 `JAVA_HOME`、`ANDROID_HOME` 可用。然后运行：

```powershell
npm install
npm run mobile:sync
npm run android:open
```

在 Android Studio 中选择真机或模拟器运行。每次修改 `public/` 后先执行 `npm run mobile:sync`，再重新构建。

### iOS

iOS 工程需要在 macOS + Xcode 26.0 或更高版本上生成和签名：

```bash
npm install
npm run ios:add
npm run ios:open
```

### App 播放能力边界

可公开播放的直链会直接在 App 的歌词页播放，并接入系统媒体会话的播放、暂停和跳转控制。Capacitor 只改变运行容器，不会获得网易云会员或版权授权；网易云返回 404、`playFlag: false` 或无试听权限的歌曲，封装成 APK/IPA 后仍然不能播放。原生 `AfterworkAudio` 桥接接口已经预留，下一阶段可接 Android Media3 和 iOS AVPlayer，用于锁屏控制、后台播放和音频焦点管理。

### 安装完整离线英汉词典（推荐）

项目内置了小型语境词典作为降级方案；要让大部分歌词单词都显示更准确的中文释义、音标和词性，可一次性安装 ECDICT：

```powershell
npm run dictionary
```

词典数据只保存在本机 `data/ecdict.sqlite`，已被 Git 忽略，不会提交到公开仓库。安装后重启后端即可自动载入。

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
- 浏览器会话通过 HttpOnly、SameSite=Lax Cookie 下发；Capacitor 客户端使用 HTTPS Bearer 会话，数据库始终只保存令牌的 SHA-256 摘要。
- 当前 App 原型把会话令牌保存在 Capacitor Preferences。上架前应换成 iOS Keychain / Android Keystore，并加入令牌轮换、撤销和设备管理。
- App 只保存后端地址与自身会话，不会把网易云 AppSecret、PrivateKey 或登录凭据打进安装包。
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
- `POST /api/tracks/:id/knowledge`
- `GET /api/tracks/:id/playback`
- `GET /api/knowledge/:itemId`
- `POST/DELETE /api/favorites/:itemId`
- `POST/DELETE /api/checkins/:itemId`
- `GET /api/exercises`、`GET/DELETE /api/exercises/items/:itemId`
- `POST /api/exercises/questions/:questionId/answer`
- `GET /api/me/collections`、`PATCH /api/me`

## 验证

语法检查：

```powershell
npm run check
npm run mobile:sync
npm run mobile:doctor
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
