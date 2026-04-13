# 📋 模板样式提取与AI导演应用 - 交接文档

> **项目**: VideoClipMaster AI 视频剪辑系统  
> **日期**: 2026-04-12  
> **版本**: v5.0  
> **状态**: 🔴 待实施

---

## 一、核心原则

### 1.1 提取要求

**提取必须完整，无缺失。**

| 情况 | 处理方式 |
|------|---------|
| 模板中有预设 | 完整提取，无缺失 |
| 模板中无预设 | 无法提取，标记为"无预设" |
| 模板加密/无bak | 降级到视觉提取，精度下降 |

### 1.2 AI导演不需要预设库

人工剪辑需要预设库来提高效率，但AI导演能力更强：

| 人工剪辑 | AI导演 |
|---------|--------|
| 需要预设库存储样式 | 直接分析模板样式，应用到素材 |
| 手动套预设 | AI语义理解后自动匹配 |
| 逐个元素应用 | 批量智能应用 |

**AI导演的工作方式**:
```
模板样式 ──→ AI分析 ──→ 语义理解 ──→ 应用到新素材
              ↓
         理解模板用了
         哪些样式，为
         什么这样用
```

---

## 二、模板样式提取

### 2.1 提取目标

从模板中提取实际使用的样式，而非预设定义：

```typescript
interface TemplateStyle {
  // 实际在用的字幕样式
  subtitles: {
    // 标题字幕
    title: {
      font: string;
      size: number;
      color: string;
      position: { x: number; y: number };
      animation: string;
      // ... 所有实际使用的参数
    };
    // 正文字幕
    body: { /* 同上 */ };
    // 高亮字幕
    highlight: { /* 同上 */ };
  };
  
  // 实际使用的贴纸
  stickers: StickerStyle[];
  
  // 实际使用的音效
  soundEffects: {
    enter: string;
    exit: string;
    emphasis: string;
  };
  
  // 实际使用的转场
  transitions: TransitionStyle[];
  
  // 实际使用的BGM风格
  bgmStyle?: {
    tempo: string;
    mood: string;
  };
}
```

### 2.2 提取完整性保证

```typescript
interface ExtractionResult {
  success: boolean;
  
  // 是否有预设信息
  hasPresets: boolean;
  
  // 提取到的样式
  styles: TemplateStyle;
  
  // 如果没有预设，标记原因
  noPresetReason?: 'no_preset_in_template' | 'encrypted' | 'corrupted';
  
  // 精度评估
  precision: 'high' | 'medium' | 'low';  // 高=有预设完整, 中=有预设不完整, 低=无预设
  
  // 缺失字段
  missingFields: string[];
}
```

### 2.3 提取场景

| 场景 | 模板状态 | 提取结果 | 精度 |
|------|---------|---------|------|
| A | 有预设 + 明文bak | 完整提取 | 高 |
| B | 有预设 + 加密 | 仅视觉提取 | 中 |
| C | 无预设 + 明文bak | 提取实际样式 | 中 |
| D | 无预设 + 加密 | 仅视觉提取 | 低 |
| E | 文件损坏 | 失败 | 失败 |

---

## 三、AI导演应用

### 3.1 AI导演不需要预设

AI导演直接分析模板样式的"语义"：

```
模板样式分析:
  - 颜色: 深蓝+金色+白 → 语义: "高端正式"
  - 字体: 黑体粗体 → 语义: "严肃权威"
  - 位置: 底部居中 → 语义: "口播风格"
  - 动画: 简洁淡入 → 语义: "专业不花哨"

新素材分析:
  - 内容: 法律咨询
  - 语气: 严肃专业
  - 受众: 普通大众

AI决策:
  - 采用模板的高端正式风格
  - 字体保持黑体
  - 位置保持底部居中
  - 根据素材长度调整动画时长
```

### 3.2 应用决策逻辑

```typescript
interface StyleMapping {
  templateStyle: TemplateStyle;
  newMaterial: {
    type: '口播' | '宣传' | '评测';
    tone: '严肃' | '活泼' | '专业';
    duration: number;
    content: string;
  };
}

interface DirectorDecision {
  // 直接采用模板样式
  adoptDirectly: string[];  // ["字体", "颜色"]
  
  // 需要调整的样式
  adapt: {
    parameter: string;
    templateValue: any;
    adaptedValue: any;
    reason: string;
  }[];
  
  // 不采用模板的样式
  ignore: {
    parameter: string;
    reason: string;
  }[];
}

// 示例
const decision: DirectorDecision = {
  adoptDirectly: ['font', 'color', 'position'],
  adapt: [
    {
      parameter: 'animation_duration',
      templateValue: 500,  // ms
      adaptedValue: 300,
      reason: '新素材语速更快，缩短动画时长匹配'
    }
  ],
  ignore: []
};
```

### 3.3 无预设时的处理

```typescript
function handleNoPreset(extraction: ExtractionResult, material: NewMaterial): DirectorDecision {
  if (extraction.hasPresets) {
    // 有预设 → 完整分析应用
    return applyWithPresets(extraction.styles, material);
  }
  
  // 无预设 → AI需要更强的语义推断能力
  if (extraction.precision === 'high') {
    // 虽然无预设但精度高，直接分析实际样式
    return applyStyleAnalysis(extraction.styles, material);
  }
  
  // 精度低或失败 → 降级处理
  return applyFallbackStyle(material);
}
```

---

## 四、技术架构

### 4.1 提取模块

```
Input: template.json.bak (或 draft_cover.jpg 降级)
         │
         ▼
┌─────────────────────────────────────────┐
│         TemplateStyleExtractor           │
├─────────────────────────────────────────┤
│                                         │
│  1. 检查是否有预设定义                   │
│     ├── 有 → 提取预设                   │
│     └── 无 → 跳过预设提取               │
│                                         │
│  2. 提取实际使用的样式                   │
│     ├── 遍历tracks                     │
│     ├── 分析segments                    │
│     └── 汇总样式                        │
│                                         │
│  3. 提取精度评估                        │
│     └── 输出precision评级               │
│                                         │
└─────────────────────────────────────────┘
         │
         ▼
Output: ExtractionResult
```

### 4.2 导演决策模块

```
Input: ExtractionResult + NewMaterial
         │
         ▼
┌─────────────────────────────────────────┐
│           DirectorBrain                 │
├─────────────────────────────────────────┤
│                                         │
│  1. 语义分析                            │
│     ├── 分析模板风格的语义               │
│     └── 分析新素材的语义                 │
│                                         │
│  2. 样式匹配                            │
│     ├── 匹配 → 直接采用                 │
│     ├── 冲突 → 调整                     │
│     └── 无关 → 忽略                     │
│                                         │
│  3. 生成决策                            │
│     └── 输出DirectorDecision            │
│                                         │
└─────────────────────────────────────────┘
         │
         ▼
Output: DirectorDecision
```

---

## 五、验收标准

### 5.1 提取验收

| 标准 | 要求 |
|------|------|
| 完整性 | 有预设的模板必须100%提取 |
| 准确性 | 提取的样式参数值必须正确 |
| 精度评估 | 必须输出precision评级 |

### 5.2 应用验收

| 标准 | 要求 |
|------|------|
| 风格一致 | 成片风格与模板保持一致 |
| 语义匹配 | 根据素材类型调整得当 |
| 无违和感 | 成片观感自然，不生硬 |

---

## 六、文档更新

完成后需更新:
- [ ] `docs/PROJECT_SPEC.md`
- [ ] `CLAUDE.md`
- [ ] `AI_SYNC_BOARD.md`

---

**文档版本**: v5.0  
**核心变化**: 
- 提取必须完整，有预设就提取，无预设则标记
- AI导演不需要预设库，直接分析模板样式语义后应用到新素材
