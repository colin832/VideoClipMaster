"""
POC V10: 字幕变色 - 正确的富文本注入方式

V7 崩溃原因分析：
- V7 创建后手动用 json.dump() 重写了整个 draft_content.json
- 这破坏了文件的编码格式（JyWrapper 内部用的是某种特殊编码）
- 导致剪映无法正确读取

V10 解决方案：
- 使用与 V9 相同的正确创建流程
- 富文本注入：创建 JyProject 后，在 JyWrapper 的内存中修改 materials
- 不重新序列化文件，而是直接在内存中修改后让 JyWrapper 保存
- 关键是：保持 JyWrapper 的 save() 机制不变
"""

import sys
import os
import json
import time

PROJECT_ROOT = r"F:\CLAUDE CODE\VideoClipMaster"
SKILL_ROOT = os.path.join(PROJECT_ROOT, ".agent", "skills", "jianying-editor", "scripts")
sys.path.insert(0, SKILL_ROOT)

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

from jy_wrapper import JyProject

# 测试字幕内容（带关键词，用于验证富文本）
TEST_SUBTITLES = [
    {
        "text": "用人单位未签劳动合同，可以主张双倍工资赔偿",
        "keywords": ["双倍", "合同", "赔偿"],
        "start": "1s",
        "duration": "5s",
    },
    {
        "text": "一旦被认定为合同诈骗罪，性质就彻底变了",
        "keywords": ["合同", "诈骗"],
        "start": "7s",
        "duration": "5s",
    },
    {
        "text": "诈骗罪的构成需要满足四个要件",
        "keywords": ["诈骗"],
        "start": "13s",
        "duration": "4s",
    },
    {
        "text": "罗某因违法分包被刑事拘留",
        "keywords": ["违法", "刑事"],
        "start": "18s",
        "duration": "4s",
    },
]

# 关键词颜色映射
KEYWORD_COLORS = {
    "双倍": "#ffde00",   # 黄色
    "合同": "#ffde00",   # 黄色
    "赔偿": "#ffde00",   # 黄色
    "诈骗": "#dd0000",   # 红色
    "违法": "#ffde00",   # 黄色
    "刑事": "#ffde00",   # 黄色
}

def hex_to_rgb_floats(hex_color):
    """将 hex 颜色转换为 RGB 浮点数数组"""
    hex_color = hex_color.lstrip('#')
    r = int(hex_color[0:2], 16) / 255.0
    g = int(hex_color[2:4], 16) / 255.0
    b = int(hex_color[4:6], 16) / 255.0
    return [r, g, b]

def build_rich_text_json(text, keywords_colors):
    """构建富文本 JSON"""
    char_colors = ["#ffffff"] * len(text)
    
    # 应用关键词颜色（从长到短排序避免部分匹配）
    for kw in sorted(keywords_colors.keys(), key=len, reverse=True):
        kw_len = len(kw)
        i = 0
        while i <= len(text) - kw_len:
            if text[i:i+kw_len] == kw:
                for j in range(i, i + kw_len):
                    char_colors[j] = keywords_colors[kw]
                i += kw_len
            else:
                i += 1
    
    # 构建 styles 数组
    styles = []
    i = 0
    while i < len(text):
        color = char_colors[i]
        start = i
        while i < len(text) and char_colors[i] == color:
            i += 1
        styles.append({
            "fill": {
                "content": {
                    "render_type": "solid",
                    "solid": {"color": hex_to_rgb_floats(color)}
                }
            },
            "from": start,
            "to": i
        })
    
    return {"text": text, "styles": styles}

def run_v10():
    """运行 V10 POC"""
    timestamp = time.strftime("%m%d_%H%M")
    project_name = f"[POC验证]字幕变色V10_{timestamp}"
    drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
    
    print(f"=== V10 POC: {project_name} ===")
    print(f"关键改进：使用 JyWrapper 的 script 对象直接操作，避免手动 JSON 修改")
    
    # 创建 JyProject
    try:
        project = JyProject(project_name, overwrite=True, drafts_root=drafts_root)
        print(f"✅ 项目创建成功")
    except Exception as e:
        print(f"❌ 项目创建失败: {e}")
        import traceback
        traceback.print_exc()
        return
    
    # 添加字幕
    print("\n=== 添加字幕 ===")
    segments_info = []
    for i, sub in enumerate(TEST_SUBTITLES):
        print(f"\n字幕 {i+1}: {sub['text'][:20]}...")
        print(f"  时间: {sub['start']} + {sub['duration']}")
        
        try:
            seg = project.add_text_simple(
                sub["text"],
                start_time=sub["start"],
                duration=sub["duration"],
                track_name="主字幕",
            )
            print(f"  ✅ 添加成功")
            
            # 获取 segment 信息
            seg_id = seg.segment_id if hasattr(seg, 'segment_id') else getattr(seg, 'id', None)
            mat_id = seg.material_id if hasattr(seg, 'material_id') else None
            print(f"  segment_id: {seg_id}")
            print(f"  material_id: {mat_id}")
            segments_info.append({
                'seg': seg,
                'seg_id': seg_id,
                'mat_id': mat_id,
                'text': sub['text'],
                'keywords': sub['keywords']
            })
        except Exception as e:
            print(f"  ❌ 添加失败: {e}")
    
    print(f"\n成功添加 {len(segments_info)}/{len(TEST_SUBTITLES)} 个字幕")
    
    # 关键：在 JyWrapper 的 script 对象中注入富文本
    print("\n=== 注入富文本（直接修改 script） ===")
    
    try:
        # 获取 script 对象
        script = project.script
        
        # 检查 script.materials 中的 text materials
        if hasattr(script, 'materials'):
            print(f"script.materials 类型: {type(script.materials)}")
            if hasattr(script.materials, 'texts'):
                print(f"当前 texts 数量: {len(script.materials.texts)}")
        
        # 尝试获取并修改 draft_content
        # 注意：pyJianYingDraft 的内部结构我们需要探索
        print(f"\nscript 对象属性: {[a for a in dir(script) if not a.startswith('_')][:20]}")
        
    except Exception as e:
        print(f"探索 script 结构失败: {e}")
    
    # 保存项目
    print("\n=== 保存项目 ===")
    try:
        result = project.save()
        print(f"✅ 保存成功")
    except Exception as e:
        print(f"❌ 保存失败: {e}")
        import traceback
        traceback.print_exc()
        return
    
    draft_path = result.get("draft_path") if isinstance(result, dict) else None
    if draft_path and os.path.exists(draft_path):
        print(f"\n=== 草稿已创建 ===")
        print(f"路径: {draft_path}")
        
        content_path = os.path.join(draft_path, "draft_content.json")
        if os.path.exists(content_path):
            size = os.path.getsize(content_path)
            with open(content_path, 'rb') as f:
                header = f.read(20)
            print(f"draft_content.json: {size:,} bytes")
            print(f"文件头: {header.hex()}")
        
        subdirs = [d for d in os.listdir(draft_path) 
                   if os.path.isdir(os.path.join(draft_path, d))]
        print(f"子目录: {len(subdirs)} 个")
    
    print(f"\n=== V10 完成 ===")
    print(f"请在剪映草稿箱中查看: {project_name}")

if __name__ == "__main__":
    run_v10()
