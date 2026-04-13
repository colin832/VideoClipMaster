"""检查草稿的 meta info 和加密格式"""
import os
import json
import glob

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

# 列出所有目录（用字节处理中文）
entries = os.listdir(drafts_root)
poc_dirs = [d for d in entries if any(c in d for c in ['P', 'O', 'C', '�'])]
print("All POC-related dirs:")
for d in poc_dirs:
    print(f"  {repr(d)}")

# 用 glob 找 v3
for d in entries:
    if "v3" in d:
        full = os.path.join(drafts_root, d)
        print(f"\n=== Checking: {d} ===")
        
        meta_path = os.path.join(full, "draft_meta_info.json")
        if os.path.exists(meta_path):
            size = os.path.getsize(meta_path)
            print(f"  draft_meta_info.json: {size} bytes")
            
            with open(meta_path, 'rb') as f:
                header = f.read(50)
            print(f"  Header hex: {header[:30].hex()}")
            print(f"  Header raw: {header[:30]}")
            
            # 尝试解析
            try:
                with open(meta_path, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                print(f"  ✅ 明文 JSON: keys={list(data.keys())[:5]}")
            except:
                print(f"  ❌ 不是明文 JSON")
        
        # 检查 crypto_key_store
        crypto_path = os.path.join(full, "crypto_key_store.dat")
        if os.path.exists(crypto_path):
            size = os.path.getsize(crypto_path)
            print(f"  crypto_key_store.dat: {size} bytes")
            with open(crypto_path, 'rb') as f:
                data = f.read()
            print(f"  Header hex: {data[:20].hex()}")
            
        # 检查 draft_content.json
        content_path = os.path.join(full, "draft_content.json")
        if os.path.exists(content_path):
            size = os.path.getsize(content_path)
            print(f"  draft_content.json: {size:,} bytes")
            with open(content_path, 'rb') as f:
                header = f.read(20)
            print(f"  Header hex: {header[:20].hex()}")
            if header[:8] == b'342ablME':
                print(f"  ✅ 342ablME 加密格式")
            elif header[0:1] == b'{':
                print(f"  ✅ 明文 JSON")
            else:
                print(f"  ❓ 未知格式")

# 检查 segement_text (segment_test)
print("\n=== Segment Test ===")
seg_dir = os.path.join(drafts_root, "[DEBUG]segment_test")
if os.path.exists(seg_dir):
    for f in ["draft_meta_info.json", "crypto_key_store.dat", "draft_content.json"]:
        fp = os.path.join(seg_dir, f)
        if os.path.exists(fp):
            size = os.path.getsize(fp)
            with open(fp, 'rb') as f:
                header = f.read(20)
            print(f"  {f}: {size} bytes, header={header[:20].hex()}")
