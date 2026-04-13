"""详细检查 V6 草稿的所有文件和子目录"""
import os
import sys
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"

def list_dir_recursive(path, prefix=""):
    items = os.listdir(path)
    for item in sorted(items):
        fp = os.path.join(path, item)
        if os.path.isdir(fp):
            print(f"{prefix}{item}/")
            list_dir_recursive(fp, prefix + "  ")
        else:
            size = os.path.getsize(fp)
            print(f"{prefix}{item} ({size:,} bytes)")

# 检查 V6
v6_path = os.path.join(drafts_root, "[POC验证]字幕变色v6_0412_1849")
print("=== V6 完整目录结构 ===")
if os.path.exists(v6_path):
    list_dir_recursive(v6_path)
else:
    print("V6 目录不存在!")

# 检查 V6 draft_content.json 格式
print("\n=== V6 draft_content.json 分析 ===")
content_path = os.path.join(v6_path, "draft_content.json")
if os.path.exists(content_path):
    size = os.path.getsize(content_path)
    with open(content_path, 'rb') as f:
        header = f.read(20)
    print(f"Size: {size:,} bytes")
    print(f"Header hex: {header.hex()}")
    print(f"Header ASCII: {header}")
    
    # 检查是否像 342ablME
    if header[:8] == b'342ablME':
        print("格式: 342ablME 加密")
    elif header[:1] == b'{':
        print("格式: 明文 JSON")
    else:
        print(f"格式: 自定义编码 (首字节: {header[0]})")
        
    # V6 的文件是否有多个 JSON 对象
    with open(content_path, 'rb') as f:
        raw = f.read()
    
    # 找所有 '{' 的位置
    brace_positions = []
    for i, b in enumerate(raw):
        if b == ord('{'):
            brace_positions.append(i)
    
    print(f"文件中的 '{{' 位置数量: {len(brace_positions)}")
    if brace_positions:
        print(f"第一个 '{{' 在 byte {brace_positions[0]}")
        print(f"最后一个 '{{' 在 byte {brace_positions[-1]}")
