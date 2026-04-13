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
    
    cand = "draft_content.json"
    full_path = os.path.join(path, cand)
    if os.path.exists(full_path):
        with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
            data = json.load(f)
            print(f"\n--- Analysis for {folder_rel} (using {cand}) ---")
    else:
        print(f"Could not load {cand} for {folder_rel}")
        return

    print(f"Total Tracks in Draft: {len(data['tracks'])}")
    for i, track in enumerate(data['tracks']):
        segs = track.get('segments', [])
        # 验证静音/隐藏逻辑
        status = " (ACTIVE)"
        if track.get("render_index") == -1 or track.get("flag") == 1:
            status = " (PURGED/MUTED)"
            
        if len(segs) > 1 or status != " (ACTIVE)":
            print(f"Track {i} ({track['type']}): {len(segs)} segments{status}")

if __name__ == "__main__":
    inspect_folder("[途星]_AI_Director_Final_Stable_v2")
