/**
 * 字幕分类器 (Subtitle Classifier)
 * 根据字幕文本的语义和结构，判断字幕类型：
 * - content: 正文字幕（叙述、对话等主体内容）
 * - title: 标题字幕（开场、章节标题、总结等）
 * - comment: 注释字幕（补充说明、弹幕风格、情绪标注等）
 */

export type SubtitleType = 'content' | 'title' | 'comment';

/** 单条字幕的分类结果 */
export interface SubtitleClassification {
  text: string;
  type: SubtitleType;
  confidence: number; // 0-1
  reason?: string;
}

/** 批量分类结果 */
export interface SubtitleClassifyResult {
  classifications: SubtitleClassification[];
  summary: {
    contentCount: number;
    titleCount: number;
    commentCount: number;
  };
}

// ===== 内置启发式规则（无需 LLM 调用）=====

/** 标题特征词 */
const TITLE_KEYWORDS = [
  '开场', '序言', '前言', '导入', '引入', '背景',
  '第一', '第二', '第三', '首先', '其次', '然后', '最后', '总结', '结论', '回顾',
  '问题', '解答', '答案', '分析', '拆解', '讲解', '分享', '分享会', '干货',
  '注意', '划重点', '敲黑板', '重点', '关键', '核心', '秘诀', '揭秘', '揭秘',
  '为什么', '怎么做', '是什么', '如何', '怎样',
  '今日', '本期', '这期', '这一期', '本集', '这集',
  'hello', 'hi', '大家好', '小伙伴们', '各位', '朋友们',
  '大家好我是', '我是', '我是谁',
];

/** 注释特征词 */
const COMMENT_KEYWORDS = [
  '哈哈', '哈哈哈', '笑死', '233', '2333',
  '牛逼', 'nb', 'NB', '厉害', '太强了', '绝了',
  '扎心', '真实', '破防', '泪目', '哭死',
  '弹幕', '前方', '高能', '空降', '进度条',
  '刷到这里', '打卡', '报到', '到此一游',
  '同意', '没错', '确实', '的确', '正如',
  '补充', '另外', '顺便', '话说', '其实',
  '个人看法', '我觉得', '个人认为', '感觉',
  '？？？', '???', '！！！', '!!!', '???',
  '[捂脸]', '[大哭]', '[大笑]', '[点赞]', '[比心]',
  '笑', '哭了', '哭了', '呜呜', '嘤嘤',
];

/** 标题句式模式 */
const TITLE_PATTERNS = [
  /^【.+】$/,
  /^\[.+\]$/,
  /^《.+》$/,
  /^「.+」$/,
  /^".+"$/,
  /^'.+'$/,
  /^第[一二三四五六七八九十\d]+[章节部分]/,
  /^\d+[:：]\d+$/,
  /^\d+\.\d+/,
  /^[A-Z][A-Z\s]+$/,
];

/** 检测是否为标题字幕 */
function isTitleByPattern(text: string): boolean {
  const trimmed = text.trim();
  for (const pattern of TITLE_PATTERNS) {
    if (pattern.test(trimmed)) return true;
  }
  return false;
}

/** 基于启发式规则快速分类（不调用 LLM） */
export function classifyByHeuristic(text: string): SubtitleClassification {
  const trimmed = text.trim();

  // 长度异常（极短或极长）倾向于注释或标题
  if (trimmed.length <= 3) {
    return { text, type: 'comment', confidence: 0.6, reason: '极短文本，注释可能性高' };
  }

  if (trimmed.length >= 50) {
    return { text, type: 'content', confidence: 0.7, reason: '长句，正文可能性高' };
  }

  // 检查标题关键词
  for (const kw of TITLE_KEYWORDS) {
    if (trimmed.includes(kw)) {
      return { text, type: 'title', confidence: 0.75, reason: `包含标题关键词: ${kw}` };
    }
  }

  // 检查注释关键词
  for (const kw of COMMENT_KEYWORDS) {
    if (trimmed.includes(kw)) {
      return { text, type: 'comment', confidence: 0.7, reason: `包含注释关键词: ${kw}` };
    }
  }

  // 检查标题句式
  if (isTitleByPattern(trimmed)) {
    return { text, type: 'title', confidence: 0.8, reason: '匹配标题句式模式' };
  }

  // 默认正文
  return { text, type: 'content', confidence: 0.5, reason: '默认分类为正文' };
}

/**
 * 批量分类字幕（优先启发式，需要时可升级到 LLM）
 * @param texts 字幕文本数组
 * @param options.useAI 是否启用 LLM 辅助分类（默认 false）
 * @param aiClient AI 客户端（当 useAI=true 时需要）
 */
export async function classifySubtitles(
  texts: string[],
  options: { useAI?: boolean; aiClient?: AIStreamClient } = {}
): Promise<SubtitleClassifyResult> {
  const { useAI = false, aiClient } = options;

  // 阶段1：全部用启发式快速分类
  const heuristicResults = texts.map(t => classifyByHeuristic(t));

  // 阶段2（可选）：对低置信度的正文，用 LLM 再判
  if (useAI && aiClient) {
    const lowConfidenceIndices = heuristicResults
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.type === 'content' && r.confidence < 0.6)
      .map(({ i }) => i);

    if (lowConfidenceIndices.length > 0) {
      const aiResults = await Promise.all(
        lowConfidenceIndices.map(async (idx) => {
          const text = texts[idx];
          try {
            const type = await aiClient.classifySubtitle(text);
            return { idx, type };
          } catch {
            return null;
          }
        })
      );

      for (const result of aiResults) {
        if (result) {
          heuristicResults[result.idx] = {
            text: texts[result.idx],
            type: result.type,
            confidence: 0.85,
            reason: 'LLM 辅助分类',
          };
        }
      }
    }
  }

  const summary = {
    contentCount: heuristicResults.filter(r => r.type === 'content').length,
    titleCount: heuristicResults.filter(r => r.type === 'title').length,
    commentCount: heuristicResults.filter(r => r.type === 'comment').length,
  };

  return { classifications: heuristicResults, summary };
}

/** AI 流式客户端接口（适配 Phase 2 的 ai_client.ts） */
export interface AIStreamClient {
  classifySubtitle(text: string): Promise<SubtitleType>;
}
