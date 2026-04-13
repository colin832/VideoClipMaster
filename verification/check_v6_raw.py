"""检查 V6 draft_content.json 的原始内容"""
import os
import json
import sys
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
v6_path = os.path.join(drafts_root, "[POC验证]字幕变色v6_0412_1849")
content_path = os.path.join(v6_path, "draft_content.json")

size = os.path.getsize(content_path)
print(f"V6 draft_content.json size: {size:,} bytes")

with open(content_path, 'rb') as f:
    header = f.read(100)
print(f"Header hex: {header.hex()[:100]}")
print(f"Header raw: {header[:50]}")

# 尝试找 JSON 开始位置
with open(content_path, 'rb') as f:
    data = f.read()

# 查找第一个 '{'
json_start = data.find(b'{')
print(f"\nFirst '{{' at byte: {json_start}")
print(f"Bytes before: {data[:json_start].hex() if json_start > 0 else 'none'}")

# 尝试只解析 JSON 部分
if json_start >= 0:
    json_data = data[json_start:]
    try:
        parsed = json.loads(json_data)
        print(f"\n✅ JSON 解析成功! Keys: {len(parsed)}")
    except json.JSONDecodeError as e:
        print(f"\n❌ JSON 解析失败: {e}")
        print(f"  尝试解析的长度: {len(json_data)}")
        # 检查结尾
        print(f"  文件结尾 bytes: {data[-20:].hex()}")
        print(f"  文件结尾 raw: {data[-20:]}")

# 尝试找 JSON 结尾后的多余数据
if json_start >= 0:
    json_data = data[json_start:]
    for end in range(len(json_data), 0, -1):
        try:
            parsed = json.loads(json_data[:end])
            extra = json_data[end:]
            print(f"\n✅ JSON 部分在 byte {end} 处结束")
            print(f"  额外数据: {len(extra)} bytes, hex: {extra[:50].hex()}")
            break
        except:
            pass
