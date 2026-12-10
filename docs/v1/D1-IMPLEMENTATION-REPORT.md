# Vocabulary Matrix V1.0 · M2-D1 原型实施报告

- 实施日期：2026-12-10
- 分支：`v1.0-dev`
- 原型入口：`http://127.0.0.1:5173/v1/vocabulary`
- 范围：D1 应用壳、视觉令牌、共享组件、个人词库验证页
- 任务入口：GitHub Issue #1
- 状态：**D1 原型已完善，等待产品原型评审；未进入 D2**

---

## 1. 实际完成的功能

### 应用壳

- `/v1` 独立路由命名空间，V0.9 原有路由保持可访问
- 六项一级导航：首页、个人词库、笔记本、学习中心、文档库、系统设置
- 侧栏展开 208px / 折叠 56px
- 折叠状态设备级持久化
- 顶栏 48px：面包屑、任务入口、运行/未读计数、头像入口
- 移动端导航层
- 显示设置：浅色 / 深色 / 系统主题；紧凑 / 标准 / 宽松三档密度
- V1 主题和密度只作用于 V1 激活期间；离开 V1 后清理并恢复 V0.9 主题类

### 个人词库

- 61 条独立模拟词汇，50 条/页，2 页
- 表格独立纵向滚动；表头吸顶；底部分页始终可见
- 六业务列：词汇、词性、释义、笔记本、添加时间、操作
- 五级熟练度颜色 + 可读文字标签 + tooltip 分数
- 空释义显示“待补充释义”
- 搜索、词性 / 熟练度 / 笔记本筛选、重置
- 添加时间升/降排序
- 当前页全选、跨页选择、清除选择
- 排序保留勾选；搜索和筛选清空勾选
- 批量加入笔记本模拟结果：首次 3 成功 / 1 失败 / 1 跳过；仅重试失败项后为 4 成功 / 1 跳过
- 词汇详情抽屉：熟练度、释义、笔记本、添加时间、模拟来源
- 添加词汇弹窗：D1 模拟保存，不持久化
- 操作列：查看详情 + 更多操作菜单（D2 项禁用）
- 加载、真实空态、无匹配、失败重试
- 明确标记的“演示状态控制（仅原型）”

### 占位页

- 首页：D5 占位
- 笔记本：D2 占位
- 学习中心：D3 占位
- 文档库：D4 占位
- 系统设置：D6 占位

占位页明确标注不属于 D1 实现范围，不渲染虚假业务功能。

---

## 2. 新增与修改文件

### 新增 V1 源代码

```text
src/v1/
├─ router.ts
├─ types.ts
├─ proficiency.ts
├─ data/
│  ├─ vocabulary.mock.ts
│  └─ task.mock.ts
├─ services/
│  └─ vocabularyService.ts
├─ stores/
│  └─ preferences.ts
├─ styles/
│  └─ index.css
├─ layouts/
│  └─ V1AppShell.vue
├─ components/
│  ├─ common/
│  │  ├─ V1ProficiencyMark.vue
│  │  └─ V1StatusState.vue
│  ├─ shell/
│  │  ├─ V1DisplaySettings.vue
│  │  ├─ V1Sidebar.vue
│  │  ├─ V1TaskDrawer.vue
│  │  └─ V1Topbar.vue
│  └─ vocabulary/
│     ├─ V1SelectionBar.vue
│     └─ V1VocabularyTable.vue
└─ views/
   ├─ V1PlaceholderView.vue
   └─ V1VocabularyView.vue
```

共 19 个新增 `src/v1/` 文件。

### 新增验证脚本

- `scripts/d1-smoke.mjs`
- `scripts/capture-d1-screenshots.mjs`
- `scripts/d1-contrast.mjs`
- `AGENTS.md`

### 新增文档与截图

```text
docs/v1/
├─ D1-IMPLEMENTATION-REPORT.md
└─ screenshots/
   ├─ desktop-vocabulary.png
   ├─ desktop-vocabulary-1280.png
   ├─ desktop-sidebar-collapsed.png
   ├─ desktop-vocabulary-dark.png
   ├─ density-standard.png
   ├─ density-comfortable.png
   ├─ batch-partial-success.png
   ├─ vocabulary-drawer.png
   ├─ task-drawer.png
   ├─ state-error.png
   └─ mobile-vocabulary.png
```

### 修改的既有文件

| 文件 | 改动 |
|---|---|
| `package.json` | 新增 `d1:smoke`、`d1:screenshots` 脚本；无依赖变化 |
| `src/main.ts` | 增加 V1 样式导入 |
| `src/router/index.ts` | 挂载 `/v1` 路由；保留全部 V0.9 路由 |

未修改：

- V0.9 页面
- V0.9 业务组件
- V0.9 `src/styles/index.css`
- V0.9 store / mock 数据
- V0.9 主题 composable
- 冻结产品文档
- 后端 / 数据库 / API

---

## 3. 本地原型访问地址

V1 / D1：

```text
http://127.0.0.1:5173/v1/vocabulary
```

默认进入个人词库。其他导航为占位页。

V0.9 回归入口保持不变：

```text
http://127.0.0.1:5173/home
```

启动：

```bash
npm run dev
```

验证脚本：

```bash
npm run d1:smoke
npm run d1:screenshots
```

---

## 4. 实际运行截图

### 默认 1440×900

![默认个人词库](screenshots/desktop-vocabulary.png)

### 1280×800

![1280 桌面](screenshots/desktop-vocabulary-1280.png)

### 折叠侧栏

![折叠侧栏](screenshots/desktop-sidebar-collapsed.png)

### 深色主题

![深色主题](screenshots/desktop-vocabulary-dark.png)

### 三档密度

紧凑为默认桌面截图；标准：

![标准密度](screenshots/density-standard.png)

宽松：

![宽松密度](screenshots/density-comfortable.png)

### 批量部分成功

![批量部分成功](screenshots/batch-partial-success.png)

### 词汇详情抽屉

![词汇详情抽屉](screenshots/vocabulary-drawer.png)

### 任务抽屉

![任务抽屉](screenshots/task-drawer.png)

### 失败状态

![失败状态](screenshots/state-error.png)

### 390×844 窄屏

![窄屏个人词库](screenshots/mobile-vocabulary.png)

---

## 5. D1-AC-01 至 D1-AC-09 验收结果

D1 自动化交互验证使用真实 Chrome CDP，共 **37 项断言**，全部通过。

| 验收项 | 结果 | 证据 |
|---|---|---|
| D1-AC-01 六项导航、折叠、刷新保留 | ✅ | 六项顺序正确；208px→56px；刷新后仍为 56px |
| D1-AC-02 浅/深/系统主题、三档密度 | ✅ | 主题属性切换；系统主题持久化；标准 44px、宽松 52px；紧凑恢复 |
| D1-AC-03 六业务列、50 条、释义/占位、独立滚动 | ✅ | 首屏 50 行；六业务列存在；首条有释义；analyze 显示待补充释义；表格独立滚动、表头吸顶、分页可见 |
| D1-AC-04 跨页选择、排序保留、搜索/筛选清空 | ✅ | 跨页选中 3；排序后仍 3；搜索/筛选后选择清空 |
| D1-AC-05 详情/弹窗保留上下文 | ✅ | 搜索 `abandon` 后打开/关闭抽屉，仍 1 行且 query 不变；弹窗取消后列表仍 50 行 |
| D1-AC-06 加载、真实空态、无匹配、失败重试 | ✅ | 四类状态均可见；失败后重试恢复 50 行 |
| D1-AC-07 批量部分成功与失败重试 | ✅ | 首次 3 成功/1 失败/1 跳过；仅重试失败项后 4 成功/0 失败/1 跳过 |
| D1-AC-08 任务抽屉框架 | ✅ | 2 运行中、3 未读分开；四类 Tab；未知进度使用不确定指示 |
| D1-AC-09 视口、键盘、窄屏 | ✅ | 1280×800 显示 50 条；表格行可聚焦且 Enter 打开详情；390×844 无页面横向溢出；移动导航可用 |

补充自动化检查：

- V1 → V0.9 离开后 `data-v1-active`、`data-v1-theme` 被清理
- `html.dark` 恢复
- V0.9 旧应用壳仍存在
- D1 控制台错误：0
- D1 控制台警告：0

---

## 6. 类型检查与构建

| 检查 | 结果 |
|---|---|
| `vue-tsc --noEmit` | ✅ 通过 |
| `vite build` | ✅ 通过 |
| D1 冒烟测试 | ✅ 37 / 37 |
| V0.9 回归测试 | ✅ 32 / 32 |

颜色对比度静态检查：**19 / 19 项通过**（文字 ≥4.5:1，图形 ≥3:1）。

构建仍有 V0.9 既有提示：

```text
Some chunks are larger than 500 kB after minification.
```

这是构建体积提示，不是构建失败；本次未新增第三方依赖。

---

## 7. V0.9 回归检查

V0.9 原有 32 项测试全部通过：

```text
总计 32 项，通过 32 项，失败 0 项
控制台错误：0 条
```

本次修改只增加：

- `/v1` 路由
- V1 样式导入
- D1 验证脚本

V0.9 页面、数据、主题和业务逻辑未被修改。

---

## 8. 尚未解决的问题与设计偏差

1. **移动端分页位于表格底栏**
   - 桌面与手机均已固定可见底部分页。
   - 390px 下分页控件贴近视口底部，后续移动端评审可再调整安全区域留白。

2. **移动端为基本适配**
   - 390×844 无页面横向溢出，表格在容器内横向滚动。
   - 未做移动端专属列优先级、卡片化或触屏批量工具栏。

3. **D1 交互均为模拟**
   - 添加词汇、批量操作、任务抽屉不写入真实存储。
   - 词汇详情仅覆盖 D1 验证所需字段，完整编辑留 D2。
   - 任务抽屉按钮不执行真实取消/重试，完整任务流程留 D6。

4. **占位页不等于完成**
   - D2–D6 页面仅用于验证六项导航和壳层，不包含业务功能。

5. **无障碍只做了基础检查**
   - 表格行可聚焦、Enter 可打开详情、控件有标签、窄屏无页面溢出。
   - 静态颜色令牌对比度 19/19 通过；尚未进行完整读屏器、焦点顺序和真实页面逐项 WCAG 审计。

6. **默认排序为待评审项**
   - 当前为添加时间降序；正式产品默认排序仍需评审确认。

7. **主题桥接**
   - V1 激活期间会同步 Element Plus 所需的 `html.dark`，离开 V1 后恢复原始状态；已通过 V0.9 回归验证。
   - 这是原型隔离方案，不代表未来生产实现必须沿用。

8. **构建体积**
   - 主包超过 500 kB 的提示仍存在，属于 V0.9 既有问题；D1 未新增依赖。

---

## 9. 提交前 Git 工作区状态与变更统计

当前分支：

```text
v1.0-dev
```

提交前工作区包含以下 D1 变更；本次按 Issue #1 交付要求提交到 `v1.0-dev`：

```text
 M package.json
 M src/main.ts
 M src/router/index.ts

?? docs/v1/
?? scripts/capture-d1-screenshots.mjs
?? scripts/d1-smoke.mjs
?? src/v1/
```

已跟踪文件 diff：

```text
package.json        | 4 +++-
src/main.ts         | 1 +
src/router/index.ts | 2 ++
3 files changed, 6 insertions(+), 1 deletion(-)
```

- 新增 `src/v1/` 文件：19 个
- 新增验证脚本：3 个
- 新增截图：11 张
- 新增实施报告：1 份
- 仅提交和推送 `v1.0-dev`
- 不修改 `main` 或 `v0.9.0`
- 不执行 merge / reset / force push
- 具体提交 SHA 和测试摘要以 Issue #1 评论为准

---

## 10. 评审建议

本次 D1 建议产品负责人重点评审：

1. 壳层密度和 208px 侧栏是否足够紧凑
2. 36/44/52px 三档密度是否符合矩阵感
3. 五级熟练度的颜色 + 短标签 + tooltip 是否清晰
4. 词库列宽、搜索与筛选布局
5. 跨页选择与批量结果表达
6. 桌面 1440/1280 与 390 窄屏的取舍
7. 是否接受 D2–D6 占位页
8. 是否将分页固定在底部
9. 字体、间距、主题对比度等视觉细节

D1 通过产品评审后再进入 D2；本轮不继续实现后续模块。
