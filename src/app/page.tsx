'use client';

import { useEffect, useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { useDirectorStore } from '@/lib/store';
import { Video, FileText, Film, Zap, CheckCircle2, ArrowRight, Loader2, AlertCircle, Upload, X, FilmIcon, FolderOpen, FolderSearch } from 'lucide-react';

// Components
import Header from '@/components/Header';
import TaskStatus from '@/components/TaskStatus';
import OperationLog from '@/components/OperationLog';
import TerminalLogger from '@/components/TerminalLogger';
import PropertySidebar from '@/components/PropertySidebar';
import SystemStatusBar from '@/components/SystemStatusBar';
import HumanReviewPanel, { type ReviewItem } from '@/components/HumanReviewPanel';
import FeedbackChat, { type ChatMessage } from '@/components/FeedbackChat';
import PresetSelector from '@/components/PresetSelector';
import UserLogin from '@/components/UserManagement/UserLogin';
import TemplateAnalyzer from '@/components/TemplateAnalyzer';
import TrackVisualizer, { type Track } from '@/components/TrackVisualizer';

interface LogEntry {
  timestamp: Date;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

type WorkflowPhase = 'input' | 'analyze' | 'processing' | 'review' | 'export';

interface InputState {
  video: string;
  template: string;
  sample: string;
  spec: string;
}

interface TemplateAnalysis {
  resolution: { width: number; height: number };
  fps: number;
  duration_us: number;
  source_draft: string;
  tracks: any[];
  text_styles: any[];
  audio_tracks: any[];
  sticker_tracks: any[];
  transitions: any[];
}


/**
 * VideoClipMaster v6.0 - 专业剪辑控制台
 *
 * 工作流程：分开输入 → 后台处理 → 结果审查 → 导出
 */
export default function Home() {
  const {
    instruction,
    setInstruction,
    isProcessing,
    taskStatus,
    steps,
    result,
    sisterState,
    logContent,
    xp,
    mobileLinked,
    notification,
    startTask,
    resetTask,
    videoPath,
    setVideoPath,
    template,
    setTemplate,
    sample,
    setSample,
    spec,
    setSpec,
    currentUser,
    authToken,
    setUser,
    draftsRoot,
    setDraftsRoot,
  } = useDirectorStore();

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [phase, setPhase] = useState<WorkflowPhase>('input');
  const [inputState, setInputState] = useState<InputState>({
    video: '',
    template: '',
    sample: '',
    spec: '',
  });

  // 页面加载时从 Store 恢复输入状态 (防止刷新后路径丢失)
  useEffect(() => {
    setInputState({
      video: videoPath || '',
      template: template || '',
      sample: sample || '',
      spec: spec || '',
    });
  }, [videoPath, template, sample, spec]);

  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isUpdatingKB, setIsUpdatingKB] = useState(false);
  const [inputErrors, setInputErrors] = useState<string[]>([]);
  const [showLogin, setShowLogin] = useState(false);
  const [templateAnalysis, setTemplateAnalysis] = useState<TemplateAnalysis | null>(null);
  const [timelineScrollX, setTimelineScrollX] = useState(0);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [selectedTrack, setSelectedTrack] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // 处理项目点击
  const handleItemClick = (item: any, track: any) => {
    setSelectedItem(item);
    setSelectedTrack(track);
    setIsSidebarOpen(true);
  };

  // 处理项目更新
  const handleUpdateItem = (updatedItem: any) => {
    setSelectedItem(updatedItem);
    // 可以在这里扩展将修改保存回 result 或 store 的逻辑
    console.log('Update item:', updatedItem);
  };

  // 登录处理
  const handleLogin = (token: string, user: { id: string; username: string; role: string }) => {
    setUser(user, token);
    setShowLogin(false);
  };

  // 持久化登录信息到 localStorage
  useEffect(() => {
    if (currentUser && currentUser.id) {
      localStorage.setItem('video_clip_user', JSON.stringify(currentUser));
      localStorage.setItem('video_clip_token', authToken || '');
    }
  }, [currentUser, authToken]);

  // 页面加载时恢复登录状态
  useEffect(() => {
    const savedUser = localStorage.getItem('video_clip_user');
    const savedToken = localStorage.getItem('video_clip_token');
    if (savedUser && savedToken) {
      try {
        const user = JSON.parse(savedUser);
        setUser(user, savedToken);
      } catch {}
    }
  }, []);

  // 同步 logContent 到操作日志
  useEffect(() => {
    if (logContent) {
      const newLog: LogEntry = {
        timestamp: new Date(),
        level: sisterState === 'executing' ? 'info' :
               sisterState === 'finished' ? 'success' :
               sisterState === 'idle' ? 'info' : 'warning',
        message: logContent,
      };
      setLogs(prev => [...prev.slice(-99), newLog]);
    }
  }, [logContent, sisterState]);

  // 通知自动消失
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => {
        useDirectorStore.getState().setNotification(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // 阶段切换：当任务通过 SSE 获取到真实结果时，按需更新状态
  useEffect(() => {
    if (sisterState === 'finished' && phase === 'processing') {
      // 不再使用 Mock 数据，直接进入导出或审查
      setPhase('review');
    }
  }, [sisterState, phase]);

  // 将后端传回的真实 Analysis 转换为 ReviewItems 用于展示
  useEffect(() => {
    if (result?.analysis?.isReal) {
      const realItems: ReviewItem[] = [
        {
          id: 'real_video',
          category: 'video',
          title: '物理特征探测',
          description: '已识别真实视频参数',
          aiResult: `时长: ${Math.floor((result.analysis.duration || 0) / 60)}分${Math.floor((result.analysis.duration || 0) % 60)}秒 | 分辨率: ${result.analysis.resolution || '未知'}`,
          status: 'approved',
        }
      ];
      
      if (result.templateAnalysis) {
        realItems.push({
          id: 'real_template',
          category: 'template',
          title: '模板解析',
          description: '已加载对应剪辑模板',
          aiResult: `模板: ${result.templateAnalysis.source_name || '已加载'}`,
          status: 'approved',
        });
      }

      setReviewItems(realItems);
    }
  }, [result?.analysis, result?.templateAnalysis]);

  // 验证输入
  const validateInputs = (): boolean => {
    const errors: string[] = [];
    if (!inputState.video.trim()) {
      errors.push('请填入待剪辑素材路径');
    }
    if (!inputState.template.trim()) {
      errors.push('请填入工程模板路径');
    }
    if (!instruction.trim()) {
      errors.push('请填入导演指令');
    }
    setInputErrors(errors);
    return errors.length === 0;
  };

  // 开始处理 - 直接进入处理阶段 (V6.2 Neural-Drive)
  const handleStartProcess = async () => {
    if (!currentUser) {
      setShowLogin(true);
      return;
    }
    if (!validateInputs()) return;

    // 直接进入处理阶段
    setPhase('processing');
    
    await startTask(
      {
        video: videoPath || inputState.video,
        template: inputState.template,
        sample: inputState.sample,
        spec: inputState.spec,
      },
      instruction
    );
  };

  // 模板分析确认后开始处理
  const handleAnalysisConfirm = (analysis: TemplateAnalysis) => {
    setTemplateAnalysis(analysis);
    setPhase('processing');
    startTask(inputState, instruction);
  };

  // 模板分析取消，返回输入阶段
  const handleAnalysisCancel = () => {
    setPhase('input');
  };

  // 重置并开始新任务
  const handleNewTask = () => {
    resetTask();
    setPhase('input');
    setInputState({ video: '', template: '', sample: '', spec: '' });
    setReviewItems([]);
    setChatMessages([]);
    setInputErrors([]);
    setTimelineScrollX(0);
    setTimelineZoom(1);
  };

  // 审查操作
  const handleApprove = (id: string) => {
    setReviewItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: 'approved' } : item))
    );
  };

  const handleCorrect = (id: string, value: string) => {
    setReviewItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: 'corrected', correctedValue: value } : item
      )
    );
  };

  const handleReject = (id: string) => {
    setReviewItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: 'rejected' } : item))
    );
  };

  const handleUpdateKB = async () => {
    setIsUpdatingKB(true);
    await new Promise((r) => setTimeout(r, 1500));
    setIsUpdatingKB(false);
    setPhase('export');
  };

  // 聊天反馈
  const handleSendChat = async (message: string) => {
    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      content: message,
      timestamp: new Date(),
    };
    setChatMessages((prev) => [...prev, userMsg]);

    await new Promise((r) => setTimeout(r, 1000));
    const aiMsg: ChatMessage = {
      id: `msg_${Date.now()}_a`,
      role: 'assistant',
      content: `已理解 "${message}"，已将此偏好记录到知识库。`,
      timestamp: new Date(),
      learned: true,
    };
    setChatMessages((prev) => [...prev, aiMsg]);
  };

  // 输入表单组件
  const InputField = ({
    label,
    icon: Icon,
    value,
    onChange,
    placeholder,
    required,
    color,
  }: {
    label: string;
    icon: React.ElementType;
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
    required?: boolean;
    color: string;
  }) => (
    <div className="space-y-2">
      <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
        <Icon className={`w-3 h-3 text-${color}-400`} />
        {label}
        {required && <span className="text-red-400">*</span>}
      </label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-12 bg-zinc-900 border border-white/5 rounded-xl px-4 text-sm font-mono
          focus:border-cyan-500/50 focus:bg-zinc-800/50 transition-all outline-none
          placeholder:text-zinc-700 placeholder:font-sans"
      />
    </div>
  );

  // 视频拖拽上传组件 (Phase 3.1)
  const VideoDropzone = ({
    value,
    onChange,
    required,
  }: {
    value: string;
    onChange: (v: string) => void;
    required?: boolean;
  }) => {
    const [fileInfo, setFileInfo] = useState<{ name: string; size: string } | null>(
      value ? { name: value.split(/[/\\]/).pop() || '', size: '' } : null
    );

    const onDrop = useCallback((acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        const file = acceptedFiles[0];
        // 使用 file.path 获取完整路径（Bun/Node 环境）
        const filePath = (file as any).path || file.name;
        onChange(filePath);
        setFileInfo({
          name: file.name,
          size: formatFileSize(file.size),
        });
      }
    }, [onChange]);

    const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
      onDrop,
      accept: {
        'video/*': ['.mp4', '.avi', '.mov', '.mkv', '.flv', '.wmv', '.webm'],
      },
      multiple: false,
      noClick: true, // 使用按钮触发文件选择
    });

    const formatFileSize = (bytes: number): string => {
      if (bytes < 1024) return bytes + ' B';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
      if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
      return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    };

    const handleClear = (e: React.MouseEvent) => {
      e.stopPropagation();
      onChange('');
      setFileInfo(null);
    };

    return (
      <div className="space-y-2">
        <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
          <Film className="w-3 h-3 text-cyan-400" />
          01. 待剪辑素材
          {required && <span className="text-red-400">*</span>}
        </label>
        <div
          {...getRootProps()}
          onClick={open}
          className={`
            relative w-full min-h-[120px] rounded-xl border-2 border-dashed transition-all cursor-pointer
            flex flex-col items-center justify-center gap-3 p-6
            ${isDragActive
              ? 'border-cyan-500 bg-cyan-500/10 shadow-[0_0_30px_rgba(6,182,212,0.2)]'
              : 'border-white/10 bg-zinc-900/50 hover:border-cyan-500/30 hover:bg-zinc-900'
            }
          `}
        >
          <input {...getInputProps()} />

          {fileInfo ? (
            <>
              {/* 文件信息展示 */}
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                  <FilmIcon className="w-6 h-6 text-cyan-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-200 truncate">{fileInfo.name}</p>
                  {fileInfo.size && (
                    <p className="text-xs text-zinc-500">{fileInfo.size}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleClear}
                  className="w-8 h-8 rounded-lg bg-zinc-800/80 border border-white/10
                    hover:border-red-500/50 hover:text-red-400 transition-all flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-zinc-600">点击或拖拽更换视频文件</p>
            </>
          ) : (
            <>
              {/* 空状态 */}
              <div className="w-14 h-14 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                <Upload className="w-7 h-7 text-cyan-400" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-zinc-300">
                  {isDragActive ? '释放以添加视频' : '拖拽视频文件到此处'}
                </p>
                <p className="text-xs text-zinc-600 mt-1">或点击选择文件 · 支持 MP4, AVI, MOV, MKV</p>
              </div>
            </>
          )}

          {/* 赛博风格边角装饰 */}
          <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-cyan-500/40 rounded-tl-sm" />
          <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-cyan-500/40 rounded-tr-sm" />
          <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-cyan-500/40 rounded-bl-sm" />
          <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-cyan-500/40 rounded-br-sm" />
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#09090b] text-zinc-100 font-sans selection:bg-cyan-500/20">

      {/* 通知弹窗 */}
      {notification && (
        <div className="fixed top-20 right-8 z-[100] bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 px-6 py-3 rounded-2xl text-sm font-bold animate-in slide-in-from-right">
          {notification}
        </div>
      )}

      {/* 登录弹窗 */}
      {showLogin && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setShowLogin(false)}
        >
          <div className="w-full max-w-md" onClick={e => e.stopPropagation()}>
            <UserLogin onLogin={handleLogin} />
          </div>
        </div>
      )}

      {/* 顶部导航 */}
      <Header mobileLinked={mobileLinked} xp={xp} />

      {/* 阶段指示器 */}
      <div className="px-6 pt-4 pb-2">
        <div className="flex items-center gap-2">
          {[
            { key: 'input', label: '填入素材' },
            { key: 'analyze', label: '模板分析' },
            { key: 'processing', label: 'AI处理' },
            { key: 'review', label: '人工审查' },
            { key: 'export', label: '导出' },
          ].map(({ key, label }, idx) => {
            const isActive = phase === key;
            const isPast = ['input', 'analyze', 'processing', 'review', 'export'].indexOf(phase) > idx;
            return (
              <div key={key} className="flex items-center gap-2">
                <div
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[11px] font-bold uppercase tracking-widest transition-all ${
                    isActive
                      ? 'bg-cyan-500/10 border border-cyan-500/30 text-cyan-400'
                      : isPast
                        ? 'bg-emerald-500/5 border border-emerald-500/20 text-emerald-400'
                        : 'bg-zinc-900/40 border border-white/5 text-zinc-600'
                  }`}
                >
                  {isPast ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : isActive ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border flex items-center justify-center text-[9px]">
                      {idx + 1}
                    </span>
                  )}
                  {label}
                </div>
                {idx < 4 && (
                  <ArrowRight className="w-4 h-4 text-zinc-700" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 主控制台布局 */}
      <main className="flex-1 flex gap-6 p-6 overflow-hidden">

        {/* 左侧主区域 */}
        <div className="flex-1 flex flex-col gap-6 min-w-0">

          {/* ===== 阶段1: 输入素材 ===== */}
          {phase === 'input' && (
            <div className="bg-zinc-900/40 p-8 rounded-2xl border border-white/5 flex-1">
              <div className="max-w-3xl mx-auto space-y-8">

                <div className="text-center mb-8">
                  <h2 className="text-xl font-bold text-zinc-200 mb-2">填入项目素材</h2>
                  <p className="text-sm text-zinc-500">分别填入各项素材路径，AI 将自动分析处理</p>
                </div>

                {/* 错误提示 */}
                {inputErrors.length > 0 && (
                  <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/5 border border-red-500/20">
                    <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      {inputErrors.map((err, i) => (
                        <p key={i} className="text-sm text-red-400">{err}</p>
                      ))}
                    </div>
                  </div>
                )}

                {/* 素材输入表单 */}
                <div className="space-y-6">
                  {/* 必填：待剪辑素材 - 拖拽上传 (Phase 3.1) */}
                  {/* 必填：待剪辑素材 - 拖拽上传 (Phase 3.1) */}
                  <VideoDropzone
                    value={inputState.video || videoPath}
                    onChange={(v) => {
                      setInputState(s => ({ ...s, video: v }));
                      setVideoPath(v);
                    }}
                    required
                  />

                  {/* 路径配置：剪映草稿保存位置 */}
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                      <FolderOpen className="w-3 h-3 text-amber-400" />
                      02. 剪映草稿保存位置
                    </label>
                    <div className="relative group">
                      <input
                        type="text"
                        value={draftsRoot}
                        onChange={(e) => setDraftsRoot(e.target.value)}
                        placeholder="例如: D:\JianyingPro Drafts"
                        className="w-full bg-zinc-900/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-zinc-200 
                          focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500/50 transition-all font-mono"
                      />
                      <div className="absolute inset-y-0 right-3 flex items-center">
                        <FolderSearch className="w-4 h-4 text-zinc-600 group-hover:text-amber-400 transition-colors" />
                      </div>
                    </div>
                    <p className="text-[10px] text-zinc-600 pl-1">AI 合成完毕后的工程将自动出现在该文件夹中</p>
                  </div>

                  {/* 快速模板选择 */}
                  <PresetSelector
                    selectedPreset={inputState.template}
                    onSelectPreset={(template) => setInputState(s => ({ ...s, template }))}
                  />

                  {/* 可选：参考样片 & 规范文档 */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <InputField
                      label="03. 参考样片 (可选)"
                      icon={Video}
                      value={inputState.sample}
                      onChange={(v) => setInputState(s => ({ ...s, sample: v }))}
                      placeholder="F:\样片\参考风格.mp4"
                      color="amber"
                    />
                    <InputField
                      label="04. 规范文档 (可选)"
                      icon={FileText}
                      value={inputState.spec}
                      onChange={(v) => setInputState(s => ({ ...s, spec: v }))}
                      placeholder="F:\规范\剪辑规范.md"
                      color="emerald"
                    />
                  </div>
                </div>

                {/* 导演指令 */}
                <div className="space-y-4">
                  <label className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                    <Zap className="w-3 h-3 text-amber-400" />
                    05. 导演指令
                    <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    value={instruction || ''}
                    onChange={(e) => setInstruction(e.target.value)}
                    placeholder='林哥请下达指令：如"打造一支适合抖音发表的、节奏紧凑的科普视频"...'
                    rows={4}
                    className="w-full bg-zinc-900 border border-white/5 rounded-xl p-5 text-sm font-medium leading-relaxed
                      focus:border-cyan-500/50 focus:bg-zinc-800/50 transition-all outline-none resize-none"
                  />
                </div>

                {/* 开始按钮 */}
                <div className="pt-4">
                  <button
                    onClick={handleStartProcess}
                    className="w-full h-14 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 font-bold text-base
                      hover:shadow-[0_0_30px_rgba(6,182,212,0.3)] transition-all flex items-center justify-center gap-3"
                  >
                    <Zap className="w-5 h-5" />
                    开始 AI 剪辑
                  </button>
                </div>

              </div>
            </div>
          )}

          {/* ===== 阶段1.5: 模板分析 ===== */}
          {phase === 'analyze' && (
            <div className="bg-zinc-900/40 p-6 rounded-2xl border border-white/5 flex-1 overflow-hidden">
              <div className="mb-4">
                <h2 className="text-xl font-bold text-zinc-200 mb-1">模板分析</h2>
                <p className="text-sm text-zinc-500">请审查以下模板分析结果，确认无误后开始处理</p>
              </div>
              <div className="flex-1 overflow-hidden">
                <TemplateAnalyzer
                  templatePath={inputState.template}
                  videoDisassembly={result?.videoDisassembly}
                  directorStrategy={result?.directorStrategy}
                  onConfirm={handleAnalysisConfirm}
                  onCancel={handleAnalysisCancel}
                />
              </div>
            </div>
          )}

          {/* ===== 阶段2: 处理中 ===== */}
          {phase === 'processing' && (
            <div className="bg-zinc-900/40 p-8 rounded-2xl border border-white/5 flex-1 flex flex-col items-center justify-center">
              <div className="text-center space-y-6 max-w-lg">
                <div className="w-20 h-20 rounded-full bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center mx-auto">
                  <Loader2 className="w-10 h-10 text-cyan-400 animate-spin" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-zinc-200 mb-2">AI 正在处理中</h2>
                  <p className="text-sm text-zinc-500">视频 {inputState.video.split(/[/\\]/).pop()} 正在后台处理，请稍候...</p>
                </div>
                <div className="w-full bg-zinc-800 rounded-full h-2 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 animate-pulse"
                    style={{ width: '60%' }}
                  />
                </div>
                <p className="text-xs text-zinc-600">预计需要 2-5 分钟，请勿关闭页面</p>
              </div>
            </div>
          )}

          {/* ===== 阶段3: 审查 ===== */}
          {phase === 'review' && (
            <div className="bg-zinc-900/40 p-8 rounded-2xl border border-white/5 flex-1">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-zinc-200 mb-1">AI 处理完成</h2>
                <p className="text-sm text-zinc-500">请审查以下分析结果，如有需要可提出修正意见</p>
              </div>

              {/* 拆解参数透出 */}
              {result?.templateAnalysis && (
                <div className="mb-6">
                  <TemplateAnalyzer 
                    templatePath=""
                    initialAnalysis={result.templateAnalysis}
                    readOnly={true}
                  />
                </div>
              )}

              {/* 草稿信息强调 */}
              {result?.draftPath && (
                <div className="bg-emerald-500/10 border-2 border-emerald-500/30 rounded-xl p-5 mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    <h3 className="text-lg font-bold text-emerald-400">草稿已成功生成！</h3>
                  </div>
                  <p className="text-sm text-emerald-500/80 mb-3">您的专属模版参数已注入，可直接于剪映中打开并修调：</p>
                  
                  <div className="bg-zinc-950/80 border border-emerald-500/20 rounded-lg p-3 flex items-center gap-3 group relative cursor-pointer"
                       onClick={() => navigator.clipboard.writeText(result.draftPath!)}>
                    <FolderOpen className="w-5 h-5 text-amber-400 shrink-0" />
                    <p className="text-sm text-zinc-200 text-left truncate font-mono select-all flex-1" title={result.draftPath}>
                      {result.draftPath}
                    </p>
                    <span className="text-xs text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity">
                      点击复制路径
                    </span>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* ===== 阶段4: 导出 ===== */}
          {phase === 'export' && (
            <div className="bg-zinc-900/40 p-8 rounded-2xl border border-white/5 flex-1 flex flex-col items-center justify-center">
              <div className="text-center space-y-6 max-w-lg">
                <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-zinc-200 mb-2">导出就绪</h2>
                  <p className="text-sm text-zinc-500">视频已生成，可导入剪映进行微调</p>
                </div>

                {result?.projectName && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-6 w-full space-y-2">
                    <p className="text-xs text-emerald-500 uppercase font-bold tracking-widest">生成的草稿名称</p>
                    <h3 className="text-2xl font-black text-emerald-400 font-mono">{result.projectName}</h3>
                  </div>
                )}

                {result?.draftPath && (
                  <div className="w-full space-y-4">
                    <div className="bg-zinc-900 border border-white/5 rounded-xl p-4 flex items-center gap-3 group relative">
                      <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
                      <p className="text-xs text-zinc-300 text-left truncate font-mono select-all flex-1" title={result.draftPath}>
                        {result.draftPath}
                      </p>
                      <button 
                        onClick={() => navigator.clipboard.writeText(result.draftPath)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity bg-zinc-800 p-1.5 rounded-md hover:text-cyan-400"
                        title="复制路径"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        fetch('/api/run', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ action: 'open_in_jianying', draftPath: result.draftPath }),
                        });
                      }}
                      className="w-full h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/20
                        hover:bg-cyan-500/20 transition-all text-sm text-cyan-400 font-bold"
                    >
                      在剪映中打开草稿
                    </button>
                  </div>
                )}

                <button
                  onClick={handleNewTask}
                  className="w-full h-12 rounded-xl bg-zinc-800 border border-white/5
                    hover:border-cyan-500/30 hover:text-cyan-400 transition-all text-sm font-bold"
                >
                  开始新任务
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 右侧边栏 */}
        <div className="w-[420px] flex-shrink-0 flex flex-col gap-6 overflow-y-auto">

          {/* ===== 处理中: 任务状态 ===== */}
          {phase === 'processing' && (
            <>
              <TaskStatus
                steps={steps}
                sisterState={sisterState}
                logContent={logContent}
              />
              <TerminalLogger 
                initialLogs={[logContent]} 
                sseUrl={(isProcessing && phase === 'processing') ? '/api/director/stream' : undefined}
                autoConnect={isProcessing}
              />
            </>
          )}

          {/* ===== 审查: 人工审查面板 ===== */}
          {phase === 'review' && reviewItems.length > 0 && (
            <HumanReviewPanel
              items={reviewItems}
              onApprove={handleApprove}
              onCorrect={handleCorrect}
              onReject={handleReject}
              onUpdateKnowledgeBase={handleUpdateKB}
              isUpdating={isUpdatingKB}
            />
          )}

          {/* ===== 审查: 反馈对话 ===== */}
          {phase === 'review' && (
            <div className="bg-zinc-900/40 p-6 rounded-2xl border border-white/5 flex-1 flex flex-col min-h-[300px]">
              <FeedbackChat
                messages={chatMessages}
                onSend={handleSendChat}
                disabled={isProcessing}
              />
            </div>
          )}

        </div>
      </main>

      {/* 底层装饰条 */}
      {phase === 'review' && (
        <div className="h-2 w-full bg-gradient-to-r from-cyan-500 via-blue-500 to-purple-600" />
      )}

      {/* 底部状态栏 */}
      <SystemStatusBar sisterState={sisterState} />

    </div>
  );
}
