/**
 * Whisper ASR 测试脚本
 * 使用 MiniMax 端点调用 Whisper 模型
 */
import { readFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';

const VIDEO_PATH = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/待剪辑1.mov";
const FFMPEG_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe';
const API_KEY = "sk-cp-xmStQY4xrUe1B6cg3_UKPcuTVifmeHl28zPM98tN6bk_sjc2f1q3uGqqil0RDmdvcpE5YyiUku1ZPaqMDmDB_7qZAg32nRsRlzHi1F1soChVOomDz77DlIs";
const BASE_URL = "https://api.minimaxi.com";

async function extractAudio(videoPath: string): Promise<string | null> {
  const tmpDir = os.tmpdir();
  const outputPath = path.join(tmpDir, `whisper_audio_${Date.now()}.wav`);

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

async function callWhisperAPI(audioPath: string) {
  console.log("\n🔄 正在调用 Whisper ASR API...");
  console.log(`   端点: ${BASE_URL}/v1/audio/transcriptions`);

  try {
    const audioBuffer = await readFile(audioPath);
    console.log(`📊 音频文件大小: ${(audioBuffer.length / 1024).toFixed(2)} KB`);

    // 尝试 Whisper 模型
    const response = await fetch(`${BASE_URL}/v1/audio/transcriptions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'whisper-1',
        file: audioBuffer,
        language: 'zh',
        response_format: 'verbose_json',
        timestamp_granularities: ['segment'],
      }),
    });

    console.log(`📡 API 响应状态: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("❌ Whisper API 错误:", response.status, errorText.substring(0, 500));
      return null;
    }

    const result = await response.json();
    console.log("\n✅ Whisper ASR 成功!");
    console.log("📤 原始响应:");
    console.log(JSON.stringify(result, null, 2));
    
    return result;
  } catch (error: any) {
    console.error("❌ Whisper API 调用失败:", error.message);
    return null;
  }
}

async function callMinimaxT2A() {
  console.log("\n🔄 尝试 MiniMax T2A (Text to Audio)...");
  
  // 这只是测试端点是否支持
  try {
    const response = await fetch(`${BASE_URL}/v1/audio/speech`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'speech-01',
        input: '测试',
        voice: 'male-qn-qingse',
      }),
    });

    console.log(`📡 T2A API 响应状态: ${response.status}`);
    
    if (response.ok) {
      console.log("✅ T2A 端点可用（但这不能用于 ASR）");
    } else {
      console.log("⚠️ T2A 端点不可用或需要其他模型");
    }
  } catch (error: any) {
    console.error("❌ T2A 测试失败:", error.message);
  }
}

async function main() {
  console.log("═══════════════════════════════════════════════════════════════");
  console.log("Whisper ASR 测试");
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

  // 3. 测试 Whisper API
  const result = await callWhisperAPI(audioPath);

  // 4. 清理临时文件
  try {
    await unlink(audioPath);
    console.log("\n🧹 已清理临时音频文件");
  } catch {}

  // 5. 测试 T2A 端点
  await callMinimaxT2A();

  // 6. 输出结果
  console.log("\n═══════════════════════════════════════════════════════════════");
  if (result) {
    console.log("✅ Whisper ASR 测试成功!");
    console.log("═══════════════════════════════════════════════════════════════");
    
    if (result.text) {
      console.log("\n📝 转写文本:");
      console.log(result.text);
    }
    
    if (result.segments) {
      console.log("\n📝 字幕片段:");
      result.segments.forEach((seg: any, i: number) => {
        console.log(`  [${i+1}] ${(seg.start || 0).toFixed(1)}s - ${(seg.end || 0).toFixed(1)}s: ${seg.text}`);
      });
    }
  } else {
    console.log("❌ Whisper ASR 测试失败");
    console.log("═══════════════════════════════════════════════════════════════");
    console.log("\n💡 可能的原因:");
    console.log("   1. MiniMax 端点不支持 Whisper 模型");
    console.log("   2. API Key 没有 Whisper 访问权限");
    console.log("   3. 音频文件仍然太大");
    console.log("\n📌 建议解决方案:");
    console.log("   - 使用专用的 Whisper API 服务（如 OpenAI、Azure）");
    console.log("   - 使用本地 Whisper 模型（需要安装）");
    console.log("   - 使用其他云 ASR 服务（阿里云、讯飞等）");
  }
}

main().catch(console.error);
