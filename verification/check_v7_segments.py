"""详细检查 V7 的 segment 结构和 text material"""
import os
import json
import sys
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

v7_path = os.path.join(drafts_root, "[POC验证]字幕变色v7_0412_1851")
content_path = os.path.join(v7_path, "draft_content.json")

with open(content_path, 'r', encoding='utf-8') as f:
    data = json.load(f)

# 检查所有 tracks
print("=== V7 Tracks ===")
tracks = data.get("tracks", [])
for t in tracks:
    print(f"\nTrack: {t.get('type')}/{t.get('name')}")
    segs = t.get("segments", [])
    print(f"  segments count: {len(segs)}")
    for i, s in enumerate(segs):
        print(f"  Segment {i} keys: {list(s.keys())}")
        for k, v in s.items():
            vstr = str(v)[:100] if not isinstance(v, dict) else f"dict({len(v)})"
            print(f"    {k}: {vstr}")

# 检查 materials/texts
print("\n=== V7 Text Materials ===")
mats = data.get("materials", {})
texts = mats.get("texts", [])
print(f"  texts count: {len(texts)}")
for i, t in enumerate(texts):
    print(f"\n  Text {i}:")
    for k, v in t.items():
        if k == "content":
            # 解析 content JSON
            try:
                content = json.loads(v) if isinstance(v, str) else v
                print(f"    content (parsed): {json.dumps(content, ensure_ascii=False)[:200]}")
            except:
                print(f"    content: {str(v)[:100]}")
        else:
            print(f"    {k}: {str(v)[:80]}")

# 检查 top-level keys
print("\n=== V7 Top-Level Keys ===")
for k in data.keys():
    v = data[k]
    if isinstance(v, list):
        print(f"  {k}: list[{len(v)}]")
    elif isinstance(v, dict):
        print(f"  {k}: dict[{len(v)}]")
    else:
        print(f"  {k}: {type(v).__name__} = {str(v)[:50]}")

# 检查 V6 对比
print("\n\n=== V6 对比 ===")
v6_path = os.path.join(drafts_root, "[POC验证]字幕变色v6_0412_1849")
v6_content = os.path.join(v6_path, "draft_content.json")
if os.path.exists(v6_content):
    with open(v6_content, 'r', encoding='utf-8') as f:
        v6data = json.load(f)
    
    print(f"V6 top-level keys: {list(v6data.keys())}")
    v6tracks = v6data.get("tracks", [])
    for t in v6tracks:
        print(f"\nV6 Track: {t.get('type')}/{t.get('name')}")
        segs = t.get("segments", [])
        print(f"  segments count: {len(segs)}")
        for i, s in enumerate(segs[:2]):
            print(f"  Segment {i} keys: {list(s.keys())}")
    
    v6mats = v6data.get("materials", {})
    v6texts = v6mats.get("texts", [])
    print(f"\nV6 text materials: {len(v6texts)}")
