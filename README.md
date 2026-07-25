# 知识卡

面向初中生的中国省级行政区知识卡 PWA。应用以 iPhone 和 iPad 为主要设备，
不使用后端、账号或云数据库，学习进度保存在本机。

当前完成阶段六发布配置：在学习、长期进度和 JSON 备份基础上，已经完善正式
PWA、GitHub Pages 自动部署、安装及离线验收说明。答题时还可以把已经熟练的
知识单元标记为“太简单了”，以后跳过，并随时在首页恢复。

生产地址：

<https://jacksunshinechina.github.io/knowledge-cards-pwa/>

本应用只用于学习中国省级行政区的简称和省级行政中心，不是通用教育平台。仓库
和示例内容不包含学生姓名、学校或真实成绩信息。

## 开发环境

- Node.js 24.18.0（见 `.nvmrc`）
- npm 11.16.0 或兼容版本

使用 nvm 时：

```bash
nvm use
npm ci
```

常用命令：

```bash
npm run dev
npm run typecheck
npm test
npm run build
npm run preview
```

本地访问 Vite 输出的地址时需要注意，本项目的 base path 当前固定为
`/knowledge-cards-pwa/`。

## 数据口径

`src/data/regions.json` 保存 34 个省级行政区的静态知识数据：

- 23 个省，包括台湾省
- 5 个自治区
- 4 个直辖市
- 2 个特别行政区

每条数据包含：

```text
id
name
abbreviations[]
capital
category
```

`capital` 在界面中统一表示“省级行政中心”。多简称保存在同一个数组中，例如
四川省为 `["川", "蜀"]`。静态知识数据不包含任何学习状态。

`src/data/validateRegions.ts` 会检查：

- 数据恰好为 34 条
- ID 和名称唯一
- 必填字段完整
- 类别有效
- 简称数组非空、元素有效且内部不重复
- 跨行政区简称冲突会被列出并判定为校验失败

应用加载数据时会执行同一套校验，Vitest 也覆盖正常数据和主要失败分支。

## 目录

```text
src/
├── app/       应用入口、页面状态和基础样式
├── components/ 首页、答题、知识卡和结果组件
├── data/      静态行政区数据、加载入口和数据校验
├── domain/    知识单元、出题、调度、统计等纯函数及测试
├── storage/   localStorage、备份文件和安全覆盖适配
└── styles/    全局样式变量与基础样式
```

### 基础学习闭环

`src/domain/quiz.ts` 实现不依赖 React 或浏览器 API 的纯出题逻辑：

- 行政区名称 → 简称
- 行政区名称 → 省级行政中心
- 简称 → 行政区名称
- 省级行政中心 → 行政区名称

每题从不同答案文本中抽取三个干扰项，再把正确答案与干扰项随机排序。随机数
生成器可注入，因此测试能够固定并复现题目。多简称作为一个选项显示；反向题
会把每个常见简称作为独立候选。省级行政中心存在多个归属时，不生成有歧义的
反向题。

默认一轮 10 题，四种题型数量差不超过 1，并确保同一轮不重复同一个
“行政区 × 知识字段”。

## 长期进度与复习

每个行政区对应 `abbreviation` 和 `capital` 两个知识单元，共 68 个。正向题和
反向题共享同一个知识单元，稳定 ID 格式为：

```text
regionId:field
```

Leitner 等级为 1 至 5，对应复习间隔为 1、3、7、14、30 个本地日历日。
基础题答对时升级一级，答错时回到第 1 级；最高等级保持第 5 级。错题在基础
10 题之后重练。重练会更新答题次数和最近学习时间，但不再次改变等级或到期日，
避免同一知识点在几分钟内连续升级。

“太简单了”同样按稳定知识单元 ID 记录。标记后，该知识单元的正向题、反向题、
到期复习、额外练习和错题重练都会统一过滤；恢复时保留原来的 Leitner 等级、
到期日和答题次数。首页掌握度以当前参与学习的知识单元为分母，并单独显示总数、
参与数和已过滤数。

基础题按以下优先级选择：

1. 已到期知识点
2. 从未学习的知识点
3. 尚未到期的额外练习知识点

结果页的主要正确率只统计基础题，重练题数和重新答对项单独显示。

### 持久化格式

本地存储 key 为 `knowledge-cards:progress:v1`，文档结构为：

```text
ProgressDocument
├── schemaVersion: 1
├── updatedAt: ISO字符串
├── items: Record<知识单元ID, ProgressItem>
└── tooEasyUnitIds: 知识单元ID数组

ProgressItem
├── regionId
├── field
├── level
├── dueAt
├── correctCount
├── incorrectCount
├── lastStudiedAt
└── firstStudiedAt
```

读取时会校验版本、行政区 ID、知识字段、等级、计数和所有日期。损坏或不支持的
数据不会进入运行状态，也不会被自动删除或覆盖；应用会回退为空进度并继续学习。
本地存储不可用或写入失败时，应用显示非阻断提示并继续保留本轮内存状态。
旧版进度或备份没有 `tooEasyUnitIds` 时会按空数组读取；未知知识单元 ID 会被
安全忽略。过滤状态仍只保存在本机，不上传到 GitHub 或任何服务器。

## 备份与恢复

首页“备份与恢复”区域可以导出或完整覆盖长期进度。备份不会包含教材数据、本轮
题目、已选答案或错题重练队列。

备份文件结构：

```text
ProgressBackup
├── schemaVersion: 1
├── appId: "knowledge-cards-pwa"
├── exportedAt: ISO字符串
└── progress: ProgressDocument
```

文件名格式为：

```text
knowledge-cards-progress-YYYY-MM-DD-HHmm.json
```

文件使用 UTF-8 JSON 和两空格缩进，大小上限为 1 MB。导入时依次检查 JSON、
备份版本、`appId`、导出时间、危险对象键和完整 `ProgressDocument`。任何一项
失败都会拒绝整份文件，不会部分导入。

校验成功后只显示预览，不立即修改数据。用户确认覆盖时，应用先保存新进度并
回读校验；只有成功才更新 React 状态。写入失败会尝试恢复原 localStorage
字符串，并继续显示旧的内存进度。

## PWA

manifest 和 Service Worker 由 `vite-plugin-pwa` 生成。应用使用本地资源，不依赖
远程字体、CDN、分析服务或第三方接口。生产构建会预缓存应用外壳、静态教材数据
所在的 JavaScript、样式、manifest 和正式图标。

正式图标使用蓝绿色背景、叠放知识卡和复习循环符号，不含小字号文字，重要图形
位于 maskable 安全区域内。实际安装使用以下 PNG：

```text
public/icons/app-icon-192.png
public/icons/app-icon-512.png
public/icons/app-icon-maskable-512.png
public/icons/apple-touch-icon.png
public/icons/favicon-48.png
```

高分辨率母版保存在 `design/app-icon-source.png`。执行以下命令可以在不安装图像
处理依赖的情况下重新生成各尺寸图标：

```bash
node scripts/generate-pwa-icons.mjs
```

Service Worker 使用 `prompt` 更新模式。首次缓存完成不会显示新版本提示；发现
等待中的新版本后，页面才会显示“发现新版本”。选择“稍后”不会刷新当前页面；
选择“立即更新”后才会通知新 Service Worker 激活，并由插件在取得控制权时刷新
一次。页面侧会锁定重复更新请求，更新失败也不会影响旧版本继续使用。

应用名称、GitHub Pages 仓库名、Vite base、PWA scope 和 start URL 集中定义在
`app.config.ts`。如果仓库改名，只需要修改该文件中的 `repositoryName`。

### 安装到设备

首页“备份与恢复”之后提供折叠式安装说明：

- iPhone/iPad 使用 Safari 的分享菜单选择“添加到主屏幕”
- 电脑 Chrome/Edge 使用地址栏安装图标或浏览器菜单

iOS 不支持网页直接触发安装，因此应用不会显示无效的“立即安装”按钮。

### 生产预览与离线检查

开发模式不代表完整 PWA 行为。必须先创建生产构建，再启动预览：

```bash
npm run build
npm run preview
```

默认访问地址为：

```text
http://localhost:4173/knowledge-cards-pwa/
```

`npm run build` 会自动执行 `scripts/verify-pwa-build.mjs`，检查 manifest、Service
Worker、图标尺寸、关键预缓存资源、34 条行政区数据，以及意外的临时 Vite 图标、
远程字体或 CDN 引用。

在浏览器开发者工具的 Application（应用）区域继续检查：

1. Manifest 名称、启动路径和全部图标正常加载。
2. Service Worker 已注册，Cache Storage 中包含应用外壳和构建资源。
3. 保持在线并完整打开应用一次。
4. 在开发者工具中切换为 Offline，然后刷新或重新打开应用。
5. 离线开始并完成一轮练习，刷新后确认进度仍存在。
6. 离线标记“太简单了”，刷新后确认仍被过滤，并测试单项及全部恢复。
7. 离线导出 JSON，确认导入预览显示过滤数量，再重新选择文件完成导入预览。
8. 恢复在线，确认显示“网络已恢复”且进度仍存在。

验证更新提示时，先让浏览器控制生产构建 A；保留页面并创建包含一项安全界面
改动的生产构建 B，重新加载或在 Service Worker 面板执行 Update。应出现“发现
新版本”。先验证“稍后”不会刷新或打断练习，再重新触发并验证“立即更新”只刷新
一次，刷新后长期进度不变。

Service Worker 缓存保存程序文件，`localStorage` 保存学习进度，两者不是同一类
数据。更新或替换程序缓存不会清除学习进度；但清除浏览器的全部网站数据可能同时
删除进度，建议定期使用首页的备份功能导出 JSON。

### iPhone 和 iPad 真机验收

部署后分别在 iPhone 和 iPad 上检查：

1. 使用 Safari 在线打开生产地址，确认页面和图标正常。
2. 通过分享菜单添加到主屏幕，确认名称为“知识卡”。
3. 从主屏幕启动，确认 standalone 模式和安全区布局正常。
4. 分别在竖屏和横屏完成一轮学习，确认页面不溢出。
5. 完全关闭再打开，确认学习进度仍存在。
6. 在线完整打开一次后开启飞行模式，再从主屏幕启动。
7. 离线完成学习并确认进度可以继续保存。
8. 离线导出 JSON，并选择本机备份进入导入预览。
9. 恢复网络，确认网络恢复提示和离线进度正常。
10. 新版本发布后检查“稍后”和“立即更新”，确认进度不丢失且没有刷新循环。

## GitHub Pages

`.github/workflows/deploy-pages.yml` 会在 `main` 分支推送后：

1. 使用 `.nvmrc` 指定的 Node.js 版本执行 `npm ci`
2. 运行类型检查和测试
3. 创建生产构建
4. 上传并部署 `dist`

Pages 发布源使用 GitHub Actions，不提交 `dist`，也不创建 `gh-pages` 分支。
工作流只使用 `contents: read`、`pages: write` 和 `id-token: write` 权限。

## 隐私与本地数据

- 学习进度只保存在当前设备的 `localStorage`。
- Service Worker 只缓存应用程序资源，不读取或上传学习进度。
- GitHub Pages 不接收学习进度，导入的 JSON 也不会自动上传。
- 仓库不包含真实学习进度备份、分析代码、广告、账号或云同步。
- 清除浏览器网站数据或卸载 PWA 可能导致进度丢失，建议定期导出 JSON。
- `knowledge-cards-progress-*.json` 已加入 `.gitignore`，避免误提交本地备份。

## 阶段边界

阶段六只发布现有应用并完成可自动执行的生产检查。iPhone/iPad 主屏幕安装、
安全区、横竖屏和飞行模式仍需用户在真实设备上验收。智能合并、账号、后端、
分析、广告和云同步不在项目范围内。
