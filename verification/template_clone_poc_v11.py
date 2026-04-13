"""
POC V11: 富文本字幕注入（通过 script.materials.texts 修改）

V10 发现的正确方法：
1. script.materials.texts 是 dict，按 material_id 索引
2. 每个 text material 的 content 字段是 JSON 字符串
3. 修改 content 后，JyWrapper 的 save() 会正确序列化

步骤：
1. 创建 JyProject 并添加字幕
2. 通过 script.materials.texts 找到字幕 material
3. 修改 content JSON，注入富文本 styles
4. 调用 save()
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

# 关键词颜色
KEYWORD_COLORS = {
    "双倍": "#ffde00",
    "合同": "#ffde00",
    "赔偿": "#ffde00",
    "诈骗": "#dd0000",
    "违法": "#ffde00",
    "刑事": "#ffde00",
}

def hex_to_rgb_floats(hex_color):
    hex_color = hex_color.lstrip('#')
    return [int(hex_color[0:2], 16) / 255.0,
            int(hex_color[2:4], 16) / 255.0,
            int(hex_color[4:6], 16) / 255.0]

def build_rich_text(text, keywords_colors):
    """构建富文本 JSON"""
    char_colors = ["#ffffff"] * len(text)
    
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

def run_v11():
    """运行 V11 - 富文本注入"""
    timestamp = time.strftime("%m%d_%H%M")
    project_name = f"[POC验证]字幕变色V11_{timestamp}"
    drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
    
    print(f"=== V11 POC: {project_name} ===")
    print(f"关键：修改 script.materials.texts 注入富文本")
    
    project = JyProject(project_name, overwrite=True, drafts_root=drafts_root)
    print(f"✅ 项目创建成功")
    
    # 添加字幕
    print("\n=== 添加字幕 ===")
    added_subs = []
    for i, sub in enumerate(TEST_SUBTITLES):
        print(f"\n字幕 {i+1}: {sub['text'][:20]}...")
        seg = project.add_text_simple(
            sub["text"],
            start_time=sub["start"],
            duration=sub["duration"],
            track_name="主字幕",
        )
        mat_id = seg.material_id if hasattr(seg, 'material_id') else None
        print(f"  material_id: {mat_id}")
        added_subs.append({
            'mat_id': mat_id,
            'text': sub['text'],
            'keywords': sub['keywords']
        })
    
    print(f"\n成功添加 {len(added_subs)} 个字幕")
    
    # 注入富文本
    print("\n=== 注入富文本 ===")
    script = project.script
    texts_list = script.materials.texts
    
    print(f"当前 texts list 大小: {len(texts_list)}")
    
    # texts_list 是 list，按 material_id 查找
    mat_id_to_index = {}
    for i, mat in enumerate(texts_list):
        mid = mat.get('id', '')
        mat_id_to_index[mid] = i
    
    for sub in added_subs:
        mat_id = sub['mat_id']
        text = sub['text']
        keywords = sub['keywords']
        
        if mat_id not in mat_id_to_index:
            print(f"  ⚠️ Material {mat_id[:8]} not found")
            continue
        
        idx = mat_id_to_index[mat_id]
        mat = texts_list[idx]
        
        # 获取当前 content
        current_content_str = mat.get('content', '')
        
        # 解析当前 content
        try:
            current_content = json.loads(current_content_str) if isinstance(current_content_str, str) else current_content_str
        except:
            current_content = {"text": text, "styles": []}
        
        # 构建富文本
        rich = build_rich_text(text, {k: KEYWORD_COLORS[k] for k in keywords if k in KEYWORD_COLORS})
        
        # 更新 content
        mat['content'] = json.dumps(rich, ensure_ascii=False)
        
        print(f"  ✅ {text[:15]}... -> {len(rich['styles'])} styles")
        
        # 验证样式
        for style in rich['styles']:
            color_arr = style['fill']['content']['solid']['color']
            rgb = [int(c * 255) for c in color_arr]
            hex_c = f"#{rgb[0]:02X}{rgb[1]:02X}{rgb[2]:02X}"
            frm, to = style['from'], style['to']
            chars = text[frm:to] if frm < len(text) else ''
            print(f"      {hex_c}: '{chars}'")
    
    # 验证 dumps() 输出
    print(f"\n=== 验证 dumps() ===")
    try:
        dumped = script.dumps()
        data = json.loads(dumped)
        texts_in_dumps = data.get('materials', {}).get('texts', [])
        print(f"dumps() 中 texts 数量: {len(texts_in_dumps)}")
        
        for t in texts_in_dumps[:2]:
            content_str = t.get('content', '')
            try:
                c = json.loads(content_str) if isinstance(content_str, str) else content_str
                styles_count = len(c.get('styles', []))
                txt = c.get('text', '')[:20]
                print(f"  '{txt}...' -> {styles_count} styles")
            except:
                print(f"  解析失败: {content_str[:50]}")
    except Exception as e:
        print(f"dumps 验证失败: {e}")
    
    # 保存
    print(f"\n=== 保存项目 ===")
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
    
    print(f"\n=== V11 完成 ===")
    print(f"请在剪映草稿箱中查看: {project_name}")

if __name__ == "__main__":
    run_v11()
