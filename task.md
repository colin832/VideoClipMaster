# VideoClipMaster 重构精细化任务打卡表 (Granular Task Tracker)

> 🚨 **AI 开发者强制纪律 (MANDATORY)**：
> 这是你此次会话的“心智定标文件”。处理此项目时，严禁脱离本清单的约束自造多余逻辑。你当前的身份是 Agentic Desktop 系统的协作者。执行步骤开始前标为 `[/]`，成功后立标为 `[x]` 并提交。

---

## 模块一：全局鉴权与中枢结构管控 (Auth & Core Config)
- [x] **1.1 Web/Agent 中继鉴权守卫**
  - [x] 在 Next.js 中创建 `src/middleware.ts` 进行全局路由拦截。
  - [x] 开发单机免密穿透特权选项 (Guest Local Mode)。
- [x] **1.2 预设资源迁移与映射 (Data Assets)**
  - [x] *[已完成]* 定向导入客户资源：将外部 `yanlvsucai` 完全迁移至 `data/assets/yanlv` 安全库。
  - [x] 编写 Python 脚本扫描并读取 `data/assets/yanlv` 中的 docx 和 pdf 辅助分析约束规则。

## 模块二：后端指令集与生成核心 (Generative Pipeline)
**前置守则**：所有后端逻辑必须存放在 `pipeline/core/` 目录，杜绝代码外溢。

- [x] **2.1 零样本生成大脑 (Preset Configurator)**
  - [x] **Phase 1**: 设计预设驱动架构，建立 `yanlv_preset.json`（存放固定 Hex、字体、默认资产）。
- [x] **2.2 AI 语音分割与紧缩 (Speech & Silence Cutter)**
  - [x] 引入 `faster-whisper` 解析视频生成带精确毫秒的文本轴。
  - [x] 使用 `ffmpeg` 剔除静音片段（由 `generative_builder` 集成）。
- [x] **2.3 模型词义映射层 (NLP Color Mapper)**
  - [x] 开发 `keyword_highlighter.py` 实现基于关键词的自动着色逻辑。
- [x] **2.4 JyProject 工程组装器 (Final Assembler)**
  - [x] 结合 `jianying-editor` (JyWrapper) 初始化全新的生成的工程 `JyProject`。
  - [x] 实现了完整的 `generative_builder.py` CLI 集成版，支持 ASR + 着色 + 组装。

## 模块三：前端时间轴展现与编辑中台 (Frontend & UI)
- [x] **3.1 输入流体验革命 (Drag-and-Drop UX)**
  - [x] 在 `page.tsx` 中实现 `react-dropzone` 视频拖拽上传逻辑。
- [x] **3.2 矩阵追踪渲染组件 (Cyber-Timeline Box)**
  - [x] 完成 `TrackVisualizer.tsx`，支持多轨道可视化渲染。
- [x] **3.3 参数反哺与微调侧边栏 (Floating Editor Sidebar)**
  - [x] Phase 3.3: 属性侧边栏开发与时间轴交互集成

## 模块四：黑客终端反馈表现与 AI 自控回路 (UX & ML)
- [x] **4.1 Agent 思考气泡流 (Terminal Spinner)**
  - [x] Phase 4.1: 终端日志流集成 (SSE/TerminalLogger.tsx)
- [x] **4.2 自学习回路 (Auto-Evolver)**
  - [x] Phase 4.2: 自进化回路核心逻辑 (draft_feedback_learning.py)
- [x] **4.3 系统稳定性与扩展**
  - [x] Phase 0 (紧急): 系统稳定性修复与“大白话”反馈机制
  - [x] Phase 5.1: 多模态素材引擎 (MiniMax 2.7) - 贴纸与音效生成
  - [x] Phase 5.2: Agentic Harness (智能线圈) - 执行与自纠错闭合
  - [ ] Phase 6: 全链路压力测试与素材一致性调优 (Stress Test)
  - [ ] Phase 7: 线圈验收与自动化视频导出验证 (Final E2E)
