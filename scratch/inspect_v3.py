import json
import os
import sys

# 设置 UTF-8 输出以防 Windows 乱码
if os.name == 'nt':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer)

def inspect_draft(folder_name):
    drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
    path = os.path.join(drafts_root, folder_name)
    
    # 尝试多种文件名 (bak 优先)
    targets = ["template.json.bak", "draft_content.json.bak", "draft_content.json"]
    data = None
    for t in targets:
        full_path = os.path.join(path, t)
        if os.path.exists(full_path):
            print(f"Checking: {full_path}")
            try:
                with open(full_path, 'r', encoding='utf-8', errors='ignore') as f:
                    data = json.load(f)
                    print(f"Successfully loaded {t}")
                    break
            except Exception as e:
                print(f"Failed to load {t}: {e}")
                continue
    
    if not data:
        print(f"No parseable JSON found in {path}")
        return

    print(f"\nStructure Analysis for: {folder_name}")
    tracks = data.get('tracks', [])
    materials = data.get('materials', {})
    video_mats = {m['id']: m for m in materials.get('videos', [])}
    text_mats = {m['id']: m for m in materials.get('texts', [])}

    for i, track in enumerate(tracks):
        segments = track.get('segments', [])
        t_type = track.get('type')
        t_name = track.get('name', 'unnamed')
        
        print(f"Track {i} [{t_type}] ({t_name}): {len(segments)} segments")
        sample_texts = []
        if t_type == 'text':
             for seg in segments[:3]:
                 mat = text_mats.get(seg.get('material_id'))
                 if mat:
                     try:
                         c = json.loads(mat.get('content', '{}'))
                         sample_texts.append(c.get('text', ''))
                     except: pass
             print(f"  Previews: {sample_texts}")
        
        if segments and t_type == 'video':
            seg = segments[0]
            mat = video_mats.get(seg.get('material_id'))
            if mat:
                print(f"  Path: {mat.get('path')}")
                print(f"  Size: {mat.get('width')}x{mat.get('height')}")
                # Check for "talking head" characteristics: has mask or chroma key?
                # Jianying stores these in extra_material_refs often
                refs = seg.get('extra_material_refs', [])
                print(f"  Extra Refs: {len(refs)}")

if __name__ == "__main__":
    # 使用正确的中文文件夹名
    inspect_draft("燕律爆款模板")
    inspect_draft("[途星]_SiliconFlow_ASR_Repair_OK")
