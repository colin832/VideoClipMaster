"""详细检查 v3 草稿结构"""
import os
import json

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

# 用通配符找 v3
v3_path = None
for name in os.listdir(drafts_root):
    if "v3" in name and ("POC" in name or "��Ļ" in name or "字幕" in name):
        print(f"Found v3: {name}")
        v3_path = os.path.join(drafts_root, name)
        break

if v3_path and os.path.exists(v3_path):
    print(f"\n=== V3 目录内容 ===")
    for f in os.listdir(v3_path):
        fpath = os.path.join(v3_path, f)
        if os.path.isfile(fpath):
            size = os.path.getsize(fpath)
            print(f"  {f}: {size:,} bytes")
        else:
            print(f"  {f}/ (目录)")
    
    # 检查 draft_meta_info.json
    meta_path = os.path.join(v3_path, "draft_meta_info.json")
    if os.path.exists(meta_path):
        with open(meta_path, 'r', encoding='utf-8') as f:
            meta = json.load(f)
        print(f"\n  draft_meta_info.json keys: {list(meta.keys())}")
        print(f"  draft_id: {meta.get('draft_id', 'N/A')}")
        print(f"  name: {meta.get('name', 'N/A')}")
        print(f"  version: {meta.get('version', 'N/A')}")
    
    # 检查 draft_content.json
    content_path = os.path.join(v3_path, "draft_content.json")
    if os.path.exists(content_path):
        size = os.path.getsize(content_path)
        print(f"\n  draft_content.json: {size:,} bytes")
        
        # 检查文件头部
        with open(content_path, 'rb') as f:
            header = f.read(100)
        print(f"  文件头 (hex): {header[:50].hex()}")
        
        # 判断是否加密
        try:
            with open(content_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            print(f"  ✅ 明文 JSON")
            print(f"  顶层 keys: {list(data.keys())}")
            
            tracks = data.get("tracks", [])
            print(f"  tracks 数量: {len(tracks)}")
            for t in tracks:
                print(f"    track: type={t.get('type')} name={t.get('name')} segments={len(t.get('segments', []))}")
            
            mats = data.get("materials", {})
            print(f"  materials keys: {list(mats.keys())}")
            
            # 检查 materials 内容
            for mat_type, mat_list in mats.items():
                if isinstance(mat_list, list):
                    print(f"    {mat_type}: {len(mat_list)} items")
                    if mat_type == "texts" and len(mat_list) > 0:
                        print(f"      前3个text material ID: {[m.get('id','?')[:20] for m in mat_list[:3]]}")
                        # 检查第一个text的字段
                        if mat_list:
                            first_text = mat_list[0]
                            print(f"      第一个text字段: {list(first_text.keys())}")
                else:
                    print(f"    {mat_type}: {type(mat_list)}")
                    
        except UnicodeDecodeError:
            print(f"  ❌ 二进制加密格式")
            # 尝试用 342ablME 解密
            try:
                with open(content_path, 'rb') as f:
                    encrypted = f.read()
                # 检查 342ablME 签名
                if encrypted[:8] == b'342ablME':
                    print(f"  ✅ 342ablME 加密格式")
                    # 提取 JSON 部分
                    json_start = 16  # 跳过 8字节签名 + 8字节长度
                    json_data = encrypted[json_start:]
                    # 简单 XOR 解密
                    key = b'342ablME'
                    decrypted = bytes(a ^ key[i % len(key)] for i, a in enumerate(json_data[:200]))
                    print(f"  解密预览: {decrypted[:100]}")
            except Exception as e:
                print(f"  解密失败: {e}")
