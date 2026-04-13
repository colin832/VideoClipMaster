/**
 * 预设列表 API
 */
import { readdir, readFile } from 'fs/promises';
import { join } from 'path';

const PRESETS_DIR = 'E:\\Code\\定制程序\\快速剪辑\\presets';

// 预设名称到中文标签的映射
const PRESET_LABELS: Record<string, string> = {
  'YLmuban': '燕律模板',
  'default': '默认模板',
};

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const files = await readdir(PRESETS_DIR);
    const presets = [];

    for (const file of files) {
      if (file.endsWith('.json')) {
        try {
          const content = await readFile(join(PRESETS_DIR, file), 'utf-8');
          const data = JSON.parse(content);
          const name = data.name || file.replace('.json', '');
          presets.push({
            name,
            label: PRESET_LABELS[name] || data.name || name,
            hostName: data.host_info?.name || '',
            template: data.template?.draft_name || '',
          });
        } catch {
          presets.push({
            name: file.replace('.json', ''),
            label: file.replace('.json', ''),
          });
        }
      }
    }

    // 确保至少有两个默认预设
    if (presets.length === 0) {
      presets.push(
        { name: 'YLmuban', label: '燕律模板' },
        { name: 'default', label: '默认模板' }
      );
    }

    return Response.json(presets);
  } catch (error: any) {
    console.error('[Presets] Error:', error);
    // 返回默认预设
    return Response.json([
      { name: 'YLmuban', label: '燕律模板' },
      { name: 'default', label: '默认模板' },
    ]);
  }
}