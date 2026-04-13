# VideoClipMaster 核心改造方案

> 日期: 2026-04-12
> 状态: 待确认

---

## 一、问题诊断总结

当前系统采用"从零生成"架构：新建空白剪映工程 → ASR → 逐条添加字幕 → 后置热修补样式。这个路线有 5 个致命缺陷：

| # | 问题 | 严重度 | 根因 |
|---|------|--------|------|
| 1 | 字幕样式严重丢失 | 致命 | `add_text_simple()` 只支持纯文本+基础描边，无法生成花字/特效字/富文本渐变 |
| 2 | 关键词高亮是假的 | 致命 | `keyword_highlighter.py` 把一句话拆成碎片字幕块模拟变色，视觉上闪烁跳动 |
| 3 | 模板解析命中率低 | 严重 | `_find_draft_content()` 没有优先搜索 `template.json.bak`，而 `draft_content.json` 是加密的 |
| 4 | 音效/贴纸/BGM 空壳 | 严重 | `asset_triggers` 引用的文件路径不存在，模板中的真实音效资源未被复用 |
| 5 | 剪气口无节奏感 | 中等 | 静音剪除只是简单拼接，没有呼吸间隔和转场衔接 |

---

## 二、核心策略：模板克隆 + 内容注入

放弃"从零生成"，改为"模板克隆法"。

```mermaid
flowchart TD
    A[甲方提供模板工程 template.json.bak] --> B[深度解析模板 JSON]
    B --> C[提取样式基因库]
    C --> C1[正文字幕样式 segment 原型]
    C --> C2[特效字样式 segment 原型]
    C --> C3[标题样式 segment 原型]
    C --> C4[贴纸/音效/BGM 轨道结构]
    
    D[新视频素材] --> E[ASR 语音转写]
    E --> F[AI 语义分析: 识别关键词/重点句/标题]
    
    C1 --> G[模板克隆引擎]
    C2 --> G
    C3 --> G
    C4 --> G
    F --> G
    
    G --> H[生成新的 draft_content.json]
    H --> I[复制模板资源文件到新工程]
    I --> J[输出完整剪映草稿]
```

核心思想：不通过 pyJianYingDraft API 生成字幕样式，而是直接操作 JSON，用模板中已有的 segment 作为"原型"进行克隆和内容替换。

---

## 三、分步改造计划

### Phase 1: 模板基因提取器 (template_gene_extractor.py)

从 `template.json.bak` 中提取所有可复用的"基因"：

1. 扫描所有 text 轨道的 segments，按角色分类：
   - `subtitle_body`: 正文字幕（白色，带描边）
   - `subtitle_highlight`: 特效字/重点字（各种颜色 ffde00/ab2c3b/2d2d2d/a74f59）
   - `title`: 标题字幕
   - `watermark`: 水印
2. 对每种角色，保存完整的 segment JSON 原型（包含 material_id 引用的 text material 完整结构、clip_settings、extra_material_refs 引用的动画/花字效果）
3. 提取音频轨道的 BGM 和音效 segment 原型 + 对应的 materials 条目
4. 提取贴纸轨道的 segment 原型
5. 提取转场效果列表
6. 输出一个 `template_genes.json` 文件

### Phase 2: 智能内容注入器 (content_injector.py)

替代当前的 `generative_builder.py` 核心逻辑：

1. 复制模板工程文件夹结构（materials/audio, materials/sticker, matting 等资源目录）
2. 以 `template.json.bak` 为骨架创建新的 `draft_content.json`
3. 清空模板中的视频轨和字幕轨 segments（保留轨道定义和 materials 结构）
4. 注入新视频素材：
   - 根据 ASR 时间轴，生成视频轨 segments（剪气口逻辑）
   - 每个 segment 引用新视频文件，设置正确的 source_timerange 和 target_timerange
5. 注入字幕：
   - 对每条 ASR 结果，克隆正文字幕的 segment 原型
   - 替换 text material 中的 content 字段为实际文本
   - 替换 timerange 为实际时间戳
   - 生成新的 UUID 作为 material_id 和 segment id
6. 注入特效字：
   - AI 识别出的关键词/重点句，克隆对应颜色的特效字 segment 原型
   - 保留原型中的 extra_material_refs（花字效果、动画）
   - 只替换文本内容和时间戳

### Phase 3: 关键词高亮重构

彻底废弃"碎片拆分法"，改用剪映原生的富文本机制：

1. 研究模板中特效字的 text material 的 `content` 字段结构（剪映用 XML-like 富文本格式存储颜色信息）
2. 实现富文本内容生成器：在一个字幕块内，对不同文字设置不同颜色
3. 如果富文本格式过于复杂无法逆向，则退而求其次：
   - 正文字幕保持整句白色
   - 关键词单独用一个特效字 segment 叠加在正文上方（模板中就是这么做的）
   - 这样视觉上是"关键词弹出高亮"效果，比碎片拆分自然得多

### Phase 4: 音效/贴纸/BGM 真实复用

1. 从模板中提取所有音效文件的实际路径（`materials/audio/*.mp3`）
2. 复制这些音效文件到新工程的 materials 目录
3. BGM 轨道：直接克隆模板的 BGM segment，调整时长匹配新视频
4. 音效轨道：根据 AI 识别的关键词触发点，克隆模板中对应的音效 segment
5. 贴纸轨道：同理克隆模板贴纸 segment，调整时间戳

### Phase 5: 剪气口节奏优化

1. 改进静音检测参数：
   - 短停顿（< 0.3s）：保留，这是自然呼吸
   - 中停顿（0.3s - 0.8s）：压缩到 0.15s
   - 长停顿（> 0.8s）：剪除，但保留 0.1s 间隔
2. 在段落切换处（AI 识别的语义断点）插入微转场
3. 视频轨 segments 之间添加 0.05s 的微重叠，避免黑帧

### Phase 6: 前端适配和流水线整合

1. 更新 `generative_builder.py` 的 main 函数，调用新的模板克隆引擎
2. 保持现有的 SSE 进度上报格式不变
3. 更新 `harness_controller.py` 的验证逻辑
4. 前端无需大改，只需更新模板分析展示组件

---

## 四、技术风险与应对

| 风险 | 应对策略 |
|------|---------|
| template.json.bak 的 JSON 结构在不同剪映版本间可能不同 | 做版本检测（读取 new_version 字段），对关键字段做兼容性处理 |
| 克隆 segment 时 UUID 冲突 | 所有 id/material_id 统一用 uuid4 重新生成，建立旧ID→新ID映射表 |
| 花字效果依赖本地资源文件 | 从模板工程复制 materials/sticker、artistEffect 等资源目录 |
| matting 抠像数据与原视频绑定 | 新视频需要重新触发剪映的智能抠像，或跳过抠像功能 |
| 富文本 content 字段格式复杂 | 先用"叠加层"方案兜底，后续逐步逆向富文本格式 |

---

## 五、文件变更清单

| 操作 | 文件 | 说明 |
|------|------|------|
| 新建 | `pipeline/core/template_gene_extractor.py` | 模板基因提取器 |
| 新建 | `pipeline/core/content_injector.py` | 内容注入器（核心引擎） |
| 新建 | `pipeline/core/draft_cloner.py` | 剪映草稿克隆工具 |
| 重写 | `pipeline/core/keyword_highlighter.py` | 废弃碎片法，改用叠加层法 |
| 重写 | `pipeline/core/generative_builder.py` | 主流程改为模板克隆路线 |
| 修改 | `pipeline/core/speech_segmenter.py` | 优化剪气口节奏参数 |
| 修改 | `pipeline/presets/yanlv_preset.json` | 更新音效/贴纸路径为模板真实资源 |
| 不动 | `.agent/skills/jianying-editor/` | 遵守架构天条，不修改技能包 |
| 不动 | `src/` 前端代码 | 基本不需要改动 |
