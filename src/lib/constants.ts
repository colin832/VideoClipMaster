/**
 * VideoClipMaster 系统常量与版本管理
 */

export const SYSTEM_VERSION = "V6.4";
export const VERSION = 'V6.4 (Parameter-Sync Engine Edition)';

export const OPTIMIZATION_SUMMARY = [
  '模板逆向与精准对齐：通过 Hot Patching 深入 draft_content.json，将原草稿字体、大小、坐标等特征1对1还原',
  '气口智能裁剪：接入 VAD 分段，使用 add_clip 将发声片段密接排布，剔除死空气口',
  'Delta差异学习：支持读取原版草稿与人工修改版草稿，解析人工修改的具体参数差异作为新规则',
  '操作流程轻量化：移除冗余的轨道模拟视图，增加直达真实模板参数的可视化透出与快捷修改能力'
];

export const getVersionSummary = () => {
  return `${SYSTEM_VERSION} ${VERSION}\n核心优化：\n${OPTIMIZATION_SUMMARY.join('\n')}`;
};
