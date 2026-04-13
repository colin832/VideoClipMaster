/**
 * 主控大脑核心 (Master Brain)
 *
 * 作为 VideoClipMaster 的中央调度器:
 * - 接收用户指令（项目文件夹路径）
 * - 自动识别：视频、模板、样片、规范文件
 * - 规划任务执行顺序
 * - 调度各子模块工作
 * - 做决策：字幕分类、贴纸/音效匹配
 */

import * as fs from 'fs';
import * as path from 'path';
import { eventBus, EventChannels } from '../event-bus';
import { DirectorBrain } from './brain';
import { agentSelector, AgentType, TaskComplexity } from './agent_selector';
import { classifyByHeuristic, SubtitleClassification, SubtitleClassifyResult } from './subtitle_classifier';
import { recommendStickers, StickerRecommendation, StickerRecommendResult } from './sticker_recommender';
import { aiClient } from './ai_client';
import { VideoAnalysis } from './types';

// ─── 类型定义 ────────────────────────────────────────────────────────────────

export interface ProjectScanResult {
  projectPath: string;
  videoFiles: string[];
  templateFiles: string[];
  sampleFiles: string[];
  specFiles: string[];
  materialFolders: string[];
  hasSubfolders: boolean;
  totalSize: number;
}

export interface MasterBrainConfig {
  /** 是否自动分析视频 */
  autoAnalyzeVideo?: boolean;
  /** 是否启用 AI 辅助决策 */
  useAIDecisions?: boolean;
  /** 字幕分类启用 AI */
  subtitleUseAI?: boolean;
  /** 贴纸推荐启用 AI */
  stickerUseAI?: boolean;
  /** 最大并行任务数 */
  maxParallelTasks?: number;
}

export interface MasterBrainDecision {
  type: 'subtitle_classify' | 'sticker_match' | 'sound_effect_match' | 'template_select';
  input: unknown;
  result: unknown;
  confidence: number;
  agentUsed: AgentType;
}

export interface MasterBrainResult {
  success: boolean;
  taskId?: string;
  projectPath: string;
  decisions: MasterBrainDecision[];
  analysis?: VideoAnalysis;
  draftPath?: string;
  error?: string;
}

// ─── 主控大脑类 ─────────────────────────────────────────────────────────────

export class MasterBrain {
  private config: Required<MasterBrainConfig>;
  private directorBrain: DirectorBrain;
  private decisions: MasterBrainDecision[] = [];

  constructor(config: MasterBrainConfig = {}) {
    this.config = {
      autoAnalyzeVideo: config.autoAnalyzeVideo ?? true,
      useAIDecisions: config.useAIDecisions ?? true,
      subtitleUseAI: config.subtitleUseAI ?? true,
      stickerUseAI: config.stickerUseAI ?? false,
      maxParallelTasks: config.maxParallelTasks ?? 3,
    };
    this.directorBrain = new DirectorBrain();
  }

  /**
   * 处理用户指令 - 主入口
   *
   * @param instruction 用户指令/项目文件夹路径
   * @returns 处理结果
   */
  async processInstruction(instruction: string): Promise<MasterBrainResult> {
    const startTime = Date.now();
    this.decisions = [];

    try {
      // 1. 解析项目路径
      const projectPath = this.resolveProjectPath(instruction);

      // 2. 扫描项目资源
      const scanResult = this.scanProject(projectPath);

      // 3. 复杂度分析 & Agent 选择
      const complexity = agentSelector.analyzeTask({
        instruction,
        projectFolder: projectPath,
        videoPath: scanResult.videoFiles[0],
      });

      this.recordDecision({
        type: 'template_select',
        input: { instruction, projectPath },
        result: { complexity, selectedAgent: complexity.recommendedAgent },
        confidence: complexity.score / 100,
        agentUsed: complexity.recommendedAgent,
      });

      eventBus.emit(EventChannels.TASK_CREATED, {
        agentType: complexity.recommendedAgent,
        complexity,
      });

      // 4. 视频分析（如果需要）
      let analysis: VideoAnalysis | undefined;
      if (this.config.autoAnalyzeVideo && scanResult.videoFiles.length > 0) {
        // 延迟加载 executor 避免循环依赖
        const { executor } = await import('./executor');
        analysis = await executor.analyzeVideo(scanResult.videoFiles[0]);
      }

      // 5. 执行主流程（根据 Agent 类型选择策略）
      const result = await this.executeAccordingToAgent(
        complexity,
        {
          projectPath,
          scanResult,
          analysis,
          instruction,
          template: scanResult.templateFiles[0],
          sample: scanResult.sampleFiles[0],
          spec: scanResult.specFiles[0],
        }
      );

      return {
        success: true,
        taskId: result.taskId,
        projectPath,
        decisions: this.decisions,
        analysis,
        draftPath: result.draftPath,
      };
    } catch (error) {
      return {
        success: false,
        projectPath: instruction,
        decisions: this.decisions,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * 一键识别项目资源
   */
  scanProject(projectPath: string): ProjectScanResult {
    const result: ProjectScanResult = {
      projectPath,
      videoFiles: [],
      templateFiles: [],
      sampleFiles: [],
      specFiles: [],
      materialFolders: [],
      hasSubfolders: false,
      totalSize: 0,
    };

    if (!fs.existsSync(projectPath)) {
      return result;
    }

    try {
      const entries = fs.readdirSync(projectPath, { withFileTypes: true });
      result.hasSubfolders = entries.some(e => e.isDirectory());

      for (const entry of entries) {
        const fullPath = path.join(projectPath, entry.name);
        const ext = path.extname(entry.name).toLowerCase();

        if (entry.isDirectory()) {
          // 检查是否为素材文件夹
          if (this.isMaterialFolder(entry.name)) {
            result.materialFolders.push(fullPath);
          }
        } else {
          // 统计文件大小
          const stats = fs.statSync(fullPath);
          result.totalSize += stats.size;

          // 视频文件
          if (this.isVideoFile(ext)) {
            result.videoFiles.push(fullPath);
          }
          // 模板文件
          else if (this.isTemplateFile(ext, entry.name)) {
            result.templateFiles.push(fullPath);
          }
          // 样片文件
          else if (this.isSampleFile(ext, entry.name)) {
            result.sampleFiles.push(fullPath);
          }
          // 规范文件
          else if (this.isSpecFile(entry.name)) {
            result.specFiles.push(fullPath);
          }
        }
      }
    } catch (error) {
      console.error('[MasterBrain] 扫描项目失败:', error);
    }

    return result;
  }

  /**
   * 字幕分类决策
   */
  async classifySubtitles(
    subtitleTexts: string[],
    useAI?: boolean
  ): Promise<SubtitleClassifyResult> {
    const enableAI = useAI ?? this.config.subtitleUseAI;

    // 优先使用启发式（快速）
    const heuristicResults = subtitleTexts.map(text => classifyByHeuristic(text));

    // 如果启用 AI 且置信度不足，进行二次判断
    if (enableAI && this.config.useAIDecisions) {
      const lowConfidenceIndices = heuristicResults
        .map((r, i) => ({ r, i }))
        .filter(({ r }) => r.confidence < 0.7)
        .map(({ i }) => i);

      if (lowConfidenceIndices.length > 0) {
        try {
          // 批量调用 AI 分类
          const segments = lowConfidenceIndices.map(i => ({
            start: 0,
            end: 0,
            text: subtitleTexts[i],
          }));

          const aiResults = await aiClient.classifySubtitles(segments);

          for (const aiResult of aiResults) {
            const idx = lowConfidenceIndices[aiResults.indexOf(aiResult)];
            heuristicResults[idx] = {
              text: aiResult.segment.text,
              type: aiResult.classification.category as 'content' | 'title' | 'comment',
              confidence: aiResult.classification.confidence,
              reason: `AI辅助: ${aiResult.classification.reasoning || '基于语义分析'}`,
            };
          }
        } catch (error) {
          console.warn('[MasterBrain] AI 字幕分类失败，使用启发式结果:', error);
        }
      }
    }

    this.recordDecision({
      type: 'subtitle_classify',
      input: { count: subtitleTexts.length, useAI: enableAI },
      result: heuristicResults,
      confidence: heuristicResults.reduce((sum, r) => sum + r.confidence, 0) / heuristicResults.length,
      agentUsed: enableAI ? AgentType.JACK : AgentType.CCB,
    });

    const summary = {
      contentCount: heuristicResults.filter(r => r.type === 'content').length,
      titleCount: heuristicResults.filter(r => r.type === 'title').length,
      commentCount: heuristicResults.filter(r => r.type === 'comment').length,
    };

    return { classifications: heuristicResults, summary };
  }

  /**
   * 贴纸/音效匹配决策
   */
  async matchStickers(
    subtitleTexts: string[],
    options?: { limit?: number; categories?: string[] }
  ): Promise<StickerRecommendResult> {
    // 合并所有字幕文本
    const fullText = subtitleTexts.join(' ');

    // 使用内置推荐器
    let result = recommendStickers(fullText, {
      limit: options?.limit ?? 5,
      categories: options?.categories as any,
    });

    // 如果启用 AI，进行语义增强匹配
    if (this.config.stickerUseAI && this.config.useAIDecisions) {
      try {
        const materialDescriptions = result.recommendations.map(r =>
          `${r.sticker.name}: ${r.sticker.tags.join(', ')}`
        );

        const matchResults = await aiClient.matchSemanticContent(fullText, materialDescriptions);

        // 融合结果：结合规则匹配和 AI 匹配
        result = this.fuseStickerResults(result, matchResults);
      } catch (error) {
        console.warn('[MasterBrain] AI 贴纸匹配失败，使用规则结果:', error);
      }
    }

    this.recordDecision({
      type: 'sticker_match',
      input: { subtitleCount: subtitleTexts.length },
      result: result.recommendations,
      confidence: result.recommendations.length > 0 ? 0.75 : 0.3,
      agentUsed: this.config.stickerUseAI ? AgentType.JACK : AgentType.CCB,
    });

    return result;
  }

  /**
   * 音效匹配决策
   */
  async matchSoundEffects(
    subtitleText: string,
    availableEffects: string[]
  ): Promise<Array<{ effect: string; matchScore: number; reason: string }>> {
    if (availableEffects.length === 0) {
      return [];
    }

    const results: Array<{ effect: string; matchScore: number; reason: string }> = [];

    // 简单的关键词匹配
    const effectKeywords: Record<string, string[]> = {
      '过渡': ['然后', '接着', '之后', '下一', '进入'],
      '强调': ['重点', '注意', '关键', '必须', '一定'],
      '搞笑': ['笑', '哈哈', '幽默', '搞笑', '有趣'],
      '感动': ['感动', '流泪', '泪目', '温馨', '温暖'],
      '震惊': ['震惊', '惊讶', '什么', '竟然', '没想到'],
      '思考': ['想', '思考', '觉得', '认为', '分析'],
    };

    for (const effect of availableEffects) {
      let bestScore = 0;
      let reason = '默认匹配';

      for (const [category, keywords] of Object.entries(effectKeywords)) {
        const keywordCount = keywords.filter(kw =>
          subtitleText.toLowerCase().includes(kw.toLowerCase())
        ).length;

        if (keywordCount > 0) {
          const score = Math.min(keywordCount * 0.3, 0.9);
          if (score > bestScore) {
            bestScore = score;
            reason = `关键词匹配: ${category}`;
          }
        }
      }

      if (bestScore > 0.2) {
        results.push({ effect, matchScore: bestScore, reason });
      }
    }

    this.recordDecision({
      type: 'sound_effect_match',
      input: { subtitleText, effectCount: availableEffects.length },
      result: results,
      confidence: results.length > 0 ? 0.7 : 0.3,
      agentUsed: AgentType.CCB,
    });

    return results.sort((a, b) => b.matchScore - a.matchScore);
  }

  /**
   * 模板智能选择
   */
  async selectTemplate(
    templates: string[],
    videoInfo: { duration: number; topic?: string; style?: string }
  ): Promise<string | null> {
    if (templates.length === 0) return null;
    if (templates.length === 1) return templates[0];

    // 简单规则选择
    const scoring: Array<{ template: string; score: number }> = [];

    for (const template of templates) {
      let score = 50; // 基础分
      const nameLower = template.toLowerCase();

      // 时长匹配
      if (videoInfo.duration < 60 && nameLower.includes('short')) {
        score += 20;
      } else if (videoInfo.duration > 180 && nameLower.includes('long')) {
        score += 20;
      }

      // 主题匹配
      if (videoInfo.topic) {
        const topicLower = videoInfo.topic.toLowerCase();
        if (nameLower.includes(topicLower)) {
          score += 30;
        }
      }

      // 风格匹配
      if (videoInfo.style) {
        const styleLower = videoInfo.style.toLowerCase();
        if (nameLower.includes(styleLower)) {
          score += 25;
        }
      }

      scoring.push({ template, score });
    }

    scoring.sort((a, b) => b.score - a.score);

    const selected = scoring[0].template;

    this.recordDecision({
      type: 'template_select',
      input: { templates, videoInfo },
      result: { selected, allScores: scoring },
      confidence: scoring[0].score / 100,
      agentUsed: AgentType.CCB,
    });

    return selected;
  }

  /**
   * 获取所有决策历史
   */
  getDecisions(): MasterBrainDecision[] {
    return [...this.decisions];
  }

  /**
   * 清除决策历史
   */
  clearDecisions(): void {
    this.decisions = [];
  }

  // ─── 私有辅助方法 ─────────────────────────────────────────────────────────

  /**
   * 解析项目路径
   */
  private resolveProjectPath(instruction: string): string {
    // 如果指令是文件夹路径，直接使用
    if (fs.existsSync(instruction) && fs.statSync(instruction).isDirectory()) {
      return instruction;
    }

    // 如果包含路径信息，尝试提取
    const pathMatch = instruction.match(/[A-Za-z]:\\[^]+|[/][^/]+$/);
    if (pathMatch && fs.existsSync(pathMatch[0])) {
      return pathMatch[0];
    }

    // 默认返回指令本身（可能是错误路径）
    return instruction;
  }

  /**
   * 根据 Agent 类型执行相应策略
   */
  private async executeAccordingToAgent(
    complexity: TaskComplexity,
    context: {
      projectPath: string;
      scanResult: ProjectScanResult;
      analysis?: VideoAnalysis;
      instruction: string;
      template?: string;
      sample?: string;
      spec?: string;
    }
  ): Promise<{ taskId?: string; draftPath?: string }> {
    const { projectPath, scanResult, analysis, instruction, template, sample, spec } = context;

    // 构建用户指令
    const userInstruction = {
      videoPath: scanResult.videoFiles[0] || '',
      instruction: instruction,
      template,
      sample,
      spec,
      options: {
        learnStyle: complexity.recommendedAgent === AgentType.JACK,
        notifyFeishu: false,
      },
    };

    // 使用 DirectorBrain 处理
    const taskPlan = await this.directorBrain.processInstruction(userInstruction);

    return {
      taskId: taskPlan.id,
      draftPath: taskPlan.result?.draftPath,
    };
  }

  /**
   * 记录决策
   */
  private recordDecision(decision: MasterBrainDecision): void {
    this.decisions.push(decision);
    eventBus.emit(EventChannels.TASK_STEP_UPDATE, {
      name: '决策记录',
      status: 'running',
      message: `类型: ${decision.type}, 置信度: ${(decision.confidence * 100).toFixed(0)}%`,
    });
  }

  /**
   * 判断是否为视频文件
   */
  private isVideoFile(ext: string): boolean {
    return ['.mp4', '.mov', '.avi', '.mkv', '.flv', '.wmv', '.webm', '.m4v'].includes(ext);
  }

  /**
   * 判断是否为模板文件
   */
  private isTemplateFile(ext: string, name: string): boolean {
    const nameLower = name.toLowerCase();
    return (
      ['.jianying', '.dys', '.preset', '.template'].includes(ext) ||
      nameLower.includes('template') ||
      nameLower.includes('模板') ||
      nameLower.includes('预设')
    );
  }

  /**
   * 判断是否为样片文件
   */
  private isSampleFile(ext: string, name: string): boolean {
    const nameLower = name.toLowerCase();
    return (
      nameLower.includes('sample') ||
      nameLower.includes('样片') ||
      nameLower.includes('demo') ||
      nameLower.includes('示例')
    );
  }

  /**
   * 判断是否为规范文件
   */
  private isSpecFile(name: string): boolean {
    const nameLower = name.toLowerCase();
    return (
      nameLower.includes('spec') ||
      nameLower.includes('规范') ||
      nameLower.includes('需求') ||
      nameLower.includes('requirement') ||
      nameLower.endsWith('.md')
    );
  }

  /**
   * 判断是否为素材文件夹
   */
  private isMaterialFolder(name: string): boolean {
    const nameLower = name.toLowerCase();
    return (
      nameLower.includes('material') ||
      nameLower.includes('素材') ||
      nameLower.includes('asset') ||
      nameLower.includes('resource')
    );
  }

  /**
   * 融合贴纸推荐结果
   */
  private fuseStickerResults(
    ruleResult: StickerRecommendResult,
    aiMatches: Array<{ matched: boolean; similarity: number; reasoning?: string }>
  ): StickerRecommendResult {
    // 简单融合策略：取两者的加权平均
    const fusedRecs: StickerRecommendation[] = [];

    for (let i = 0; i < ruleResult.recommendations.length; i++) {
      const ruleRec = ruleResult.recommendations[i];
      const aiMatch = aiMatches[i];

      if (aiMatch && aiMatch.matched) {
        // 加权融合
        const fusedScore = ruleRec.score * 0.4 + aiMatch.similarity * 0.6;
        fusedRecs.push({
          ...ruleRec,
          score: fusedScore,
          reason: `${ruleRec.reason} + AI: ${aiMatch.reasoning || '语义匹配'}`,
        });
      } else {
        fusedRecs.push(ruleRec);
      }
    }

    // 重新排序
    fusedRecs.sort((a, b) => b.score - a.score);

    return {
      ...ruleResult,
      recommendations: fusedRecs,
    };
  }
}

/** 导出单例 */
export const masterBrain = new MasterBrain();
