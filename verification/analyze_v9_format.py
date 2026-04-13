"""分析 V9 draft_content.json 的实际格式"""
import os

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
v9_path = os.path.join(drafts_root, "[POC验证]字幕变色V9_0412_1934")
content_path = os.path.join(v9_path, "draft_content.json")

size = os.path.getsize(content_path)
print(f"V9 draft_content.json: {size:,} bytes")

with open(content_path, 'rb') as f:
    data = f.read()

# 打印前100字节的hex
print(f"\n前100字节 hex:")
for i in range(0, min(100, len(data)), 16):
    hex_str = ' '.join(f'{b:02X}' for b in data[i:i+16])
    ascii_str = ''.join(chr(b) if 32 <= b < 127 else '.' for b in data[i:i+16])
    print(f"  {i:04X}: {hex_str}  {ascii_str}")

# 找所有 '{' 的位置
brace_positions = [i for i, b in enumerate(data) if b == ord('{')]
print(f"\n'{{' 字符位置: {brace_positions[:10]}")

# 检查是否整个文件都是某种编码
# 尝试 XOR 解密
key = b'342ablME'
print(f"\n尝试 XOR 解密 (key=342ablME):")
for key_byte in [key, b'draft_']:
    decrypted = bytes(data[i] ^ key_byte[i % len(key_byte)] for i in range(min(100, len(data))))
    # 检查解密后是否有可见字符
    visible_chars = sum(1 for b in decrypted[:50] if 32 <= b < 127)
    print(f"  key={key_byte}: visible_chars={visible_chars}/50")
    if visible_chars > 30:
        print(f"  解密预览: {decrypted[:50]}")

# 尝试 base64 解码
import base64
print(f"\n尝试 base64 解码:")
try:
    decoded = base64.b64decode(data[:100])
    print(f"  前100字节解码: {decoded[:50]}")
except:
    print("  base64 解码失败")
