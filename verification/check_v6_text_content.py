"""检查 V6 的字幕内容和颜色"""
import os
import json
import sys
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
v6_path = os.path.join(drafts_root, "[POC验证]字幕变色v6_0412_1849")
content_path = os.path.join(v6_path, "draft_content.json")

with open(content_path, 'r', encoding='utf-8') as f:
    data = json.load(f)

print("=== V6 Text Materials ===")
mats = data.get("materials", {})
texts = mats.get("texts", [])
print(f"Total text materials: {len(texts)}")

for i, t in enumerate(texts):
    print(f"\n--- Text {i} ---")
    print(f"  ID: {t.get('id', 'N/A')[:20]}")
    
    # 解析 content
    content_str = t.get("content", "")
    try:
        content = json.loads(content_str) if isinstance(content_str, str) else content_str
        text = content.get("text", "")
        styles = content.get("styles", [])
        print(f"  Text: {text}")
        print(f"  Styles count: {len(styles)}")
        
        for j, style in enumerate(styles):
            fill = style.get("fill", {})
            render_type = fill.get("content", {}).get("render_type", "N/A")
            color = fill.get("content", {}).get("solid", {}).get("color", [])
            frm = style.get("from", 0)
            to = style.get("to", 0)
            
            # 转换颜色
            if color:
                r, g, b = [int(c * 255) if c <= 1 else int(c) for c in color[:3]]
                hex_color = f"#{r:02X}{g:02X}{b:02X}"
                char_slice = text[frm:to] if frm < len(text) and to <= len(text) else f"[{frm}:{to}]"
                print(f"    Style {j}: {hex_color} chars {frm}-{to}='{char_slice}'")
    except Exception as e:
        print(f"  Failed to parse content: {e}")
        print(f"  Raw content: {content_str[:200] if content_str else 'EMPTY'}")

# 检查 V6 的 tracks
print("\n=== V6 Tracks ===")
tracks = data.get("tracks", [])
for t in tracks:
    print(f"\nTrack: {t.get('type')}/{t.get('name')}")
    segs = t.get("segments", [])
    print(f"  Segments: {len(segs)}")
    for i, s in enumerate(segs):
        mat_id = s.get("material_id", "N/A")[:20]
        target = s.get("target_timerange", {})
        start = target.get("start", "N/A")
        duration = target.get("duration", "N/A")
        print(f"    Segment {i}: material_id={mat_id}, timerange={start}-{duration}")

# 检查 V6 的 top-level keys
print("\n=== V6 Top-Level Keys ===")
keys = list(data.keys())
print(f"  Total: {len(keys)}")
for k in sorted(keys):
    print(f"    {k}")
