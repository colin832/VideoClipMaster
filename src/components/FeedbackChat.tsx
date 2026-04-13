'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Sparkles, CheckCircle2, Loader2 } from 'lucide-react';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  learned?: boolean;
}

interface FeedbackChatProps {
  messages: ChatMessage[];
  onSend: (message: string) => Promise<void>;
  disabled?: boolean;
}

export default function FeedbackChat({ messages, onSend, disabled }: FeedbackChatProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isSending || disabled) return;

    const text = input.trim();
    setInput('');
    setIsSending(true);

    try {
      await onSend(text);
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center">
          <Sparkles className="w-4 h-4 text-pink-400" />
        </div>
        <div>
          <h2 className="text-[13px] font-bold text-zinc-200">反馈对话</h2>
          <p className="text-[10px] text-zinc-500">说出你的想法，AI 会学习并更新知识库</p>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto space-y-4 mb-4 pr-1"
      >
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-zinc-600">
            <Bot className="w-10 h-10 mb-3 text-zinc-700" />
            <p className="text-sm font-medium">小安聆听中...</p>
            <p className="text-[11px] mt-1">例如："字幕颜色不对"、"贴纸位置偏了"</p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            {/* Avatar */}
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                msg.role === 'user'
                  ? 'bg-cyan-500/10 border border-cyan-500/20'
                  : 'bg-pink-500/10 border border-pink-500/20'
              }`}
            >
              {msg.role === 'user' ? (
                <User className="w-4 h-4 text-cyan-400" />
              ) : (
                <Bot className="w-4 h-4 text-pink-400" />
              )}
            </div>

            {/* Bubble */}
            <div
              className={`max-w-[85%] space-y-1.5 ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`rounded-2xl px-4 py-3 text-sm font-medium leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-tr-md'
                    : 'bg-zinc-900/60 border border-white/5 text-zinc-200 rounded-tl-md'
                }`}
              >
                {msg.content}
              </div>

              {/* Meta */}
              <div className="flex items-center gap-2 px-1">
                <span className="text-[10px] text-zinc-600 font-mono">
                  {formatTime(msg.timestamp)}
                </span>
                {msg.learned && msg.role === 'assistant' && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-cyan-400">
                    <CheckCircle2 className="w-3 h-3" />
                    已学习
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}

        {/* Typing indicator */}
        {isSending && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center">
              <Bot className="w-4 h-4 text-pink-400" />
            </div>
            <div className="bg-zinc-900/60 border border-white/5 rounded-2xl rounded-tl-md px-4 py-3">
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-2 h-2 rounded-full bg-zinc-500 animate-bounce"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="relative">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="描述你的调整需求..."
          rows={1}
          disabled={disabled || isSending}
          className="w-full bg-zinc-900 border border-white/5 rounded-2xl px-5 py-4 pr-14
            text-sm font-medium leading-relaxed resize-none
            focus:border-cyan-500/50 focus:bg-zinc-800/50
            disabled:opacity-50 disabled:cursor-not-allowed
            transition-all outline-none"
          style={{ minHeight: '52px', maxHeight: '120px' }}
        />
        <button
          onClick={handleSend}
          disabled={!input.trim() || isSending || disabled}
          className="absolute right-3 bottom-3 w-9 h-9 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600
            flex items-center justify-center
            disabled:opacity-40 disabled:cursor-not-allowed
            hover:shadow-[0_0_15px_rgba(6,182,212,0.3)]
            transition-all"
        >
          {isSending ? (
            <Loader2 className="w-4 h-4 text-white animate-spin" />
          ) : (
            <Send className="w-4 h-4 text-white" />
          )}
        </button>
      </div>

      {/* Quick suggestions */}
      {!disabled && messages.length === 0 && (
        <div className="flex gap-2 mt-3 flex-wrap">
          {[
            '字幕颜色不对',
            '贴纸位置偏了',
            '转场太生硬',
            '节奏太慢了',
            '封面字体不好看',
          ].map((suggestion) => (
            <button
              key={suggestion}
              onClick={() => setInput(suggestion)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800/50 border border-white/5
                text-[11px] font-medium text-zinc-500 hover:border-cyan-500/30 hover:text-cyan-400
                transition-all"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
