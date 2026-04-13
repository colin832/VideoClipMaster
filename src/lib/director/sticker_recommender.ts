/**
 * 贴纸推荐器 (Sticker Recommender)
 * 分析视频内容语义，从预设目录中选择最合适的贴纸。
 *
 * 预设目录结构参考: E:\Code\定制程序\快速剪辑\presets\
 * 贴纸元数据参考: jianying-editor-skill/assets/artistEffect/{id}/sticker.config
 */

export type StickerCategory =
  | 'emotion'      // 情感表达：开心、感动、震惊等
  | 'callout'      // 标注强调：箭头、框框、重点符号
  | 'transition'  // 转场过渡：flash、shake、zoom
  | 'decorative'   // 装饰性：边框、花纹、粒子
  | 'text'         // 文字标签：emoji替代、标签贴纸
  | 'meme';        // 梗/弹幕风格

export interface StickerMeta {
  id: string;
  name: string;
  category: StickerCategory;
  tags: string[];          // 语义标签：开心、激动、疑问、强调等
  localPath?: string;       // 本地资源路径
  cloudId?: string;         // 云端素材 ID
  minDuration?: number;     // 最短持续时间(s)
  maxDuration?: number;     // 最长持续时间(s)
  intensity?: 'low' | 'medium' | 'high'; // 视觉强度
}

export interface StickerRecommendation {
  sticker: StickerMeta;
  score: number;           // 匹配度 0-1
  reason: string;         // 推荐理由
  timestamp?: number;      // 建议出现的时间点(s)
  duration?: number;       // 建议持续时长(s)
}

export interface StickerRecommendResult {
  recommendations: StickerRecommendation[];
  totalCount: number;
  byCategory: Partial<Record<StickerCategory, number>>;
}

// ===== 内置贴纸知识库 =====

const STICKER_DATABASE: StickerMeta[] = [
  // 情感类
  { id: 'emotion_happy', name: '开心', category: 'emotion', tags: ['开心', '快乐', '兴奋', '耶', '撒花'], intensity: 'medium' },
  { id: 'emotion_surprise', name: '震惊', category: 'emotion', tags: ['震惊', '惊讶', '吃惊', '什么', '不敢相信'], intensity: 'high' },
  { id: 'emotion_love', name: '爱心', category: 'emotion', tags: ['喜欢', '爱', '心动', '感动', '温馨'], intensity: 'low' },
  { id: 'emotion_laugh', name: '大笑', category: 'emotion', tags: ['笑', '搞笑', '幽默', '哈哈哈', '笑死'], intensity: 'medium' },
  { id: 'emotion_cry', name: '哭泣', category: 'emotion', tags: ['哭', '难过', '伤心', '泪目', '扎心'], intensity: 'medium' },
  { id: 'emotion_think', name: '思考', category: 'emotion', tags: ['思考', '想', '疑问', '为什么', '分析'], intensity: 'low' },

  // 标注强调类
  { id: 'callout_arrow', name: '箭头', category: 'callout', tags: ['指向', '强调', '重点', '注意', '这里'], intensity: 'high' },
  { id: 'callout_circle', name: '圆圈', category: 'callout', tags: ['圈出', '强调', '标记', '重点'], intensity: 'high' },
  { id: 'callout_underline', name: '下划线', category: 'callout', tags: ['强调', '划线', '重点', '关键词'], intensity: 'medium' },
  { id: 'callout_star', name: '星星', category: 'callout', tags: ['重点', '亮点', '精华', '推荐'], intensity: 'medium' },
  { id: 'callout_fire', name: '🔥', category: 'callout', tags: ['热门', '爆款', '重点', '厉害', '燃'], intensity: 'high' },

  // 转场类
  { id: 'transition_flash', name: '闪白', category: 'transition', tags: ['转场', '过渡', '切换', 'flash'], intensity: 'high' },
  { id: 'transition_shake', name: '抖动', category: 'transition', tags: ['抖动', '震动', '冲击', '动感'], intensity: 'high' },
  { id: 'transition_zoom', name: '缩放', category: 'transition', tags: ['放大', '缩小', 'zoom', '聚焦'], intensity: 'medium' },
  { id: 'transition_slide', name: '滑入', category: 'transition', tags: ['滑入', '滑出', '平移', '过渡'], intensity: 'medium' },

  // 装饰类
  { id: 'decorative_frame', name: '边框', category: 'decorative', tags: ['边框', '装饰', '美化', '画面'], intensity: 'low' },
  { id: 'decorative_particle', name: '粒子', category: 'decorative', tags: ['粒子', '光效', '装饰', '梦幻'], intensity: 'medium' },
  { id: 'decorative_light', name: '光效', category: 'decorative', tags: ['光', '光效', '梦幻', '闪亮'], intensity: 'medium' },

  // 文字标签类
  { id: 'text_emoji_laugh', name: '😄', category: 'text', tags: ['开心', '笑脸', '积极'], intensity: 'low' },
  { id: 'text_emoji_fire', name: '🔥', category: 'text', tags: ['热门', '燃', '厉害'], intensity: 'medium' },
  { id: 'text_emoji_think', name: '🤔', category: 'text', tags: ['思考', '疑问'], intensity: 'low' },
  { id: 'text_emoji_warn', name: '⚠️', category: 'text', tags: ['警告', '注意', '重点'], intensity: 'high' },

  // 梗/弹幕类
  { id: 'meme_danmu', name: '弹幕风', category: 'meme', tags: ['弹幕', '刷屏', '梗', '互动'], intensity: 'medium' },
  { id: 'meme_前方', name: '前方高能', category: 'meme', tags: ['高能', '前方', '预警', '名场面'], intensity: 'high' },
  { id: 'meme_shaking', name: '空降', category: 'meme', tags: ['空降', '跳过', '直达', '导航'], intensity: 'low' },
];

/** 情感词 -> 贴纸ID 映射表 (仅引用数据库中存在的贴纸ID) */
const EMOTION_STICKER_MAP: Record<string, string[]> = {
  '开心': ['emotion_happy', 'text_emoji_laugh', 'emotion_laugh'],
  '快乐': ['emotion_happy', 'emotion_laugh', 'text_emoji_laugh'],
  '兴奋': ['emotion_happy', 'callout_fire', 'text_emoji_fire'],
  '震惊': ['emotion_surprise', 'callout_fire', 'meme_前方'],
  '惊讶': ['emotion_surprise', 'emotion_think', 'text_emoji_think'],
  '感动': ['emotion_love', 'emotion_cry'],
  '喜欢': ['emotion_love', 'text_emoji_laugh'],
  '笑': ['emotion_laugh', 'emotion_happy', 'meme_danmu'],
  '搞笑': ['emotion_laugh', 'emotion_happy'],
  '哭': ['emotion_cry', 'emotion_love'],
  '难过': ['emotion_cry', 'emotion_think'],
  '扎心': ['emotion_cry', 'emotion_think', 'callout_underline'],
  '思考': ['emotion_think', 'text_emoji_think'],
  '疑问': ['emotion_think', 'text_emoji_think'],
  '重点': ['callout_arrow', 'callout_star', 'callout_circle', 'callout_fire', 'text_emoji_warn'],
  '强调': ['callout_arrow', 'callout_circle', 'callout_underline', 'callout_star'],
  '转场': ['transition_flash', 'transition_shake', 'transition_zoom', 'transition_slide'],
  '过渡': ['transition_flash', 'transition_slide', 'decorative_particle'],
  '燃': ['callout_fire', 'text_emoji_fire', 'transition_shake'],
  '热门': ['callout_fire', 'text_emoji_fire', 'meme_前方'],
  '高能': ['meme_前方', 'callout_fire', 'transition_shake'],
  '梗': ['meme_danmu', 'meme_前方', 'text_emoji_laugh'],
  '弹幕': ['meme_danmu', 'meme_前方', 'meme_shaking'],
};

/** 语义评分：文本与贴纸标签的匹配度 */
function computeMatchScore(text: string, sticker: StickerMeta): number {
  const lowerText = text.toLowerCase();
  let score = 0;
  let matchedTags: string[] = [];

  // 标签匹配：每个标签最多得1分
  for (const tag of sticker.tags) {
    if (lowerText.includes(tag.toLowerCase())) {
      score += 1;
      matchedTags.push(tag);
    }
  }

  // 情感词映射扩展：命中得2分（权重更高）
  for (const [emotion, stickerIds] of Object.entries(EMOTION_STICKER_MAP)) {
    if (lowerText.includes(emotion) && stickerIds.includes(sticker.id)) {
      score += 2;
      matchedTags.push(emotion);
    }
  }

  // 归一化到 0-1：基准为标签数+情感匹配潜在加分(2)
  // 最高得分 = 标签全匹配(最多6个) + 情感词匹配(最多1个*2)
  const maxPossible = Math.max(sticker.tags.length, 1) + 2;
  return Math.min(score / maxPossible, 1.0);
}

/**
 * 根据文本内容推荐贴纸
 * @param text 要分析的视频内容文本（可包含字幕、旁白等）
 * @param options 可选参数
 * @param options.limit 返回数量上限（默认 5）
 * @param options.categories 限定类别
 * @param options.minScore 最低匹配分数（默认 0.2）
 */
export function recommendStickers(
  text: string,
  options: {
    limit?: number;
    categories?: StickerCategory[];
    minScore?: number;
  } = {}
): StickerRecommendResult {
  const { limit = 5, categories, minScore = 0.2 } = options;

  // 过滤类别
  let candidates = STICKER_DATABASE;
  if (categories && categories.length > 0) {
    candidates = candidates.filter(s => categories.includes(s.category));
  }

  // 计算每张贴纸的匹配度
  const scored = candidates.map(sticker => {
    const score = computeMatchScore(text, sticker);
    const matchedTags = sticker.tags.filter(tag =>
      text.toLowerCase().includes(tag.toLowerCase())
    );
    return {
      sticker,
      score,
      reason: matchedTags.length > 0
        ? `语义标签匹配: ${matchedTags.join(', ')}`
        : `内容相关性评分: ${(score * 100).toFixed(0)}%`,
    };
  });

  // 按分排序，取前 N
  const top = scored
    .filter(s => s.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  // 避免同类贴纸重复过多（同类最多2个）
  const finalRecs: StickerRecommendation[] = [];
  const categoryCount: Partial<Record<StickerCategory, number>> = {};

  for (const rec of top) {
    const cat = rec.sticker.category;
    const count = categoryCount[cat] || 0;
    if (count < 2) {
      finalRecs.push(rec);
      categoryCount[cat] = count + 1;
    }
  }

  return {
    recommendations: finalRecs,
    totalCount: finalRecs.length,
    byCategory: categoryCount as Partial<Record<StickerCategory, number>>,
  };
}

/**
 * 根据时间轴字幕批量推荐贴纸（用于整个视频）
 * @param segments 时间轴字幕段，每段含 text 和时间范围
 */
export function recommendStickersForTimeline(
  segments: Array<{ text: string; start: number; end: number }>,
  options?: { limit?: number; categories?: StickerCategory[] }
): StickerRecommendResult {
  // 合并所有文本进行全局分析
  const fullText = segments.map(s => s.text).join(' ');
  const globalRec = recommendStickers(fullText, { ...options, limit: 10 });

  // 为每个推荐补充时间戳（平均分配到各段）
  const avgDuration = segments.reduce((sum, s) => sum + (s.end - s.start), 0) / Math.max(segments.length, 1);
  const recommendations = globalRec.recommendations.map((rec, idx) => ({
    ...rec,
    timestamp: segments[idx % segments.length]?.start,
    duration: Math.min(avgDuration, 3), // 不超过3秒
  }));

  return { ...globalRec, recommendations };
}

/**
 * 加载用户自定义贴纸库（从目录扫描）
 * @param stickerDir 贴纸目录路径
 */
export async function loadCustomStickers(stickerDir: string): Promise<StickerMeta[]> {
  try {
    // 动态导入 node:fs（仅 Node.js 环境）
    const { readFileSync, readdirSync } = await import('node:fs');
    const path = await import('node:path');

    const entries = readdirSync(stickerDir, { withFileTypes: true });
    const stickers: StickerMeta[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const configPath = path.join(stickerDir, entry.name, 'sticker.config');
      try {
        const content = readFileSync(configPath, 'utf-8');
        const config = JSON.parse(content);
        stickers.push({
          id: entry.name,
          name: entry.name,
          category: 'decorative', // 默认装饰类，可从config解析
          tags: [],
          localPath: path.join(stickerDir, entry.name),
        });
      } catch {
        // 忽略无效配置
      }
    }

    return stickers;
  } catch {
    // 目录不存在或无权限，返回空
    return [];
  }
}
