"""检查 V9 草稿的 materials 字段数量（与 V7 对比）"""
import os
import json
import sys
sys.stdout.reconfigure(encoding='utf-8')

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
v9_path = os.path.join(drafts_root, "[POC验证]字幕变色V9_0412_1934")

content_path = os.path.join(v9_path, "draft_content.json")
with open(content_path, 'rb') as f:
    raw = f.read()

# 找 JSON 开始
json_start = raw.find(b'{')
json_data = raw[json_start:]
data = json.loads(json_data)

print("=== V9 Materials 分析 ===")
mats = data.get("materials", {})
texts = mats.get("texts", [])
print(f"texts 数量: {len(texts)}")

for i, t in enumerate(texts):
    print(f"\nText {i}:")
    print(f"  字段数量: {len(t.keys())}")
    print(f"  字段列表: {sorted(t.keys())}")
    
    # 检查关键字段
    key_fields = ['font_size', 'text_color', 'border_color', 'shadow_alpha', 
                  'shadow_angle', 'shadow_distance', 'shadow_smoothing', 
                  'font_resource_id', 'initial_scale', 'layer_weight',
                  'fonts', 'content', 'type', 'id']
    
    missing = [f for f in key_fields if f not in t]
    if missing:
        print(f"  缺失字段: {missing}")

print("\n=== 对比 V7 的缺失字段 ===")
# V7 的缺失字段（从之前的分析）
v7_missing = ['border_color', 'border_width', 'font_size', 'font_resource_id',
              'shadow_alpha', 'shadow_angle', 'shadow_distance', 'shadow_smoothing',
              'text_color', 'fonts', 'initial_scale', 'layer_weight']
print(f"V7 缺失: {v7_missing}")

# 检查 V9 的 tracks 结构
print("\n=== V9 Tracks 结构 ===")
tracks = data.get("tracks", [])
for t in tracks:
    print(f"\nTrack: {t.get('type')}/{t.get('name')}")
    segs = t.get("segments", [])
    print(f"  字段数量: {len(segs[0].keys()) if segs else 0}")
    print(f"  字段列表: {sorted(segs[0].keys()) if segs else []}")
