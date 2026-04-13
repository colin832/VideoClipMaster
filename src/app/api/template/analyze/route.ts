/**
 * 模板分析 API
 * 解析剪映工程模板，返回完整的结构化分析结果
 */
import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';

const PYTHON_SCRIPT = 'E:\\Code\\定制程序\\快速剪辑\\template_parser.py';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const templatePath = searchParams.get('path');

  if (!templatePath) {
    return NextResponse.json({ success: false, error: '缺少模板路径' }, { status: 400 });
  }

  try {
    // 调用 Python template_parser 解析模板
    const result = await analyzeTemplate(templatePath);
    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error: any) {
    console.error('[Template Analyze] Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

interface AnalysisResult {
  resolution: { width: number; height: number };
  fps: number;
  duration_us: number;
  source_draft: string;
  tracks: TrackInfo[];
  text_styles: TextStyle[];
  audio_tracks: AudioTrackInfo[];
  sticker_tracks: StickerTrackInfo[];
  transitions: { name: string; count: number }[];
}

interface TrackInfo {
  index: number;
  id: string;
  type: string;
  name: string | null;
  render_index: number;
  segment_count: number;
}

interface TextStyle {
  role: string;
  font_id: string;
  font_path: string;
  font_size: number;
  font_color: string;
  stroke_width: number;
  stroke_color: string;
  shadow_alpha: number;
  shadow_distance: number;
  shadow_angle: number;
  position_y: number;
  sample_text: string;
  count: number;
}

interface AudioTrackInfo {
  index: number;
  role: string;
  material_id: string;
  material_name: string;
  material_path: string;
  duration_us: number;
  volume: number;
}

interface StickerTrackInfo {
  index: number;
  material_id: string;
  name: string;
  material_type: string;
  animation_refs: string[];
}

function analyzeTemplate(templatePath: string): Promise<AnalysisResult> {
  return new Promise((resolve, reject) => {
    const pythonExe = 'C:/Program Files/python/python.exe';

    const psCommand = `
      Set-Location 'E:\\Code\\定制程序\\快速剪辑'
      $env:PYTHONIOENCODING = 'utf-8'
      & '${pythonExe}' -c "
import sys
sys.path.insert(0, '.')
import os
os.environ['PYTHONIOENCODING'] = 'utf-8'
from template_parser import parse_template
import json

try:
    spec = parse_template(draft_path=r'${templatePath.replace(/'/g, "''")}')
    result = {
        'resolution': spec.get('resolution', {'width': 1080, 'height': 1920}),
        'fps': spec.get('fps', 30),
        'duration_us': spec.get('duration_us', 0),
        'source_draft': spec.get('source_draft', ''),
        'tracks': [],
        'text_styles': [],
        'audio_tracks': [],
        'sticker_tracks': [],
        'transitions': []
    }

    # 轨道信息
    for i, t in enumerate(spec.get('tracks_summary', [])):
        result['tracks'].append({
            'index': i + 1,
            'id': t.get('track_id', ''),
            'type': t.get('type', ''),
            'name': None,
            'render_index': t.get('render_index', 0),
            'segment_count': t.get('segment_count', 0)
        })

    # 字幕样式汇总
    text_styles_map = {}
    for ts in spec.get('text_styles', []):
        role = ts.get('role', 'unknown')
        if role not in text_styles_map:
            text_styles_map[role] = {
                'role': role,
                'font_id': ts.get('font_id', ''),
                'font_path': ts.get('font_path', ''),
                'font_size': ts.get('font_size', 0),
                'font_color': ts.get('font_color', '#FFFFFF'),
                'stroke_width': ts.get('stroke_width', 0),
                'stroke_color': ts.get('stroke_color', ''),
                'shadow_alpha': ts.get('shadow_alpha', 0),
                'shadow_distance': ts.get('shadow_distance', 0),
                'shadow_angle': ts.get('shadow_angle', 0),
                'position_y': ts.get('position_y', 0),
                'sample_text': ts.get('content', '')[:50] if ts.get('content') else '',
                'count': 0
            }
        text_styles_map[role]['count'] += 1

    result['text_styles'] = list(text_styles_map.values())

    # 音频轨道
    for i, ad in enumerate(spec.get('audio_styles', [])):
        result['audio_tracks'].append({
            'index': i + 1,
            'role': ad.get('role', 'sfx'),
            'material_id': ad.get('material_id', ''),
            'material_name': ad.get('name', ''),
            'material_path': ad.get('path', ''),
            'duration_us': ad.get('duration_us', 0),
            'volume': ad.get('volume', 1.0)
        })

    # 贴纸轨道
    for sd in spec.get('stickers', []):
        result['sticker_tracks'].append({
            'index': len(result['sticker_tracks']) + 1,
            'material_id': sd.get('material_id', ''),
            'name': sd.get('name', ''),
            'material_type': 'sticker',
            'animation_refs': sd.get('extra_material_refs', [])
        })

    # 转场统计
    trans_map = {}
    for tr in spec.get('transitions', []):
        name = tr.get('name', '未知')
        trans_map[name] = trans_map.get(name, 0) + 1
    result['transitions'] = [{'name': k, 'count': v} for k, v in trans_map.items()]

    print(json.dumps(result, ensure_ascii=False))
except Exception as e:
    print(json.dumps({'error': str(e)}))
"
    `;

    const proc = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command', psCommand
    ], { shell: false });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        console.error('[Template Analyze] stderr:', stderr);
        reject(new Error(`解析失败: ${stderr || '未知错误'}`));
        return;
      }

      try {
        // 找到 JSON 输出
        const lines = stdout.trim().split('\n');
        const jsonLine = lines[lines.length - 1];
        const result = JSON.parse(jsonLine);

        if (result.error) {
          reject(new Error(result.error));
          return;
        }

        resolve(result);
      } catch (e) {
        console.error('[Template Analyze] Parse error:', e, 'stdout:', stdout);
        reject(new Error(`解析输出失败: ${stdout}`));
      }
    });

    proc.on('error', (err) => {
      reject(err);
    });
  });
}
