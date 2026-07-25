# 知识卡

面向初中生的中国省级行政区知识卡 PWA。应用以 iPhone 和 iPad 为主要设备，
不使用后端、账号或云数据库，学习进度保存在本机。

当前完成阶段四：在长期进度基础上，已经实现 JSON 备份导出、完整校验、导入
预览、二次确认和失败回滚。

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
└── items: Record<知识单元ID, ProgressItem>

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

基础 manifest 和 Service Worker 由 `vite-plugin-pwa` 生成。当前阶段会预缓存构建
产物，但尚未添加最终的 192、512、maskable 和 Apple Touch 图标，也未完成
iOS 真机离线验收。

应用名称、GitHub Pages 仓库名、Vite base、PWA scope 和 start URL 集中定义在
`app.config.ts`。如果仓库改名，只需要修改该文件中的 `repositoryName`。

## GitHub Pages

`.github/workflows/deploy-pages.yml` 会在 `main` 分支推送后：

1. 使用 `.nvmrc` 指定的 Node.js 版本执行 `npm ci`
2. 运行类型检查和测试
3. 创建生产构建
4. 上传并部署 `dist`

首次部署前，需要在 GitHub 仓库设置中把 Pages 的 Source 设为 GitHub Actions。
本项目没有执行 GitHub 登录、创建远程仓库或推送。

## 阶段边界

阶段四不包含智能合并、最终 PWA 图标、完整离线/iOS验收、远程仓库或云同步。
后续阶段再完成最终视觉资产和 PWA 真机验收。
