# AGENTS.md

## 项目目标

这是一个面向初中生、优先适配 iPhone 和 iPad 的中国省级行政区知识卡 PWA。
项目使用 React、TypeScript、Vite、vite-plugin-pwa 和 Vitest，不使用后端。

## 环境与验证

Node.js 版本由 `.nvmrc` 固定。执行 Node/npm 命令前，如果 shell 尚未加载 nvm：

```bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
nvm use
```

完成改动前至少运行：

```bash
npm run typecheck
npm test
npm run build
```

## 架构约束

- 静态知识数据放在 `src/data`，不得混入学习状态。
- 领域类型和纯业务逻辑放在 `src/domain`，不得依赖 React 或浏览器存储。
- 学习进度仅保存在本机，并使用带 `schemaVersion` 的数据格式。
- 出题、时间计算和复习调度必须写成可注入随机源或固定时间的纯函数。
- 普通 CSS 按职责分层；不要引入 CSS-in-JS。
- 未经明确决策，不添加路由、状态管理、UI 组件、日期或 IndexedDB 封装库。
- 依赖数量保持最少；新增依赖前说明其必要性。

## 行政区数据规则

- 数据口径固定为 34 个省级行政区：23 省、5 自治区、4 直辖市、2 特别行政区。
- 数据字段为 `id`、`name`、`abbreviations`、`capital`、`category`。
- `abbreviations` 始终为数组，多简称不得拆成多条行政区数据。
- `capital` 在用户界面统一标记为“省级行政中心”。
- 修改 `regions.json` 时必须同步运行数据校验测试。
- ID、名称或简称出现冲突时不得静默选择，必须在校验或业务规则中明确处理。

## 当前阶段

阶段四已实现：

- 68 个“行政区 × 知识字段”共享知识单元
- 5 级 Leitner 调度和本地日历日计算
- 带 `schemaVersion` 的 localStorage 长期进度
- 到期、未学习、额外练习三级选题优先级
- 基础 10 题与错题轮末重练的分离统计
- 首页长期学习摘要
- 带双层版本号和 `appId` 的 JSON 进度备份
- 1 MB 上限、完整校验、导入预览和二次确认
- 先写入后更新内存、写入失败回滚旧值的安全覆盖

基础题可以改变 Leitner 等级；同轮重练只更新统计和最近学习时间，不得再次改变
等级或到期日。所有存储访问必须继续集中在 `src/storage`。

导入只允许完整覆盖，不得自动合并。解析和校验必须复用
`validateProgressDocument`，确认前不得写入进度。

在后续阶段得到明确批准前，不要加入最终 PWA 图标、完整离线验收、远程发布或
云同步。
