/**
 * AI Plan API - 视频剪辑规划端点
 * 接收模板规范、字幕片段和配置，返回 AI 生成的剪辑规划
 */
import { aiClient } from '@/lib/director/ai_client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 请求体格式 */
interface PlanRequest {
  template_spec: {
    resolution?: { width: number; height: number };
    tracks_summary?: Array<{
      track_id: string;
      type: string;
      segment_count?: number;
      render_index?: number;
    }>;
    text_styles?: Array<{
      material_id: string;
      role: string;
      text_content?: string;
    }>;
    [key: string]: unknown;
  };
  asr_segments: Array<{
    start: number;
    end: number;
    text: string;
    translation?: string;
  }>;
  config: {
    topic?: string;
    duration?: number;
    [key: string]: unknown;
  };
}

/**
 * POST /api/ai/plan
 * 生成视频剪辑规划
 */
export async function POST(request: Request) {
  try {
    const body: PlanRequest = await request.json();

    // 参数校验
    if (!body.template_spec) {
      return Response.json(
        { success: false, error: '缺少 template_spec 参数' },
        { status: 400 }
      );
    }

    if (!body.asr_segments || !Array.isArray(body.asr_segments)) {
      return Response.json(
        { success: false, error: '缺少或无效的 asr_segments 参数' },
        { status: 400 }
      );
    }

    // 构建 videoInfo（从 config 和 template_spec 提取）
    const videoInfo = {
      duration: body.config?.duration || 0,
      topic: body.config?.topic || '口播视频',
      hasMusic: body.template_spec?.text_styles?.some(
        (s) => s.role === 'bgm' || s.role === 'music'
      ) || false,
    };

    // 转换字幕片段格式（兼容 AI 客户端格式）
    const subtitleSegments = body.asr_segments.map((seg) => ({
      start: seg.start,
      end: seg.end,
      text: seg.text,
      translation: seg.translation,
    }));

    // 调用 AI 客户端生成剪辑规划
    console.log('[AI/Plan] 开始生成剪辑规划...');
    const result = await aiClient.generateEditingPlan(videoInfo, subtitleSegments);
    console.log('[AI/Plan] 剪辑规划生成完成:', JSON.stringify(result));

    return Response.json({
      success: true,
      plan: result,
    });
  } catch (error: unknown) {
    console.error('[AI/Plan] Error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return Response.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
