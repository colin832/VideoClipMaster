"""检查 .locked 和 subdraft 的内容"""
import os
import sys
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

drafts = [
    ("[POC验证]字幕克隆v3_0412_1836", "V3-崩溃"),
    ("[POC验证]字幕变色v6_0412_1849", "V6-正常"),
    ("[POC验证]字幕变色v7_0412_1851", "V7-崩溃"),
    ("[DEBUG]segment_test", "segment_test-正常"),
]

for dirname, label in drafts:
    path = os.path.join(drafts_root, dirname)
    if not os.path.exists(path):
        print(f"\n{'='*60}\n【{label}】目录不存在")
        continue
        
    print(f"\n{'='*60}")
    print(f"【{label}】")
    
    # 检查 .locked
    locked = os.path.join(path, ".locked")
    if os.path.exists(locked):
        size = os.path.getsize(locked)
        with open(locked, 'rb') as f:
            data = f.read()
        print(f"  .locked: {size} bytes, hex={data.hex()[:50] if data else 'empty'}")
    else:
        print(f"  .locked: 不存在")
    
    # 检查 subdraft
    subd = os.path.join(path, "subdraft")
    if os.path.exists(subd):
        files = os.listdir(subd)
        print(f"  subdraft/: {len(files)} files")
        for f in files[:5]:
            fp = os.path.join(subd, f)
            if os.path.isfile(fp):
                print(f"    {f}: {os.path.getsize(fp)} bytes")
    else:
        print(f"  subdraft/: 不存在")
    
    # 检查 Timelines
    timelines = os.path.join(path, "Timelines")
    if os.path.exists(timelines):
        files = os.listdir(timelines)
        print(f"  Timelines/: {len(files)} files")
        for f in files:
            fp = os.path.join(timelines, f)
            if os.path.isfile(fp):
                print(f"    {f}: {os.path.getsize(fp)} bytes")
    else:
        print(f"  Timelines/: 不存在")
    
    # 检查 draft.extra
    extra = os.path.join(path, "draft.extra")
    if os.path.exists(extra):
        size = os.path.getsize(extra)
        with open(extra, 'rb') as f:
            data = f.read()
        print(f"  draft.extra: {size} bytes, hex={data.hex()[:50] if data else 'empty'}")

# 特别检查 V3 的 Timelines
print("\n" + "="*60)
print("【V3 Timelines 详细】")
v3_path = os.path.join(drafts_root, "[POC验证]字幕克隆v3_0412_1836")
timelines = os.path.join(v3_path, "Timelines")
if os.path.exists(timelines):
    for f in os.listdir(timelines):
        fp = os.path.join(timelines, f)
        print(f"  {f}: {os.path.getsize(fp):,} bytes")
        if os.path.isfile(fp):
            with open(fp, 'rb') as fd:
                header = fd.read(50)
            print(f"    hex: {header.hex()[:60]}")
