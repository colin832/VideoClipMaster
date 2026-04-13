import json
import os
import sys

# 处理 Windows Unicode 输出
if os.name == 'nt':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer)

def inspect():
    p = r'D:\Program Files (x86)\JianyingPro Drafts\yanlv_template\template.json.bak'
    if not os.path.exists(p):
        print("Template not found at " + p)
        return
        
    with open(p, 'r', encoding='utf-8') as f:
        data = json.load(f)
        
    mats = data.get('materials', {}).get('videos', [])
    print("\n--- Video Materials in Template ---")
    for m in mats:
        name = m.get('material_name', 'n/a')
        path = m.get('path', 'n/a')
        print(f"ID: {m['id']} | Name: {name} | Path: {path}")

    print("\n--- Tracks and their Material IDs ---")
    for i, track in enumerate(data.get('tracks', [])):
        if track['type'] == 'video':
            segs = track.get('segments', [])
            if segs:
                mid = segs[0].get('material_id')
                print(f"Track {i}: material_id={mid} segments={len(segs)}")

if __name__ == "__main__":
    inspect()
