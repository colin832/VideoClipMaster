/**
 * 视频处理流水线客户端库
 * 调用 Python 流水线并获取进度
 * 集成 Claude AI 能力
 */

import { aiClient, type SubtitleSegment, type SemanticMatchResult } from './director/ai_client';

export interface PipelineProgress {
  step: number;
  total: number;
  message: string;
  status: 'running' | 'completed' | 'error';
}

export interface PipelineResult {
  success: boolean;
  outputName?: string;
  draftPath?: string;
  error?: string;
  // AI 增强结果
  subtitleClassifications?: Array<{
    segment: SubtitleSegment;
    category: string;
    confidence: number;
  }>;
  materialMatches?: Map<number, SemanticMatchResult[]>;
}

export interface PipelineConfig {
  videoPath: string;
  preset: string;
  outputName?: string;
  topic?: string;
  hostName?: string;
  hostTitle?: string;
  materialsFolder?: string;
  asrMethod?: 'auto' | 'whisper' | 'gemini';
  keywordMethod?: 'ai' | 'local';
  // AI 增强选项
  enableAISubtitleClassify?: boolean;
  enableAIMaterialMatch?: boolean;
  availableMaterials?: string[];
}

/**
 * 运行 Python 流水线并通过 SSE 获取进度
 * 支持 AI 增强的字幕分类和素材匹配
 */
export async function runPipeline(
  config: PipelineConfig,
  onProgress: (progress: PipelineProgress) => void
): Promise<PipelineResult> {
  const response = await fetch('/api/run', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(config),
  });

  if (!response.ok) {
    const error = await response.text();
    return { success: false, error: error || '请求失败' };
  }

  if (!response.body) {
    return { success: false, error: '无响应体' };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let result: PipelineResult = { success: false };
  let asrSegments: SubtitleSegment[] = [];

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          try {
            const parsed = JSON.parse(data);

            if (parsed.type === 'progress') {
              onProgress({
                step: parsed.step,
                total: parsed.total,
                message: parsed.message,
                status: 'running',
              });

              // 收集 ASR 片段用于后续 AI 处理
              if (parsed.step === 2 && parsed.segments) {
                asrSegments = parsed.segments;
              }
            } else if (parsed.type === 'complete') {
              result = {
                success: true,
                outputName: parsed.outputName,
                draftPath: parsed.draftPath,
              };
              onProgress({
                step: parsed.step || 9,
                total: 9,
                message: '处理完成',
                status: 'completed',
              });
            } else if (parsed.type === 'error') {
              result = {
                success: false,
                error: parsed.error,
              };
              onProgress({
                step: parsed.step || 0,
                total: 9,
                message: parsed.error || '处理失败',
                status: 'error',
              });
            }
          } catch {
            // 非JSON数据，可能是普通日志
            console.log('[pipeline]', data);
          }
        }
      }
    }
  } catch (err) {
    result = {
      success: false,
      error: err instanceof Error ? err.message : '读取响应失败',
    };
  }

  // AI 增强处理（如果启用）
  if (result.success && config.enableAISubtitleClassify && asrSegments.length > 0) {
    try {
      onProgress({
        step: 10,
        total: 10,
        message: 'AI 字幕分类中...',
        status: 'running',
      });

      const classifications = await aiClient.classifySubtitles(asrSegments);
      result.subtitleClassifications = classifications.map(c => ({
        segment: c.segment,
        category: c.classification.category,
        confidence: c.classification.confidence,
      }));
    } catch (err) {
      console.warn('[Pipeline] AI subtitle classification failed:', err);
    }
  }

  // AI 素材匹配（如果启用）
  if (result.success && config.enableAIMaterialMatch && config.availableMaterials && config.availableMaterials.length > 0 && asrSegments.length > 0) {
    try {
      onProgress({
        step: 11,
        total: 11,
        message: 'AI 素材匹配中...',
        status: 'running',
      });

      const matches = await aiClient.matchMaterialsBatch(asrSegments, config.availableMaterials);
      result.materialMatches = matches;
    } catch (err) {
      console.warn('[Pipeline] AI material matching failed:', err);
    }
  }

  return result;
}

/**
 * 直接使用 AI 客户端进行字幕分类
 * 适用于独立调用场景
 */
export async function classifySubtitlesWithAI(
  segments: SubtitleSegment[]
): Promise<Array<{ segment: SubtitleSegment; category: string; confidence: number }>> {
  try {
    const results = await aiClient.classifySubtitles(segments);
    return results.map(r => ({
      segment: r.segment,
      category: r.classification.category,
      confidence: r.classification.confidence,
    }));
  } catch (error) {
    console.error('[Pipeline] Subtitle classification error:', error);
    throw error;
  }
}

/**
 * 直接使用 AI 客户端进行素材语义匹配
 */
export async function matchMaterialsWithAI(
  subtitleText: string,
  materials: string[]
): Promise<SemanticMatchResult[]> {
  try {
    return await aiClient.matchSemanticContent(subtitleText, materials);
  } catch (error) {
    console.error('[Pipeline] Material matching error:', error);
    throw error;
  }
}

/**
 * 获取可用预设列表
 */
export async function fetchPresets(): Promise<Array<{ name: string; label: string }>> {
  try {
    const response = await fetch('/api/presets');
    if (!response.ok) {
      throw new Error('获取预设失败');
    }
    return await response.json();
  } catch (error) {
    console.error('获取预设列表失败:', error);
    // 返回默认预设
    return [
      { name: 'YLmuban', label: '燕律模板' },
      { name: 'default', label: '默认模板' },
    ];
  }
}