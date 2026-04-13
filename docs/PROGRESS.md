# VideoClipMaster 项目进度文档

> 最后更新: 2026-04-11
> 项目路径: `F:\CLAUDE CODE\VideoClipMaster`
> Python管道路径: `E:\Code\定制程序\快速剪辑`

---

## 一、项目概述

VideoClipMaster 是一个 AI 视频剪辑辅助工具，帮助用户自动化处理视频剪辑流水线（语音转写、静音剪除、样式应用），最终生成剪映草稿供用户审查导出。

### 核心技术栈
- Next.js 16 + React + Tailwind CSS + TypeScript
- Zustand 状态管理
- SSE 流式处理
- Python pipeline_controller.py 视频处理
- MiniMax API (ANTHROPIC_AUTH_TOKEN)
- Agent 多智能体协作

### 架构定位
**VideoClipMaster** = AI 辅助视频剪辑工具，不是"一句话生成视频"系统

| 层级 | 说明 |
|------|------|
| 规则解析 | template_parser.py 解析剪映模板 |
| 工具层 | pipeline_controller.py 执行视频处理 |
| 前端UI | Next.js + Zustand 状态管理 |

---

## 二、剪映模板架构

### 重要澄清：剪映工程模板
- **燕律模板不是JSON文件**，是一个约500MB的完整剪映工程文件
- 模板包含：字幕样式、贴纸配置、音效、时间线等完整剪辑工程
- 模板由用户预先创建在剪映中，导出后供Agent使用
- **用户确认：使用完整路径输入**，不是草稿名称

### 模板两层架构
1. **Preset配置** (`presets/*.json`): 1-2KB，轻量配置，引用草稿名称
2. **剪映草稿工程** (`draft_content.json`): 存储在 `D:\Program Files (x86)\JianyingPro Drafts\`

### 关键文件分析流程
`draft_content.json` 是核心解析对象，包含：
- 文本样式（font_id, font_size, font_color, bold, stroke, shadow等）
- 文本角色分类（subtitle_body, subtitle_highlight, title, lower_third, watermark, deco等）
- 轨道结构（tracks_summary, segment_count, render_index）
- 转场效果、贴纸配置、音频样式
- 色度抠图参数（global_chroma）

### 分层处理流程
```
draft_content.json (500MB)
       ↓
template_parser.py (纯规则解析)
       ↓
template_spec (~130KB 结构化数据)
       ↓
ai_director.py + AI大脑 (智能决策)
       ↓
blueprint (剪辑蓝图)
```
**重要**: AI不能直接分析500MB文件，纯规则解析是架构要求

---

## 三、已完成功能

### 3.1 用户管理系统
- 注册/登录/API Keys池
- 路径: `src/app/api/user/*`
- 数据: `data/users.json`, `data/api-keys.json`

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/user/register` | POST | 注册新用户 |
| `/api/user/login` | POST | 用户登录 |
| `/api/user/profile` | GET | 获取用户信息 |
| `/api/user/apikeys` | GET/PUT | 管理用户的API Keys |
| `/api/user/usage` | GET | 获取用量统计 |

### 3.2 预设模板系统
- **PresetSelector组件** (`src/components/PresetSelector.tsx`)
- 完整路径输入支持
- localStorage历史记忆（最多10条）
- 快捷切换下拉列表

### 3.3 AI 集成
- `/api/ai/asr` 端点 → MiniMax ASR 语音转写
- `/api/template/analyze` → 模板结构分析（新功能）
- 流水线通过 SSE 流向前端推送进度

### 3.4 Python 管道 --template-path 参数
- 路径: `pipeline/core/pipeline_controller.py`
- `--template` - 模板草稿名称
- `--template-path` - 模板草稿文件夹绝对路径

---

## 四、已修复问题记录

| 日期 | 问题 | 解决方案 |
|------|------|---------|
| 2026-04-11 | ai_director.py 语法错误（弯引号） | 替换为直引号 |
| 2026-04-11 | 页面标题显示"神韵指挥部" | 改为"途星剪辑台" |
| 2026-04-11 | Python管道FFmpeg找不到 | 添加FFmpeg路径到PATH环境变量 |
| 2026-04-11 | runLegacyPipeline未传递template参数 | 修复参数提取逻辑 |
| 2026-04-11 | speech_segmenter.py GBK编码错误 | 改用bytes模式处理subprocess输出 |
| 2026-04-11 | 缺少语音识别方案 | 集成MiniMax ASR API（通过/api/ai/asr端点） |
| 2026-04-11 | antigravity残留引用 | 清理speech_segmenter.py中的antigravity引用 |

---

## 五、关键文件清单

### 前端核心
| 文件 | 说明 |
|------|------|
| `src/app/page.tsx` | 首页（途星剪辑台主界面） |
| `src/app/layout.tsx` | 根布局（标题"途星剪辑台"） |
| `src/lib/store.ts` | Zustand状态管理 |
| `src/components/PresetSelector.tsx` | 模板选择器 |

### API路由
| 文件 | 说明 |
|------|------|
| `src/app/api/run/route.ts` | 视频处理入口（SSE流） |
| `src/app/api/director/stream/route.ts` | Director流式处理 |
| `src/app/api/ai/plan/route.ts` | AI规划端点 |
| `src/app/api/ai/asr/route.ts` | MiniMax ASR语音转写端点 |
| `src/app/api/user/*/route.ts` | 用户管理API |

### Python管道
| 文件 | 说明 |
|------|------|
| `pipeline_controller.py` | 主控制器 |
| `template_parser.py` | 模板解析器 |
| `speech_segmenter.py` | 语音转写 |
| `silence_cutter.py` | 静音剪除 |
| `style_applicator.py` | 样式应用 |

### 数据文件
| 文件 | 说明 |
|------|------|
| `data/users.json` | 用户数据 |
| `data/api-keys.json` | API Keys数据 |

---

## 六、待解决问题

### 高优先级
1. ~~重启服务验证修复~~ - ✅ 已完成
2. ~~Python管道 /api/run DLL错误~~ - ✅ 已修复（添加PYTHONIOENCODING=utf-8）
3. **API方法不匹配** - ApiKeyManager调用POST/DELETE/PATCH，后端只有GET/PUT

### 中优先级
1. ~~版本号统一~~ - 不影响核心功能
2. ~~密码安全~~ - 不影响核心功能
3. ~~数据结构不一致~~ - 不影响核心功能
4. ~~缺少登出功能~~ - 不影响核心功能
5. ~~每日重置未自动化~~ - 不影响核心功能

### 已验证通过
- ✅ 模板解析成功
- ✅ 语音转写成功（MiniMax ASR）
- ✅ 静音剪除成功
- ✅ AI导演分析
- ✅ 样式应用
- ✅ 封面生成
- ✅ **剪映草稿生成成功**

### 已知警告（不影响核心功能）
- Ollama连接失败 - 关键词提取回退到本地
- get_default_drafts_root错误 - 音频跳过但不影响视频
- 部分贴纸/动效样式未完全应用 - 需要优化 style_applicator.py

---

## 七、已知错误码

| 错误码 | 含义 | 说明 |
|--------|------|------|
| 0xC0000134 | STATUS_ENTRYPOINT_NOT_FOUND | DLL存在但入口点未找到 |
| 0xC0000139 | STATUS_ENTRYPOINT_NOT_FOUND | DLL依赖缺失 |
| 3221225794 | 十进制的0xC0000134 | 同上 |

---

## 八、文件路径说明

| 路径 | 说明 |
|------|------|
| `F:\CLAUDE CODE\VideoClipMaster` | Next.js前端项目 |
| `E:\Code\定制程序\快速剪辑` | Python管道（主目录） |
| `D:\Program Files (x86)\JianyingPro Drafts\` | 剪映草稿存储位置 |

---

## 七、团队协作记录

| 日期 | 任务 | 状态 |
|------|------|------|
| 2026-04-11 | Template path CLI参数修复 | ✅ 完成 |
| 2026-04-11 | 用户视角验证测试 | ✅ 完成 |
| 2026-04-11 | 构建和打包验证 | ✅ 完成 |

---

## 八、开发启动命令

```bash
# 启动 VideoClipMaster
cd F:\CLAUDE CODE\VideoClipMaster
npm run dev

# 启动后访问
http://localhost:3000
```

---

## 九、用户反馈要点

- 先本地测试完成后再部署云端
- 团队协作完成复杂任务
- 不要删除原始代码，只复制
- 解释清楚再执行（编程新手）
