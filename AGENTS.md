# AGENTS.md

## 项目

Vocabulary Matrix V1.0，当前处于 M2-D3 前端原型阶段。

- 仓库：`Amumu48168/vocabulary-matrix`
- 稳定基线：`v0.9.0` / `main`
- 当前开发分支：`v1.0-dev`
- 当前任务入口：GitHub Issue `#3`
- 学习中心：`/v1/learning`
- 个人词库：`/v1/vocabulary`
- 笔记本：`/v1/notebooks`
- V0.9 入口：`/home`

D1、D2 已获产品负责人有条件通过；D3 先完成 D2 遗留修复，再实现学习、复习、统计与历史原型。D3 已按 Issue #3 定向复核完成衰减刷新、有效时长、历史日期、会话 owner/幂等、自动播放与 seed 边界修复，等待最终验收。

## 产品边界

- 冻结产品需求、验收标准与设计基线不得擅自修改。
- D3 只做学习配置、卡片会话、熟练度/固定复习调度、每日目标、统计与历史。
- 不实现 D4–D6；不新增一级导航。
- 不接真实后端、数据库、认证、词典或音频服务。
- 不实现 SM2/FSRS/AI 调度。
- V0.9 原有路由、数据、页面和主题必须保持可用。
- D4 来源入口仍为明确占位。

## 隔离模拟持久化

- 词库模拟状态：`localStorage['vm-v1-library-v1']`，版本 1。
- 学习状态：`localStorage['vm-v1-learning-v1']`，版本 2。
- 设备标识：`sessionStorage['vm-v1-learning-device-v1']`。
- 与 V0.9 的 `vm-prototype-state-v1`、主题 key 完全隔离，仅含合成数据。
- 重置方式：开发测试桥 `window.__VM_V1_TEST__.library.resetSeed()` + `learning.resetAll()`；或在浏览器删除上述两个 V1 key 后刷新。
- D2 静态演示熟练度不再冒充真实历史；D3 初始化时无反馈状态的词统一为 0 分/未初始化。
- 刷新、跨页面与模拟设备接管可验证；不声称真实服务器锁、同步或持久化服务。

## 技术规范

- 保持 Vue 3 + TypeScript + Vite + Element Plus + Pinia 现有技术栈。
- 不新增未经批准的生产依赖。
- V1 代码位于 `src/v1/`，通过 `/v1/*` 路由隔离。
- V1 样式限制在 `html[data-v1-active]` 作用域内。
- 学习规则位于 `src/v1/learning/rules.ts`，页面不得独立重复计分/调度。
- 时间源统一通过学习 store；D3 测试使用确定性测试时钟。
- 系统释义原文只读；分类笔记、模拟美式发音、短语/例句编辑保留 D2 规则。
- 不伪造音频播放、真实学习成功、真实统计或服务写入。
- 主动衰减由统一 `reconcileDecay` 刷新，不生成反馈事件；学习天数/连续天数只用有效反馈日。
- 会话 owner 校验覆盖 reveal/skip/pause/end/autoplay；稳定 submission ID 保证重试幂等。
- 会话保存开始日/行为日/时区快照；历史日期与热力图行为查询不随时区重算。

## D2 遗留要求

- `addWordToNotebook` 明确区分 `added` / `duplicate` / `invalid-word` / `invalid-target`，调用方不得把失败当成功。
- `restoreDefinition` / `restoreChild` 返回明确结果；父级缺失/删除、子项缺失/已有效均不得误报成功。
- 发音仅美式英语、正常速度 1.0x；无真实音频时明确标注模拟，不伪造音标。
- 保留系统释义保护、批量确认/实际计数、删除恢复和列表状态规则。

## D3 验证

提交前至少执行：

```bash
npm run typecheck
npm run build
npm run d1:smoke
npm run d2:smoke
npm run d2:review
npm run d3:rules
npm run d3:review
npm run d3:smoke
npm run d1:contrast
node scripts/smoke-test.mjs
```

要求区分已实际通过、未测试项、视觉评审项和已知偏差；不得用标题存在或静态图表代替真实断言。

## Git 边界

- 只在 `v1.0-dev` 提交和推送。
- 不修改、合并、强推或覆盖 `main`。
- 不移动 `v0.9.0` 标签。
- 不执行 `git reset --hard`、`git clean -fd`、force push 或远程历史覆盖。
- 提交前审查公开仓库敏感信息、构建缓存和私有资料。
- 不自动合并到 `main`。

## GitHub 协作

1. GitHub Issue 是任务入口。
2. ChatGPT 负责需求分析、架构/实现审查和任务拆分。
3. Harness 负责本地检查、实施、测试、证据整理。
4. 产品负责人负责需求决策和阶段验收。

交付评论必须使用实际提交 SHA、正确 Markdown、仓库相对路径，并记录未解决项。

## 当前验证基线

- D1 冒烟：`scripts/d1-smoke.mjs`（38 项）
- D2 冒烟：`scripts/d2-smoke.mjs`（42 项）
- D2 定向复核：`scripts/d2-review-smoke.mjs`（28 项）
- D3 规则：`scripts/d3-rules-test.mjs`（24 项）
- D3 定向复核：`scripts/d3-review-smoke.mjs`（19 项）
- D3 端到端：`scripts/d3-smoke.mjs`（24 项）
- 对比度：`scripts/d1-contrast.mjs`（19 项静态色值）
- V0.9 回归：`scripts/smoke-test.mjs`（32 项）
- D3 截图：`docs/v1/screenshots/d3/`
- D3 报告：`docs/v1/D3-IMPLEMENTATION-REPORT.md`
