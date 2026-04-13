"""
POC V12: 富文本注入（完整保留所有材料字段）

关键发现：
- 模板的 Text Material 有 24 个字段
- 我的注入只保留了 text 和 styles，丢失了其他 22 个字段
- 这导致 font_size、text_color 等关键字段缺失

V12 解决方案：
1. 添加字幕后，通过 dumps() 获取完整的材料定义
2. 解析 dumps() 中的 texts 列表
3. 在原始材料的基础上只修改 content（text + styles）
4. 保存时 JyWrapper 会保留所有其他字段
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

def run_v12():
    """运行 V12 - 完整字段保留的富文本注入"""
    timestamp = time.strftime("%m%d_%H%M")
    project_name = f"[POC验证]字幕变色V12_{timestamp}"
    drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
    
    print(f"=== V12 POC: {project_name} ===")
    print(f"关键：完整保留材料字段，只修改 text+styles")
    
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
        added_subs.append({
            'mat_id': mat_id,
            'text': sub['text'],
            'keywords': sub['keywords']
        })
    
    print(f"\n成功添加 {len(added_subs)} 个字幕")
    
    # 获取 dumps() 中的完整材料信息
    print("\n=== 获取完整材料定义 ===")
    script = project.script
    dumped = script.dumps()
    dump_data = json.loads(dumped)
    dump_texts = dump_data.get("materials", {}).get("texts", [])
    
    print(f"dumps() 中 texts 数量: {len(dump_texts)}")
    
    # 建立 mat_id -> dump_text 映射
    dump_mat_map = {}
    for dt in dump_texts:
        mid = dt.get("id", "")
        dump_mat_map[mid] = dt
        print(f"  材料 {mid[:16]}... -> {len(dt.keys())} fields")
    
    # 检查字段数量
    if dump_texts:
        print(f"\n材料字段: {sorted(dump_texts[0].keys())}")
        print(f"字段数量: {len(dump_texts[0].keys())}")
    
    # 修改 script.materials.texts 中的 content
    print("\n=== 注入富文本 ===")
    script = project.script
    texts_list = script.materials.texts
    
    # 建立 mat_id -> list_index 映射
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
        
        # 构建富文本
        rich = build_rich_text(text, {k: KEYWORD_COLORS[k] for k in keywords if k in KEYWORD_COLORS})
        new_content = json.dumps(rich, ensure_ascii=False)
        
        # 获取 dumps() 中的完整材料定义
        dump_mat = dump_mat_map.get(mat_id, {})
        
        # 关键：我们需要确保所有 dumps() 中的字段都被保留
        # 通过修改整个 dumps_data，然后重新加载
        # 但更好的方法是：修改 texts_list 中的 content，同时确保其他字段不变
        
        # 检查当前 mat 的所有字段
        mat_keys = list(mat.keys())
        print(f"  mat keys ({mat_id[:8]}): {mat_keys}")
        
        # 修改 content
        mat['content'] = new_content
        
        # 验证 dumps() 是否包含正确的富文本
        dumped_after = script.dumps()
        dump_after = json.loads(dumped_after)
        after_texts = dump_after.get("materials", {}).get("texts", [])
        
        for at in after_texts:
            if at.get("id") == mat_id:
                at_content_str = at.get("content", "")
                try:
                    at_content = json.loads(at_content_str)
                    styles_count = len(at_content.get("styles", []))
                    txt = at_content.get("text", "")[:20]
                    print(f"    dumps() 验证: '{txt}...' -> {styles_count} styles ✅")
                except:
                    print(f"    dumps() 解析失败")
    
    # 最终验证
    print("\n=== 最终 dumps() 验证 ===")
    final_dumped = script.dumps()
    final_data = json.loads(final_dumped)
    final_texts = final_data.get("materials", {}).get("texts", [])
    
    print(f"最终 texts 数量: {len(final_texts)}")
    for ft in final_texts:
        try:
            c = json.loads(ft.get("content", ""))
            print(f"  '{c.get('text','')[:25]}...' -> {len(c.get('styles',[]))} styles, fields={len(ft.keys())}")
        except:
            print(f"  解析失败")
    
    # 保存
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
            print(f"draft_content.json: {size:,} bytes")
        
        subdirs = [d for d in os.listdir(draft_path) 
                   if os.path.isdir(os.path.join(draft_path, d))]
        print(f"子目录: {len(subdirs)} 个")
    
    print(f"\n=== V12 完成 ===")
    print(f"请在剪映草稿箱中查看: {project_name}")

if __name__ == "__main__":
    run_v12()
