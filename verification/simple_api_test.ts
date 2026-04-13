/**
 * 简单 API 测试
 */
const API_KEY = "sk-cp-xmStQY4xrUe1B6cg3_UKPcuTVifmeHl28zPM98tN6bk_sjc2f1q3uGqqil0RDmdvcpE5YyiUku1ZPaqMDmDB_7qZAg32nRsRlzHi1F1soChVOomDz77DlIs";
const BASE_URL = "https://api.minimaxi.com/anthropic";
const MODEL = "MiniMax-M2.7-highspeed";

async function test() {
  console.log("测试 MiniMax API 连通性...");
  
  const prompt = "请用一句话介绍自己。";
  
  try {
    console.log("发送请求...");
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
        max_tokens: 100,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    console.log(`响应状态: ${response.status}`);
    console.log(`响应头:`, Object.fromEntries(response.headers.entries()));
    
    const text = await response.text();
    console.log(`响应体: ${text.substring(0, 500)}`);
    
    if (response.ok) {
      const data = JSON.parse(text);
      console.log("\n✅ API 调用成功!");
      console.log("📤 响应:", data.content?.[0]?.text || "无内容");
    } else {
      console.log("\n❌ API 调用失败");
    }
  } catch (error: any) {
    console.error("❌ 请求失败:", error.message);
  }
}

test();
