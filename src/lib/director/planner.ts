/**
 * 智能导演系统 - 任务规划器
 * 根据用户指令生成处理计划
 */

import { ProcessStep, BrainConfig, VideoAnalysis } from './types';

/** 默认步骤 */
const DEFAULT_STEPS: Omit<ProcessStep, 'id'>[] = [
  { name: '模板解析', status: 'pending' },
  { name: '语音转写', status: 'pending' },
  { name: '静音剪除', status: 'pending' },
  { name: '关键词提取', status: 'pending' },
  { name: '素材识别', status: 'pending' },
  { name: '创建工程', status: 'pending' },
  { name: '应用样式', status: 'pending' },
  { name: '生成封面', status: 'pending' },
  { name: '保存草稿', status: 'pending' },
];

/** 步骤名称映射 */
const STEP_NAME_MAP: Record<string, string> = {
  '模板解析': 'template_parse',
  '语音转写': 'speech_to_text',
  '静音剪除': 'silence_removal',
  '关键词提取': 'keyword_extraction',
  '素材识别': 'material_recognition',
  '创建工程': 'create_project',
  '应用样式': 'apply_style',
  '生成封面': 'generate_cover',
  '保存草稿': 'save_draft',
};

/** 关键词到步骤的映射 */
const KEYWORD_STEP_MAP: Record<string, string[]> = {
  '分析': ['视频分析'],
  '质检': ['质量检测'],
  '学习风格': ['风格学习'],
  '生成封面': ['生成封面'],
};

export class TaskPlanner {
  private config: BrainConfig;

  constructor(config: Partial<BrainConfig> = {}) {
    this.config = {
      analyzeVideo: config.analyzeVideo ?? true,
      learnStyle: config.learnStyle ?? true,
      useQualityCheck: config.useQualityCheck ?? true,
      autoSelectPreset: config.autoSelectPreset ?? true,
    };
  }

  /**
   * 根据用户指令规划任务
   */
  async plan(instruction: string, videoPath?: string): Promise<{
    steps: ProcessStep[];
    preset: string;
    options: {
      analyzeVideo: boolean;
      learnStyle: boolean;
      qualityCheck: boolean;
    };
  }> {
    const steps: ProcessStep[] = [];
    const options = {
      analyzeVideo: this.config.analyzeVideo,
      learnStyle: this.config.learnStyle,
      qualityCheck: this.config.useQualityCheck,
    };

    // 分析指令中的关键词
    const instructionLower = instruction.toLowerCase();

    // 1. 如果需要分析视频，添加分析步骤
    if (options.analyzeVideo) {
      steps.push({
        id: steps.length + 1,
        name: '视频分析',
        status: 'pending',
      });
    }

    // 2. 添加核心处理步骤
    const processSteps = this.getProcessSteps(instruction);
    processSteps.forEach((name, index) => {
      steps.push({
        id: steps.length + 1,
        name,
        status: 'pending',
      });
    });

    // 3. 如果需要学习风格，添加风格学习步骤
    if (options.learnStyle && this.containsKeyword(instruction, '学习')) {
      steps.push({
        id: steps.length + 1,
        name: '风格学习',
        status: 'pending',
      });
    }

    // 4. 如果需要质检，添加质检步骤
    if (options.qualityCheck) {
      steps.push({
        id: steps.length + 1,
        name: '质量检测',
        status: 'pending',
      });
    }

    // 确定预设
    const preset = this.selectPreset(instruction);

    return { steps, preset, options };
  }

  /**
   * 获取处理步骤
   */
  private getProcessSteps(instruction: string): string[] {
    // 基础步骤始终包含
    const steps = [...DEFAULT_STEPS.map(s => s.name)];

    // 检查是否有特殊要求
    if (this.containsKeyword(instruction, '快速') || this.containsKeyword(instruction, '简洁')) {
      // 快速模式：只保留核心步骤
      return [
        '模板解析',
        '语音转写',
        '静音剪除',
        '保存草稿',
      ];
    }

    if (this.containsKeyword(instruction, '完整') || this.containsKeyword(instruction, '精细')) {
      // 完整模式：包含所有步骤
      return steps;
    }

    // 默认模式
    return steps;
  }

  /**
   * 选择预设
   */
  private selectPreset(instruction: string): string {
    if (!this.config.autoSelectPreset) {
      return 'YLmuban';
    }

    const instructionLower = instruction.toLowerCase();

    if (this.containsKeyword(instruction, '搞笑')) {
      return 'comedy';
    }
    if (this.containsKeyword(instruction, '知识') || this.containsKeyword(instruction, '教程')) {
      return 'education';
    }
    if (this.containsKeyword(instruction, '情感') || this.containsKeyword(instruction, '治愈')) {
      return 'emotional';
    }
    if (this.containsKeyword(instruction, '商务') || this.containsKeyword(instruction, '专业')) {
      return 'business';
    }

    return 'YLmuban';
  }

  /**
   * 检查是否包含关键词
   */
  private containsKeyword(instruction: string, keyword: string): boolean {
    return instruction.toLowerCase().includes(keyword.toLowerCase());
  }

  /**
   * 将步骤名称转换为API参数
   */
  static stepNameToApiParam(stepName: string): string {
    return STEP_NAME_MAP[stepName] || stepName;
  }

  /**
   * 根据视频分析结果调整计划
   *
   * 智能优化策略：
   * - 短视频 (<60s): 跳过素材识别，加速处理
   * - 长视频 (>300s): 启用分段处理提示
   * - 高场景切换率 (>10 次/分钟): 启用快节奏转场
   * - 高静音比 (>30%): 启用激进静音检测
   * - 低静音比 (<10%): 保守静音检测
   * - 无音频：跳过语音转写
   * - 低分辨率 (<720p): 使用简化封面模板
   * - 高分辨率 (>=4K): 启用优化渲染
   */
  adjustPlanBasedOnAnalysis(
    steps: ProcessStep[],
    analysis: VideoAnalysis
  ): ProcessStep[] {
    const adjustedSteps = [...steps];

    // 1. 短视频优化 (<60s)
    if (analysis.duration < 60) {
      const materialIdx = adjustedSteps.findIndex(s => s.name === '素材识别');
      if (materialIdx >= 0) {
        adjustedSteps[materialIdx].message = '短视频模式：跳过素材识别';
      }
    }

    // 2. 长视频优化 (>300s)
    if (analysis.duration > 300) {
      const createProjectIdx = adjustedSteps.findIndex(s => s.name === '创建工程');
      if (createProjectIdx >= 0) {
        adjustedSteps[createProjectIdx].message = '长视频模式：启用分段处理';
      }
    }

    // 3. 高场景切换率优化 (>10 次/分钟)
    if (analysis.sceneChanges && analysis.duration > 0) {
      const sceneRate = analysis.sceneChanges / (analysis.duration / 60);
      if (sceneRate > 10) {
        const applyStyleIdx = adjustedSteps.findIndex(s => s.name === '应用样式');
        if (applyStyleIdx >= 0) {
          adjustedSteps[applyStyleIdx].message = '高频切换模式：启用快节奏转场';
        }
      }
    }

    // 4. 高静音比优化 (>30%)
    if (analysis.silenceRatio && analysis.silenceRatio > 0.3) {
      const silenceIdx = adjustedSteps.findIndex(s => s.name === '静音剪除');
      if (silenceIdx >= 0) {
        adjustedSteps[silenceIdx].message = `高静音比 (${(analysis.silenceRatio * 100).toFixed(1)}%)：启用激进静音检测`;
      }
    }

    // 5. 低静音比优化 (<10%)
    if (analysis.silenceRatio && analysis.silenceRatio < 0.1) {
      const silenceIdx = adjustedSteps.findIndex(s => s.name === '静音剪除');
      if (silenceIdx >= 0) {
        adjustedSteps[silenceIdx].message = '连贯内容：保守静音检测';
      }
    }

    // 6. 无音频处理
    if (!analysis.hasAudio) {
      const speechIdx = adjustedSteps.findIndex(s => s.name === '高精度语音文本转写');
      if (speechIdx >= 0) {
        adjustedSteps[speechIdx].message = '无音频：跳过语音转写';
      }
    }

    // 7. 低分辨率处理 (<720p)
    if (analysis.height < 720) {
      const coverIdx = adjustedSteps.findIndex(s => s.name === '多维封面 AI 合成');
      if (coverIdx >= 0) {
        adjustedSteps[coverIdx].message = '低分辨率：使用简化封面模板';
      }
    }

    // 8. 高分辨率处理 (>=4K)
    if (analysis.height >= 2160) {
      const createProjectIdx = adjustedSteps.findIndex(s => s.name === '剪映工程原子化构建');
      if (createProjectIdx >= 0) {
        adjustedSteps[createProjectIdx].message = '超高分辨率：启用优化渲染';
      }
    }

    // 9. 高语速处理 (>4.5 字/秒)
    if (analysis.speechRate && analysis.speechRate > 4.5) {
      const keywordIdx = adjustedSteps.findIndex(s => s.name === '关键词提取');
      if (keywordIdx >= 0) {
        adjustedSteps[keywordIdx].message = '高语速模式：增强关键词密度检测';
      }
    }

    // 10. 低语速处理 (<2.5 字/秒)
    if (analysis.speechRate && analysis.speechRate < 2.5) {
      const silenceIdx = adjustedSteps.findIndex(s => s.name === '静音剪除');
      if (silenceIdx >= 0) {
        adjustedSteps[silenceIdx].message = '低语速模式：增加停顿保留';
      }
    }

    return adjustedSteps;
  }
}

/** 导出单例 */
export const taskPlanner = new TaskPlanner();