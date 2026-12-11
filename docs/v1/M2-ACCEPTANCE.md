# Vocabulary Matrix V1.0 — M2 验收与阶段交接

- 日期：2026-12-11；状态：产品负责人正式批准通过。
- 批准原文：A，正式批准 M2 验收通过，授权合并 PR #8 至 v1.0-dev、完成 M2 收尾并启动 M3 技术设计。不合并 main，不正式部署。
- 批准记录：[PR #8 comment](https://github.com/Amumu48168/vocabulary-matrix/pull/8#issuecomment-7619816419)。
- 验收候选：84fe7f7eac7d752221ac2c56127e62d072237d6c；合并提交：e31f6125f6322ff484d120657802a48e8c2a2516；原 base：5520be5ad3a4d24fdbfade2ba591d1e0c2ba8b7f；候选与合并 Git tree 2dfce8f29d26e565d75461f4ef75ebf32e81e376 完全一致。保留 41 个候选提交历史，普通 merge commit。
- main / v0.9.0：beeb7f4a439ca95b8aa7467cb209ddd48d489be0，未变。M2 是前端验收基线，不是软件发布标签。

## 证据

[Run #17](https://github.com/Amumu48168/vocabulary-matrix/actions/runs/48767217439) 全绿：typecheck/build、431/431功能、19/19静态对比度、80/80几何、55张开发截图、19/19生产隔离、13张CI生产截图。生产44个JS指定三个测试标记零命中，运行时异常零。50k合成词首屏1081ms、搜索426ms、清空274ms、加载445ms（CI headless Vite dev，非生产SLA）。[证据包](https://github.com/Amumu48168/vocabulary-matrix/actions/runs/48767217439/artifacts/16515795160)，SHA256 e2e9bc8bdf57a74ded02bb39fe5b30e8db3b2f9797d8e18babf6ce8b17800540，有效期2026-12-18 11:00 UTC。

Harness 独立报告（产品负责人转述）：上一轮92837f5业务/视觉通过但生产调试隔离失败；当前84fe7f7官方构建、19/19生产隔离、44 JS零命中、13核心截图+2补充截图，正常UI添加词汇/批量/学习/阅读器/V0.9通过，无剩余阻塞，建议M2正式通过。原始本地ZIP/截图未由ChatGPT直接读取。完整记录见PR #8及Issue #6/#7。

## 收尾及边界

- #6、#7 按完成关闭；#9 M3设计正式启动；#10 非关键视觉精修延期，不阻塞M3–M7。
- M2已通过的模拟认证、localStorage、文件及任务并非正式服务端安全或持久性边界。M3须完成设计契约，M4实现需另行授权。
- 产品需求 VM-V1-BASELINE-001、已批准UX变更、快速上线及策略C继续有效；保留原始私有产品包和设计包，不公开上传，不以本记录替代原始需求。
- 此文及AGENTS/README阶段更新属于合并后的纯文档交接，不修改已验收业务代码；工程测试证据仍以84fe7f7及等同文件树e31f612为准。
