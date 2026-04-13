"""检查草稿的 meta info 和加密格式 - 处理中文编码"""
import os
import json
import sys

# 强制 UTF-8 输出
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

entries = os.listdir(drafts_root)
poc_dirs = [(i, d) for i, d in enumerate(entries) if any(c in d for c in ['P', 'O', 'C'])]
print(f"Found {len(poc_dirs)} POC dirs")

# 检查每个 POC dir
for i, d in sorted(poc_dirs, key=lambda x: x[1]):
    full = os.path.join(drafts_root, d)
    
    # 检查文件头
    content_path = os.path.join(full, "draft_content.json")
    crypto_path = os.path.join(full, "crypto_key_store.dat")
    meta_path = os.path.join(full, "draft_meta_info.json")
    
    content_enc = "?"
    crypto_exists = "N"
    meta_enc = "?"
    
    if os.path.exists(content_path):
        size = os.path.getsize(content_path)
        with open(content_path, 'rb') as f:
            header = f.read(20)
        if header[:8] == b'342ablME':
            content_enc = "342ablME"
        elif header[0:1] == b'{':
            content_enc = "明文JSON"
        else:
            content_enc = f"其他({header[:8].hex()})"
    
    if os.path.exists(crypto_path):
        crypto_exists = "Y"
    
    if os.path.exists(meta_path):
        with open(meta_path, 'rb') as f:
            header = f.read(20)
        if header[:8] == b'342ablME':
            meta_enc = "342ablME"
        elif header[0:1] == b'{':
            meta_enc = "明文JSON"
        else:
            meta_enc = f"其他({header[:8].hex()})"
    
    print(f"[{i}] {d[:30]}...: content={content_enc} crypto={crypto_exists} meta={meta_enc}")

# 检查 segment_test
print("\n=== Segment Test ===")
seg_dir = os.path.join(drafts_root, "[DEBUG]segment_test")
if os.path.exists(seg_dir):
    for fname in ["draft_meta_info.json", "crypto_key_store.dat", "draft_content.json"]:
        fp = os.path.join(seg_dir, fname)
        if os.path.exists(fp):
            size = os.path.getsize(fp)
            with open(fp, 'rb') as f:
                header = f.read(20)
            enc = "?"
            if header[:8] == b'342ablME':
                enc = "342ablME"
            elif header[0:1] == b'{':
                enc = "明文JSON"
            print(f"  {fname}: {size:,} bytes, enc={enc}")
