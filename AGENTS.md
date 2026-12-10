# AGENTS.md

## 项目

Vocabulary Matrix V1.0，当前处于 M2-D1 前端原型阶段。

- 仓库：`Amumu48168/vocabulary-matrix`
- 稳定基线：`v0.9.0` / `main`
- 当前开发分支：`v1.0-dev`
- 当前任务入口：GitHub Issue `#1`
- 原型入口：`/v1/vocabulary`
- V0.9 入口：`/home`

## 产品边界

- 冻结产品需求、验收标准与设计基线不得擅自修改。
- D1 只做应用壳、视觉设计体系、共享组件和个人词库验证页。
- D1 未经产品验收，不进入 D2，不启动后端，不接入真实数据库、API、认证或词典服务。
- V0.9 原有路由、数据、页面和主题必须保持可用。
- 新增占位页必须明确标记，不伪装成已完成业务功能。

## 技术规范

- 保持 Vue 3 + TypeScript + Vite + Element Plus + Pinia 现有技术栈。
- 不新增未经批准的生产依赖。
- V1 代码放在 `src/v1/`，通过 `/v1/*` 路由隔离。
- V1 样式必须限制在 `html[data-v1-active]` 作用域内，不污染 V0.9。
- V1 模拟数据独立于 V0.9 的 store、localStorage 和 mock 数据。
- 不提交 `node_modules`、`dist`、`.tmp`、本地 Chrome profile、密钥、Token、`.env`、个人路径或私有资料。
- 模拟服务必须明确标记；不得把模拟成功表现为真实保存。

## 验证

提交前至少执行：

```bash
npm run typecheck
npm run build
npm run d1:smoke
npm run d1:contrast
node scripts/smoke-test.mjs
```

要求区分：

- 已实际通过的测试
- 未测试项
- 视觉/交互评审项
- 已知设计偏差

不得用静态截图代替交互验证，也不得以自动化通过代替产品视觉验收。

## Git 边界

- 只在 `v1.0-dev` 提交和推送。
- 不修改、合并、强推或覆盖 `main`。
- 不移动 `v0.9.0` 标签。
- 不执行 `git reset --hard`、`git clean -fd`、force push 或远程历史覆盖。
- 提交前审查拟提交文件，排除敏感/本机文件。
- 推送前必须记录本地 HEAD、远程分支状态和提交范围。
- 不自动合并到 `main`。

## GitHub 协作

采用 ChatGPT + GitHub + Harness 模式：

1. GitHub Issue 是任务入口。
2. ChatGPT 负责需求分析、架构/实现审查和任务拆分。
3. Harness 负责本地检查、实施、测试、证据整理。
4. 产品负责人负责需求决策和阶段验收。

交付后在 Issue 评论中记录：

- 分支与提交 SHA
- 实际测试命令和结果
- D1 证据路径
- 未解决项和设计偏差

## 当前 D1 验证基线

- D1 冒烟测试：`scripts/d1-smoke.mjs`（D1-AC-01–09）
- 对比度证据：`scripts/d1-contrast.mjs`
- 截图：`docs/v1/screenshots/`
- 实施报告：`docs/v1/D1-IMPLEMENTATION-REPORT.md`
- V0.9 回归：`scripts/smoke-test.mjs`
