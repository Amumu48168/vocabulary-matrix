# Vocabulary Matrix · 词汇矩阵（V0.9 矩阵 · 熟练度 · 待整理 · 成长）

> **V1.0 开发进度（2026-12-11）**：M2 已批准验收，PR #8 已合并至 `v1.0-dev`，当前进入 M3 技术设计（Issue #9）。V1.0 原型入口 `/v1/welcome`、`/v1/login`、`/v1/home`，仍为前端模拟，不具备正式后端/认证安全边界。参见 [M2 验收记录](docs/v1/M2-ACCEPTANCE.md)、[M3 技术设计入口](docs/v1/m3/README.md)。以下正文保留 V0.9 历史说明；稳定 `main` / `v0.9.0` 不变。

> 产品负责人评审用的可点击前端原型。**纯前端、无后端、无数据库、无真实 AI 调用**，全部内容为演示数据。

![词汇矩阵首页（浅色）](docs/screenshots/home-matrix-light.png)

![词汇矩阵首页（深色）](docs/screenshots/home-matrix-dark.png)

---

## 1. 本轮重构目标

V0.1 功能已较完整，但界面更像传统 SaaS 后台。V0.2 的目标是 **简洁、高效、低认知负担**：

- 减少一级导航与页面层级，详情改为抽屉或专注工作区
- 首页收敛为「学习中心」，只回答一个问题：**今天可以做什么**
- 学习页改为沉浸式界面，一次点击直接进入第一张卡
- 减少边框、阴影、卡片、颜色、文字与按钮数量，增加留白与字体层级
- 不删除核心业务能力，不新增业务功能，不修改数据模型 / 后端 / API

V0.4 根据评审反馈移除了暖色纸张画风与衬线装饰，改为中性冷灰 + 蓝色强调的浅色界面，并补齐完整的深色模式。V0.5 进一步收敛为 **Apple 风格**：SF 系统字体栈、iOS 蓝、连续大圆角、胶囊按钮、分组卡片、材质顶栏，以及纯黑深色模式。主题偏好保存在本地，默认浅色，可随时切换。

V0.9 已完成首页方向切换：首屏从「今日学习中心」改为 **用户自己的词汇矩阵**，默认按添加日期最新在前；词块只显示单词，熟练度用 **单色阶 6 档** 表达（越熟练越深），score / 复习时间等数据模型已接入。词条详情、待整理、成长与学习队列已迁移到新模型；**单词本已进入一级导航**，旧词库保留为兼容工作区。

> 项目开工前工作区为空目录（无 Git、无任何既有源码），不存在覆盖已有成果的问题。V0.2 是在 V0.1 代码上的 UI/UX 重构。

## 2. 快速开始

环境要求：Node.js ≥ 20（本机 v24）。

```bash
npm install        # 或 pnpm install（依赖已安装时可直接下一步）
npm run dev        # 启动开发服务器
# 打开 http://127.0.0.1:5173
```

其他命令：

```bash
npm run typecheck  # vue-tsc 类型检查
npm run build      # 类型检查 + 生产构建（dist/）
npm run preview    # 预览生产构建（127.0.0.1:4173）
npm run smoke      # 真实浏览器冒烟测试（需先启动 dev server 与调试 Chrome，见第 10 节）
npm run screenshots# 重新生成 docs/screenshots 截图
```

## 3. 当前信息架构

### 一级导航（4 项 + 底部设置）

| # | 导航 | 路由 | 定位 |
|---|------|------|------|
| 1 | 词汇矩阵 | `/home` | 自己的词库矩阵：查看、搜索、记词、可选学习 |
| 2 | 单词本 | `/notebooks` | 按主题组织词汇；管理、添加与学习 |
| 3 | 待整理 | `/documents` | 上传资料、查看处理状态、进入校对工作区 |
| 4 | 成长 | `/statistics` | 六档熟练度分布、反馈趋势、最近变化 |
| — | 设置 | `/settings` | 固定在侧边栏底部：偏好、主题、数据、关于 |

学习 / 复习不占一级导航，从词汇矩阵进入。

### 降级 / 合并的页面

| V0.1 页面 | V0.2 位置 | 说明 |
|-----------|-----------|------|
| Dashboard 仪表盘 | **合并进首页** | 删除大量统计卡与图表，只保留今日待学习 / 今日已学习 / 待复习 + 最近词汇 |
| Vocabulary Detail | **词库右侧 Drawer** | 点击词库任一词汇在右侧编辑，不再跳转独立页面 |
| Notebook Detail | **单词本右侧 Drawer** | 点击单词本打开 Drawer，管理词汇、添加词汇、直接学习 |
| Extraction Workspace | **专注工作区** `/documents/:id/review` | 点击资料直接进入；不显示侧边栏，无独立一级入口 |
| Recently Deleted | **设置内右侧 Drawer** | 从「设置 → 数据 → 最近删除」打开；`/trash` 自动跳转 |
| 提取校对导航 | **移除** | 改由「资料 → 点击资料」进入 |
| 全局顶栏 | **删除** | 搜索移至词库，账号/设置移至侧边栏，通知/头像/演示徽标移除 |

### 操作路径缩短

| 任务 | V0.1 | V0.2 |
|------|------|------|
| 开始学习 | 首页 → 学习配置页（选范围/数量/方向）→ 开始 → 第一张 | **首页点一次「开始学习」→ 第一张卡** |
| 编辑词汇 | 词库 → 词汇详情页 → 修改 → 返回 | **词库点击词汇 → 右侧 Drawer 修改保存** |
| 校对提取 | 文档中心 → 去提取校对 → 选文档 | **资料点击资料 → 直接进入工作区** |
| 新建单词本 → 学习 | 新建 → 回列表 → 打开详情 → 添加 → 学习 | **新建 → Drawer 自动展开添加 → 学习** |
| 最近删除 | 一级导航「最近删除」页 | **设置 → 数据 → 最近删除 Drawer** |
| 单词本管理 | 独立详情页 | **卡片更多菜单 / Drawer，一页内完成** |

## 4. 页面说明

### 首页 · 学习中心 `/home`

- 唯一主 CTA：**开始学习**（一次点击直接进入第一张卡）
- 核心信息只保留三项：**今日待学习 / 今日已学习 / 待复习**
- 次级区域为最近词汇（点击打开词库抽屉）
- 删除原来的指标卡、学习趋势图、待办列表、单词本进度卡等 SaaS dashboard 内容

### 资料 `/documents`

- 上传区域是页面视觉焦点（占满宽度、居中、虚线容器）
- 上传后显示轻量解析进度，完成后可去校对
- 资料列表展示类型、时间、处理状态、候选词 / 已收录数量
- **点击任一资料直接进入提取校对工作区**

### 词库 `/vocabulary`

- 搜索框 + 筛选 Popover + 掌握度 Chips，一行完成筛选
- 列表展示词汇、音标、释义、标签、单词本归属、掌握度
- 行内快速学习（进入沉浸式学习）与快速编辑（右侧 Drawer）
- 批量管理按需展开，默认不出现复选框
- 新增词汇对话框自动聚焦词汇输入框

### 单词本 `/notebooks`

- 卡片只展示：名称、词汇数量、学习进度、学习按钮
- 管理操作（重命名 / 删除 / 管理词汇）收进「更多」菜单和 Drawer
- Drawer 内词汇以**熟练度矩阵方块**展示：底色按 L0–L5 六档区分，支持图例与管理模式移除词汇
- 新建后打开 Drawer；空单词本自动展开「添加词汇」面板，添加后即可开始学习

### 学习 `/learning`（沉浸式）

- 全屏无侧边栏；顶部只有返回和进度
- 卡片上方：大号单词 + **美式/英式双音标**（点击音标分别用 en-US / en-GB 播放）+ 当前单词的练习记录点
- 练习记录点：一条反馈一个点，最多展示最近 15 条，认识 / 不认识用不同颜色区分
- 卡片正面只显示翻转提示；翻转后展示释义、英文释义、词组搭配、例句
- **未翻转时不显示反馈按钮**；翻转后卡片下方出现「不认识 / 认识」，点击更新掌握度与学习记录
- 自动发音默认美式；低频的上一张、跳过、方向切换、自动美音开关弱化显示
- 「中 → 英」方向时，卡片上方显示释义，背面显示英文单词、双音标与内容
- 结束后显示轻量总结，可直接再来一组

### 统计 `/statistics`

- 四项核心数字（无卡片背景）：累计学习、认识率、连续学习、已掌握
- 学习趋势图、掌握度环形图、最近反馈、单词本进度
- 点击反馈中的词汇可在词库抽屉打开

### 设置 `/settings`

- 单列分区：个人资料 / 学习偏好 / 数据 / 关于 / 未实现清单
- 数据区可打开最近删除抽屉、导出、重置演示数据、清空学习记录
- 未实现能力单独列出，不标记为完成

## 5. 保持不变的核心业务能力

- 文档上传模拟、解析进度、处理状态、重复项跳过
- 候选词校对、编辑、跳过、批量收录、重复项不可收录
- 总词汇库承载全部词汇；词汇可搜索/筛选/排序/分页
- 自定义释义、音标、词性、标签、词组、例句、备注
- 学习记录（认识/不认识）、掌握度更新、学习统计
- 单词本创建/重命名/删除、添加/移除词汇、一词多本
- 删除单词本不删除词汇；从单词本移除不删除词汇
- 回收站恢复与彻底删除、演示数据导出/重置
- 全部数据仅存于浏览器 localStorage

## 6. 被删除 / 弱化的 UI

- **一级导航** 9 项 → 6 项 + 底部设置
- **顶栏**（全局搜索、通知、头像、演示徽标）整体移除
- 首页的指标卡、趋势图、待办、进度卡
- 资料页右侧说明卡片、统计卡片、状态图例、筛选工具
- 词库的表格/卡片双视图切换、批量复选框常驻、多个下拉筛选（收进 Popover）
- 单词本的搜索、排序、图标/颜色选择、大色块封面
- 学习页的配置页、统计卡片、侧边栏、说明卡片、多数按钮
- 设置页的卡片网格、原型导航矩阵（改为紧凑说明）
- 整体减少：彩色卡片、阴影、边框、圆角种类、语义色数量、按钮数量

## 7. 设计规范

- 默认 **浅色模式**，侧边栏 / 移动端顶栏 / 设置页 / 学习页均可切换 **深色模式**；偏好写入 `localStorage`，刷新后保持
- 风格：Apple-inspired；SF 系统字体栈、iOS 系统蓝 `#0071E3`、连续大圆角、轻材质与克制的阴影
- 颜色：浅色画布 `#F5F5F7`、白色表面 `#FFFFFF`、墨色文字 `#1D1D1F`；深色使用纯黑 `#000000` + `#1C1C1E` 分层表面
- 控件：主操作 / 按钮为胶囊形状；图标按钮为圆形；筛选器为 segmented control；设置页为分组卡片
- 顶栏 / 侧栏：半透明材质 + backdrop blur（支持时）
- 字体：系统无衬线；正文 15px，辅助 12–13px，页面大标题 34px / 700，首页大标题 40px / 700
- 动效：页面淡入、卡片 3D 翻转；支持「减少动效」偏好

## 8. 演示数据与本地存储

- 初始演示数据：34 个词汇、5 个单词本、7 份资料、18 个候选词、139 条学习反馈、4 项回收站内容
- 数据保存在浏览器 `localStorage` 的 `vm-prototype-state-v1`
- 设置 → 数据 → 重置演示数据可恢复初始状态
- 所有页面均有「演示数据」标识（侧边栏底部 / 页面底部 / 工作区标题处）

## 9. 项目结构

```
.
├─ index.html / vite.config.ts / tsconfig.json / package.json
├─ scripts/
│  ├─ smoke-test.mjs            # V0.9 浏览器冒烟测试（32 项断言）
│  └─ capture-screenshots.mjs   # 页面截图
├─ docs/screenshots/            # 运行截图（含词汇矩阵浅色 / 深色 / 移动端）
└─ src/
   ├─ main.ts / App.vue
   ├─ router/                   # 词汇矩阵 / 待整理 / 成长 / 设置 + 工作区 + 旧地址降级
   ├─ composables/useTheme.ts   # 浅色 / 深色主题切换与持久化
   ├─ layouts/AppLayout.vue     # 普通布局 / 沉浸式布局
   ├─ components/
   │  ├─ layout/AppSidebar.vue
   │  ├─ common/                # PageHeader / EmptyState / MasteryTag
   │  ├─ charts/                # ActivityChart / DonutChart
   │  ├─ vocabulary/VocabularyDrawer.vue
   │  ├─ notebook/NotebookDrawer.vue
   │  └─ trash/TrashDrawer.vue
   ├─ views/                    # MatrixHome / Inbox / ReviewWorkspace /
   │                            # Vocabulary / Notebooks / Learning /
   │                            # Growth / Settings
   ├─ stores/app.ts             # Pinia 业务状态 + localStorage 持久化 + score 迁移
   ├─ data/mock.ts              # 演示数据（含初始熟练度分布）
   ├─ types/index.ts            # WordProgress / ProficiencyLevel
   ├─ utils/progress.ts         # 六档熟练度、颜色深度、轻量 SM-2 反馈
   └─ styles/index.css          # V0.5 Apple 基础 + V0.9 矩阵组件
```

## 10. 验证

最近一次（2026-12-08）：

- `npm run typecheck`：**通过**
- `npm run build`：**通过**
- `npm run smoke`：**32 / 32 项通过**，浏览器控制台 **0 错误 / 0 警告**
  - 词汇矩阵首页：词块只含单词、无任务指标、单色阶 6 档同时出现
  - 熟练度图例可点击筛选；分组视图按 L0→L5 分带展示
  - 默认排序为「添加日期 · 最新在前」，搜索、词块详情、快速记词正常
  - 默认浅色、侧边栏切换到深色并持久化
  - 首页「学习」进入第一张卡；学习页显示本次「复习 / 新词 / 回顾」构成
  - 反馈后 progress.score / streak / 下次复习时间更新
  - 待整理页上传 + 校对 + 收录，旧词库抽屉、单词本、成长、设置仍可用
  - 成长页：六档熟练度分布、反馈趋势、最近反馈、单词本平均熟练度
  - 旧地址降级：`/dashboard → /home`、`/vocabulary/:id → Drawer`、`/extraction/:id → 工作区`、`/trash → 设置抽屉`

复现冒烟测试（需要 Chrome）：

```powershell
# 1) 启动 dev server
npm run dev

# 2) 另开终端启动带调试端口的无头 Chrome
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new `
  --remote-debugging-port=9222 --user-data-dir="$PWD\.tmp\chrome-profile" `
  --no-first-run --disable-gpu --window-size=1600,1000 about:blank

# 3) 运行测试
npm run smoke
```

> 本机受限沙箱中 Vite/esbuild 需要允许子进程与临时目录；普通开发机按默认命令即可。

### 关键截图

| 页面 | 截图 |
|------|------|
| 词汇矩阵首页 | [浅色](docs/screenshots/home-matrix-light.png) · [按熟练度分组](docs/screenshots/home-matrix-grouped.png) · [深色](docs/screenshots/home-matrix-dark.png) · [移动端](docs/screenshots/home-matrix-mobile.png) |
| 待整理 | [浅色](docs/screenshots/inbox.png) · [深色](docs/screenshots/inbox-dark.png) |
| 词条详情（六档熟练度） | [浅色](docs/screenshots/word-detail-light.png) · [深色](docs/screenshots/word-detail-dark.png) |
| 旧词库（仍可从旧地址访问） | [vocabulary-library.png](docs/screenshots/vocabulary-library.png) |
| 单词本（管理入口） | [notebook-library.png](docs/screenshots/notebook-library.png) · [单词本抽屉](docs/screenshots/notebook-drawer.png) |
| 学习 | [flashcard-learning.png](docs/screenshots/flashcard-learning.png) · [翻转后](docs/screenshots/flashcard-flipped.png) |
| 校对工作区 | [extraction-workspace.png](docs/screenshots/extraction-workspace.png) |
| 成长 | [growth.png](docs/screenshots/growth.png) |
| 设置 / 最近删除 | [settings.png](docs/screenshots/settings.png) · [trash-drawer.png](docs/screenshots/trash-drawer.png) |

## 11. V0.9 词汇矩阵首页与词块系统（已实现首页）

V0.9 推翻“今日/每日任务”作为首屏的方向，首页就是用户自己的词汇矩阵：

- **默认按添加日期排列（最新在前）**；排序是可选项：最早添加 / 熟练度高低 / 字母 / 最近复习
- 词块矩阵，不是表格；每个词块 = 一个词
- **词块底色 = 单色阶熟练度 6 档**（L0 浅灰 → L5 深蓝，越熟练越深），同档内 score 越高底色越深
- 词块内只显示单词；底色表达熟练度，score、L 档位、释义、复习信息都在点击后的详情里
- 矩阵上方提供**可点击的熟练度图例/筛选**，同时显示档位与词数
- 默认仍按添加日期；可切换「熟练度 · 分组显示」，按 L0→L5 分带展示
- 主入口是「记一个词」；「学习」是次级、可选动作，进入后才提示复习队列
- 首屏不出现每日目标、连续学习、到期数量、待办徽标
- 导航收敛为：词汇矩阵 / 待整理 / 成长 / 设置；学习与复习为模式
- 不设置“记录型 / 学习型”的用户身份选择；空词库在首页内引导记词或导入资料
- 完整设计说明、数据模型、轻量 SM-2 规则：[docs/wireframes/README.md](docs/wireframes/README.md)
- 首页矩阵稿：[01-vocabulary-home.png](docs/wireframes/01-vocabulary-home.png)
- 词块规范（单色阶、浅/深色、图例、分组）：[02-tile-spec.png](docs/wireframes/02-tile-spec.png)
- **V0.9 初版执行报告（需求演进 / 实现状态 / 验证 / 遗留 / 下一步）**：[docs/EXECUTION-REPORT.md](docs/EXECUTION-REPORT.md)
- V0.6 旧方案已归档：[archive-v0.6](docs/wireframes/archive-v0.6/README-v0.6.md)

### 已实现

- `WordProgress`：score / lastReviewAt / nextReviewAt / streak / failCount
- 旧 `mastery` 数据自动迁移到 score；score 是唯一真相，mastery 保留兼容
- 首页矩阵、单色阶 6 档与同档深浅、默认日期排序、6 种排序、可点击图例筛选、分组视图、搜索、单词本筛选、矩阵 / 列表
- 快速记词、点击词块打开右侧详情、学习入口
- 词条详情：L 档、score、复习进度条、上次/下次复习、streak / failCount，浅色 / 深色
- 待整理页：紧凑上传、状态筛选、资料列表、空状态；上传 → 校对 → 收录流程保留
- 成长页：六档熟练度分布、反馈趋势、最近反馈、单词本平均熟练度
- 单词本 / 旧词库：标签、筛选、矩阵颜色、进度均统一为 L0–L5 六档
- 学习队列：到期词按 `nextReviewAt` 优先，新词补位；学习页显示本次「复习 / 新词 / 回顾」构成
- 学习反馈更新 score / streak / 下次复习时间

### 仍待迁移

- 单词本管理页仍沿用上一版布局，但熟练度、筛选与进度已统一为 L0–L5；单词本已进入一级导航
- 旧词库工作区仍可从旧地址访问，但不是主路径
- 词条详情里的词组 / 例句编辑区仍是旧版细节
- 校对工作区 / 设置页仍沿用上一版视觉

## 12. 明确未实现（与原版一致）

- 真实文件上传与 PDF / Word / Excel 内容解析
- AI 词汇提取、释义生成、OCR
- 后端 API、数据库、账号体系、多设备同步
- 真实 Excel 导入与去重（当前按产品规则模拟）
- 真人发音音频（仅浏览器本地 TTS）
- 复杂移动端手势 / 专属动效（当前为响应式窄屏布局）

除以上清单外，页面中的按钮均有可点击的原型反馈；涉及未接入服务处会通过提示说明。
