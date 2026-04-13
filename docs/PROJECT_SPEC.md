# VideoClipMaster 项目完整规格说明书

> 最后更新: 2026-04-11
> 项目路径: `F:\CLAUDE CODE\VideoClipMaster`
> Python管道路径: `E:\Code\定制程序\快速剪辑`

---

## 一、项目定位

**目标**: 打造一个普通用户可用的 AI 视频剪辑系统。用户输入原始视频 + 剪映模板，系统自动生成可直接导入剪映使用的草稿工程文件。

**不是**: 不是"一句话生成高级视频"的系统，不是模板复刻工具，是**剪辑流水线工具**。

**核心价值**: 把重复性的剪辑工作（听写字幕、静音剪除、应用模板样式）自动化，让用户专注于创意决策。

---

## 二、核心流程

```
用户输入
    ├── 原始视频路径
    ├── 剪映模板路径（必须是完整工程文件夹）
    └── 指令（如："打造一支节奏紧凑的科普视频"）
         │
         ▼
┌─────────────────────────────────────────────┐
│  Step 1: 模板分析（可视化展示）               │
│  - 轨道结构解析                              │
│  - 字幕样式识别（正文字幕/重点字幕）           │
│  - 音频轨道识别（BGM/音效）                  │
│  - 贴纸/动效识别                            │
│  - 关键参数展示（字体/颜色/位置等）            │
│  - 用户确认/修正后进入下一步                   │
└─────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────┐
│  Step 2: 素材处理流水线                       │
│  - 语音转写（MiniMax ASR）                   │
│  - 静音检测与剪除（FFmpeg）                  │
│  - 关键词高亮标记                            │
└─────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────┐
│  Step 3: 生成草稿                            │
│  - 按静音点拼接视频片段                       │
│  - 应用模板字幕样式到ASR结果                  │
│  - 克隆模板的BGM/音效轨道                    │
│  - 生成封面                                 │
│  - 输出剪映可导入的草稿文件夹                  │
└─────────────────────────────────────────────┘
         │
         ▼
    用户在剪映中打开草稿，审查/微调后导出
```

---

## 三、模板分析展示规格（重点）

### 3.1 轨道结构表

| 字段 | 说明 | 示例 |
|------|------|------|
| track_index | 轨道序号 | 1, 2, 3... |
| track_name | 轨道名称 | VideoTrack, AudioTrack, TextTrack |
| track_type | 类型 | video / audio / text / sticker |
| segment_count | 片段数量 | 3 |
| render_index | 渲染层级 | 0=最底, 10=最顶 |

### 3.2 字幕轨道详情

| 字段 | 说明 | 示例 |
|------|------|------|
| material_id | 字幕材质ID | UUID |
| role | 语义角色 | subtitle_body（正文）/ subtitle_highlight（重点）|
| font_id | 字体ID | system_font / custom_xxx |
| font_path | 字体路径 | D:/Font/xxx.ttf |
| font_size | 字号 | 72 |
| font_color | 字体颜色 | #FFFFFF |
| stroke_width | 描边宽度 | 2 |
| stroke_color | 描边颜色 | #000000 |
| shadow_* | 阴影参数 | shadow_alpha, shadow_distance等 |
| position_y | Y轴位置 | 1200（竖屏1920分辨率下） |
| content_template | 文本模板 | `<text>原始文字</text>` |

**字幕作用说明**:
- `subtitle_body`: 通篇应用的正文字幕
- `subtitle_highlight`: 需要突出的重点字幕，配合关键词/音效使用

### 3.3 音频轨道详情

| 字段 | 说明 | 示例 |
|------|------|------|
| role | 音频角色 | bgm（背景音乐）/ sfx（音效）|
| material_name | 音频名称 | 开场音效.mp3 |
| material_path | 音频路径 | materials/audio/xxx.mp3 |
| duration_us | 持续时间（微秒）| 74800000 |
| volume | 音量 | 0.19 |
| start_us | 起始时间 | 0 |

**注意**: 模板中的音频路径通常是相对路径（`materials/audio/xxx.mp3`），需要拼接模板目录才能访问。

### 3.4 贴纸/动效详情

| 字段 | 说明 | 示例 |
|------|------|------|
| material_id | 贴纸材质ID | UUID |
| name | 贴纸名称 | 花瓣 |
| type | 类型 | sticker / shape（矩形等）|
| resource_id | 资源ID | UUID |
| animation_refs | 关联的动效ID列表 | [UUID1, UUID2] |
| transform | 位置/缩放/旋转 | {x, y, scale_x, scale_y, rotation} |
| extra_refs | 额外引用（动画等）| [UUID] |

### 3.5 关键参数汇总

| 参数类型 | 展示内容 |
|----------|----------|
| 视频 | resolution, fps, duration |
| 字幕样式 | font_id, font_size, color, stroke, shadow |
| 转场 | 转场类型列表 |
| 调色 | 色度抠图参数（如果有）|

### 3.6 用户修正界面要求

- 每个识别结果旁有"编辑"按钮
- 用户可手动修改错误识别
- 修改后的值用不同颜色标记
- 全部确认后才能进入下一步

---

## 四、技术架构

### 4.1 前端 (Next.js)

**项目路径**: `F:\CLAUDE CODE\VideoClipMaster`

| 路由 | 功能 |
|------|------|
| `/` | 主界面 - 输入素材、查看分析结果、处理流水线 |
| `/api/run` | SSE流式处理（旧管道） |
| `/api/director/stream` | SSE流式处理（新Director管道）|
| `/api/ai/asr` | MiniMax ASR语音转写 |
| `/api/user/*` | 用户管理API |

**状态管理**: Zustand (`src/lib/store.ts`)

**关键组件**:
- `PresetSelector.tsx` - 模板选择器
- `UserManagement/UserLogin.tsx` - 登录/注册

### 4.2 Python管道

**路径**: `E:\Code\定制程序\快速剪辑`

| 文件 | 功能 |
|------|------|
| `pipeline_controller.py` | 主控制器 |
| `template_parser.py` | 模板解析，提取样式规格 |
| `speech_segmenter.py` | 语音转写 |
| `silence_cutter.py` | 静音检测与剪除 |
| `keyword_highlighter.py` | 关键词提取 |
| `style_applicator.py` | 应用模板样式到草稿 |
| `cover_generator.py` | 封面生成 |
| `jianying-editor-skill/scripts/jy_wrapper.py` | 剪映工程读写封装 |

### 4.3 数据存储

| 数据 | 存储位置 |
|------|----------|
| 用户数据 | `data/users.json` |
| API Keys | `data/api-keys.json` |
| 模板解析缓存 | `cache/*.template.json` |
| 剪映草稿输出 | `D:\Program Files (x86)\JianyingPro Drafts\` |

### 4.4 API 接口

**用户认证**:
```
POST /api/user/register  {username, password} → {token, user}
POST /api/user/login     {username, password} → {token, user}
GET  /api/user/profile   (需Authorization header) → {user}
```

**流水线**:
```
POST /api/run
Body: {
  videoPath: string,
  preset: string,
  template: string (optional),
  templatePath: string (optional, 完整路径),
  outputName: string,
  topic: string,
  hostName: string,
  asrMethod: 'auto'|'whisper'|'gemini',
  keywordMethod: 'ai'|'local'
}
→ SSE stream
```

**ASR**:
```
POST /api/ai/asr
Body: {videoPath: string}
→ {success, segments: [{start, end, text}], count}
```

---

## 五、已知限制与注意事项

### 5.1 模板相关

1. **字体问题**: 模板中的 `font_path` 通常指向模板制作者的电脑路径，不是 Jianying 字体库ID。样式克隆时只能复制参数值，无法保证字体文件存在。

2. **音频路径**: 模板中的音频路径是相对路径（`materials/audio/xxx.mp3`），必须拼接模板目录才能访问。`source_draft_path` 字段已用于解析实际路径。

3. **贴纸类型**: 部分"贴纸轨道"实际是 shapes（矩形占位符）配合 animations（动效）实现，非真正的 sticker 素材。

4. **关键帧动画**: 模板的 `material_animations` 存储在 materials 中，但 segment 的 `extra_material_refs` 映射可能不完整。

### 5.2 处理相关

1. **静音剪除依赖 ASR**: 如果语音转写失败，静音剪除效果会很差。

2. **中文路径**: Windows 下 FFmpeg 处理含中文路径需要先复制到临时 ASCII 路径。

3. **剪映版本**: 高版本剪映（4.0+）的草稿 JSON 格式与旧版本不同，解析需兼容。

---

## 六、登录账号

**已有测试账号**:
- 用户名: `testuser`
- 密码: `test123`

---

## 七、开发启动命令

```bash
# 启动前端
cd F:\CLAUDE CODE\VideoClipMaster
npm run dev

# 访问地址
http://localhost:3000

# 模板路径（用户模板）
F:\CLAUDE CODE\yanlvsucai\燕律_工程模板

# 剪映草稿输出目录
D:\Program Files (x86)\JianyingPro Drafts\
```

---

## 八、交付检查清单

### 模板分析界面
- [ ] 展示所有轨道（视频/音频/字幕/贴纸）
- [ ] 字幕轨道区分正文字幕/重点字幕
- [ ] 音频轨道区分BGM/音效
- [ ] 关键参数可视化（字体/颜色/位置）
- [ ] 用户可编辑/确认分析结果

### 处理流水线
- [ ] 语音转写正常
- [ ] 静音剪除有效
- [ ] 字幕样式正确应用
- [ ] BGM/音效正确添加
- [ ] 草稿可在剪映中打开

### 用户体验
- [ ] 登录状态刷新保持
- [ ] 进度实时展示
- [ ] 错误信息清晰
- [ ] 可在剪映中直接打开结果

---

## 九、剪映草稿 JSON 结构参考

以用户模板 `F:\CLAUDE CODE\yanlvsucai\燕律_工程模板` 为例，draft_content.json 顶层结构：

```json
{
  "canvas_config": { "width": 1080, "height": 1920, "ratio": "9:16" },
  "duration": 74800000,  // 微秒
  "materials": {
    "audios": [          // 音频素材
      { "id": "...", "path": "materials/audio/xxx.mp3", "duration": 74800000, "name": "背景音乐" }
    ],
    "texts": [           // 文本素材（字幕）
      { "id": "...", "content": "<text>字幕内容</text>", "font_id": "...", "font_size": 72 }
    ],
    "videos": [         // 视频素材
      { "id": "...", "path": "...", "duration": 74800000 }
    ],
    "stickers": [        // 贴纸素材
      { "id": "...", "name": "花瓣", "path": "stickers/xxx.png" }
    ],
    "shapes": [          // 形状素材（矩形/圆形等）
      { "id": "...", "shape_type": 4, "fill_render_style": {...} }
    ],
    "material_animations": [  // 动效（贴纸/文字动画）
      { "id": "...", "type": "sticker_animation", "..." }
    ],
    "effects": [         // 转场/滤镜效果
      { "id": "...", "type": "transition", "..." }
    ],
    "video_effects": [   // 视频特效
      { "id": "...", "..." }
    ],
    "canvases": [        // 画布材质
      { "id": "...", "..." }
    ],
    "drafts": [          // 子草稿组合
      { "id": "...", "..." }
    ]
  },
  "tracks": [
    {
      "type": "video",           // video | audio | text | sticker
      "id": "...",
      "render_index": 0,         // 渲染层级，0=最底层
      "segments": [
        {
          "id": "...",
          "material_id": "...",   // 关联 materials 中对应素材
          "target_timerange": { "start": 0, "duration": 74800000 },
          "extra_material_refs": ["..."],  // 关联的动效/特效ID
          "clip": { "transform": {"x":0,"y":0}, "scale": {"x":1,"y":1} }
        }
      ]
    }
  ]
}
```

### 轨道类型详解

| type | 说明 | 关联素材 |
|------|------|----------|
| video | 视频轨道 | materials.videos |
| audio | 音频轨道 | materials.audios |
| text | 字幕轨道 | materials.texts |
| sticker | 贴纸轨道 | materials.stickers 或 materials.shapes |

### Segment 关键字段

| 字段 | 类型 | 说明 |
|------|------|------|
| material_id | string | 关联素材ID |
| target_timerange.start | int | 开始时间（微秒）|
| target_timerange.duration | int | 持续时间（微秒）|
| extra_material_refs | string[] | 关联动效/特效ID列表 |
| clip.transform | object | 位置 {x, y} |
| clip.scale | object | 缩放 {x, y} |

---

## 十、模板分析需提取的所有元素清单

基于上述结构，模板分析应识别并展示以下所有元素：

### 10.1 视频轨道 (video tracks)

| 字段 | 值示例 | 说明 |
|------|--------|------|
| track_index | 1 | 轨道序号 |
| track_type | video | 类型 |
| render_index | 0 | 渲染层级 |
| segment_count | 10 | 片段数 |
| segments[].material_id | UUID | 关联素材 |
| segments[].duration_us | 74800000 | 片段时长 |
| segments[].extra_material_refs | [UUID1, UUID2] | 关联动效 |
| segments[].transform | {x:0, y:0} | 位置 |
| segments[].scale | {x:1, y:1} | 缩放 |

### 10.2 音频轨道 (audio tracks)

| 字段 | 值示例 | 说明 |
|------|--------|------|
| track_index | 15 | 轨道序号 |
| track_type | audio | 类型 |
| render_index | 0 | 渲染层级 |
| role | bgm / sfx | 角色判断依据：单段+时长>50%总时长=BGM |
| segment_count | 1 | 片段数 |
| segments[].material_id | UUID | 关联素材 |
| segments[].material_name | 背景音乐.mp3 | 音频名称 |
| segments[].material_path | materials/audio/xxx.mp3 | 相对路径 |
| segments[].duration_us | 74800000 | 片段时长 |
| segments[].volume | 0.19 | 音量 |

### 10.3 字幕轨道 (text tracks)

| 字段 | 值示例 | 说明 |
|------|--------|------|
| track_index | 13 | 轨道序号 |
| track_type | text | 类型 |
| render_index | 10 | 渲染层级（字幕通常较高） |
| role | subtitle_body / subtitle_highlight | 正文/重点 |
| segment_count | 43 | 片段数 |
| material_id | UUID | 关联素材 |
| font_id | system_font | 字体ID |
| font_path | D:/Font/xxx.ttf | 字体路径 |
| font_size | 72 | 字号 |
| font_color | #FFFFFF | 颜色 |
| stroke_width | 2 | 描边宽度 |
| stroke_color | #000000 | 描边颜色 |
| shadow_alpha | 0.5 | 阴影透明度 |
| shadow_distance | 3 | 阴影距离 |
| shadow_angle | 45 | 阴影角度 |
| position_y | 1200 | Y轴位置（竖屏1920下） |

### 10.4 贴纸轨道 (sticker tracks)

| 字段 | 值示例 | 说明 |
|------|--------|------|
| track_index | 2 | 轨道序号 |
| track_type | sticker | 类型 |
| render_index | 10 | 渲染层级 |
| segment_count | 4 | 片段数 |
| material_id | UUID | 关联素材 |
| material_name | 花瓣 | 贴纸名称 |
| material_type | sticker / shape | 类型：真实贴纸/形状占位 |
| resource_id | UUID | 资源ID |
| animation_refs | [UUID1, UUID2] | 关联动效ID |
| transform | {x:0, y:0} | 位置 |
| scale | {x:1, y:1} | 缩放 |

### 10.5 动效/特效 (effects & animations)

| 字段 | 值示例 | 说明 |
|------|--------|------|
| animation_id | UUID | 动效ID |
| type | sticker_animation | 类型：贴纸动效/文字动效 |
| duration_us | 3000000 | 动效持续时间 |
| segment_ref | UUID | 应用到哪个segment |

### 10.6 转场效果 (transitions)

| 字段 | 值示例 | 说明 |
|------|--------|------|
| transition_id | UUID | 转场ID |
| name | 闪黑 | 转场名称 |
| duration_us | 500000 | 持续时间 |

### 10.7 全局参数

| 字段 | 值示例 | 说明 |
|------|--------|------|
| canvas.width | 1080 | 分辨率宽 |
| canvas.height | 1920 | 分辨率高 |
| canvas.ratio | 9:16 | 比例 |
| fps | 30 | 帧率 |
| duration_us | 74800000 | 总时长 |

---

## 十一、模板分析展示界面设计要求

### 11.1 整体布局

```
┌────────────────────────────────────────────────────────────┐
│  📋 模板分析结果                              [编辑模式]    │
├────────────────────────────────────────────────────────────┤
│                                                            │
│  ┌─ 基础信息 ──────────────────────────────────────────┐   │
│  │  分辨率: 1080x1920  比例: 9:16  时长: 74.8s       │   │
│  │  帧率: 30fps  轨道总数: 20                           │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                            │
│  ┌─ 轨道结构 ──────────────────────────────────────────┐   │
│  │ #1  VideoTrack    video      片段:10  层级:0         │   │
│  │ #2  StickerTrack  sticker    片段:1   层级:2         │   │
│  │ ...                                                │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                            │
│  ┌─ 字幕样式 (43条) ───────────────────────────────────┐   │
│  │  [正文字幕] 42条    [重点字幕] 4条                    │   │
│  │  ├─ 正文字幕样式                                     │   │
│  │  │    字体: 系统默认  字号: 72  颜色: #FFFFFF        │   │
│  │  │    描边: 2px #000000  阴影: 0.5/3px/45°         │   │
│  │  │    位置Y: 1200                                   │   │
│  │  └─ 示例: "这是正文字幕内容..."                       │   │
│  │  ├─ 重点字幕样式                                     │   │
│  │  │    字体: 永胜粗宋  字号: 80  颜色: #FFD700      │   │
│  │  │    (配合音效/关键词使用)                          │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                            │
│  ┌─ 音频轨道 (13条) ───────────────────────────────────┐   │
│  │  BGM: 1条   音效: 12条                              │   │
│  │  ├─ BGM轨道                                          │   │
│  │  │    音乐名: 背景音乐.mp3   时长: 74.8s   音量: 19% │   │
│  │  └─ SFX轨道                                          │   │
│  │       音效1: materials/audio/xxx.mp3                 │   │
│  │       音效2: materials/audio/yyy.mp3                 │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                            │
│  ┌─ 贴纸/动效 (7组) ───────────────────────────────────┐   │
│  │  #2  贴纸1  花瓣  +  落花动效(2.0s)                  │   │
│  │  #4  贴纸4  星星  +  闪烁动效(1.5s)                  │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                            │
│  ┌─ 转场/特效 ─────────────────────────────────────────┐   │
│  │  闪黑 x3   溶解 x2   缩放 x1                         │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                            │
├────────────────────────────────────────────────────────────┤
│  [返回修改]                              [确认并开始处理]  │
└────────────────────────────────────────────────────────────┘
```

### 11.2 用户可编辑的内容

| 元素 | 可编辑字段 | 默认值 |
|------|-----------|--------|
| 字幕角色 | role (正文/重点) | 自动识别 |
| 字幕样式 | font_size, color, position | 从模板提取 |
| 音频角色 | role (BGM/SFX) | 自动识别 |
| 音频音量 | volume | 从模板提取 |
| 贴纸关联 | 绑定的动效 | 从模板提取 |
| 删除 | 可删除错误识别 | - |
| 新增 | 可手动添加未识别到的 | - |
