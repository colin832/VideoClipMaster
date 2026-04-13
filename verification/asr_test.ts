/**
 * ASR 语音转写验证脚本
 * 测试 MiniMax 语音转写 API
 */

import { readFile, writeFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';

const VIDEO_PATH = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/待剪辑1.mov";
const FFMPEG_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe';
const API_KEY = "sk-cp-xmStQY4xrUe1B6cg3_UKPcuTVifmeHl28zPM98tN6bk_sjc2f1q3uGqqil0RDmdvcpE5YyiUku1ZPaqMDmDB_7qZAg32nRsRlzHi1F1soChVOomDz77DlIs";
const BASE_URL = "https://api.minimaxi.com/anthropic";

async function extractAudio(videoPath: string): Promise<string | null> {
  const tmpDir = os.tmpdir();
  const outputPath = path.join(tmpDir, `asr_audio_${Date.now()}.wav`);

  console.log(`📁 视频路径: ${videoPath}`);
  console.log(`📁 音频输出: ${outputPath}`);

  if (!existsSync(videoPath)) {
    console.error("❌ 视频文件不存在!");
    return null;
  }

  return new Promise((resolve) => {
    const psScript = `& '${FFMPEG_PATH}' -y -i '${videoPath.replace(/'/g, "''")}' -ar 16000 -ac 1 -f wav '${outputPath.replace(/'/g, "''")}'`;

    console.log("🔄 正在提取音频（使用 FFmpeg）...");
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
        console.error(stderr.substring(0, 300));
        resolve(null);
      }
    });

    proc.on('error', (err) => {
      console.error("❌ PowerShell 错误:", err);
      resolve(null);
    });
  });
}

async function callMinimaxASR(audioPath: string) {
  console.log("🔄 正在调用 MiniMax ASR API...");

  try {
    const audioBuffer = await readFile(audioPath);
    console.log(`📊 音频文件大小: ${(audioBuffer.length / 1024).toFixed(2)} KB`);

    const response = await fetch(`${BASE_URL}/v1/audio/transcriptions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'speech-01',
        file: audioBuffer,
        language: 'zh',
      }),
    });

    console.log(`📡 API 响应状态: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("❌ ASR API 错误:", response.status, errorText);
      return null;
    }

    const result = await response.json();
    console.log("📤 API 原始响应:", JSON.stringify(result, null, 2));
    
    return result;
  } catch (error: any) {
    console.error("❌ ASR 调用失败:", error.message);
    return null;
  }
}

async function main() {
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("ASR 语音转写验证测试");
  console.log("═══════════════════════════════════════════════════════════════\n");

  // 1. 检查视频文件
  if (!existsSync(VIDEO_PATH)) {
    console.error(`❌ 视频文件不存在: ${VIDEO_PATH}`);
    console.log("\n可用文件:");
    const dir = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv";
    const { readdirSync } = await import('fs');
    try {
      const files = readdirSync(dir);
      files.forEach(f => console.log(`  - ${f}`));
    } catch {}
    process.exit(1);
  }

  // 2. 提取音频
  const audioPath = await extractAudio(VIDEO_PATH);
  
  if (!audioPath) {
    console.error("❌ 音频提取失败，测试终止");
    process.exit(1);
  }

  // 3. 调用 ASR
  const result = await callMinimaxASR(audioPath);

  // 4. 清理临时文件
  try {
    await unlink(audioPath);
    console.log("🧹 已清理临时音频文件");
  } catch {}

  // 5. 输出结果
  console.log("\n═══════════════════════════════════════════════════════════════");
  if (result) {
    console.log("✅ ASR 测试成功!");
    console.log("═══════════════════════════════════════════════════════════════");
    
    // 尝试解析并显示字幕片段
    if (result.text) {
      console.log("\n📝 转写文本:");
      console.log(result.text);
    }
    
    if (result.segments) {
      console.log("\n📝 字幕片段:");
      result.segments.forEach((seg: any, i: number) => {
        console.log(`  [${i+1}] ${seg.start?.toFixed(1)}s - ${seg.end?.toFixed(1)}s: ${seg.text || seg.transcript}`);
      });
    }
  } else {
    console.log("❌ ASR 测试失败");
    console.log("═══════════════════════════════════════════════════════════════");
  }
}

main().catch(console.error);
