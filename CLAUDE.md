# VideoClipMaster 开发规范

## 项目信息

### 位置
- 项目根目录：`F:\CLAUDE CODE\VideoClipMaster`
- Python 管道：`E:\Code\定制程序\快速剪辑\`

### 技术栈
- 前端：Next.js 14 + React + Tailwind CSS + TypeScript
- 后端：Python（调用已有流水线）
- 状态管理：Zustand
- 包管理：npm/bun

### 核心功能
- 模板分析：解析剪映工程模板，提取轨道结构、字幕样式、音频轨道
- 视频处理：语音转写、静音剪除、样式应用、封面生成
- 用户管理：注册/登录、API Key 池管理

### 目录结构
```
src/
├── app/
│   ├── page.tsx              # 首页
│   ├── layout.tsx           # 根布局
│   └── api/
│       ├── run/             # SSE 流水线入口
│       ├── template/analyze/ # 模板分析
│       ├── ai/asr/          # ASR 语音转写
│       ├── ai/plan/         # AI 规划
│       ├── director/         # 导演系统
│       └── user/            # 用户管理
├── components/
│   ├── TemplateAnalyzer.tsx  # 模板分析展示
│   ├── PresetSelector.tsx    # 预设选择器
│   └── UserManagement/      # 用户管理组件
└── lib/
    ├── store.ts              # Zustand 状态
    ├── pipeline.ts           # Python 调用封装
    └── director/             # 导演系统
```

## 开发约束

1. 不中途停止等待确认
2. 遇到问题先尝试 3 次解决
3. 保持现有目录结构
4. 代码质量要对得起用户信任

## Python 管道

调用命令：
```bash
python E:\Code\定制程序\快速剪辑\pipeline_controller.py --video <视频路径> --template-path <模板路径> --output <输出名>
```

核心脚本：
- `pipeline_controller.py` - 主控制器
- `template_parser.py` - 模板解析
- `speech_segmenter.py` - 语音转写
- `silence_cutter.py` - 静音检测
- `style_applicator.py` - 样式应用

## 测试账号

```
用户名: testuser
密码: test123
```

## 文档

- `docs/PROGRESS.md` - 项目进度（位于 E:\Code\定制程序\快速剪辑\docs\）
- `docs/HANDOFF.md` - 交接文档
- `ARCHITECTURE_STATE.md` - 架构状态
