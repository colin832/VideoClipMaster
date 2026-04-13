import os
import json
import sys

# 处理 Windows Unicode 输出
if os.name == 'nt':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer)

def inspect_folder(folder_rel):
    root = r"D:\Program Files (x86)\JianyingPro Drafts"
    path = os.path.join(root, folder_rel)
    
    # 尝试找到可用的 JSON
    candidates = ["template.json.bak", "draft_content.json.bak", "draft_content.json"]
    data = None
    for cand in candidates:
        full_path = os.path.join(path, cand)
        if os.path.exists(full_path):
            with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                try:
                    data = json.load(f)
                    print(f"\n--- Analysis for {folder_rel} (using {cand}) ---")
                    break
                except: continue
    
    if not data:
        print(f"Could not load JSON for {folder_rel}")
        return

    print(f"Tracks: {len(data['tracks'])}")
    mats = data.get('materials', {}).get('videos', [])
    mat_map = {m['id']: m for m in mats}

    for i, track in enumerate(data['tracks']):
        segs = track.get('segments', [])
        print(f"Track {i} ({track['type']}): {len(segs)} segments")
        if segs:
            mat_id = segs[0].get('material_id')
            mat = mat_map.get(mat_id, {})
            p = mat.get('path', 'n/a')
            print(f"  First Mat Path: {p}")
            # Check for Mask or Chroma Key (AI intervention markers)
            refs = segs[0].get('extra_material_refs', [])
            print(f"  Extra Material Refs: {len(refs)}")

if __name__ == "__main__":
    inspect_folder("yanlv_template")
    # Also check the generated one 
    inspect_folder("[途星]_SiliconFlow_ASR_Repair_OK")
