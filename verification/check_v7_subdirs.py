"""检查 V7 子目录的来源"""
import os
import sys
import json
import shutil
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

v7_path = os.path.join(drafts_root, "[POC验证]字幕变色v7_0412_1851")
v6_path = os.path.join(drafts_root, "[POC验证]字幕变色v6_0412_1849")

print("=== V6 子目录 ===")
if os.path.exists(v6_path):
    for item in os.listdir(v6_path):
        fp = os.path.join(v6_path, item)
        if os.path.isdir(fp):
            files = os.listdir(fp)
            print(f"  {item}/: {len(files)} files")
            for f in files[:3]:
                print(f"    {f}")

print("\n=== V7 子目录 ===")
if os.path.exists(v7_path):
    for item in os.listdir(v7_path):
        fp = os.path.join(v7_path, item)
        if os.path.isdir(fp):
            files = os.listdir(fp)
            print(f"  {item}/: {len(files)} files")
            for f in files[:3]:
                print(f"    {f}")
        
        # 检查子目录内容是否为空
        if os.path.isdir(fp) and not os.listdir(fp):
            print(f"    ⚠️ 空目录")

# 检查 V7 子目录的时间戳
print("\n=== V7 子目录时间戳 ===")
for item in os.listdir(v7_path):
    fp = os.path.join(v7_path, item)
    if os.path.isdir(fp):
        mtime = os.path.getmtime(fp)
        print(f"  {item}/: mtime={mtime} ({__import__('datetime').datetime.fromtimestamp(mtime).strftime('%Y-%m-%d %H:%M:%S')})")

# 检查 V7 的 Timelines/project.json 内容
print("\n=== V7 Timelines/project.json ===")
timelines = os.path.join(v7_path, "Timelines")
if os.path.exists(timelines):
    for f in os.listdir(timelines):
        fp = os.path.join(timelines, f)
        if os.path.isfile(fp):
            print(f"  {f}: {os.path.getsize(fp)} bytes")
            if f.endswith('.json'):
                with open(fp, 'r', encoding='utf-8') as fd:
                    content = fd.read()
                print(f"    内容预览: {content[:300]}")

# 检查 V7 的 draft_content.json 中的 video 路径
print("\n=== V7 draft_content.json 中的视频路径 ===")
content_path = os.path.join(v7_path, "draft_content.json")
if os.path.exists(content_path):
    with open(content_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    # 找 video materials
    mats = data.get("materials", {})
    videos = mats.get("videos", [])
    print(f"  videos materials: {len(videos)}")
    if videos:
        for v in videos[:2]:
            print(f"    path: {v.get('path', 'N/A')}")
            print(f"    id: {v.get('id', 'N/A')[:20]}")
    
    # 找 tracks
    tracks = data.get("tracks", [])
    print(f"  tracks: {len(tracks)}")
    for t in tracks[:3]:
        segs = t.get("segments", [])
        print(f"    {t.get('type')}/{t.get('name')}: {len(segs)} segments")
        for s in segs[:1]:
            print(f"      segment_id: {s.get('segment_id', 'N/A')[:20] if s.get('segment_id') else 'N/A'}")
            print(f"      material_id: {s.get('material_id', 'N/A')[:20] if s.get('material_id') else 'N/A'}")
