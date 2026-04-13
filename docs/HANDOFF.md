# VideoClipMaster 项目交接文档

> 交接日期: 2026-04-11
> 文档版本: v1.0

---

## 一、项目核心定位

**VideoClipMaster** 是一个 AI 视频剪辑辅助工具，**不是**"一句话生成高级视频"的系统。

### 实际功能
- 用户输入：原始视频 + 剪映工程模板路径 + 指令
- 系统自动完成：语音转写、静音剪除、应用模板样式
- 输出：可导入剪映的 `.draft` 草稿文件

### 核心价值
把重复性的剪辑工作（听写字幕、静音剪除、应用模板样式）自动化，让用户专注于创意决策。

---

## 二、项目结构

```
F:\CLAUDE CODE\VideoClipMaster\     # Next.js 前端 (http://localhost:3000)
E:\Code\定制程序\快速剪辑\           # Python 管道

F:\CLAUDE CODE\VideoClipMaster\
├── src/
│   ├── app/
│   │   ├── page.tsx               # 主界面
│   │   ├── api/
│   │   │   ├── run/route.ts       # SSE流水线入口
│   │   │   ├── director/stream/   # Director流
│   │   │   ├── template/analyze/  # 模板分析API ← 新增
│   │   │   └── ai/asr/           # MiniMax ASR
│   │   └── user/                 # 用户管理API
│   ├── components/
│   │   ├── TemplateAnalyzer.tsx   # 模板分析展示 ← 新增
│   │   ├── PresetSelector.tsx     # 模板选择器
│   │   └── UserManagement/        # 登录组件
│   └── lib/
│       └── store.ts               # Zustand状态管理
└── data/                         # 用户数据(JSON)

E:\Code\定制程序\快速剪辑\
├── pipeline_controller.py          # 主控制器
├── template_parser.py             # 模板解析
├── speech_segmenter.py            # 语音转写
├── silence_cutter.py              # 静音检测
├── style_applicator.py            # 样式应用
├── cover_generator.py            # 封面生成
├── jianying-editor-skill/scripts/
│   └── jy_wrapper.py             # 剪映工程读写
└── docs/
    └── PROJECT_SPEC.md            # 完整规格文档
```

---

## 三、当前工作流

```
用户输入素材
    │
    ▼
[阶段1: 输入] ──────────────────────────────────────┐
    │                                               │
    ▼                                               │
[阶段1.5: 模板分析] ← 当前新功能                       │
    │                                               │
    ├── 展示轨道结构、字幕样式、音频轨道、贴纸           │
    ├── 用户可编辑/确认                              │
    │                                               │
    ▼                                               │
[阶段2: 处理中] ◄─────────────── 用户确认后进入这里 ─────┘
    │
    ├── 语音转写 (MiniMax ASR)
    ├── 静音剪除 (FFmpeg)
    ├── 应用模板样式
    ├── 生成封面
    │
    ▼
[阶段3: 审查] → 用户在剪映中打开草稿
```

---

## 四、关键技术决策

### 4.1 为什么这样设计

| 决策 | 原因 |
|------|------|
| 模板分析前置 | 用户必须确认模板识别结果，否则AI大脑不知道如何调用工具 |
| Python管道独立 | 视频处理复杂，不适合放在Node.js |
| 使用SSE流 | 前端需要实时看到处理进度 |
| localStorage持久化 | 简化用户登录，无需数据库 |

### 4.2 模板路径处理

**问题**: 剪映模板中音频路径是相对路径（`materials/audio/xxx.mp3`）

**解决**: `template_parser.py` 新增 `source_draft_path` 字段保存模板目录

```python
spec["source_draft_path"] = os.path.dirname(content_path)  # 实际模板目录
```

### 4.3 中文路径处理

**问题**: FFmpeg在Windows下处理中文路径会失败

**解决**: 先复制到ASCII临时路径，再处理

### 4.4 字体样式克隆限制

**问题**: 模板中 `font_path` 指向模板制作者的电脑路径

**现状**: 只能复制字体参数值，无法保证字体文件存在。剪映会根据 `font_id` 查找系统字体。

---

## 五、已知限制（未解决）

| 问题 | 原因 | 影响 |
|------|------|------|
| 贴纸动画未正确应用 | 模板中"贴纸"实际是shapes+animations，不是纯sticker | 动效缺失 |
| 字体样式可能不匹配 | `font_path`指向他人电脑 | 字体不一致 |
| 关键帧动画未采集 | `extra_material_refs`映射不完整 | 无呼吸感缩放 |

---

## 六、测试账号

```
用户名: testuser
密码: test123
```

---

## 七、关键文件说明

### Python管道（E:\Code\定制程序\快速剪辑\）

| 文件 | 作用 | 重要函数 |
|------|------|----------|
| `pipeline_controller.py` | 主控制器，调度各模块 | `run()` |
| `template_parser.py` | 解析剪映模板，提取样式 | `parse_template()` |
| `style_applicator.py` | 应用模板样式到生成草稿 | `apply_template_to_project()` |
| `speech_segmenter.py` | 语音转写 | `transcribe()` |
| `silence_cutter.py` | 静音检测与剪除 | `compute_cut_list()` |
| `jy_wrapper.py` | 剪映工程读写 | `JyProject` 类 |

### 前端API（F:\CLAUDE CODE\VideoClipMaster\）

| 端点 | 方法 | 作用 |
|------|------|------|
| `/api/run` | POST | SSE流水线入口 |
| `/api/template/analyze` | GET | 解析模板，返回结构化结果 |
| `/api/ai/asr` | POST | MiniMax语音转写 |

### 前端组件

| 组件 | 作用 |
|------|------|
| `TemplateAnalyzer.tsx` | 展示模板分析结果，支持编辑 |
| `PresetSelector.tsx` | 选择模板 |
| `UserManagement/UserLogin.tsx` | 登录/注册 |

---

## 八、待优化项（优先级排序）

### 高优先级

1. **完善模板分析编辑功能**
   - 目前 `TemplateAnalyzer` 有编辑模式但未完全连接后端
   - 需要将用户修改的样式保存下来，传递给处理管道

2. **贴纸/动效支持**
   - 当前模板中贴纸实际是shapes+animations
   - 需要修改 `style_applicator.py` 处理混合类型的贴纸

3. **测试验证**
   - 用真实视频和模板走一遍完整流程
   - 在剪映中打开生成草稿，检查效果

### 中优先级

4. **错误处理优化**
   - ASR失败时的回退逻辑
   - FFmpeg报错时的友好提示

5. **进度展示细化**
   - 当前只有loading动画
   - 应该显示具体步骤进度

### 低优先级

6. **性能优化**
   - 模板解析缓存
   - 并行处理

---

## 九、启动命令

```bash
# 前端
cd F:\CLAUDE CODE\VideoClipMaster
npm run dev

# 访问
http://localhost:3000

# 测试账号
testuser / test123

# 用户模板路径
F:\CLAUDE CODE\yanlvsucai\燕律_工程模板

# 剪映草稿输出目录
D:\Program Files (x86)\JianyingPro Drafts\
```

---

## 十、参考文档

- `E:\Code\定制程序\快速剪辑\docs\PROJECT_SPEC.md` - 完整项目规格（含界面设计、JSON结构）
- `E:\Code\定制程序\快速剪辑\jianying-editor-skill\scripts\jy_wrapper.py` - 剪映工程封装

---

## 十一、快速上手建议

1. 先运行 `npm run dev` 启动前端
2. 用测试账号登录
3. 输入视频路径和模板路径
4. 点击"开始AI剪辑"，观察模板分析展示
5. 确认后观察处理流程
6. 在剪映中打开生成的草稿，评估效果
7. 根据效果决定优化方向
