# ARCHITECTURE_STATE.md - 架构状态与全局树规范

> **系统定调**：Local-first Agentic Web-Dashboard
> **最后定版日期**：2026-04-11

为防止系统在后续激进的重构与优化中失去结构控制（毒刺效应），在此颁布全局强制规范目录树。**后续任何 AI 开发均不得跳出此框架任意新建文件夹。**

---

## 🌳 标准核心目录树 (Master Directory Tree)

```text
F:\CLAUDE CODE\VideoClipMaster\
│ 
├── data/                            # 🗄️ 全局静态资源与持久化数据 (严禁存放代码)
│   ├── assets/                      # 核心物料保险库
│   │   └── yanlv/                   # 👈 甲方的源物料、字库、样例片（外部移入保护）
│   ├── users/                       # 本地授权用户信息 (JSON/DB)
│   └── api_keys/                    # 存储隔离的第三方大模型鉴权密钥
│
├── pipeline/                        # 🧠 Python AI 智能引擎后端
│   ├── core/                        # ★ 一切后端的绝对入口 (只含 .py 工作流脚本)
│   │   ├── preset_manager.py        # 调度预设配置
│   │   ├── speech_segmenter.py      # 音频切片与静音检测
│   │   ├── keyword_highlighter.py   # 模型切词与染色
│   │   ├── generative_builder.py    # 组装与向外暴露的接口
│   │   └── ...                      
│   ├── presets/                     # 配置表，存放如 yanlv_preset.json 的指令集
│   └── cache/                       # 流水线的中间副产物（日志、临时切片存放）
│
├── src/                             # 🌐 前端 UI 与 Next.js 控制台中台
│   ├── app/                         # App Router 层 (守卫、API流中转)
│   ├── components/                  # 纯净的 React 组件封装
│   │   ├── TerminalLogger/          # Agent 气泡滚动终端组件
│   │   ├── TimelinePanel/           # 轨道可视化 UI
│   │   └── ParameterDrawer/         # 右侧滑出改参组件
│   └── lib/                         # 前端专用的工具类及状态 (Zustand)
│
├── .agent/                          # 📦 集成的三方技能工具箱
│   └── skills/
│       └── jianying-editor/         # 复用 JyWrapper，严禁修改此官方技能源码
│
├── ARCHITECTURE_STATE.md            # 📜 你正在读的这张绝对规范地图
├── 封装说明.md                      # 旧版历史交接文档
└── 启动 VideoClipMaster.bat         # 桌面端一键唤起脚本
```

## 🚨 结构保护天条 (Structural Commandments)
1. **纯净原则**：前端 React 代码只允许在 `src/` 中，Python 大脑代码只允许在 `pipeline/core` 中。不得混用。
2. **数据隔离原则**：禁止代码中写入例如 `F:\` 开头的外部绝对路径！如果甲方给了新素材（比如本次的 `yanlvsucai`），必须先复制并归档到 `data/assets/` 下，程序读取基于项目的相对基准路径计算。
3. **不可变外接技能包原则**：对剪映等第三方应用的黑客级操作（JyWrapper）已封存在 `.agent/skills` 下。所有 pipeline 代码必须以此为黑盒直接调用 `JyProject`，不可重新造轮子或在项目根目录里建同名工具类。
