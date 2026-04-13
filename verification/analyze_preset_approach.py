"""
分析剪映预设机制 - 能否通过"复制模板 → 替换内容"的方式保留所有效果

用户想法：
1. 把模板的完整效果保存为预设（字幕样式、花字、动效、贴纸、音频）
2. 程序只替换视频路径 + 字幕文本
3. 应用预设恢复所有样式

这需要了解：
1. 剪映的预设格式是什么？
2. 能否通过复制模板文件并修改内容来保留效果？
"""

import os
import json
import sys
sys.stdout.reconfigure(encoding='utf-8')

template_dir = r"F:\CLAUDE CODE\yanlvsucai\燕律_工程模板"

print("=== 分析模板结构 ===")

# 检查模板目录中的所有文件
all_files = []
for root, dirs, files in os.walk(template_dir):
    for f in files:
        fp = os.path.join(root, f)
        rel = os.path.relpath(fp, template_dir)
        size = os.path.getsize(fp)
        all_files.append((rel, size))

print(f"模板文件总数: {len(all_files)}")
for rel, size in sorted(all_files)[:30]:
    print(f"  {rel}: {size:,} bytes")

# 检查 draft_content.json 结构
content_path = os.path.join(template_dir, "draft_content.json")
if os.path.exists(content_path):
    print(f"\n=== draft_content.json ===")
    print(f"Size: {os.path.getsize(content_path):,} bytes")
    with open(content_path, 'rb') as f:
        header = f.read(20)
    print(f"Header: {header.hex()}")
    
    # 检查是否是加密格式
    if header[:8] == b'342ablME':
        print("格式: 342ablME 加密")
    elif header[:1] == b'{':
        print("格式: 明文 JSON")
    else:
        print(f"格式: 其他 (首字节: {header[0]})")

# 检查 template.json.bak 结构
bak_path = os.path.join(template_dir, "template.json.bak")
if os.path.exists(bak_path):
    print(f"\n=== template.json.bak ===")
    print(f"Size: {os.path.getsize(bak_path):,} bytes")
    with open(bak_path, 'rb') as f:
        bak_header = f.read(20)
    print(f"Header: {bak_header.hex()}")
    
    # 解析内容
    with open(bak_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    # 检查 tracks
    tracks = data.get("tracks", [])
    print(f"\nTracks: {len(tracks)}")
    for t in tracks:
        print(f"  {t.get('type')}/{t.get('name')}: {len(t.get('segments', []))} segments")
    
    # 检查 materials
    mats = data.get("materials", {})
    print(f"\nMaterials types: {list(mats.keys())}")
    
    for mat_type, mat_list in mats.items():
        if isinstance(mat_list, list):
            print(f"  {mat_type}: {len(mat_list)} items")
    
    # 检查 effects
    effects = mats.get("effects", [])
    print(f"\nEffects: {len(effects)}")
    
    # 检查 stickers
    stickers = mats.get("stickers", [])
    print(f"Stickers: {len(stickers)}")
    
    # 检查 videos
    videos = mats.get("videos", [])
    print(f"Videos: {len(videos)}")
    if videos:
        v = videos[0]
        print(f"  Sample video: {v.get('path', 'N/A')}")
        print(f"  Sample video ID: {v.get('id', 'N/A')[:20]}")

# 分析字幕轨道详情
print("\n=== 字幕轨道分析 ===")
if os.path.exists(bak_path):
    with open(bak_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    tracks = data.get("tracks", [])
    for t in tracks:
        if t.get('type') == 'text':
            segs = t.get("segments", [])
            print(f"\nText track: {t.get('name')}")
            print(f"  Segments: {len(segs)}")
            
            # 检查 segment 的 material_id
            for i, seg in enumerate(segs[:3]):
                mat_id = seg.get("material_id", "N/A")
                seg_id = seg.get("id", "N/A")
                target = seg.get("target_timerange", {})
                start = target.get("start", 0)
                dur = target.get("duration", 0)
                print(f"    Seg {i}: mat_id={mat_id[:20] if mat_id else 'N/A'}, time={start}-{start+dur}")
