"""对比分析 POC 草稿的结构差异"""
import os
import json
import sys
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

def check_draft(path):
    """检查一个草稿的详细结构"""
    result = {}
    
    # 检查必要文件
    required = ["draft_content.json", "draft_meta_info.json"]
    for f in required:
        fp = os.path.join(path, f)
        result[f] = "✅存在" if os.path.exists(fp) else "❌缺失"
    
    # 检查可选但常见的
    for f in ["crypto_key_store.dat", "draft_cover.jpg", "timeline_layout.json", 
              "draft_biz_config.json", "draft_settings", ".locked"]:
        fp = os.path.join(path, f)
        if os.path.exists(fp):
            result[f] = os.path.getsize(fp)
    
    # 检查子目录
    subdirs = []
    for item in os.listdir(path):
        fp = os.path.join(path, item)
        if os.path.isdir(fp):
            subdirs.append(item)
    result["子目录"] = subdirs
    
    return result

# 分析各草稿
drafts_to_check = [
    ("[POC验证]字幕克隆v3_0412_1836", "V3-克隆完整模板"),
    ("[POC验证]字幕替换v5_0412_1845", "V5-字幕替换"),
    ("[POC验证]字幕变色v6_0412_1849", "V6-JyWrapper"),
    ("[POC验证]字幕变色v7_0412_1851", "V7-JyWrapper+JSON修改"),
    ("[DEBUG]segment_test", "segment_test-能正常打开"),
]

for dirname, label in drafts_to_check:
    path = os.path.join(drafts_root, dirname)
    if os.path.exists(path):
        print(f"\n{'='*60}")
        print(f"【{label}】")
        info = check_draft(path)
        for k, v in info.items():
            if isinstance(v, list):
                print(f"  {k}: {len(v)}个 {v[:5]}")
            else:
                print(f"  {k}: {v}")
    else:
        print(f"\n{'='*60}\n【{label}】❌ 目录不存在: {path}")

# 特别检查 V3 的 draft_meta_info 格式
print("\n" + "="*60)
print("【V3 draft_meta_info 详细分析】")
v3_path = os.path.join(drafts_root, "[POC验证]字幕克隆v3_0412_1836")
meta_path = os.path.join(v3_path, "draft_meta_info.json")
if os.path.exists(meta_path):
    size = os.path.getsize(meta_path)
    print(f"文件大小: {size} bytes")
    
    with open(meta_path, 'rb') as f:
        data = f.read()
    print(f"完整hex: {data.hex()[:100]}")
    
    # 尝试不同解码
    print(f"\n尝试解码:")
    for enc in ['utf-8', 'utf-16-le', 'utf-16-be', 'gbk']:
        try:
            text = data.decode(enc)
            if '{' in text or '}' in text:
                print(f"  {enc}: {text[:200]}")
                break
        except:
            pass

# 检查 V3 draft_content.json 的结构（不解密，只看结构）
print("\n" + "="*60)
print("【V3 draft_content.json 结构预览】")
content_path = os.path.join(v3_path, "draft_content.json")
if os.path.exists(content_path):
    size = os.path.getsize(content_path)
    print(f"文件大小: {size:,} bytes")
    with open(content_path, 'rb') as f:
        header = f.read(100)
    print(f"文件头: {header[:50]}")
