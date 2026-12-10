# AGENTS.md

## 项目

Vocabulary Matrix V1.0，当前处于 M2-D2 前端原型阶段。

- 仓库：`Amumu48168/vocabulary-matrix`
- 稳定基线：`v0.9.0` / `main`
- 当前开发分支：`v1.0-dev`
- 当前任务入口：GitHub Issue `#2`
- 个人词库：`/v1/vocabulary`
- 笔记本：`/v1/notebooks`
- V0.9 入口：`/home`

D1 已获产品负责人有条件通过；D2 合并首批 D1 遗留修复，继续使用 D1 设计体系。D2 已按 Issue #2 定向审查意见完成系统释义保护、批量一致性、批量删除、子内容完整化与回收站失败/重试修复，等待最终验收。

## 产品边界

- 冻结产品需求、验收标准与设计基线不得擅自修改。
- D2 只做个人词库、完整词汇详情、添加/合并、词汇与笔记本回收站、笔记本列表与详情。
- 不实现 D3–D6 完整业务；学习中心只提供明确占位，不伪造学习成功。
- 不启动后端，不接入真实数据库、API、认证、词典服务或真实文档解析。
- V0.9 原有路由、数据、页面和主题必须保持可用。
- 新增占位页必须明确标记，不伪装成已完成业务功能。
- 共享模拟状态仅存在于 `src/v1/stores/library.ts` 的内存中，刷新页面会重置；不得表述为真实持久化。

## 技术规范

- 保持 Vue 3 + TypeScript + Vite + Element Plus + Pinia 现有技术栈。
- 不新增未经批准的生产依赖。
- V1 代码位于 `src/v1/`，通过 `/v1/*` 路由隔离。
- V1 样式限制在 `html[data-v1-active]` 作用域内，不污染 V0.9。
- V1 模拟数据、store 和回收站独立于 V0.9 的 store、localStorage 和 mock 数据。
- 模拟服务必须明确标记；不得把模拟成功、模拟恢复或模拟保存表现为真实服务。
- 保留五级熟练度分值；已掌握为独立标记，不新增业务列。

## D2 模拟范围

- 词库、详情、笔记本、回收站共享同一个 Pinia 模拟 store。
- 支持词条软删除/恢复/永久删除、释义/短语/例句子内容回收。
- 支持已有词汇合并、软删除优先提示恢复、恢复冲突阻止。
- 支持笔记本同名、颜色/线框图标、最近更新排序、多笔记本关系。
- 支持模拟保存失败、版本冲突、查询失败、部分成功及仅失败项重试。
- 系统释义原文只读，复制编辑生成手动新条目；分类笔记和模拟发音条目支持软删除/恢复。
- 批量加入先确认目标并冻结选择/目标；按实际模拟 store 结果计数，重复关联跳过。
- 批量删除先确认，逐项软删除并保留历史关联。
- 回收站支持独立加载失败/重试及批量恢复、批量永久删除。
- 不声称完成真实版本控制、真实持久化或真实学习队列。

## 验证

提交前至少执行：

```bash
npm run typecheck
npm run build
npm run d1:smoke
npm run d2:smoke
npm run d2:review
npm run d1:contrast
node scripts/smoke-test.mjs
```

要求区分：

- 已实际通过的测试
- 未测试项
- 视觉/交互评审项
- 已知设计偏差

不得用静态截图代替交互验证，也不得以自动化通过代替产品视觉验收；静态颜色对比度不等于完整 WCAG 合规。

## Git 边界

- 只在 `v1.0-dev` 提交和推送。
- 不修改、合并、强推或覆盖 `main`。
- 不移动 `v0.9.0` 标签。
- 不执行 `git reset --hard`、`git clean -fd`、force push 或远程历史覆盖。
- 提交前审查拟提交文件，排除敏感/本机文件、构建缓存和私有资料。
- 推送前记录本地 HEAD、远程分支和提交范围。
- 不自动合并到 `main`。

## GitHub 协作

采用 ChatGPT + GitHub + Harness 模式：

1. GitHub Issue 是任务入口。
2. ChatGPT 负责需求分析、架构/实现审查和任务拆分。
3. Harness 负责本地检查、实施、测试、证据整理。
4. 产品负责人负责需求决策和阶段验收。

交付评论必须使用实际提交 SHA、正确 Markdown 和仓库相对路径；不得出现未替换变量或转义乱码。

## 当前验证基线

- D1 冒烟：`scripts/d1-smoke.mjs`（38 项）
- D2 冒烟：`scripts/d2-smoke.mjs`（42 项）
- D2 定向复核：`scripts/d2-review-smoke.mjs`（28 项）
- 对比度：`scripts/d1-contrast.mjs`（19 项静态色值）
- V0.9 回归：`scripts/smoke-test.mjs`
- D2 截图：`docs/v1/screenshots/d2/`
- D1 报告：`docs/v1/D1-IMPLEMENTATION-REPORT.md`
- D2 报告：`docs/v1/D2-IMPLEMENTATION-REPORT.md`
