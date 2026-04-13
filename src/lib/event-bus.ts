import { EventEmitter } from 'events';

/**
 * 全局事件通道枚举
 */
export enum EventChannels {
  TASK_CREATED = 'task:created',
  TASK_STEP_UPDATE = 'task:step_update',
  TASK_COMPLETED = 'task:completed',
  TASK_FAILED = 'task:failed',
  TASK_PROGRESS = 'task:progress',
  TASK_ERROR = 'task:error',
  LINGE_APPROVAL_REQUEST = 'linge:approval_request',
  LINGE_APPROVAL_RESPONSE = 'linge:approval_response',
  APPROVAL_PENDING = 'linge:approval_request', 
  APPROVAL_RESOLVED = 'linge:approval_response',
  AGENT_STATUS = 'agent:status',
  STYLE_LEARNED = 'style:learned',
  STYLE_FEEDBACK = 'style:feedback',
  SYSTEM_LOG = 'system:log',
}

/**
 * 通用事件订阅中心
 */
class GlobalEventBus {
  private emitter: EventEmitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  /**
   * 发布事件
   */
  emit(channel: string | symbol, data?: any): boolean {
    return this.emitter.emit(channel, data);
  }

  /**
   * 模拟 emit 的别名
   */
  publish(channel: string | symbol, data?: any) {
    this.emit(channel, data);
  }

  /**
   * 订阅事件，并返回取消订阅函数
   */
  on(channel: string | symbol, listener: (...args: any[]) => void): () => void {
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }

  /**
   * 订阅事件 (含清理)
   */
  subscribe(channel: string | symbol, listener: (...args: any[]) => void): () => void {
    return this.on(channel, listener);
  }

  /**
   * 显式取消订阅
   */
  off(channel: string | symbol, listener: (...args: any[]) => void) {
    this.emitter.off(channel, listener);
  }

  /**
   * 审批等待逻辑 - 用于 Executor
   */
  async waitForApproval(taskId: string, timeoutMs: number = 600000): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.off(EventChannels.APPROVAL_RESOLVED, handler);
        resolve(false);
      }, timeoutMs);

      const handler = (data: { taskId: string; approved: boolean }) => {
        if (data.taskId === taskId) {
          clearTimeout(timer);
          this.off(EventChannels.APPROVAL_RESOLVED, handler);
          resolve(data.approved);
        }
      };

      this.on(EventChannels.APPROVAL_RESOLVED, handler);
    });
  }

  /**
   * 解决审批 - 给 API Route 调用
   */
  resolveApproval(taskId: string, approved: boolean) {
    this.emit(EventChannels.APPROVAL_RESOLVED, { taskId, approved });
  }
}

// 导出全局单例
export const eventBus = new GlobalEventBus();
