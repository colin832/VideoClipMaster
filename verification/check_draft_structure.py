"""检查 POC 草稿和正常草稿的结构差异"""
import os
import json

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

# 找到 POC 草稿和 segment_test
poc_folders = []
seg_test_folder = None

for name in os.listdir(drafts_root):
    if "POC" in name or "��Ļ" in name or "字幕" in name:
        poc_folders.append(name)
    if "segment" in name.lower() or "DEBUG" in name:
        seg_test_folder = os.path.join(drafts_root, name)

print("=== POC 草稿列表 ===")
for f in sorted(poc_folders):
    print(f"  {f}")

print(f"\n=== Segment Test 目录: {seg_test_folder} ===")
if seg_test_folder and os.path.exists(seg_test_folder):
    for f in os.listdir(seg_test_folder):
        print(f"  {f}")
    
    # 检查 draft_content.json
    content_path = os.path.join(seg_test_folder, "draft_content.json")
    if os.path.exists(content_path):
        size = os.path.getsize(content_path)
        print(f"\n  draft_content.json: {size:,} bytes")
        
        # 检查文件头部
        with open(content_path, 'rb') as f:
            header = f.read(50)
        print(f"  文件头 (hex): {header[:20].hex()}")
        print(f"  文件头 (raw): {header[:20]}")
        
        # 尝试解析
        with open(content_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        print(f"  顶层 keys: {list(data.keys())}")
        
        # 检查 materials
        mats = data.get("materials", {})
        print(f"  materials keys: {list(mats.keys())}")
        
        # 检查 tracks
        tracks = data.get("tracks", [])
        print(f"  tracks 数量: {len(tracks)}")
        for t in tracks[:3]:
            print(f"    track: {t.get('type')} / {t.get('name')} / {len(t.get('segments', []))} segments")

# 检查 POC v7 (最后一个版本)
poc_v7_path = os.path.join(drafts_root, "[POC��֤]��Ļ��ɫv7_0412_1851")
if os.path.exists(poc_v7_path):
    print(f"\n=== POC v7 目录 ===")
    for f in os.listdir(poc_v7_path):
        fpath = os.path.join(poc_v7_path, f)
        if os.path.isfile(fpath):
            print(f"  {f}: {os.path.getsize(fpath):,} bytes")
        else:
            print(f"  {f}/ (目录)")
    
    # 检查 draft_meta_info.json
    meta_path = os.path.join(poc_v7_path, "draft_meta_info.json")
    if os.path.exists(meta_path):
        with open(meta_path, 'r', encoding='utf-8') as f:
            meta = json.load(f)
        print(f"\n  draft_meta_info.json keys: {list(meta.keys())}")
        print(f"  draft_id: {meta.get('draft_id', 'N/A')}")
        print(f"  name: {meta.get('name', 'N/A')}")
        print(f"  version: {meta.get('version', 'N/A')}")
