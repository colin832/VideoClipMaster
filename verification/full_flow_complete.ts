/**
 * 完整流程测试 - ASR + 字幕变色 + 导演策略
 * 使用 TypeScript 版本
 */
const API_KEY = "sk-cp-xmStQY4xrUe1B6cg3_UKPcuTVifmeHl28zPM98tN6bk_sjc2f1q3uGqqil0RDmdvcpE5YyiUku1ZPaqMDmDB_7qZAg32nRsRlzHi1F1soChVOomDz77DlIs";
const BASE_URL = "https://api.minimaxi.com/anthropic";
const MODEL = "MiniMax-M2.7-highspeed";

// ASR 结果
const ASR_RESULT = "大家好。大家好，我是燕律师。最近看守所里多了不少年轻人，尤其是00后，很多都因为不懂法贪小便宜，拆了本来可以避开的坑。这里就有三个坑，家长一定要反复提醒孩子，千万要避开。第一个坑是帮人转账刷脸。朋友一句，帮个小忙。转个账，刷个脸，你以为是人情，其实可能就是在帮犯罪分子洗钱。一旦涉案金额达标，就可能构成刑事犯罪。严重的要判三年以上有期徒刑，青春直接毁在仗义上。第二个坑，找工作误入诈骗公司，有些所谓的理财公司招聘时吹的天花乱坠，实际上干的全是骗人的勾当，很多年轻人直。接就被抓，才知道自己成了诈骗链条的一环，才知道自己成了诈骗链条的一环，稀里糊涂就犯了罪。第三个坑，出借出售两卡一证，自己的银行卡、手机卡、身份证，绝对不能借，更不能卖。千万别为了几千元的好处费就松口。骗子拿你的卡去洗钱、走赃款，你直接就成了共犯，要承担连带责任。人生的路还长，别让一时的糊涂，一点小利毁了自己的未来。记住，银行卡、手机卡、身份证三不见，找工作多核实帮人帮帮人忙，多留心，守住法律底线，才是对自己最好的保护。";

async function callMinimaxAPI(prompt: string): Promise<string> {
  const response = await fetch(`${BASE_URL}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  const data = await response.json();
  return data.content?.[0]?.text || '';
}

async function main() {
  console.log("=" .repeat(60));
  console.log("完整流程测试 - ASR + 字幕变色 + 导演策略");
  console.log("=".repeat(60));
  
  console.log(`\n[ASR 结果] (${ASR_RESULT.length} 字符)`);
  console.log("-".repeat(40));
  console.log(ASR_RESULT.substring(0, 200) + "...");
  
  // 步骤1: 字幕变色处理
  console.log("\n\n" + "=".repeat(60));
  console.log("步骤1: 字幕变色处理");
  console.log("=".repeat(60));
  
  const highlightPrompt = `你是一个专业的视频剪辑字幕处理专家。

## 任务
分析以下字幕内容，识别需要高亮的重点词汇。

## 燕律模板高亮规则
- 重点词：使用 #ffde00（黄色）高亮
- 法律关键词：如"犯罪"、"刑事"、"有期徒刑"、"诈骗"、"共犯"等
- 警告提醒词：如"坑"、"千万别"、"绝对不能"等

## 字幕内容
${ASR_RESULT}

## 输出要求
输出JSON格式：
{
  "highlighted_segments": [
    {"original": "原句", "highlighted": "<yellow>高亮文本</yellow>", "keywords": ["关键词"]}
  ],
  "total_segments": 5,
  "highlight_count": 10,
  "key_highlights": ["坑", "犯罪", "诈骗"]
}

请直接输出JSON。`;

  console.log("\n正在调用 MiniMax M2.7 模型...");
  try {
    const result1 = await callMinimaxAPI(highlightPrompt);
    console.log("\n[字幕变色结果]");
    console.log(result1);
  } catch (err) {
    console.error("[ERROR]", err);
  }
  
  // 步骤2: 导演策略生成
  console.log("\n\n" + "=".repeat(60));
  console.log("步骤2: 导演策略生成");
  console.log("=".repeat(60));
  
  const directorPrompt = `你是一个专业的视频剪辑导演。

## 任务
基于字幕内容，生成专业的剪辑策略。

## 视频信息
- 时长：约 45 秒
- 主题：法律科普 - 三个法律陷阱
- 目标观众：家长和年轻人

## 字幕内容
${ASR_RESULT}

## 燕律模板规范
- 重点字颜色：#ffde00（黄色）
- 正文字幕颜色：#FFFFFF（白色）
- BGM音量：-15——-18dB

## 输出要求
输出JSON格式：
{
  "剪辑节奏": "中等节奏 + 理由",
  "重点片段": [1, 3, 5],
  "剪辑风格": "专业严肃",
  "配乐建议": "悬疑紧张型背景音乐",
  "字幕处理策略": {
    "需要变色的词": ["坑", "犯罪", "诈骗", "共犯"],
    "变色方案": {"坑": "#ffde00", "犯罪": "#ffde00"}
  },
  "转场建议": ["闪黑", "溶解"],
  "总时长预估": "40-45秒"
}

请直接输出JSON。`;

  console.log("\n正在调用 MiniMax M2.7 模型...");
  try {
    const result2 = await callMinimaxAPI(directorPrompt);
    console.log("\n[导演策略结果]");
    console.log(result2);
  } catch (err) {
    console.error("[ERROR]", err);
  }
  
  console.log("\n\n" + "=".repeat(60));
  console.log("完整流程测试完成!");
  console.log("=".repeat(60));
}

main().catch(console.error);
