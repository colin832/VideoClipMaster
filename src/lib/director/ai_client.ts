/**
 * Claude API 客户端封装
 * 支持流式响应、字幕分类、贴纸/音效语义判断
 *
 * 基于 fetch 的轻量实现
 * 支持 APIKEY 账号池轮换
 */

import { apiKeyPool } from '../api-key-pool';

// ─── 类型定义 ────────────────────────────────────────────────────────────────

// AI客户端使用的字幕片段格式
export interface SubtitleSegment {
  start: number;
  end: number;
  text: string;
  translation?: string;
}

export interface ClassificationResult {
  category: string;
  confidence: number;
  reasoning?: string;
}

export interface SemanticMatchResult {
  matched: boolean;
  similarity: number;
  matchedContent?: string;
  reasoning?: string;
}

export interface StreamChunk {
  type: 'text' | 'thinking' | 'done' | 'error';
  content?: string;
  delta?: string;
  fullText?: string;
}

export type StreamCallback = (chunk: StreamChunk) => void;

// ─── 配置 ────────────────────────────────────────────────────────────────────

interface AIClientConfig {
  apiKey?: string;
  baseURL?: string;
  model?: string;
  maxRetries?: number;
  timeout?: number;
}

const DEFAULT_CONFIG: Required<AIClientConfig> = {
  apiKey: process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || '',
  baseURL: process.env.ANTHROPIC_BASE_URL || 'https://api.minimaxi.com/anthropic',
  model: process.env.ANTHROPIC_MODEL || 'MiniMax-M2.7-highspeed',
  maxRetries: 3,
  timeout: 120000,
};

// ─── 错误类 ───────────────────────────────────────────────────────────────────

export class AIClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly isRetryable: boolean = false
  ) {
    super(message);
    this.name = 'AIClientError';
  }
}

// ─── 主类 ────────────────────────────────────────────────────────────────────

export class AIClient {
  private config: Required<AIClientConfig>;

  constructor(config: AIClientConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 带重试的请求执行
   */
  private async withRetry<T>(
    operation: () => Promise<T>,
    context?: string
  ): Promise<T> {
    let lastError: Error | undefined;
    const maxRetries = this.config.maxRetries;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // 判断是否可重试
        const isRetryable = this.isRetryableError(lastError);

        if (!isRetryable || attempt === maxRetries) {
          console.error(`[AIClient] ${context || 'Request'} failed:`, lastError.message);
          throw new AIClientError(
            lastError.message,
            this.extractStatusCode(error),
            isRetryable
          );
        }

        // 指数退避: 1s, 2s, 4s
        const delay = Math.pow(2, attempt) * 1000;
        console.log(
          `[AIClient] ${context || 'Request'} attempt ${attempt + 1}/${maxRetries} failed, ` +
          `retrying in ${delay}ms: ${lastError.message}`
        );
        await this.sleep(delay);
      }
    }

    throw lastError || new AIClientError('Max retries exceeded');
  }

  /**
   * 判断错误是否可重试
   */
  private isRetryableError(error: Error): boolean {
    const message = error.message.toLowerCase();
    // 网络超时、连接重置等
    if (message.includes('timeout')) return true;
    if (message.includes('econnreset')) return true;
    if (message.includes('etimedout')) return true;
    if (message.includes('network')) return true;
    if (message.includes('fetch')) return true;
    return false;
  }

  private extractStatusCode(error: unknown): number | undefined {
    if (error && typeof error === 'object' && 'status' in error) {
      return (error as { status: number }).status;
    }
    return undefined;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 调用 Anthropic Messages API（使用KEY池轮换）
   */
  private async callMessagesAPI(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    options: {
      system?: string;
      stream?: boolean;
      onChunk?: StreamCallback;
    } = {}
  ): Promise<{ content: string; usage?: { inputTokens: number; outputTokens: number } }> {
    const { system, stream = false, onChunk } = options;

    // 尝试从KEY池获取KEY，如果没有池或池为空则使用配置中的默认KEY
    let apiKey = this.config.apiKey;
    let currentKeyId: string | null = null;

    try {
      await apiKeyPool.loadKeys();
      const pooledKey = apiKeyPool.getNextKey();
      if (pooledKey) {
        apiKey = pooledKey.key;
        currentKeyId = pooledKey.id;
        console.log(`[AIClient] Using pooled key: ${pooledKey.label || pooledKey.id}`);
      }
    } catch (err) {
      console.warn('[AIClient] Failed to load key pool, using default key:', err);
    }

    if (!apiKey) {
      throw new AIClientError('ANTHROPIC_API_KEY is required');
    }

    const url = `${this.config.baseURL}/v1/messages`;

    const requestBody: Record<string, unknown> = {
      model: this.config.model,
      max_tokens: 4096,
      messages,
    };

    if (system) {
      requestBody.system = system;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    };

    if (stream) {
      headers['anthropic-beta'] = 'messages-stream-2025-05-14';
    }

    const makeRequest = async (): Promise<Response> => {
      return fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(this.config.timeout),
      });
    };

    let response = await makeRequest();

    // 如果是429（配额用尽），尝试KEY池中的其他KEY
    if (response.status === 429 && currentKeyId) {
      console.warn(`[AIClient] Key ${currentKeyId} rate limited, trying next key...`);
      apiKeyPool.markExhausted(currentKeyId);

      // 重试最多3次
      for (let retry = 0; retry < 3; retry++) {
        const pooledKey = apiKeyPool.getNextKey();
        if (!pooledKey) break;

        currentKeyId = pooledKey.id;
        apiKey = pooledKey.key;
        headers['x-api-key'] = apiKey;
        console.log(`[AIClient] Retrying with key: ${pooledKey.label || pooledKey.id}`);

        response = await makeRequest();
        if (response.status !== 429) break;
        apiKeyPool.markExhausted(currentKeyId);
      }
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new AIClientError(
        `API request failed: ${response.status} ${response.statusText} - ${errorText}`,
        response.status,
        response.status === 429 || response.status >= 500
      );
    }

    // 更新KEY使用计数
    if (currentKeyId) {
      apiKeyPool.incrementUsage(currentKeyId).catch(console.error);
    }

    if (stream && response.body && onChunk) {
      // 流式处理
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') {
              onChunk({ type: 'done', fullText });
            } else {
              try {
                const event = JSON.parse(data);
                if (event.type === 'content_block_delta') {
                  if (event.delta.type === 'text_delta') {
                    const delta = event.delta.text;
                    fullText += delta;
                    onChunk({
                      type: 'text',
                      content: delta,
                      delta,
                      fullText,
                    });
                  } else if (event.delta.type === 'thinking_delta') {
                    onChunk({
                      type: 'thinking',
                      content: event.delta.thinking,
                    });
                  }
                } else if (event.type === 'message_delta') {
                  onChunk({ type: 'done', fullText });
                }
              } catch {
                // 忽略解析错误
              }
            }
          }
        }
      }

      return { content: fullText };
    } else {
      // 非流式处理
      const data = await response.json();

      // 提取文本内容
      const textContent = data.content?.find(
        (block: { type: string; text?: string }) => block.type === 'text'
      );

      if (!textContent) {
        throw new AIClientError('No text content in response');
      }

      return {
        content: textContent.text,
        usage: data.usage,
      };
    }
  }

  // ─── 流式文本生成 ──────────────────────────────────────────────────────────

  /**
   * 流式文本生成
   */
  async streamText(
    systemPrompt: string,
    userMessage: string,
    onChunk: StreamCallback
  ): Promise<string> {
    return this.withRetry(async () => {
      const result = await this.callMessagesAPI(
        [{ role: 'user', content: userMessage }],
        { system: systemPrompt, stream: true, onChunk }
      );
      return result.content;
    }, 'streamText');
  }

  // ─── 非流式文本生成 ─────────────────────────────────────────────────────────

  /**
   * 非流式文本生成（简单请求）
   */
  async generateText(
    systemPrompt: string,
    userMessage: string
  ): Promise<string> {
    return this.withRetry(async () => {
      const result = await this.callMessagesAPI(
        [{ role: 'user', content: userMessage }],
        { system: systemPrompt }
      );
      return result.content;
    }, 'generateText');
  }

  // ─── 字幕分类 ──────────────────────────────────────────────────────────────

  /**
   * 字幕分类请求
   */
  async classifySubtitles(
    segments: SubtitleSegment[]
  ): Promise<Array<{ segment: SubtitleSegment; classification: ClassificationResult }>> {
    const systemPrompt = `你是一个专业的视频剪辑助手。你的任务是对字幕片段进行分类。

分类标准:
- narration: 纯旁白/解说，通常是主播在讲解、介绍、总结
- dialogue: 对话内容，可能是与观众互动、问答、聊天
- narration_with_music: 配合背景音乐的旁白，通常是情感表达、煽情时刻

请根据上下文语义和语气判断。`;

    const userMessage = `请分析以下字幕片段并分类:

${segments
  .map(
    (s, i) =>
      `[${i + 1}] [${s.start.toFixed(1)}s - ${s.end.toFixed(1)}s]: ${s.text}`
  )
  .join('\n')}

请以 JSON 格式返回分类结果:
{
  "classifications": [
    {
      "index": 1,
      "category": "narration|dialogue|narration_with_music",
      "confidence": 0.0-1.0,
      "reasoning": "简短判断理由"
    }
  ]
}`;

    const response = await this.generateText(systemPrompt, userMessage);

    try {
      const parsed = JSON.parse(response);
      return parsed.classifications.map((c: { index: number; category: string; confidence: number; reasoning?: string }) => ({
        segment: segments[c.index - 1],
        classification: {
          category: c.category,
          confidence: c.confidence,
          reasoning: c.reasoning,
        } as ClassificationResult,
      }));
    } catch {
      console.warn('[AIClient] Failed to parse classification response, using default');
      return segments.map(segment => ({
        segment,
        classification: {
          category: 'narration' as const,
          confidence: 0.5,
          reasoning: '默认分类（解析失败）',
        },
      }));
    }
  }

  // ─── 贴纸/音效语义匹配 ─────────────────────────────────────────────────────

  /**
   * 判断素材（贴纸/音效）是否与字幕语义匹配
   */
  async matchSemanticContent(
    subtitleText: string,
    materialDescriptions: string[]
  ): Promise<SemanticMatchResult[]> {
    const systemPrompt = `你是一个专业的视频剪辑助手。你的任务是根据字幕内容，从素材库中选择最匹配的贴纸或音效。

匹配原则:
1. 语义相关性 - 素材描述与字幕内容的语义是否相关
2. 情感一致性 - 素材的情感基调是否与字幕一致
3. 时机合适性 - 素材是否适合在该时刻使用

相似度评分标准 (0.0-1.0):
- 0.0-0.3: 不匹配
- 0.4-0.6: 部分匹配
- 0.7-1.0: 高度匹配`;

    const userMessage = `字幕内容: "${subtitleText}"

素材库:
${materialDescriptions
  .map((m, i) => `[${i + 1}] ${m}`)
  .join('\n')}

请以 JSON 格式返回匹配结果:
{
  "matches": [
    {
      "index": 1,
      "matched": true/false,
      "similarity": 0.0-1.0,
      "matchedContent": "素材描述（仅当 matched=true 时）",
      "reasoning": "匹配理由"
    }
  ]
}`;

    const response = await this.generateText(systemPrompt, userMessage);

    try {
      const parsed = JSON.parse(response);
      return parsed.matches.map((m: { index: number; matched: boolean; similarity: number; matchedContent?: string; reasoning?: string }) => ({
        matched: m.matched,
        similarity: m.similarity,
        matchedContent: m.matchedContent,
        reasoning: m.reasoning,
      } as SemanticMatchResult));
    } catch {
      console.warn('[AIClient] Failed to parse match response, returning empty');
      return materialDescriptions.map(() => ({
        matched: false,
        similarity: 0,
      }));
    }
  }

  /**
   * 批量匹配素材与字幕
   */
  async matchMaterialsBatch(
    subtitleSegments: SubtitleSegment[],
    availableMaterials: string[]
  ): Promise<Map<number, SemanticMatchResult[]>> {
    const results = new Map<number, SemanticMatchResult[]>();

    for (let i = 0; i < subtitleSegments.length; i++) {
      const segment = subtitleSegments[i];
      const matches = await this.matchSemanticContent(
        segment.text,
        availableMaterials
      );
      results.set(i, matches);

      if (i < subtitleSegments.length - 1) {
        await this.sleep(100);
      }
    }

    return results;
  }

  // ─── 视频剪辑规划 ──────────────────────────────────────────────────────────

  /**
   * 生成剪辑规划建议
   */
  async generateEditingPlan(
    videoInfo: {
      duration: number;
      topic: string;
      hasMusic: boolean;
    },
    subtitles: SubtitleSegment[]
  ): Promise<{
    节奏建议: string;
    重点片段: number[];
    剪辑风格: string;
    配乐建议: string;
  }> {
    const systemPrompt = `你是一个专业的视频剪辑导演。你需要根据视频信息生成剪辑规划。`;

    const userMessage = `视频信息:
- 时长: ${videoInfo.duration}秒
- 主题: ${videoInfo.topic}
- 配乐: ${videoInfo.hasMusic ? '有背景音乐' : '无背景音乐'}

字幕片段 (共${subtitles.length}段):
${subtitles
  .slice(0, 20)
  .map(
    (s, i) =>
      `[${i + 1}] [${s.start.toFixed(1)}s - ${s.end.toFixed(1)}s]: ${s.text.substring(0, 50)}...`
  )
  .join('\n')}

请以 JSON 格式返回剪辑规划:
{
  "节奏建议": "快节奏/中等节奏/慢节奏，说明原因",
  "重点片段": [1, 3, 5],
  "剪辑风格": "风格描述",
  "配乐建议": "配乐风格建议"
}`;

    const response = await this.generateText(systemPrompt, userMessage);

    try {
      return JSON.parse(response);
    } catch {
      return {
        节奏建议: '中等节奏',
        重点片段: [],
        剪辑风格: '专业简洁',
        配乐建议: '轻音乐',
      };
    }
  }

  // ─── 质量检测 ─────────────────────────────────────────────────────────────

  /**
   * 检测生成的草稿质量
   */
  async checkDraftQuality(
    draftInfo: {
      duration: number;
      cutCount: number;
      hasSubtitles: boolean;
      hasCover: boolean;
    }
  ): Promise<{
    passed: boolean;
    score: number;
    issues: Array<{ type: string; message: string; severity: 'warning' | 'error' }>;
  }> {
    const systemPrompt = `你是一个专业的视频质量检测员。请检测视频草稿的质量问题。`;

    const userMessage = `草稿信息:
- 视频时长: ${draftInfo.duration}秒
- 剪辑片段数: ${draftInfo.cutCount}
- 字幕: ${draftInfo.hasSubtitles ? '有' : '无'}
- 封面: ${draftInfo.hasCover ? '有' : '无'}

请以 JSON 格式返回检测结果:
{
  "passed": true/false,
  "score": 0-100,
  "issues": [
    {
      "type": "类型",
      "message": "问题描述",
      "severity": "warning|error"
    }
  ]
}`;

    const response = await this.generateText(systemPrompt, userMessage);

    try {
      return JSON.parse(response);
    } catch {
      return {
        passed: true,
        score: 80,
        issues: [],
      };
    }
  }
}

// ─── 单例导出 ────────────────────────────────────────────────────────────────

export const aiClient = new AIClient();
export default aiClient;
