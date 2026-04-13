'use client';

import { useRef, useEffect, useState, useCallback, useImperativeHandle, forwardRef } from 'react';
import { Terminal, Pause, Play, Trash2, Wifi, WifiOff } from 'lucide-react';
import { useDirectorStore } from '@/lib/store';

export interface TerminalLoggerRef {
  append: (message: string) => void;
  clear: () => void;
  connect: (url: string) => void;
  disconnect: () => void;
}

interface TerminalLoggerProps {
  /** SSE endpoint URL, e.g. /api/run */
  sseUrl?: string;
  /** Enable typewriter effect for incoming characters */
  typewriter?: boolean;
  /** Typewriter speed in ms per character (default: 30) */
  typewriterSpeed?: number;
  /** Initial logs to display */
  initialLogs?: string[];
  /** Callback when a new log line is received */
  onLine?: (line: string) => void;
  /** Auto connect on mount */
  autoConnect?: boolean;
}

export interface LogEntry {
  id: number;
  text: string;
  timestamp: Date;
  type?: 'info' | 'warn' | 'error' | 'success';
}

let logIdCounter = 0;

const TerminalLogger = forwardRef<TerminalLoggerRef, TerminalLoggerProps>(
  (
    {
      sseUrl,
      typewriter = false,
      typewriterSpeed = 30,
      initialLogs = [],
      onLine,
      autoConnect = false,
    },
    ref
  ) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const eventSourceRef = useRef<EventSource | null>(null);
    const typewriterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [logs, setLogs] = useState<LogEntry[]>(
      initialLogs.map((text) => ({ id: logIdCounter++, text, timestamp: new Date() }))
    );
    const [currentLine, setCurrentLine] = useState('');
    const [cursorVisible, setCursorVisible] = useState(true);
    const [isPaused, setIsPaused] = useState(false);
    const [isConnected, setIsConnected] = useState(false);
    const [lineBuffer, setLineBuffer] = useState('');

    // Blinking cursor effect
    useEffect(() => {
      const interval = setInterval(() => {
        setCursorVisible((v) => !v);
      }, 530);
      return () => clearInterval(interval);
    }, []);

    // Auto-scroll to bottom
    useEffect(() => {
      if (scrollRef.current && !isPaused) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }, [logs, currentLine, isPaused]);

    // 监听 store.logContent 变化，自动追加到本地日志
    const storeLogContent = useDirectorStore((state) => state.logContent);
    useEffect(() => {
      if (storeLogContent && (!logs.length || logs[logs.length - 1]?.text !== storeLogContent)) {
        const entry: LogEntry = { id: logIdCounter++, text: storeLogContent, timestamp: new Date() };
        setLogs((prev) => [...prev.slice(-99), entry]);
        onLine?.(storeLogContent);
      }
    }, [storeLogContent]);

    const disconnect = useCallback(() => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      setIsConnected(false);
    }, []);

    useImperativeHandle(ref, () => ({
      append: (message: string) => {
        const entry: LogEntry = { id: logIdCounter++, text: message, timestamp: new Date() };
        setLogs((prev) => [...prev, entry]);
        onLine?.(message);
      },
      clear: () => {
        setLogs([]);
        setCurrentLine('');
        setLineBuffer('');
        if (typewriterTimerRef.current) {
          clearTimeout(typewriterTimerRef.current);
          typewriterTimerRef.current = null;
        }
      },
      connect: (url: string) => {
        disconnect();
        const eventSource = new EventSource(url);
        eventSourceRef.current = eventSource;

        eventSource.onopen = () => setIsConnected(true);

        eventSource.onmessage = (e) => {
          if (isPaused) return;
          const text = e.data;
          if (!text) return;

          if (typewriter) {
            setLineBuffer((prev) => prev + text);
          } else {
            flushLine(text);
          }
        };

        eventSource.onerror = () => {
          setIsConnected(false);
          eventSource.close();
        };
      },
      disconnect,
    }));

    const flushLine = useCallback(
      (text: string) => {
        const entry: LogEntry = { id: logIdCounter++, text, timestamp: new Date() };
        setLogs((prev) => [...prev, entry]);
        onLine?.(text);
      },
      [onLine]
    );

    // Typewriter effect processor
    useEffect(() => {
      if (!typewriter || !lineBuffer) return;

      if (typewriterTimerRef.current) return;

      const processChar = () => {
        setCurrentLine((prev) => {
          if (lineBuffer.length === 0) return prev;
          const nextChar = lineBuffer[0];
          setLineBuffer((buf) => buf.slice(1));
          return prev + nextChar;
        });
        typewriterTimerRef.current = setTimeout(processChar, typewriterSpeed);
      };

      processChar();

      return () => {
        if (typewriterTimerRef.current) {
          clearTimeout(typewriterTimerRef.current);
          typewriterTimerRef.current = null;
        }
      };
    }, [typewriter, lineBuffer, typewriterSpeed]);

    // Flush completed line to logs
    useEffect(() => {
      if (!typewriter) return;
      // When lineBuffer is empty and currentLine has content, flush it
      if (lineBuffer.length === 0 && currentLine.length > 0) {
        // Small delay to ensure all chars rendered
        const flushTimer = setTimeout(() => {
          flushLine(currentLine);
          setCurrentLine('');
        }, 100);
        return () => clearTimeout(flushTimer);
      }
    }, [typewriter, lineBuffer, currentLine, flushLine]);

    // Auto-connect on mount
    useEffect(() => {
      if (autoConnect && sseUrl) {
        connect(sseUrl);
      }
      return () => {
        if (eventSourceRef.current) {
          eventSourceRef.current.close();
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const connect = useCallback((url: string) => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
      const eventSource = new EventSource(url);
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => setIsConnected(true);

      eventSource.onmessage = (e) => {
        if (isPaused) return;
        const text = e.data;
        if (!text) return;

        if (typewriter) {
          setLineBuffer((prev) => prev + text);
        } else {
          flushLine(text);
        }
      };

      eventSource.onerror = () => {
        setIsConnected(false);
        eventSource.close();
      };
    }, [isPaused, typewriter, flushLine]);

    const handleClear = useCallback(() => {
      setLogs([]);
      setCurrentLine('');
      setLineBuffer('');
      if (typewriterTimerRef.current) {
        clearTimeout(typewriterTimerRef.current);
        typewriterTimerRef.current = null;
      }
    }, []);

    const handlePauseToggle = useCallback(() => {
      setIsPaused((prev) => !prev);
    }, []);

    const handleReconnect = useCallback(() => {
      if (sseUrl) {
        connect(sseUrl);
      }
    }, [sseUrl, connect]);

    return (
      <div className="bg-black rounded-xl border border-green-500/30 overflow-hidden shadow-lg shadow-green-500/10">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-green-500/30 bg-neutral-950">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-green-400" />
            <span className="text-[11px] font-bold text-green-400 uppercase tracking-widest">
              系统终端
            </span>
          </div>
          <div className="flex items-center gap-3">
            {/* Connection status */}
            <button
              onClick={isConnected ? handleReconnect : handleReconnect}
              className="flex items-center gap-1 text-[10px] text-green-600 hover:text-green-400 transition-colors"
              title={isConnected ? '已连接，点击重新连接' : '未连接'}
            >
              {isConnected ? (
                <Wifi className="w-3 h-3 text-green-500" />
              ) : (
                <WifiOff className="w-3 h-3 text-red-500" />
              )}
              <span>{isConnected ? 'LIVE' : 'OFFLINE'}</span>
            </button>
            <span className="text-[10px] text-green-700">SECURE_LOG</span>
            <div
              className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-600'}`}
            />
          </div>
        </div>

        {/* Terminal content */}
        <div
          ref={scrollRef}
          className="h-56 overflow-y-auto p-4 font-mono text-[12px] leading-7 bg-black"
          style={{ scrollbarWidth: 'thin', scrollbarColor: '#16a34a #000' }}
        >
          {logs.length === 0 && !currentLine ? (
            <div className="text-green-600/60 italic">等待系统响应...</div>
          ) : (
            <>
              {logs.map((log) => (
                <div
                  key={log.id}
                  className={`whitespace-pre-wrap break-all ${
                    log.type === 'error'
                      ? 'text-red-400'
                      : log.type === 'warn'
                        ? 'text-yellow-400'
                        : log.type === 'success'
                          ? 'text-green-300'
                          : 'text-green-400'
                  }`}
                >
                  {log.text}
                </div>
              ))}
              {currentLine && (
                <div className="text-green-400 whitespace-pre-wrap break-all">
                  {currentLine}
                  <span
                    className={`inline-block w-2 h-4 bg-green-400 ml-0.5 align-middle ${
                      cursorVisible ? 'opacity-100' : 'opacity-0'
                    }`}
                    style={{ animation: 'blink 1s step-end infinite' }}
                  />
                </div>
              )}
              {!currentLine && (
                <span
                  className={`inline-block w-2 h-4 bg-green-400 align-middle ${
                    cursorVisible ? 'opacity-100' : 'opacity-0'
                  }`}
                  style={{ animation: 'blink 1s step-end infinite' }}
                />
              )}
            </>
          )}
        </div>

        {/* Control bar */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-green-500/30 bg-neutral-950">
          <div className="flex items-center gap-2">
            {/* Pause/Resume */}
            <button
              onClick={handlePauseToggle}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] transition-colors ${
                isPaused
                  ? 'bg-yellow-600/20 text-yellow-400 hover:bg-yellow-600/30'
                  : 'bg-green-600/20 text-green-400 hover:bg-green-600/30'
              }`}
              title={isPaused ? '继续' : '暂停'}
            >
              {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{isPaused ? '继续' : '暂停'}</span>
            </button>
            {/* Clear */}
            <button
              onClick={handleClear}
              className="flex items-center gap-1 px-2 py-1 rounded bg-red-600/20 text-red-400 hover:bg-red-600/30 text-[10px] transition-colors"
              title="清空日志"
            >
              <Trash2 className="w-3 h-3" />
              <span>清空</span>
            </button>
          </div>
          <div className="flex items-center gap-4 text-[10px] text-green-700">
            <span>UTF-8</span>
            <span>{logs.length} 行</span>
            {typewriter && <span>打字机模式</span>}
          </div>
        </div>

        <style jsx>{`
          @keyframes blink {
            0%,
            100% {
              opacity: 1;
            }
            50% {
              opacity: 0;
            }
          }
        `}</style>
      </div>
    );
  }
);

TerminalLogger.displayName = 'TerminalLogger';

export default TerminalLogger;
