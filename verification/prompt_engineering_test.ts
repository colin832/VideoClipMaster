/**
 * VideoClipMaster 提示词工程验证脚本
 * 
 * 用途：验证模板解析/字幕生成的系统提示词是否有效
 * 模型：MiniMax M2.7-highspeed
 * 
 * 使用方法：
 * 1. 填入你的 MiniMax API Key
 * 2. 运行: npx ts-node verification/prompt_engineering_test.ts
 */

// 使用 Node.js 18+ 内置 fetch，无需额外导入

const API_KEY = "sk-cp-xmStQY4xrUe1B6cg3_UKPcuTVifmeHl28zPM98tN6bk_sjc2f1q3uGqqil0RDmdvcpE5YyiUku1ZPaqMDmDB_7qZAg32nRsRlzHi1F1soChVOomDz77DlIs";  // MiniMax API Key
const BASE_URL = "https://api.minimaxi.com/anthropic";
const MODEL = "MiniMax-M2.7-highspeed";

// ═══════════════════════════════════════════════════════════════════════════════
// 燕律剪辑样式规范（从 燕律剪辑要求.docx 提取）
// ═══════════════════════════════════════════════════════════════════════════════
const YANLV_STYLE_SPEC = {
  "字幕": {
    "正文": { "说明": "纯白纯黑", "colors": ["#FFFFFF", "#000000"] },
    "重点字": { "说明": "高亮文字", "colors": ["#ffde00"] }
  },
  "特效字": {
    "第一种特效字": { "colors": ["#ffde00"] },
    "第二种特效字": { "colors": ["#ffde00"] },
    "第三种特效词": { "colors": ["#ab2c3b"] },
    "第四种特效词": { "colors": ["#2d2d2d"] },
    "动态特效词1": { "colors": ["#ffde00"] },
    "动态特效词2": { "colors": ["#ffde00"] },
    "第六种特效词": { "colors": ["#a74f59"] },
    "动态特效字3": { "colors": [] },  // 无Hex说明
    "动态特效字4": { "colors": ["#ffde00"] }
  },
  "标题": {
    "燕律": { "说明": "无单独说明" },
    "小标题": { "colors": ["#ffde00"] }
  },
  "音乐": { "说明": "类似都可", "音量范围": "-15——-18dB" },
  "贴纸": { "说明": "参考" },
  "音效": { "说明": "配合贴纸" }
};

// ═══════════════════════════════════════════════════════════════════════════════
// 测试1: 模板样式解析提示词
// ═══════════════════════════════════════════════════════════════════════════════
const TEMPLATE_PARSING_PROMPT = `你是一个专业的视频剪辑模板分析师。

## 任务
分析以下视频剪辑模板的样式规范，并输出结构化的样式参数。

## 燕律模板样式规范（从剪辑要求文档提取）
${JSON.stringify(YANLV_STYLE_SPEC, null, 2)}

## 输出要求
请输出以下JSON格式：
{
  "字幕样式": {
    "正文字幕": {
      "字体": "字体名称",
      "字号": 数字,
      "颜色": "#Hex",
      "描边": { "宽度": 数字, "颜色": "#Hex" },
      "阴影": { "启用": true/false, "透明度": 0-1, "距离": 数字 }
    },
    "重点字幕": {
      "字体": "字体名称", 
      "字号": 数字,
      "颜色": "#ffde00",
      "特效": "描述"
    }
  },
  "标题样式": {
    "主标题": { "颜色": "#Hex", "位置": "描述" },
    "小标题": { "颜色": "#ffde00" }
  },
  "特效字幕": {
    "第一种": { "颜色": "#ffde00", "动画": "描述" },
    "第二种": { "颜色": "#ffde00", "动画": "描述" },
    // ... 其他特效字
  },
  "音频规范": {
    "BGM音量": "-15——-18dB",
    "音效规则": "配合贴纸使用"
  }
}

请直接输出JSON，不要有其他内容。`;

// ═══════════════════════════════════════════════════════════════════════════════
// 测试2: 字幕分类与变色提示词
// ═══════════════════════════════════════════════════════════════════════════════
const SUBTITLE_CLASSIFICATION_PROMPT = `你是一个专业的视频剪辑字幕处理专家。

## 任务
对字幕片段进行语义分类，并根据模板规范决定是否需要变色处理。

## 燕律模板变色规则
- 重点字/词：使用 #ffde00（黄色）高亮
- 第三种特效词：使用 #ab2c3b（暗红色）
- 第四种特效词：使用 #2d2d2d（深灰色）
- 第六种特效词：使用 #a74f59（粉棕色）
- 动态特效词：使用 #ffde00（黄色）
- 其他正文：保持 #FFFFFF（白色）

## 字幕片段示例
[
  {"start": 0.0, "end": 2.5, "text": "今天给大家介绍一个重要话题"},
  {"start": 2.5, "end": 5.0, "text": "这个*合同陷阱*一定要警惕"},
  {"start": 5.0, "end": 8.0, "text": "很多人都会犯的错误"},
  {"start": 8.0, "end": 10.5, "text": "尤其是*年轻人*要注意"}
]

## 输出要求
请分析每个字幕片段，输出JSON格式：
{
  "segments": [
    {
      "index": 0,
      "original": "今天给大家介绍一个重要话题",
      "role": "正文",
      "highlight_words": [],
      "final_color": "#FFFFFF"
    },
    {
      "index": 1,
      "original": "这个*合同陷阱*一定要警惕",
      "role": "重点字幕",
      "highlight_words": ["合同陷阱"],
      "final_color": "#ffde00"
    }
    // ... 其他片段
  ]
}

请直接输出JSON。`;

// ═══════════════════════════════════════════════════════════════════════════════
// 测试3: 导演策略生成提示词
// ═══════════════════════════════════════════════════════════════════════════════
const DIRECTOR_STRATEGY_PROMPT = `你是一个专业的视频剪辑导演（MiniMax Director Brain）。

## 背景
用户有一段原始视频素材，需要按照燕律模板的风格进行剪辑。
模板规范了字幕样式、颜色、位置、动效等参数。

## 燕律模板核心规范
- 重点字颜色：#ffde00（黄色）
- 正文字幕颜色：#FFFFFF（白色）
- 特效词颜色：#ab2c3b, #2d2d2d, #a74f59
- 音量范围：-15——-18dB

## 输入信息
视频信息：
- 时长：45秒
- 主题：法律科普
- 内容：讲解合同陷阱的识别与防范

字幕时间轴（ASR结果）：
- [0.0s-2.5s] 今天给大家介绍一个重要话题
- [2.5s-5.0s] 这个*合同陷阱*一定要警惕
- [5.0s-8.0s] 很多人都会犯的错误
- [8.0s-10.5s] 尤其是*年轻人*要注意

## 输出要求
生成导演创意简报，输出JSON：
{
  "剪辑节奏": "快节奏/中等节奏/慢节奏 + 理由",
  "重点片段": [1, 3],  // 重点字幕的片段索引
  "剪辑风格": "风格描述",
  "配乐建议": "配乐风格建议",
  "字幕处理策略": {
    "需要变色的词": ["合同陷阱", "年轻人"],
    "变色方案": {
      "合同陷阱": "#ffde00",
      "年轻人": "#ffde00"
    }
  },
  "转场建议": ["闪黑", "溶解"],
  "总时长预估": "40-45秒"
}

请直接输出JSON。`;

// ═══════════════════════════════════════════════════════════════════════════════
// API 调用函数
// ═══════════════════════════════════════════════════════════════════════════════

async function callMinimaxAPI(prompt: string, systemPrompt?: string): Promise<string> {
  const url = `${BASE_URL}/v1/messages`;
  
  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [
    { role: 'user', content: prompt }
  ];

  const requestBody: Record<string, unknown> = {
    model: MODEL,
    max_tokens: 4096,
    messages,
  };

  if (systemPrompt) {
    requestBody.system = systemPrompt;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API request failed: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  const textContent = data.content?.find(
    (block: { type: string; text?: string }) => block.type === 'text'
  );

  return textContent?.text || '';
}

// ═══════════════════════════════════════════════════════════════════════════════
// 主测试函数
// ═══════════════════════════════════════════════════════════════════════════════

async function runTests() {
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("VideoClipMaster 提示词工程验证测试");
  console.log(`模型: ${MODEL}`);
  console.log("═══════════════════════════════════════════════════════════════\n");

  // 检查 API Key 是否为空
  if (!API_KEY || API_KEY.trim() === "") {
    console.error("❌ 错误：请先在脚本中填入你的 MiniMax API Key");
    console.log("   编辑文件: verification/prompt_engineering_test.ts");
    console.log("   修改 API_KEY 常量");
    process.exit(1);
  }

  console.log("✅ API Key 已配置\n");

  // 测试1：模板样式解析
  console.log("───────────────────────────────────────────────────────────────");
  console.log("测试 1: 模板样式解析提示词");
  console.log("───────────────────────────────────────────────────────────────");
  try {
    const result1 = await callMinimaxAPI(TEMPLATE_PARSING_PROMPT);
    console.log("📤 模型输出:");
    console.log(result1);
    console.log("");
    
    // 尝试解析 JSON
    try {
      const parsed = JSON.parse(result1);
      console.log("✅ JSON 解析成功");
      console.log("   字幕样式:", JSON.stringify(parsed.字幕样式, null, 2));
    } catch {
      console.log("⚠️ JSON 解析失败（非JSON格式，可能是正常输出）");
    }
  } catch (err) {
    console.error("❌ 测试失败:", err);
  }

  console.log("\n");

  // 测试2：字幕分类与变色
  console.log("───────────────────────────────────────────────────────────────");
  console.log("测试 2: 字幕分类与变色提示词");
  console.log("───────────────────────────────────────────────────────────────");
  try {
    const result2 = await callMinimaxAPI(SUBTITLE_CLASSIFICATION_PROMPT);
    console.log("📤 模型输出:");
    console.log(result2);
    console.log("");
    
    try {
      const parsed = JSON.parse(result2);
      console.log("✅ JSON 解析成功");
      console.log("   片段数量:", parsed.segments?.length || 0);
      const highlightedCount = parsed.segments?.filter((s: any) => s.highlight_words?.length > 0).length || 0;
      console.log("   需要变色的片段:", highlightedCount);
    } catch {
      console.log("⚠️ JSON 解析失败（非JSON格式，可能是正常输出）");
    }
  } catch (err) {
    console.error("❌ 测试失败:", err);
  }

  console.log("\n");

  // 测试3：导演策略生成
  console.log("───────────────────────────────────────────────────────────────");
  console.log("测试 3: 导演策略生成提示词");
  console.log("───────────────────────────────────────────────────────────────");
  try {
    const result3 = await callMinimaxAPI(DIRECTOR_STRATEGY_PROMPT);
    console.log("📤 模型输出:");
    console.log(result3);
    console.log("");
    
    try {
      const parsed = JSON.parse(result3);
      console.log("✅ JSON 解析成功");
      console.log("   剪辑节奏:", parsed.剪辑节奏);
      console.log("   重点片段:", parsed.重点片段);
      console.log("   需要变色的词:", parsed.字幕处理策略?.需要变色的词);
    } catch {
      console.log("⚠️ JSON 解析失败（非JSON格式，可能是正常输出）");
    }
  } catch (err) {
    console.error("❌ 测试失败:", err);
  }

  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("测试完成");
  console.log("═══════════════════════════════════════════════════════════════");
}

// 运行测试
runTests().catch(console.error);
