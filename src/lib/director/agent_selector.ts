/**
 * CCB/JACK 版本选择器
 *
 * 根据任务复杂度智能选择 Agent:
 * - CCB (Claude Code Basic): 轻量快速，适合简单重复性任务
 * - JACK (Judicious Anthropic Clueful King): 深度理解，适合复杂决策任务
 *
 * 选择逻辑:
 * - 简单任务 → CCB (响应快、成本低)
 * - 复杂任务 → JACK (深度推理、多轮规划)
 */

import * as fs from 'fs';
import * as path from 'path';

export enum AgentType {
  CCB = 'ccb',
  JACK = 'jack',
}

export interface AgentSelectorConfig {
  /** 复杂度阈值：超过此分数使用 JACK */
  complexityThreshold?: number;
  /** 强制使用指定 Agent 类型 */
  forceAgent?: AgentType;
}

export interface TaskComplexity {
  score: number;              // 0-100 复杂度分数
  factors: ComplexityFactor[];
  recommendedAgent: AgentType;
  reasoning: string;
}

interface ComplexityFactor {
  name: string;
  weight: number;      // 权重 0-1
  value: number;       // 实际得分 0-1
  contribution: number; // 权重 * value
}

/** 复杂度评估指标 */
const COMPLEXITY_METRICS = {
  // 任务特征类
  hasMultipleSteps: { weight: 0.15, indicator: ['然后', '接着', '再', '之后', '最后', '下一步'] },
  hasConditionalLogic: { weight: 0.2, indicator: ['如果', '要是', '假设', '当...时', '根据', '按照'] },
  hasCreativeElement: { weight: 0.15, indicator: ['创意', '风格', '配色', '设计', '美感', '优雅'] },
  hasEmotionalContent: { weight: 0.1, indicator: ['情感', '感人', '治愈', '搞笑', '泪目', '共鸣'] },
  requiresMultiModal: { weight: 0.15, indicator: ['配音', '音乐', '音效', '字幕', '贴纸', '转场'] },

  // 视频特征类
  isLongVideo: { weight: 0.1, duration: 180 }, // >3分钟视为复杂
  hasMultipleSegments: { weight: 0.1, segments: 3 }, // 多段视频

  // 资源特征类
  hasTemplate: { weight: -0.1, indicator: ['模板', '预设', '套用'] }, // 有模板降低复杂度
  hasSpecFile: { weight: -0.15, indicator: ['规范', 'spec', '需求'] }, // 有规范降低复杂度
};

export class AgentSelector {
  private config: Required<AgentSelectorConfig>;

  constructor(config: AgentSelectorConfig = {}) {
    this.config = {
      complexityThreshold: config.complexityThreshold ?? 50,
      forceAgent: config.forceAgent ?? AgentType.CCB,
    };
  }

  /**
   * 分析任务复杂度并选择合适的 Agent
   */
  analyzeTask(params: {
    instruction: string;
    videoPath?: string;
    projectFolder?: string;
  }): TaskComplexity {
    const { instruction, videoPath, projectFolder } = params;
    const factors: ComplexityFactor[] = [];

    // 1. 任务特征分析
    const instructionLower = instruction.toLowerCase();

    // 多步骤任务
    const multiStepScore = this.scoreByIndicators(instruction, COMPLEXITY_METRICS.hasMultipleSteps.indicator);
    factors.push(this.makeFactor('多步骤操作', COMPLEXITY_METRICS.hasMultipleSteps.weight, multiStepScore));

    // 条件逻辑
    const conditionalScore = this.scoreByIndicators(instruction, COMPLEXITY_METRICS.hasConditionalLogic.indicator);
    factors.push(this.makeFactor('条件判断', COMPLEXITY_METRICS.hasConditionalLogic.weight, conditionalScore));

    // 创意元素
    const creativeScore = this.scoreByIndicators(instruction, COMPLEXITY_METRICS.hasCreativeElement.indicator);
    factors.push(this.makeFactor('创意设计', COMPLEXITY_METRICS.hasCreativeElement.weight, creativeScore));

    // 情感内容
    const emotionalScore = this.scoreByIndicators(instruction, COMPLEXITY_METRICS.hasEmotionalContent.indicator);
    factors.push(this.makeFactor('情感表达', COMPLEXITY_METRICS.hasEmotionalContent.weight, emotionalScore));

    // 多模态需求
    const multimodalScore = this.scoreByIndicators(instruction, COMPLEXITY_METRICS.requiresMultiModal.indicator);
    factors.push(this.makeFactor('多模态处理', COMPLEXITY_METRICS.requiresMultiModal.weight, multimodalScore));

    // 2. 视频特征分析
    if (videoPath && fs.existsSync(videoPath)) {
      const videoStats = this.analyzeVideoFile(videoPath);

      // 时长复杂度
      const durationScore = Math.min(videoStats.duration / COMPLEXITY_METRICS.isLongVideo.duration, 1);
      factors.push(this.makeFactor('视频时长', COMPLEXITY_METRICS.isLongVideo.weight, durationScore));

      // 场景切换（如果有分析数据）
      if (videoStats.sceneChanges > COMPLEXITY_METRICS.hasMultipleSegments.segments) {
        factors.push(this.makeFactor('多场景切换', COMPLEXITY_METRICS.hasMultipleSegments.weight, 0.8));
      }
    }

    // 3. 资源特征分析（有模板/规范降低复杂度）
    if (projectFolder && fs.existsSync(projectFolder)) {
      const resources = this.scanProjectResources(projectFolder);

      // 有模板
      if (resources.hasTemplate) {
        factors.push(this.makeFactor('使用模板', COMPLEXITY_METRICS.hasTemplate.weight, 1));
      }

      // 有规范文件
      if (resources.hasSpecFile) {
        factors.push(this.makeFactor('有规范指导', COMPLEXITY_METRICS.hasSpecFile.weight, 1));
      }

      // 素材数量
      const materialScore = Math.min(resources.materialCount / 10, 1);
      factors.push(this.makeFactor('素材丰富度', 0.1, materialScore));
    }

    // 4. 计算总分数
    const totalScore = factors.reduce((sum, f) => sum + f.contribution, 0);
    const normalizedScore = Math.min(Math.round(totalScore * 100), 100);

    // 5. 判断推荐 Agent
    let recommendedAgent: AgentType;
    let reasoning: string;

    if (this.config.forceAgent !== AgentType.CCB) {
      recommendedAgent = this.config.forceAgent;
      reasoning = `强制使用 ${recommendedAgent}`;
    } else if (normalizedScore >= this.config.complexityThreshold) {
      recommendedAgent = AgentType.JACK;
      reasoning = `复杂度分数 ${normalizedScore} >= 阈值 ${this.config.complexityThreshold}，选择深度理解型 Agent`;
    } else {
      recommendedAgent = AgentType.CCB;
      reasoning = `复杂度分数 ${normalizedScore} < 阈值 ${this.config.complexityThreshold}，选择轻量快速型 Agent`;
    }

    return {
      score: normalizedScore,
      factors,
      recommendedAgent,
      reasoning,
    };
  }

  /**
   * 快速判断（用于实时选择）
   */
  quickSelect(instruction: string): AgentType {
    const quickIndicators = {
      jack: ['分析', '规划', '设计', '优化', '调整', '复杂', '深度'],
      ccb: ['快速', '简单', '基本', '只是', '只要', '剪', '截'],
    };

    const instrLower = instruction.toLowerCase();

    // 检查 JACK 指标
    for (const kw of quickIndicators.jack) {
      if (instrLower.includes(kw)) return AgentType.JACK;
    }

    // 检查 CCB 指标
    for (const kw of quickIndicators.ccb) {
      if (instrLower.includes(kw)) return AgentType.CCB;
    }

    // 默认 CCB
    return AgentType.CCB;
  }

  /**
   * 获取 Agent 执行配置
   */
  getAgentConfig(agentType: AgentType): AgentConfig {
    switch (agentType) {
      case AgentType.JACK:
        return {
          type: AgentType.JACK,
          name: 'JACK',
          description: '深度理解型 Agent，适合复杂决策和多轮规划',
          maxTokens: 8192,
          temperature: 0.7,
          timeout: 120000,
          capabilities: ['deep_reasoning', 'multi_step_planning', 'creative_design', 'emotional_analysis'],
        };
      case AgentType.CCB:
      default:
        return {
          type: AgentType.CCB,
          name: 'CCB',
          description: '轻量快速型 Agent，适合简单重复性任务',
          maxTokens: 4096,
          temperature: 0.3,
          timeout: 30000,
          capabilities: ['fast_execution', 'template_based', 'batch_processing'],
        };
    }
  }

  // ─── 私有辅助方法 ───────────────────────────────────────────────────────────

  private scoreByIndicators(text: string, indicators: string[]): number {
    const lower = text.toLowerCase();
    let matched = 0;
    for (const indicator of indicators) {
      if (lower.includes(indicator.toLowerCase())) {
        matched++;
      }
    }
    // 归一化：匹配1个=0.5, 2个=0.8, 3个+=1.0
    if (matched === 0) return 0;
    if (matched === 1) return 0.5;
    if (matched === 2) return 0.8;
    return 1.0;
  }

  private makeFactor(name: string, weight: number, value: number): ComplexityFactor {
    return {
      name,
      weight,
      value,
      contribution: weight * value,
    };
  }

  private analyzeVideoFile(videoPath: string): { duration: number; sceneChanges: number } {
    // 默认值，实际由 executor.analyzeVideo 提供真实数据
    return {
      duration: 0,
      sceneChanges: 0,
    };
  }

  private scanProjectResources(projectFolder: string): {
    hasTemplate: boolean;
    hasSpecFile: boolean;
    materialCount: number;
  } {
    const result = {
      hasTemplate: false,
      hasSpecFile: false,
      materialCount: 0,
    };

    try {
      const entries = fs.readdirSync(projectFolder, { withFileTypes: true });

      for (const entry of entries) {
        const name = entry.name.toLowerCase();

        if (entry.isDirectory()) {
          if (name.includes('template') || name.includes('模板')) {
            result.hasTemplate = true;
          }
          if (name.includes('presets') || name.includes('素材')) {
            result.materialCount += this.countFiles(path.join(projectFolder, entry.name));
          }
        } else {
          if (name.includes('spec') || name.includes('规范') || name.includes('需求')) {
            result.hasSpecFile = true;
          }
        }
      }
    } catch {
      // 忽略错误
    }

    return result;
  }

  private countFiles(dir: string): number {
    try {
      return fs.readdirSync(dir).length;
    } catch {
      return 0;
    }
  }
}

export interface AgentConfig {
  type: AgentType;
  name: string;
  description: string;
  maxTokens: number;
  temperature: number;
  timeout: number;
  capabilities: string[];
}

/** 导出单例 */
export const agentSelector = new AgentSelector();
