/**
 * 途星指挥中心 - Zustand 全局状态管理 v1.0
 * 
 * 痛点4 修复：
 *   - 前端不再直接调用旧 pipeline.ts
 *   - 统一状态机管理任务生命周期
 *   - 对接 brain.ts 的 SSE 流式推送
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { getVersionSummary } from './constants';

// ═══════════════════════════════════════════════════════════════
//  类型定义
// ═══════════════════════════════════════════════════════════════

export type TaskStatus = 'idle' | 'planning' | 'running' | 'waiting_auth' | 'completed' | 'failed';
export type SisterState = 'idle' | 'planning' | 'executing' | 'waiting_auth' | 'finished';

export interface Step {
  id: number;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  message?: string;
}

export interface TaskResult {
  draftPath?: string;
  error?: string;
  qualityScore?: number;
  qualityIssues?: Array<{ severity: string; type: string; message: string }>;
  styleLearned?: boolean;
  // 真实数据
  analysis?: {
    isReal?: boolean; // 是否是真实分析数据
    duration?: number;
    resolution?: string;
    fps?: number;
    hasAudio?: boolean;
    sceneChanges?: number;
  };
  templateAnalysis?: {
    source_name?: string;
    resolution?: { width: number; height: number };
    fps?: number;
    track_count?: number;
    total_segments?: number;
    text_styles?: any[];
    sticker_count?: number;
    transition_count?: number;
  };
  // 来自 Python FINAL_RESULT_JSON
  timelineCount?: number;
  subtitleCount?: number;
  matchedAssets?: number;
  projectName?: string;
  templateUsed?: boolean;
  videoDisassembly?: {
    summary: { style: string; topic: string; tone: string };
    disassembly: Array<{ start: number; end: number; content: string; visuals: string; action: string }>;
    key_elements: string[];
  };
  directorStrategy?: {
    creative_vibe: string;
    director_insight: string;
    matching_rules: Array<{ role: string; logic: string }>;
    parameter_tweaks: Array<{ target: string; suggestion: string }>;
  };
}

export interface DirectorState {
  // 用户认证状态
  currentUser: { id: string; username: string; role: string } | null;
  authToken: string | null;

  // 输入
  videoPath: string;
  instruction: string;
  template: string;
  sample: string;
  spec: string;

  // 任务状态
  taskId: string | null;
  taskStatus: TaskStatus;
  steps: Step[];
  result: TaskResult | null;

  // 姐妹状态
  sisterState: SisterState;
  logContent: string;

  // UI 状态
  isProcessing: boolean;
  notification: string | null;
  xp: number;
  voiceActive: boolean;
  mobileLinked: boolean;
  sseAbortController: AbortController | null;
  draftsRoot: string;
  minimaxApiKey: string;

  // Actions
  setUser: (user: { id: string; username: string; role: string } | null, token: string | null) => void;
  setVideoPath: (path: string) => void;
  setInstruction: (instruction: string) => void;
  setTemplate: (template: string) => void;
  setSample: (sample: string) => void;
  setSpec: (spec: string) => void;
  setNotification: (msg: string | null) => void;
  setVoiceActive: (active: boolean) => void;
  setMobileLinked: (linked: boolean) => void;

  // 核心操作
  startTask: (inputState?: { video: string; template: string; sample: string; spec: string }, instruction?: string) => Promise<void>;
  resetTask: () => void;
  cancelTask: () => void;
  setDraftsRoot: (path: string) => void;
  setMinimaxApiKey: (key: string) => void;
}

// ═══════════════════════════════════════════════════════════════
//  初始步骤
// ═══════════════════════════════════════════════════════════════

const INITIAL_STEPS: Step[] = [
  { id: 1, name: '视频分析', status: 'pending' },
  { id: 2, name: '模板解析', status: 'pending' },
  { id: 3, name: '语音转写', status: 'pending' },
  { id: 4, name: '静音剪除', status: 'pending' },
  { id: 5, name: '关键词提取', status: 'pending' },
  { id: 6, name: '素材识别', status: 'pending' },
  { id: 7, name: '应用样式', status: 'pending' },
  { id: 8, name: '生成封面', status: 'pending' },
  { id: 9, name: '保存草稿', status: 'pending' },
];

// ═══════════════════════════════════════════════════════════════
//  Store 定义
// ═══════════════════════════════════════════════════════════════

export const useDirectorStore = create<DirectorState>()(
  persist(
    (set, get) => ({
      // 初始状态
      currentUser: { id: 'admin', username: '林哥', role: 'admin' }, // 默认登录
      authToken: 'dev-token-9527',
  videoPath: '',
  instruction: '',
  template: '',
  sample: '',
  spec: '',
  taskId: null,
  taskStatus: 'idle' as TaskStatus,
  steps: INITIAL_STEPS,
  result: null,
  sisterState: 'idle' as SisterState,
  logContent: '小安与小夏已就位。林哥，侦察信号正常，请下达旨意。',
  isProcessing: false,
  notification: null,
  xp: 2580,
  voiceActive: false,
  mobileLinked: true,
  sseAbortController: null,

  // 用户认证
  setUser: (user, token) => set({ currentUser: user, authToken: token }),

  // 简单 setter
  setVideoPath: (path) => set({ videoPath: path }),
  setInstruction: (instruction) => set({ instruction }),
  setTemplate: (template) => set({ template }),
  setSample: (sample) => set({ sample }),
  setSpec: (spec) => set({ spec }),
  setNotification: (msg) => set({ notification: msg }),
  setVoiceActive: (active) => set({ voiceActive: active }),
  setMobileLinked: (linked) => set({ mobileLinked: linked }),
  setDraftsRoot: (draftsRoot) => set({ draftsRoot }),
  setMinimaxApiKey: (minimaxApiKey) => set({ minimaxApiKey }),

  /**
   * 启动任务 - 通过 SSE 流对接 brain.ts
   * 支持两种调用方式：
   * 1. startTask(inputState, instruction) - 从page.tsx调用
   * 2. startTask() - 从oasis/page.tsx调用，使用store中的状态
   */
  startTask: async (inputState?: { video: string; template: string; sample: string; spec: string }, instruction?: string) => {
    // 如果没有传入参数，从store读取（兼容oasis/page.tsx）
    const storeState = get();
    const videoPath = inputState?.video ?? storeState.videoPath;
    const template = inputState?.template ?? storeState.template;
    const sample = inputState?.sample ?? storeState.sample;
    const spec = inputState?.spec ?? storeState.spec;
    const finalInstruction = instruction ?? storeState.instruction;

    if (!videoPath || !finalInstruction) return;

    // 取消之前的连接
    const prevAbort = get().sseAbortController;
    if (prevAbort) prevAbort.abort();

    const abortController = new AbortController();

    set({
      isProcessing: true,
      result: null,
      steps: INITIAL_STEPS.map(s => ({ ...s, status: 'pending' as const })),
      sisterState: 'planning',
      taskStatus: 'planning',
      logContent: `🚀 ${getVersionSummary()}\n\n姐姐小安正在进行任务编排...`,
      notification: null,
      sseAbortController: abortController,
    });

    try {
      // 发起 SSE 请求到 director API（传递 inputState 格式）
      const response = await fetch('/api/director/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputState: { video: videoPath, template, sample, spec },
          instruction: finalInstruction,
          draftsRoot: storeState.draftsRoot,
          minimaxApiKey: storeState.minimaxApiKey,
        }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        set({
          isProcessing: false,
          sisterState: 'idle',
          taskStatus: 'failed',
          result: { error: errorText || '引擎初始化失败' },
          logContent: `报告林哥，引擎初始化失败：${errorText}`,
        });
        return;
      }

      if (!response.body) {
        set({
          isProcessing: false,
          sisterState: 'idle',
          taskStatus: 'failed',
          result: { error: '服务器无响应体' },
        });
        return;
      }

      // 读取 SSE 流
      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留不完整的行

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const event = JSON.parse(jsonStr);
            processSSEEvent(event, set, get);
          } catch {
            console.warn('[Store] SSE 解析异常:', jsonStr);
          }
        }
      }

      // 流结束后，如果还在 processing 状态，标记为完成
      const currentStatus = get().taskStatus;
      if (currentStatus === 'running' || currentStatus === 'planning') {
        set({
          isProcessing: false,
          sisterState: 'finished',
          taskStatus: 'completed',
          logContent: '林哥，大桥合龙！工程已完美交付，请审阅。',
        });
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('[Store] 任务已取消');
        return;
      }
      set({
        isProcessing: false,
        sisterState: 'idle',
        taskStatus: 'failed',
        result: { error: err.message || '连接异常' },
        logContent: `报告林哥，连接异常：${err.message}`,
      });
    }
  },

  /**
   * 重置任务
   */
  resetTask: () => {
    const prevAbort = get().sseAbortController;
    if (prevAbort) prevAbort.abort();

    set({
      taskId: null,
      taskStatus: 'idle',
      steps: INITIAL_STEPS.map(s => ({ ...s, status: 'pending' as const })),
      result: null,
      sisterState: 'idle',
      isProcessing: false,
      logContent: '小安与小夏已就位。林哥，侦察信号正常，请下达旨意。',
      notification: null,
      sseAbortController: null,
    });
  },

  /**
   * 取消当前任务
   */
  cancelTask: () => {
    const prevAbort = get().sseAbortController;
    if (prevAbort) prevAbort.abort();

    set({
      isProcessing: false,
      sisterState: 'idle',
      taskStatus: 'idle',
      logContent: '任务已取消。林哥，随时等候新指令。',
      sseAbortController: null,
    });
  },
}), {
  name: 'vcm-director-storage',
  storage: createJSONStorage(() => localStorage),
  partialize: (state) => ({ 
    currentUser: state.currentUser, 
    authToken: state.authToken,
    videoPath: state.videoPath,
    instruction: state.instruction,
    template: state.template,
    sample: state.sample,
    spec: state.spec,
    xp: state.xp,
    draftsRoot: state.draftsRoot,
    minimaxApiKey: state.minimaxApiKey
  }),
}));

// ═══════════════════════════════════════════════════════════════
//  SSE 事件处理
// ═══════════════════════════════════════════════════════════════

function processSSEEvent(
  event: any,
  set: (partial: Partial<DirectorState>) => void,
  get: () => DirectorState
) {
  switch (event.type) {
    case 'task_created':
      set({
        taskId: event.taskId,
        taskStatus: 'planning',
        notification: '生产指令已下发',
      });
      break;

    case 'planning':
      set({
        sisterState: 'planning',
        taskStatus: 'planning',
        logContent: event.message || '姐姐小安正在规划任务...',
      });
      break;

    case 'steps':
      // 接收到完整的步骤列表
      if (event.steps && Array.isArray(event.steps)) {
        set({ steps: event.steps });
      }
      break;

    case 'step_update':
      // 单步更新
      if (event.step) {
        const currentSteps = [...get().steps];
        const idx = currentSteps.findIndex(s => s.id === event.step.id);
        if (idx >= 0) {
          currentSteps[idx] = { ...currentSteps[idx], ...event.step };
        }
        
        const runningStep = currentSteps.find(s => s.status === 'running');
        
        // --- 大白话状态转换器 ---
        const plainStatusMap: Record<number, string> = {
          1: '正在仔细观察视频里的每一个细节...',
          2: '正在解析你的剪辑模板，寻找灵感...',
          3: '正在听视频里的台词，逐字逐句转写中...',
          4: '正在清理台词里的语气词，保留干货...',
          5: '正在寻找文案里的关键词，进行高亮处理...',
          6: '正在为你搜寻配套的贴纸和音效素材...',
          7: '正在拼装剪映工程文件，合龙大桥中...',
          8: '正在进行最后的工程检查，确保万无一失...',
          99: 'Agent 线圈正在进行自我纠错与审美对齐...'
        };

        const currentMsg = runningStep ? (plainStatusMap[runningStep.id] || `正在执行：${runningStep.name}`) : get().logContent;
        
        set({
          steps: currentSteps,
          sisterState: 'executing',
          taskStatus: 'running',
          logContent: currentMsg,
        });
      }
      break;

    case 'progress':
      // 兼容旧格式的进度更新
      set({
        sisterState: 'executing',
        taskStatus: 'running',
        logContent: event.message || '处理中...',
      });
      
      if (event.step !== undefined) {
        const currentSteps = [...get().steps];
        // 标记已完成和正在运行的步骤
        for (let i = 0; i < currentSteps.length; i++) {
          if (i < event.step - 1) {
            currentSteps[i] = { ...currentSteps[i], status: 'completed' };
          } else if (i === event.step - 1) {
            currentSteps[i] = { ...currentSteps[i], status: 'running', message: event.message };
          }
        }
        set({ steps: currentSteps });
      }
      break;

    case 'waiting_auth':
      set({
        sisterState: 'waiting_auth',
        taskStatus: 'waiting_auth',
        logContent: '林哥，关键步骤需要您的"准奏"授权，信号已推送到您的手机。',
      });
      break;

    case 'analysis': {
      const currentResult = get().result || {};
      set({
        logContent: `视频分析完成: ${event.message || '参数已提取'}`,
        result: {
          ...currentResult,
          analysis: event.analysis || {
            duration: event.duration,
            resolution: event.resolution,
            fps: event.fps,
            hasAudio: event.hasAudio,
            sceneChanges: event.sceneChanges,
          },
        },
      });
      break;
    }

    case 'template_analysis': {
      const currentResult2 = get().result || {};
      set({
        logContent: `模板解析完成: ${event.data?.source_name || '参数已提取'}`,
        result: {
          ...currentResult2,
          templateAnalysis: event.data,
        },
      });
      break;
    }

    case 'video_disassembly': {
      const currentResult3 = get().result || {};
      set({
        logContent: `视频智能拆解完成: 已识别 ${event.data?.disassembly?.length || 0} 个段落`,
        result: {
          ...currentResult3,
          videoDisassembly: event.data,
        },
      });
      break;
    }

    case 'director_strategy': {
      const currentResult4 = get().result || {};
      set({
        logContent: 'MiniMax 导演大脑已完成创意策划',
        result: {
          ...currentResult4,
          directorStrategy: event.data,
        },
      });
      break;
    }

    case 'video_metadata': {
      const currentResult5 = get().result || {};
      // 物理探测结果直接覆盖 Mock 的 analysis 数据
      set({
        logContent: `物理特征探测完成: ${event.data.width}x${event.data.height} | ${event.data.fps.toFixed(1)}fps`,
        result: {
          ...currentResult5,
          analysis: {
            ...currentResult5.analysis,
            duration: event.data.duration,
            resolution: `${event.data.width}x${event.data.height}`,
            fps: event.data.fps,
            isReal: true // 标记为真实数据
          }
        }
      });
      break;
    }

    case 'quality':
      if (event.report) {
        const currentResult = get().result || {};
        set({
          result: {
            ...currentResult,
            qualityScore: event.report.score,
            qualityIssues: event.report.issues,
          },
        });
      }
      break;

    case 'completed': {
      const prevResult = get().result || {};
      const pythonResult = event.result || {};
      set({
        isProcessing: false,
        sisterState: 'finished',
        taskStatus: 'completed',
        result: {
          ...prevResult,
          draftPath: event.draftPath || pythonResult.draft_path,
          qualityScore: event.qualityScore,
          styleLearned: event.styleLearned,
          // 合并 Python 流水线真实数据
          timelineCount: pythonResult.timeline_count,
          subtitleCount: pythonResult.subtitle_count,
          matchedAssets: pythonResult.matched_assets,
          projectName: pythonResult.project_name,
          templateUsed: pythonResult.template_used,
        },
        logContent: '林哥，大桥合龙！工程已完美交付，请审阅。',
        xp: get().xp + 500,
      });
      // 标记所有步骤为完成
      set({
        steps: get().steps.map(s => ({ ...s, status: 'completed' as const, message: '完成' })),
      });
      break;
    }

    case 'error':
      set({
        isProcessing: false,
        sisterState: 'idle',
        taskStatus: 'failed',
        result: { error: event.error || '未知错误' },
        logContent: `报告林哥，流水线出现波动：${event.error || '未知错误'}`,
      });
      break;

    default:
      console.log('[Store] 未知 SSE 事件:', event);
  }
}
