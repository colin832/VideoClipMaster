#!/usr/bin/env node
/**
 * 视频帧样式分析器
 * 使用 MiniMax 视觉模型分析视频帧，提取模板样式参数
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

const API_KEY = "sk-cp-xmStQY4xrUe1B6cg3_UKPcuTVifmeHl28zPM98tN6bk_sjc2f1q3uGqqil0RDmdvcpE5YyiUku1ZPaqMDmDB_7qZAg32nRsRlzHi1F1soChVOomDz77DlIs";
const FRAMES_DIR = "verification/video_frames";
const OUTPUT_FILE = "verification/video_style_analysis.json";

interface StyleAnalysis {
  frame_number: number;
  colors: string[];
  text_styles: {
    has_text: boolean;
    font_size?: string;
    font_color?: string;
    position?: string;
  };
  layout: {
    aspect_ratio: string;
    subtitle_position: string;
    has_overlay: boolean;
  };
  overall_style: string;
}

async function analyzeFrameWithMinimax(framePath: string, frameNum: number): Promise<StyleAnalysis> {
  // 读取图片并转为 base64
  const imageBuffer = fs.readFileSync(framePath);
  const base64Image = imageBuffer.toString('base64');
  
  const prompt = `分析这张视频截图，提取字幕和样式信息：
1. 背景主色调（用Hex颜色代码如#FFFFFF）
2. 字幕颜色（是否高亮？用什么颜色？）
3. 字幕位置（底部居中/左上/右上等）
4. 字体大小风格（大/中/小）
5. 整体视频风格描述（正式/活泼/简约等）

请以JSON格式返回：
{
  "colors": ["主色", "强调色", "文字色"],
  "text_style": { "font_size": "大/中/小", "position": "位置", "has_highlight": true/false },
  "layout": { "aspect_ratio": "9:16/16:9", "subtitle_position": "位置" },
  "style": "风格描述"
}`;

  try {
    const response = await fetch("https://api.minimax.chat/v1/text/chatcompletion_pro", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${API_KEY}`
      },
      body: JSON.stringify({
        model: "MiniMax-Image-01",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: `data:image/jpeg;base64,${base64Image}`
                }
              },
              {
                type: "text",
                text: prompt
              }
            ]
          }
        ],
        temperature: 0.7
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log(`  ⚠️ API错误 ${response.status}: ${errorText.slice(0, 200)}`);
      return {
        frame_number: frameNum,
        colors: [],
        text_styles: { has_text: false },
        layout: { aspect_ratio: "9:16", subtitle_position: "unknown", has_overlay: false },
        overall_style: "unknown"
      };
    }

    const result = await response.json();
    const assistantMessage = result.choices?.[0]?.message?.content || "";
    
    // 解析 JSON 响应
    let analysis: Partial<StyleAnalysis> = {};
    try {
      const jsonMatch = assistantMessage.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        analysis = JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      console.log(`  ⚠️ JSON解析失败，使用文本分析`);
    }

    return {
      frame_number: frameNum,
      colors: analysis.colors || [],
      text_styles: analysis.text_styles || { has_text: false },
      layout: analysis.layout || { aspect_ratio: "9:16", subtitle_position: "unknown", has_overlay: false },
      overall_style: analysis.overall_style || assistantMessage.slice(0, 200)
    };

  } catch (error: any) {
    console.log(`  ❌ 请求失败: ${error.message}`);
    return {
      frame_number: frameNum,
      colors: [],
      text_styles: { has_text: false },
      layout: { aspect_ratio: "9:16", subtitle_position: "unknown", has_overlay: false },
      overall_style: "error"
    };
  }
}

async function main() {
  console.log("=" .repeat(60));
  console.log("🎬 视频帧样式分析器");
  console.log("=" .repeat(60));

  // 检查帧目录
  if (!fs.existsSync(FRAMES_DIR)) {
    console.log(`❌ 帧目录不存在: ${FRAMES_DIR}`);
    console.log(`   请先运行: python verification/video_style_extractor.py`);
    return;
  }

  // 获取帧文件
  const frameFiles = fs.readdirSync(FRAMES_DIR)
    .filter(f => f.endsWith('.jpg'))
    .sort();

  if (frameFiles.length === 0) {
    console.log(`❌ 没有找到帧图片`);
    return;
  }

  console.log(`📁 找到 ${frameFiles.length} 帧图片\n`);

  // 分析前3帧作为测试（避免API调用过多）
  const testFrames = frameFiles.slice(0, 3);
  const results: StyleAnalysis[] = [];

  for (let i = 0; i < testFrames.length; i++) {
    const frameFile = testFrames[i];
    const framePath = path.join(FRAMES_DIR, frameFile);
    
    console.log(`[${i + 1}/${testFrames.length}] 分析: ${frameFile}`);
    const analysis = await analyzeFrameWithMinimax(framePath, i + 1);
    results.push(analysis);
    
    console.log(`  颜色: ${analysis.colors.join(', ') || 'N/A'}`);
    console.log(`  字幕: ${JSON.stringify(analysis.text_styles)}`);
    console.log(`  风格: ${analysis.overall_style.slice(0, 100)}`);
    console.log("");
    
    // 避免API限流
    await new Promise(r => setTimeout(r, 1000));
  }

  // 保存结果
  const output = {
    video_info: {
      total_frames: frameFiles.length,
      analyzed_frames: results.length,
      aspect_ratio: "9:16 (1080x1920)"
    },
    frame_analyses: results,
    summary: {
      common_colors: results.flatMap(r => r.colors).filter((c, i, arr) => arr.indexOf(c) === i),
      style_description: results.map(r => r.overall_style).filter(s => s !== "error").join(" | ")
    }
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2), 'utf-8');
  console.log("=" .repeat(60));
  console.log(`✅ 分析完成！结果保存到: ${OUTPUT_FILE}`);
  console.log("=" .repeat(60));
}

main().catch(console.error);
