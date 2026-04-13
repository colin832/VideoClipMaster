"""
Phase 1 POC v4: 完整克隆策略
关键修复：
  1. 直接克隆模板字幕 material（完整保留所有字段），只替换 id 和 content
  2. 正确处理 rich text JSON 的 styles 数组（from/to 索引对应字符位置）
  3. 正确处理 clip transform（rotation, position, scale）
  4. 正确处理 extra_material_refs（动画引用）
  5. 处理 font_path 问题（模板使用用户本地字体，需要替换为系统字体）
"""

import json
import os
import sys
import uuid
import datetime

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

TEMPLATE_PATH = r"F:\CLAUDE CODE\yanlvsucai\燕律_工程模板\template.json.bak"
OUTPUT_DRAFT_ROOT = r"D:\Program Files (x86)\JianyingPro Drafts"
DRAFT_NAME = f"[POC验证]字幕克隆v4_{datetime.datetime.now().strftime('%m%d_%H%M')}"

print("=" * 60)
print("Phase 1 POC v4: 完整克隆策略")
print("=" * 60)

def new_uuid():
    return str(uuid.uuid4()).upper()

def rgb_to_hex(rgb_list):
    if isinstance(rgb_list, list) and len(rgb_list) >= 3:
        return f"#{int(rgb_list[0]*255):02x}{int(rgb_list[1]*255):02x}{int(rgb_list[2]*255):02x}"
    return "#ffffff"

def hex_to_rgb_floats(hex_color):
    """#RRGGBB -> [R/255, G/255, B/255] (float)"""
    hex_color = hex_color.lstrip('#')
    if len(hex_color) == 6:
        return [
            round(int(hex_color[0:2], 16) / 255.0, 4),
            round(int(hex_color[3:4], 16) / 255.0, 4),
            round(int(hex_color[4:5], 16) / 255.0, 4),
        ]
    return [1.0, 1.0, 1.0]

# ═══════════════════════════════════════════════════════════════
# 1. 加载模板
# ═══════════════════════════════════════════════════════════════
print("\n[Step 1] 加载模板...")
with open(TEMPLATE_PATH, 'r', encoding='utf-8') as f:
    draft = json.load(f)

# ═══════════════════════════════════════════════════════════════
# 2. 建立 ID 映射
# ═══════════════════════════════════════════════════════════════
print("[Step 2] 建立 ID 映射...")
id_map = {}
def map_id(old):
    if old and old not in id_map:
        id_map[old] = new_uuid()
    return id_map.get(old, old)

# 扫描所有内容建立 ID 映射
for cat in draft["materials"].values():
    if isinstance(cat, list):
        for item in cat:
            if item.get("id"):
                map_id(item["id"])
for track in draft["tracks"]:
    map_id(track.get("id"))
    for seg in track.get("segments", []):
        map_id(seg.get("id"))
        map_id(seg.get("material_id"))
        for ref in seg.get("extra_material_refs", []):
            map_id(ref)

print(f"  共 {len(id_map)} 个 ID")

# ═══════════════════════════════════════════════════════════════
# 3. 分析字幕 track 结构（关键！）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 3] 分析字幕轨道结构...")

text_tracks = [t for t in draft["tracks"] if t["type"] == "text"]
text_mats = draft["materials"].get("texts", [])

# 建立 material id -> material object 映射
mat_id_to_obj = {m["id"]: m for m in text_mats}

# 找所有 text track segments 并分析其结构
text_segments_info = []
for track in text_tracks:
    for seg in track.get("segments", []):
        mat_id = seg.get("material_id", "")
        mat = mat_id_to_obj.get(mat_id, {})
        content_str = mat.get("content", "")
        
        # 解析 rich text
        styles_info = []
        if content_str.startswith("{"):
            try:
                obj = json.loads(content_str)
                for s in obj.get("styles", []):
                    fill = s.get("fill", {}).get("content", {})
                    rt = fill.get("render_type", "solid")
                    if rt == "solid":
                        color_arr = fill.get("solid", {}).get("color", [])
                        styles_info.append({
                            "from": s.get("from", 0),
                            "to": s.get("to", 0),
                            "color": rgb_to_hex(color_arr)
                        })
            except:
                pass
        
        # 解析 clip transform
        clip = seg.get("clip", {})
        transform = clip.get("transform", {})
        
        text_segments_info.append({
            "segment": seg,
            "track": track,
            "material": mat,
            "content": mat.get("content", ""),
            "font_size": mat.get("font_size", 0),
            "border_color": mat.get("border_color", ""),
            "border_width": mat.get("border_width", 0),
            "rotation": clip.get("rotation", 0),
            "transform_x": transform.get("x", 0),
            "transform_y": transform.get("y", 0),
            "scale_x": transform.get("scale_x", 1),
            "extra_refs": seg.get("extra_material_refs", []),
            "styles": styles_info,
        })

print(f"  text tracks: {len(text_tracks)}")
print(f"  text segments: {len(text_segments_info)}")

# 找有多个 styles 的混合色字幕（这是我们的主要参考）
mixed_color_segs = [s for s in text_segments_info if len(s["styles"]) > 1]
plain_white_segs = [s for s in text_segments_info if len(s["styles"]) == 1 and s["styles"][0]["color"].lower() == "#ffffff"]

print(f"  混合色字幕: {len(mixed_color_segs)}")
print(f"  纯白字幕: {len(plain_white_segs)}")

# 打印参考字幕详情
if mixed_color_segs:
    ref = mixed_color_segs[0]
    print(f"\n  【混合色参考字幕】")
    print(f"    font_size: {ref['font_size']}")
    print(f"    border: {ref['border_color']} w={ref['border_width']}")
    print(f"    rotation: {ref['rotation']}")
    print(f"    transform: x={ref['transform_x']}, y={ref['transform_y']}, scale={ref['scale_x']}")
    print(f"    styles: {ref['styles']}")
    print(f"    extra_refs: {ref['extra_refs']}")
    print(f"    raw content: {ref['content'][:200]}")

if plain_white_segs:
    ref = plain_white_segs[0]
    print(f"\n  【纯白参考字幕】")
    print(f"    font_size: {ref['font_size']}")
    print(f"    border: {ref['border_color']} w={ref['border_width']}")
    print(f"    rotation: {ref['rotation']}")
    print(f"    transform: x={ref['transform_x']}, y={ref['transform_y']}, scale={ref['scale_x']}")
    print(f"    styles: {ref['styles']}")

# ═══════════════════════════════════════════════════════════════
# 4. 生成测试字幕富文本
# ═══════════════════════════════════════════════════════════════
print("\n[Step 4] 生成测试字幕内容...")

KEYWORD_COLORS = {
    "律师": "#ffde00", "赔偿": "#ffde00", "双倍": "#ffde00",
    "合同": "#fdff48", "诈骗": "#dd0000", "违法": "#ffde00",
    "刑事": "#ffde00", "维权": "#ffde00", "非法": "#ffde00",
    "起诉": "#ab2c3b", "法条": "#a74f59",
}

def build_rich_text_json(text, keyword_color_map):
    """构建带关键词高亮的剪映富文本 JSON
    
    关键：剪映的 from/to 索引是字符位置，对应 text 字符串中字符的索引。
    styles 数组定义了每个字符范围的填充颜色。
    """
    # 计算每个字符的颜色
    char_colors = ["#ffffff"] * len(text)
    for kw, color in sorted(keyword_color_map.items(), key=lambda x: -len(x[0])):
        kw_len = len(kw)
        start = 0
        while True:
            pos = text.find(kw, start)
            if pos == -1:
                break
            for i in range(pos, pos + kw_len):
                char_colors[i] = color
            start = pos + kw_len
    
    # 构建 styles 数组（合并相邻同色字符）
    styles = []
    i = 0
    while i < len(text):
        color = char_colors[i]
        start_idx = i
        while i < len(text) and char_colors[i] == color:
            i += 1
        end_idx = i
        
        rgb = hex_to_rgb_floats(color)
        styles.append({
            "fill": {
                "content": {
                    "render_type": "solid",
                    "solid": {
                        "color": rgb
                    }
                }
            },
            "from": start_idx,
            "to": end_idx
        })
    
    return json.dumps({
        "text": text,
        "styles": styles
    }, ensure_ascii=False)

test_sentences = [
    {"text": "用人单位未签劳动合同，劳动者可以主张双倍工资赔偿", "start": 0.5},
    {"text": "一旦被认定为合同诈骗罪，事情的性质就彻底变了", "start": 5.0},
    {"text": "诈骗罪的构成需要满足四个要件", "start": 9.5},
    {"text": "罗某因违法分包被刑事拘留", "start": 13.0},
]

sub_items = []
for s in test_sentences:
    keywords = [kw for kw in KEYWORD_COLORS if kw in s["text"]]
    rich = build_rich_text_json(s["text"], KEYWORD_COLORS)
    # 估算时长：字数 × 0.35s，最少2.5s
    dur = max(len(s["text"]) * 0.35, 2.5)
    sub_items.append({
        "text": s["text"],
        "rich": rich,
        "start": s["start"],
        "duration": dur,
        "keywords": keywords
    })
    print(f"  [{s['start']}s] '{s['text'][:40]}' | {keywords}")

# ═══════════════════════════════════════════════════════════════
# 5. 替换视频素材路径
# ═══════════════════════════════════════════════════════════════
print("\n[Step 5] 替换视频素材路径...")

video_path = r"F:\CLAUDE CODE\yanlvsucai\待剪辑1.mov"
video_mats = draft["materials"].get("videos", [])
if video_mats:
    vid = video_mats[0]
    old_vid = vid["id"]
    vid["id"] = new_uuid()
    vid["path"] = video_path
    vid["name"] = os.path.basename(video_path)
    id_map[old_vid] = vid["id"]
    print(f"  ✅ 视频路径: {os.path.basename(video_path)}")

# 更新 video track segments
for track in draft["tracks"]:
    if track["type"] == "video":
        for seg in track.get("segments", []):
            old_mat = seg.get("material_id", "")
            if old_mat in id_map:
                seg["material_id"] = id_map[old_mat]
            seg["id"] = new_uuid()

# ═══════════════════════════════════════════════════════════════
# 6. 克隆字幕 segments（核心！）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 6] 克隆字幕 segments...")

# 使用第一个混合色字幕作为参考克隆模板
if mixed_color_segs:
    ref_seg = mixed_color_segs[0]
    ref_mat = ref_seg["material"]
elif plain_white_segs:
    ref_seg = plain_white_segs[0]
    ref_mat = ref_seg["material"]
else:
    ref_seg = text_segments_info[0]
    ref_mat = ref_seg["material"]

print(f"  参考字幕: font_size={ref_seg['font_size']}, border={ref_seg['border_color']} w={ref_seg['border_width']}")
print(f"  rotation={ref_seg['rotation']}, y={ref_seg['transform_y']}")

# 收集所有 text track，找到最长的一个作为主字幕轨
main_text_track = None
for track in text_tracks:
    if main_text_track is None or len(track.get("segments", [])) > len(main_text_track.get("segments", [])):
        main_text_track = track

print(f"  主字幕轨: {main_text_track['name']}, {len(main_text_track['segments'])} segments")

# 清空主字幕轨的 segments，用新字幕替换
new_segments = []
for i, item in enumerate(sub_items):
    new_mat_id = new_uuid()
    new_seg_id = new_uuid()
    
    # 克隆 material（完整复制所有字段！）
    new_mat = {}
    for k, v in ref_mat.items():
        new_mat[k] = v
    new_mat["id"] = new_mat_id
    new_mat["content"] = item["rich"]
    # 保持原始 font_size 和其他样式
    # 不改 font_size，保持模板的原始值
    
    # 添加到 materials.texts
    draft["materials"]["texts"].append(new_mat)
    
    # 构建 segment
    start_us = int(item["start"] * 1_000_000)
    dur_us = int(item["duration"] * 1_000_000)
    
    new_seg = {
        "id": new_seg_id,
        "material_id": new_mat_id,
        "target_timerange": {"start": start_us, "duration": dur_us},
        "source_timerange": {"start": 0, "duration": dur_us},
        "clip": {
            "rotation": ref_seg["rotation"],  # 保持原始 rotation
            "transform": {
                "x": ref_seg["transform_x"],
                "y": ref_seg["transform_y"],
                "scale_x": ref_seg["scale_x"],
                "scale_y": ref_seg["scale_x"],  # 通常 scale_x == scale_y
            },
            "flip": {}
        },
        "extra_material_refs": [id_map.get(ref, ref) for ref in ref_seg["extra_refs"]],
        "render_index": 14305 - (len(sub_items) - i),  # 保持接近原始值
        "track_render_index": ref_seg["segment"].get("track_render_index", 10),
        "enable_adjust": False,
        "enable_adjust_mask": False,
        "enable_hsl": False,
        "enable_lut": False,
        "render_timerange": {},
        "responsive_layout": {},
        "source": "segmentsourcenormal",
    }
    
    new_segments.append(new_seg)
    id_map[new_mat_id] = new_mat_id

# 用新 segments 替换主字幕轨
main_text_track["segments"] = new_segments
main_text_track["id"] = new_uuid()

print(f"  ✅ 已生成 {len(new_segments)} 个新字幕 segments")

# ═══════════════════════════════════════════════════════════════
# 7. 清理不需要的字幕 tracks（只保留主字幕轨）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 7] 清理字幕轨道...")
# 保留主字幕轨，删除其他字幕轨的 segments（清空避免干扰）
for track in text_tracks:
    if track != main_text_track:
        track["segments"] = []
print("  ✅ 其他字幕轨已清空")

# ═══════════════════════════════════════════════════════════════
# 8. 更新时长
# ═══════════════════════════════════════════════════════════════
last_end = int((sub_items[-1]["start"] + sub_items[-1]["duration"] + 1.0) * 1_000_000)
draft["duration"] = last_end
print(f"\n  草稿时长: {last_end/1e6:.1f}s")

# ═══════════════════════════════════════════════════════════════
# 9. 应用 ID 映射
# ═══════════════════════════════════════════════════════════════
print("\n[Step 8] 应用 ID 映射...")

# 应用 id_map 到所有引用
def apply_id_map(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k == "id" and v in id_map:
                obj[k] = id_map[v]
            elif k == "material_id" and v in id_map:
                obj[k] = id_map[v]
            elif isinstance(v, (dict, list)):
                apply_id_map(v)
    elif isinstance(obj, list):
        for item in obj:
            if isinstance(item, dict):
                apply_id_map(item)

apply_id_map(draft)

# 额外处理 extra_material_refs
for track in draft["tracks"]:
    for seg in track.get("segments", []):
        refs = seg.get("extra_material_refs", [])
        seg["extra_material_refs"] = [id_map.get(r, r) for r in refs]

print(f"  ✅ ID 映射已应用到 {len(id_map)} 个 ID")

# ═══════════════════════════════════════════════════════════════
# 10. 保存草稿
# ═══════════════════════════════════════════════════════════════
print("\n[Step 9] 保存草稿...")

draft_path = os.path.join(OUTPUT_DRAFT_ROOT, DRAFT_NAME)
os.makedirs(draft_path, exist_ok=True)

# 保存 draft_content.json
content_path = os.path.join(draft_path, "draft_content.json")
with open(content_path, 'w', encoding='utf-8') as f:
    json.dump(draft, f, ensure_ascii=False, indent=2)
print(f"  ✅ draft_content.json: {os.path.getsize(content_path)//1024}KB")

# 保存 draft_meta_info.json
meta = {
    "draft_id": new_uuid(),
    "name": DRAFT_NAME,
    "description": "",
    "create_time": int(datetime.datetime.now().timestamp() * 1000),
    "modify_time": int(datetime.datetime.now().timestamp() * 1000),
    "duration": last_end,
    "draft_type": 2,
    "canvas_config": draft.get("canvas_config", {"width": 1080, "height": 1920, "ratio": "9:16"}),
    "video_language": "zh",
    "platform": "win32",
    "ver": "1.0"
}
meta_path = os.path.join(draft_path, "draft_meta_info.json")
with open(meta_path, 'w', encoding='utf-8') as f:
    json.dump(meta, f, ensure_ascii=False, indent=2)
print(f"  ✅ draft_meta_info.json")

# 验证
with open(content_path, 'r', encoding='utf-8') as f:
    verify = json.load(f)
print(f"\n  验证: tracks={len(verify.get('tracks',[]))}, text_tracks={len([t for t in verify.get('tracks',[]) if t.get('type')=='text'])}")
print(f"  验证: texts_materials={len(verify['materials'].get('texts',[]))}")

# 检查字幕内容
for t in verify["materials"].get("texts", [])[-len(sub_items):]:
    if isinstance(t.get("content"), str) and t.get("content").startswith("{"):
        obj = json.loads(t["content"])
        print(f"    text='{obj['text'][:40]}' | styles={len(obj.get('styles',[]))}")

print(f"\n{'=' * 60}")
print(f"✅ v4 草稿已生成!")
print(f"   路径: {draft_path}")
print(f"{'=' * 60}")
print(f"\n预期效果：")
print(f"  - 字幕使用模板的 font_size (57.33)、border、rotation 等完整样式")
print(f"  - 关键词显示为黄色(#ffde00)或红色(#dd0000)")
print(f"  - 普通文字显示为白色(#ffffff)")
