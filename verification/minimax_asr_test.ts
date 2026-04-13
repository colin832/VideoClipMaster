/**
 * MiniMax M2.7 ASR 测试
 * 使用 MiniMax-M2.7-highspeed 模型进行语音转写
 */
import { readFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';

const VIDEO_PATH = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/待剪辑1.mov";
const FFMPEG_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe';
const API_KEY = "sk-cp-xmStQY4xrUe1B6cg3_UKPcuTVifmeHl28zPM98tN6bk_sjc2f1q3uGqqil0RDmdvcpE5YyiUku1ZPaqMDmDB_7qZAg32nRsRlzHi1F1soChVOomDz77DlIs";
const BASE_URL = "https://api.minimaxi.com/anthropic";
const MODEL = "MiniMax-M2.7-highspeed";

async function extractAudio(videoPath: string): Promise<string | null> {
  const tmpDir = os.tmpdir();
  const outputPath = path.join(tmpDir, `minimax_asr_${Date.now()}.wav`);

  console.log(`📁 视频路径: ${videoPath}`);
  console.log(`📁 音频输出: ${outputPath}`);

  if (!existsSync(videoPath)) {
    console.error("❌ 视频文件不存在!");
    return null;
  }

  return new Promise((resolve) => {
    const psScript = `& '${FFMPEG_PATH}' -y -i '${videoPath.replace(/'/g, "''")}' -ar 16000 -ac 1 -f wav '${outputPath.replace(/'/g, "''")}'`;

    console.log("🔄 正在提取音频（FFmpeg）...");
    const proc = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command', psScript
    ], { shell: false });

    let stderr = '';
    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code === 0 && existsSync(outputPath)) {
        console.log("✅ 音频提取成功!");
        resolve(outputPath);
      } else {
        console.error(`❌ FFmpeg 失败 (code: ${code})`);
        resolve(null);
      }
    });

    proc.on('error', (err) => {
      console.error("❌ PowerShell 错误:", err);
      resolve(null);
    });
  });
}

async function callMinimaxASR_M2(audioPath: string) {
  console.log("\n🔄 正在调用 MiniMax M2.7 ASR...");
  console.log(`   模型: ${MODEL}`);
  console.log(`   端点: ${BASE_URL}/v1/messages`);

  try {
    const audioBuffer = await readFile(audioPath);
    const base64Audio = audioBuffer.toString('base64');
    const audioSizeKB = (audioBuffer.length / 1024).toFixed(2);
    console.log(`📊 音频文件大小: ${audioSizeKB} KB`);
    console.log(`📊 Base64 编码后大小: ${(base64Audio.length / 1024).toFixed(2)} KB`);

    // 使用 M2.7 模型，通过文本提示让模型"描述"音频内容
    // 注意：M2.7 是文本模型，这里我们通过 base64 音频让模型分析
    const prompt = `你是一个语音识别专家。请分析以下音频文件的 base64 编码，尝试转写出语音内容。

音频 base64 编码（已编码为 WAV 格式，16kHz 单声道）：
${base64Audio.substring(0, 1000)}...[音频数据已截断]...

请尝试转写出你能够识别的语音内容。如果无法处理完整的音频，请说明原因。

输出格式：
{
  "success": true/false,
  "transcript": "转写的文本内容",
  "segments": [
    {"start": 0.0, "end": 5.0, "text": "片段1"},
    {"start": 5.0, "end": 10.0, "text": "片段2"}
  ],
  "reason": "说明"
}`;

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

    console.log(`📡 API 响应状态: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("❌ M2.7 ASR API 错误:", response.status, errorText.substring(0, 500));
      return null;
    }

    const data = await response.json();
    const result = data.content?.[0]?.text || '';
    console.log("\n📤 模型输出:");
    console.log(result);
    
    return result;
  } catch (error: any) {
    console.error("❌ M2.7 ASR 调用失败:", error.message);
    return null;
  }
}

// 方案2：尝试 MiniMax 原生 ASR API
async function callMinimaxNativeASR(audioPath: string) {
  console.log("\n🔄 尝试 MiniMax 原生 ASR API...");
  console.log(`   端点: ${BASE_URL}/v1/audio/transcriptions`);

  try {
    const audioBuffer = await readFile(audioPath);
    console.log(`📊 音频文件大小: ${(audioBuffer.length / 1024).toFixed(2)} KB`);

    // MiniMax 原生 API - 使用 speech-01 模型
    const response = await fetch(`${BASE_URL}/v1/audio/transcriptions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'speech-01',
        file: audioBuffer.toString('base64'),
        language: 'zh',
      }),
    });

    console.log(`📡 API 响应状态: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("❌ MiniMax ASR API 错误:", response.status, errorText.substring(0, 500));
      return null;
    }

    const result = await response.json();
    console.log("\n✅ MiniMax ASR 成功!");
    console.log(JSON.stringify(result, null, 2));
    
    return result;
  } catch (error: any) {
    console.error("❌ MiniMax ASR 调用失败:", error.message);
    return null;
  }
}

async function main() {
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("MiniMax M2.7 ASR 测试");
  console.log("═══════════════════════════════════════════════════════════════\n");

  // 1. 检查视频文件
  if (!existsSync(VIDEO_PATH)) {
    console.error(`❌ 视频文件不存在: ${VIDEO_PATH}`);
    process.exit(1);
  }

  // 2. 提取音频
  const audioPath = await extractAudio(VIDEO_PATH);
  
  if (!audioPath) {
    console.error("❌ 音频提取失败，测试终止");
    process.exit(1);
  }

  // 3. 方案1：尝试 MiniMax 原生 ASR API
  console.log("\n" + "=".repeat(60));
  console.log("方案 1: MiniMax 原生 ASR API");
  console.log("=".repeat(60));
  const result1 = await callMinimaxNativeASR(audioPath);

  // 4. 方案2：尝试 M2.7 模型（通过 base64 音频）
  if (!result1) {
    console.log("\n" + "=".repeat(60));
    console.log("方案 2: MiniMax M2.7 模型分析音频");
    console.log("=".repeat(60));
    await callMinimaxASR_M2(audioPath);
  }

  // 5. 清理临时文件
  try {
    await unlink(audioPath);
    console.log("\n🧹 已清理临时音频文件");
  } catch {}

  console.log("\n═══════════════════════════════════════════════════════════════");
  console.log("测试完成");
  console.log("═══════════════════════════════════════════════════════════════");
}

main().catch(console.error);
