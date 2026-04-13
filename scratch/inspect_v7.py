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

    print(f"Total Tracks in Draft: {len(data['tracks'])}")
    for i, track in enumerate(data['tracks']):
        segs = track.get('segments', [])
        if track['type'] == 'video':
             print(f"Track {i} (video): {len(segs)} segments")
        if track['type'] == 'text':
             print(f"Track {i} (text): {len(segs)} segments")

if __name__ == "__main__":
    inspect_folder("[途星]_AI_Director_Final_Stable")
