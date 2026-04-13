/**
 * 多模板管理器
 * - 支持多套模板切换
 * - 自定义模板导入
 * - 模板配置验证
 */

import { writeFile, readFile, mkdir, readdir, stat } from 'fs/promises';
import { existsSync } from 'fs';
import { join, basename, extname } from 'path';
import { TemplateConfig, SubtitleConfig, TransitionConfig, StyleConfig, ThumbnailConfig } from './types';

const KNOWLEDGE_BASE_DIR = join(process.cwd(), 'src', 'lib', 'knowledge_base');
const TEMPLATES_FILE = join(KNOWLEDGE_BASE_DIR, 'templates.json');

/** 默认模板配置 */
const DEFAULT_TEMPLATE: Omit<TemplateConfig, 'id' | 'name' | 'createdAt' | 'updatedAt'> = {
  version: '1.0.0',
  category: 'default',
  isDefault: false,
  isActive: false,
  config: {
    subtitle: {
      font: '思源黑体',
      fontSize: 24,
      color: '#FFFFFF',
      position: 'bottom',
      animation: 'fade-in',
    },
    transition: {
      defaultType: 'fade',
      duration: 500,
      autoDetect: true,
    },
    style: {
      filter: 'none',
      textStyle: {
        font: '思源黑体',
        position: 'bottom',
        animation: 'fade-in',
      },
      rhythm: {
        silenceHandling: 'auto',
        pace: 'normal',
      },
    },
    thumbnail: {
      style: 'center-text',
      textPosition: 'center',
    },
  },
};

/** 内置模板 */
const BUILTIN_TEMPLATES: Omit<TemplateConfig, 'id' | 'createdAt' | 'updatedAt'>[] = [
  {
    name: '标准模板',
    description: '默认标准剪辑模板',
    version: '1.0.0',
    category: 'standard',
    isDefault: true,
    isActive: true,
    config: {
      subtitle: {
        font: '思源黑体',
        fontSize: 24,
        color: '#FFFFFF',
        position: 'bottom',
        backgroundColor: 'rgba(0,0,0,0.5)',
        animation: 'fade-in',
      },
      transition: {
        defaultType: 'fade',
        duration: 500,
        autoDetect: true,
      },
      style: {
        filter: 'none',
        textStyle: {
          font: '思源黑体',
          position: 'bottom',
          animation: 'fade-in',
        },
        rhythm: {
          silenceHandling: 'auto',
          pace: 'normal',
        },
      },
      thumbnail: {
        style: 'center-text',
        textPosition: 'center',
      },
    },
  },
  {
    name: '搞笑娱乐模板',
    description: '适合搞笑类视频的模板',
    version: '1.0.0',
    category: 'comedy',
    isDefault: false,
    isActive: false,
    config: {
      subtitle: {
        font: '华康方圆体W7',
        fontSize: 28,
        color: '#FFFF00',
        position: 'bottom',
        backgroundColor: 'rgba(255,0,0,0.3)',
        animation: 'bounce-in',
      },
      transition: {
        defaultType: 'cut',
        duration: 200,
        autoDetect: false,
      },
      style: {
        filter: 'vibrance',
        textStyle: {
          font: '华康方圆体W7',
          position: 'bottom',
          animation: 'bounce-in',
        },
        rhythm: {
          silenceHandling: 'aggressive',
          pace: 'fast',
        },
      },
      thumbnail: {
        style: 'fun-text',
        textPosition: 'bottom',
        textContent: '爆笑集锦',
      },
    },
  },
  {
    name: '知识教程模板',
    description: '适合知识类、教育类视频',
    version: '1.0.0',
    category: 'education',
    isDefault: false,
    isActive: false,
    config: {
      subtitle: {
        font: '微软雅黑',
        fontSize: 22,
        color: '#FFFFFF',
        position: 'bottom',
        backgroundColor: 'rgba(0,0,0,0.7)',
        animation: 'slide-in-bottom',
      },
      transition: {
        defaultType: 'dissolve',
        duration: 600,
        autoDetect: true,
      },
      style: {
        filter: 'none',
        textStyle: {
          font: '微软雅黑',
          position: 'bottom',
          animation: 'slide-in-bottom',
        },
        rhythm: {
          silenceHandling: 'conservative',
          pace: 'normal',
        },
      },
      thumbnail: {
        style: 'title-card',
        textPosition: 'center',
      },
    },
  },
  {
    name: '情感治愈模板',
    description: '适合情感、治愈类视频',
    version: '1.0.0',
    category: 'emotional',
    isDefault: false,
    isActive: false,
    config: {
      subtitle: {
        font: '霞鹜文楷',
        fontSize: 26,
        color: '#F5F5F5',
        position: 'center',
        backgroundColor: 'transparent',
        animation: 'fade-in-slow',
      },
      transition: {
        defaultType: 'cross',
        duration: 800,
        autoDetect: true,
      },
      style: {
        filter: 'warm',
        textStyle: {
          font: '霞鹜文楷',
          position: 'center',
          animation: 'fade-in-slow',
        },
        rhythm: {
          silenceHandling: 'conservative',
          pace: 'slow',
        },
      },
      thumbnail: {
        style: 'center-text',
        textPosition: 'center',
      },
    },
  },
  {
    name: '商务专业模板',
    description: '适合商务汇报、企业宣传',
    version: '1.0.0',
    category: 'business',
    isDefault: false,
    isActive: false,
    config: {
      subtitle: {
        font: '思源黑体 CN',
        fontSize: 20,
        color: '#FFFFFF',
        position: 'bottom',
        backgroundColor: 'rgba(25,25,25,0.8)',
        animation: 'fade-in',
      },
      transition: {
        defaultType: 'fade',
        duration: 400,
        autoDetect: false,
      },
      style: {
        filter: 'none',
        textStyle: {
          font: '思源黑体 CN',
          position: 'bottom',
          animation: 'fade-in',
        },
        rhythm: {
          silenceHandling: 'auto',
          pace: 'normal',
        },
      },
      thumbnail: {
        style: 'center-text',
        textPosition: 'center',
      },
    },
  },
];

interface TemplatesDatabase {
  version: number;
  templates: TemplateConfig[];
  activeTemplateId: string | null;
  lastUpdated: number;
}

export class TemplateManager {
  private db: TemplatesDatabase | null = null;

  /**
   * 加载模板数据库
   */
  async loadDatabase(): Promise<TemplatesDatabase> {
    if (this.db) return this.db;

    try {
      if (existsSync(TEMPLATES_FILE)) {
        const data = await readFile(TEMPLATES_FILE, 'utf-8');
        this.db = JSON.parse(data);

        // 确保有内置模板
        await this.ensureBuiltinTemplates();

        return this.db!;
      }
    } catch (e) {
      console.error('[TemplateManager] 加载数据库失败:', e);
    }

    // 创建初始数据库
    this.db = {
      version: 1,
      templates: [],
      activeTemplateId: null,
      lastUpdated: Date.now(),
    };

    await this.ensureBuiltinTemplates();
    return this.db;
  }

  /**
   * 确保内置模板存在
   */
  private async ensureBuiltinTemplates(): Promise<void> {
    if (!this.db) return;

    const builtinNames = BUILTIN_TEMPLATES.map(t => t.name);
    const existingNames = this.db.templates.map(t => t.name);

    for (let i = 0; i < BUILTIN_TEMPLATES.length; i++) {
      const builtin = BUILTIN_TEMPLATES[i];
      if (!existingNames.includes(builtin.name)) {
        const template: TemplateConfig = {
          ...builtin,
          id: `builtin_${i}_${Date.now()}`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        this.db.templates.push(template);

        // 如果是默认模板，设置为激活
        if (builtin.isDefault) {
          this.db.activeTemplateId = template.id;
        }
      }
    }

    // 如果没有激活模板，选择第一个
    if (!this.db.activeTemplateId && this.db.templates.length > 0) {
      this.db.activeTemplateId = this.db.templates[0].id;
      this.db.templates[0].isActive = true;
    }

    await this.saveDatabase();
  }

  /**
   * 保存模板数据库
   */
  private async saveDatabase(): Promise<void> {
    if (!this.db) return;

    try {
      if (!existsSync(KNOWLEDGE_BASE_DIR)) {
        await mkdir(KNOWLEDGE_BASE_DIR, { recursive: true });
      }
      this.db!.lastUpdated = Date.now();
      await writeFile(TEMPLATES_FILE, JSON.stringify(this.db, null, 2), 'utf-8');
    } catch (e) {
      console.error('[TemplateManager] 保存数据库失败:', e);
    }
  }

  /**
   * 获取当前激活的模板
   */
  async getActiveTemplate(): Promise<TemplateConfig | null> {
    const db = await this.loadDatabase();

    if (!db.activeTemplateId) return null;

    return db.templates.find(t => t.id === db.activeTemplateId) || null;
  }

  /**
   * 获取所有模板
   */
  async getAllTemplates(): Promise<TemplateConfig[]> {
    const db = await this.loadDatabase();
    return db.templates;
  }

  /**
   * 按分类获取模板
   */
  async getTemplatesByCategory(category: string): Promise<TemplateConfig[]> {
    const db = await this.loadDatabase();
    return db.templates.filter(t => t.category === category);
  }

  /**
   * 获取所有分类
   */
  async getCategories(): Promise<string[]> {
    const db = await this.loadDatabase();
    return Array.from(new Set(db.templates.map(t => t.category)));
  }

  /**
   * 切换激活模板
   */
  async switchTemplate(templateId: string): Promise<boolean> {
    const db = await this.loadDatabase();
    const template = db.templates.find(t => t.id === templateId);

    if (!template) {
      console.warn(`[TemplateManager] 模板不存在: ${templateId}`);
      return false;
    }

    // 取消之前的激活状态
    for (const t of db.templates) {
      t.isActive = false;
    }

    // 激活新模板
    template.isActive = true;
    db.activeTemplateId = templateId;

    await this.saveDatabase();
    console.log(`[TemplateManager] 已切换到模板: ${template.name}`);
    return true;
  }

  /**
   * 添加自定义模板
   */
  async addTemplate(params: {
    name: string;
    description?: string;
    category?: string;
    config: TemplateConfig['config'];
  }): Promise<TemplateConfig> {
    const db = await this.loadDatabase();

    // 检查名称是否重复
    if (db.templates.some(t => t.name === params.name)) {
      throw new Error(`模板名称 "${params.name}" 已存在`);
    }

    const template: TemplateConfig = {
      ...DEFAULT_TEMPLATE,
      ...params,
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      isDefault: false,
      isActive: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    db.templates.push(template);
    await this.saveDatabase();

    console.log(`[TemplateManager] 添加自定义模板: ${template.name}`);
    return template;
  }

  /**
   * 更新模板
   */
  async updateTemplate(
    templateId: string,
    updates: Partial<Omit<TemplateConfig, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<boolean> {
    const db = await this.loadDatabase();
    const template = db.templates.find(t => t.id === templateId);

    if (!template) {
      return false;
    }

    // 不允许覆盖内置模板的分类
    if (templateId.startsWith('builtin_')) {
      delete updates.category;
    }

    Object.assign(template, updates, { updatedAt: Date.now() });
    await this.saveDatabase();

    console.log(`[TemplateManager] 更新模板: ${template.name}`);
    return true;
  }

  /**
   * 删除模板（不允许删除内置模板）
   */
  async deleteTemplate(templateId: string): Promise<boolean> {
    const db = await this.loadDatabase();
    const template = db.templates.find(t => t.id === templateId);

    if (!template) {
      return false;
    }

    // 不允许删除内置模板
    if (templateId.startsWith('builtin_')) {
      console.warn('[TemplateManager] 不能删除内置模板');
      return false;
    }

    const index = db.templates.findIndex(t => t.id === templateId);
    db.templates.splice(index, 1);

    // 如果删除的是激活模板，切换到第一个可用模板
    if (db.activeTemplateId === templateId && db.templates.length > 0) {
      db.activeTemplateId = db.templates[0].id;
      db.templates[0].isActive = true;
    }

    await this.saveDatabase();
    console.log(`[TemplateManager] 删除模板: ${template.name}`);
    return true;
  }

  /**
   * 导入模板（从 JSON 文件）
   */
  async importTemplate(filePath: string): Promise<TemplateConfig> {
    if (!existsSync(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }

    const ext = extname(filePath).toLowerCase();
    if (ext !== '.json') {
      throw new Error('只支持导入 JSON 格式的模板文件');
    }

    const data = await readFile(filePath, 'utf-8');
    const imported = JSON.parse(data);

    // 验证导入的模板
    const validated = this.validateTemplate(imported);

    // 添加到数据库
    return this.addTemplate({
      name: validated.name,
      description: validated.description,
      category: validated.category,
      config: validated.config,
    });
  }

  /**
   * 验证模板配置
   */
  validateTemplate(template: unknown): TemplateConfig {
    if (!template || typeof template !== 'object') {
      throw new Error('模板必须是对象');
    }

    const t = template as Record<string, unknown>;

    if (!t.name || typeof t.name !== 'string') {
      throw new Error('模板缺少 name 字段或 name 不是字符串');
    }

    if (!t.config || typeof t.config !== 'object') {
      throw new Error('模板缺少 config 字段或 config 不是对象');
    }

    // 验证配置结构
    const config = t.config as Record<string, unknown>;

    // 验证字幕配置
    if (config.subtitle) {
      this.validateSubtitleConfig(config.subtitle);
    }

    // 验证转场配置
    if (config.transition) {
      this.validateTransitionConfig(config.transition);
    }

    // 验证风格配置
    if (config.style) {
      this.validateStyleConfig(config.style);
    }

    // 验证封面配置
    if (config.thumbnail) {
      this.validateThumbnailConfig(config.thumbnail);
    }

    return template as TemplateConfig;
  }

  private validateSubtitleConfig(config: unknown): void {
    if (!config || typeof config !== 'object') {
      throw new Error('字幕配置必须是对象');
    }
    const c = config as Record<string, unknown>;
    if (c.fontSize && typeof c.fontSize !== 'number') {
      throw new Error('字幕 fontSize 必须是数字');
    }
    if (c.position && !['top', 'center', 'bottom'].includes(c.position as string)) {
      throw new Error('字幕 position 必须是 top/center/bottom');
    }
  }

  private validateTransitionConfig(config: unknown): void {
    if (!config || typeof config !== 'object') {
      throw new Error('转场配置必须是对象');
    }
    const c = config as Record<string, unknown>;
    if (c.duration && typeof c.duration !== 'number') {
      throw new Error('转场 duration 必须是数字');
    }
  }

  private validateStyleConfig(config: unknown): void {
    if (!config || typeof config !== 'object') {
      throw new Error('风格配置必须是对象');
    }
  }

  private validateThumbnailConfig(config: unknown): void {
    if (!config || typeof config !== 'object') {
      throw new Error('封面配置必须是对象');
    }
    const c = config as Record<string, unknown>;
    if (c.textPosition && !['top', 'center', 'bottom'].includes(c.textPosition as string)) {
      throw new Error('封面 textPosition 必须是 top/center/bottom');
    }
  }

  /**
   * 导出模板到文件
   */
  async exportTemplate(templateId: string, filePath: string): Promise<void> {
    const db = await this.loadDatabase();
    const template = db.templates.find(t => t.id === templateId);

    if (!template) {
      throw new Error(`模板不存在: ${templateId}`);
    }

    // 移除内部字段
    const exportData = {
      name: template.name,
      description: template.description,
      version: template.version,
      category: template.category,
      config: template.config,
    };

    await writeFile(filePath, JSON.stringify(exportData, null, 2), 'utf-8');
    console.log(`[TemplateManager] 导出模板到: ${filePath}`);
  }

  /**
   * 克隆模板
   */
  async cloneTemplate(templateId: string, newName: string): Promise<TemplateConfig> {
    const db = await this.loadDatabase();
    const source = db.templates.find(t => t.id === templateId);

    if (!source) {
      throw new Error(`模板不存在: ${templateId}`);
    }

    return this.addTemplate({
      name: newName,
      description: source.description ? `${source.description} (副本)` : undefined,
      category: source.category,
      config: JSON.parse(JSON.stringify(source.config)),
    });
  }

  /**
   * 重置为默认配置
   */
  async resetToDefault(): Promise<void> {
    const db = await this.loadDatabase();

    // 保留自定义模板，删除内置模板
    db.templates = db.templates.filter(t => !t.id.startsWith('builtin_'));
    db.activeTemplateId = null;

    await this.ensureBuiltinTemplates();

    console.log('[TemplateManager] 已重置为默认模板');
  }

  /**
   * 获取模板统计
   */
  async getStats(): Promise<{
    total: number;
    builtin: number;
    custom: number;
    byCategory: Record<string, number>;
    activeTemplate: string | null;
  }> {
    const db = await this.loadDatabase();

    const stats = {
      total: db.templates.length,
      builtin: db.templates.filter(t => t.id.startsWith('builtin_')).length,
      custom: db.templates.filter(t => !t.id.startsWith('builtin_')).length,
      byCategory: {} as Record<string, number>,
      activeTemplate: db.activeTemplateId,
    };

    for (const template of db.templates) {
      stats.byCategory[template.category] = (stats.byCategory[template.category] || 0) + 1;
    }

    return stats;
  }
}

/** 导出单例 */
export const templateManager = new TemplateManager();
