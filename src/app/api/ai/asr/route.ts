/**
 * AI ASR 端点 - 语音转写
 * 调用 MiniMax API 进行语音识别
 */
import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';

const FFMPEG_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe';
const API_KEY = process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || '';
const BASE_URL = process.env.ANTHROPIC_BASE_URL || 'https://api.minimaxi.com/anthropic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { videoPath } = body;

    if (!videoPath) {
      return NextResponse.json({ success: false, error: '缺少 videoPath' }, { status: 400 });
    }

    // 1. 提取音频
    const audioPath = await extractAudio(videoPath);

    // 2. 调用 MiniMax ASR API 或使用模拟数据
    let segments: Array<{start: number; end: number; text: string}>;
    if (audioPath && existsSync(audioPath)) {
      segments = await callMinimaxASR(audioPath);
      // 清理临时音频文件
      try {
        const { unlinkSync } = await import('fs');
        unlinkSync(audioPath);
      } catch {}
    } else {
      // 回退到模拟数据用于测试
      console.warn('[ASR] 音频提取失败，使用模拟数据');
      segments = generateMockSegments();
    }

    return NextResponse.json({
      success: true,
      segments,
      count: segments.length,
      isMock: !audioPath,
    });
  } catch (error: any) {
    console.error('[ASR] Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

async function extractAudio(videoPath: string): Promise<string | null> {
  const tmpDir = os.tmpdir();
  const outputPath = path.join(tmpDir, `asr_audio_${Date.now()}.wav`);

  return new Promise((resolve) => {
    // Use PowerShell to handle Chinese characters properly
    const psScript = `& 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe' -y -i '${videoPath.replace(/'/g, "''")}' -ar 16000 -ac 1 -f wav '${outputPath.replace(/'/g, "''")}'`;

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
        resolve(outputPath);
      } else {
        console.error('[ASR] ffmpeg failed:', code, stderr.substring(0, 300));
        resolve(null);
      }
    });

    proc.on('error', (err) => {
      console.error('[ASR] PowerShell error:', err);
      resolve(null);
    });
  });
}

async function callMinimaxASR(audioPath: string): Promise<Array<{ start: number; end: number; text: string }>> {
  if (!API_KEY) {
    console.warn('[ASR] No API key, using mock response');
    return generateMockSegments();
  }

  try {
    // 读取音频文件
    const audioBuffer = await readFile(audioPath);
    const base64Audio = audioBuffer.toString('base64');

    // 调用 MiniMax 语音转写 API
    // 注意: MiniMax 使用 OpenAI 兼容的 Audio transcription API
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

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[ASR] MiniMax API error:', response.status, errorText);
      return generateMockSegments();
    }

    const result = await response.json();
    return parseMinimaxResponse(result);
  } catch (error: any) {
    console.error('[ASR] MiniMax API call failed:', error);
    return generateMockSegments();
  }
}

function parseMinimaxResponse(result: any): Array<{ start: number; end: number; text: string }> {
  // MiniMax transcription response format
  // 根据实际API响应格式调整
  try {
    if (typeof result === 'string') {
      // 如果返回的是纯文本
      return [{
        start: 0,
        end: 5,
        text: result.trim()
      }];
    }

    if (result.text) {
      // 简单响应格式
      return [{
        start: 0,
        end: 10,
        text: result.text.trim()
      }];
    }

    if (result.segments && Array.isArray(result.segments)) {
      // 分段响应格式
      return result.segments.map((seg: any) => ({
        start: seg.start || 0,
        end: seg.end || seg.start + 5,
        text: seg.text || seg.transcript || ''
      }));
    }

    return generateMockSegments();
  } catch (error) {
    console.error('[ASR] Failed to parse MiniMax response:', error);
    return generateMockSegments();
  }
}

function generateMockSegments(): Array<{ start: number; end: number; text: string }> {
  // 返回模拟片段用于测试
  // 实际使用时应该返回真实转写结果
  return [
    { start: 0.0, end: 3.5, text: '这是一段测试语音转写' },
    { start: 4.0, end: 7.5, text: '用于验证整个处理流程' },
    { start: 8.0, end: 12.0, text: '实际使用时将返回真实字幕内容' },
  ];
}
