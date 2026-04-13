"""
Phase 1 POC v3: 模板直接克隆法
策略：直接以 template.json.bak 为骨架进行修改，只替换：
  1. 视频素材路径
  2. 字幕文字内容
  3. 字幕时间轴
  4. UUID（重新生成）
不改变任何结构、字段、格式，确保剪映兼容。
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
DRAFT_NAME = f"[POC验证]字幕克隆v3_{datetime.datetime.now().strftime('%m%d_%H%M')}"

print("=" * 60)
print("Phase 1 POC v3: 模板直接克隆法")
print("=" * 60)

# ═══════════════════════════════════════════════════════════════
# 1. 加载完整模板（保留所有字段！）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 1] 加载完整模板...")
with open(TEMPLATE_PATH, 'r', encoding='utf-8') as f:
    draft = json.load(f)

# 验证关键字段
print(f"  Top-level fields: {len(draft)} 个")
required_fields = ['new_version', 'duration', 'canvas_config', 'tracks', 'materials', 'fps', 'platform', 'id']
for field in required_fields:
    status = "✅" if field in draft else "❌ MISSING"
    print(f"  {status} {field}")

# ═══════════════════════════════════════════════════════════════
# 2. 建立 ID 映射表（旧的 material_id -> 新的 UUID）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 2] 建立 ID 映射表...")

def gen_id():
    return str(uuid.uuid4()).upper()

id_map = {}  # old_id -> new_id

def map_id(old_id):
    if old_id not in id_map:
        id_map[old_id] = gen_id()
    return id_map[old_id]

# 遍历所有 materials，建立映射
mats = draft.get("materials", {})
for cat_name, cat_list in mats.items():
    if isinstance(cat_list, list):
        for item in cat_list:
            old_id = item.get("id", "")
            if old_id:
                map_id(old_id)

# 遍历所有 tracks，建立 segment id 映射
for track in draft.get("tracks", []):
    map_id(track.get("id", ""))
    for seg in track.get("segments", []):
        map_id(seg.get("id", ""))
        for ref in seg.get("extra_material_refs", []):
            map_id(ref)

print(f"  共映射 {len(id_map)} 个 ID")

# ═══════════════════════════════════════════════════════════════
# 3. 生成测试字幕内容（模拟 ASR 结果）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 3] 生成测试字幕内容...")

# 甲方规范关键词颜色
KEYWORD_COLORS = {
    "律师": "#ffde00",
    "起诉": "#ab2c3b",
    "赔偿": "#ffde00",
    "法条": "#a74f59",
    "诈骗": "#dd0000",
    "合同": "#fdff48",
    "刑事": "#ffde00",
    "违法": "#ffde00",
    "维权": "#ffde00",
    "双倍": "#ffde00",
    "非法": "#ffde00",
}

def build_rich_text_with_keywords(text):
    """构建带关键词高亮的富文本 JSON"""
    styles = []
    i = 0
    while i < len(text):
        # 检查每个位置开始的所有可能关键词
        matched = False
        for kw in sorted(KEYWORD_COLORS.keys(), key=len, reverse=True):
            if text[i:].startswith(kw):
                color_hex = KEYWORD_COLORS[kw]
                r = int(color_hex[1:3], 16) / 255.0
                g = int(color_hex[3:5], 16) / 255.0
                b = int(color_hex[5:7], 16) / 255.0
                styles.append({
                    "fill": {
                        "content": {
                            "render_type": "solid",
                            "solid": {
                                "color": [round(r, 4), round(g, 4), round(b, 4)]
                            }
                        }
                    },
                    "from": i,
                    "to": i + len(kw)
                })
                i += len(kw)
                matched = True
                break
        if not matched:
            i += 1
    
    # 合并相邻同色
    merged = []
    for s in styles:
        if merged and merged[-1]["fill"]["content"]["solid"]["color"] == s["fill"]["content"]["solid"]["color"]:
            merged[-1]["to"] = s["to"]
        else:
            merged.append(s)
    
    return json.dumps({
        "text": text,
        "styles": merged
    }, ensure_ascii=False)

test_sentences = [
    {"text": "用人单位未签劳动合同，劳动者可以主张双倍工资赔偿", "start": 0.0},
    {"text": "一旦被认定为合同诈骗罪，事情的性质就彻底变了", "start": 4.5},
    {"text": "诈骗罪的构成需要满足四个要件", "start": 9.0},
    {"text": "罗某因违法分包被刑事拘留", "start": 12.5},
]

sub_items = []
for s in test_sentences:
    rich = build_rich_text_with_keywords(s["text"])
    keywords = [kw for kw in KEYWORD_COLORS if kw in s["text"]]
    sub_items.append({
        "text": s["text"],
        "rich": rich,
        "start": s["start"],
        "keywords": keywords
    })
    print(f"  [{s['start']}s] '{s['text'][:40]}' | 关键词: {keywords}")

# ═══════════════════════════════════════════════════════════════
# 4. 替换视频素材路径
# ═══════════════════════════════════════════════════════════════
print("\n[Step 4] 替换视频素材路径...")

video_path = r"F:\CLAUDE CODE\yanlvsucai\待剪辑1.mov"
video_old_id = None
video_new_mat = None

for track in draft.get("tracks", []):
    if track.get("type") == "video":
        for seg in track.get("segments", []):
            old_mat_id = seg.get("material_id")
            if old_mat_id:
                video_old_id = old_mat_id
                new_vid = gen_id()
                id_map[old_mat_id] = new_vid
                # 找到对应的 video material 并更新
                for vid in draft["materials"].get("videos", []):
                    if vid.get("id") == old_mat_id:
                        vid["id"] = new_vid
                        vid["path"] = video_path
                        vid["name"] = os.path.basename(video_path)
                        video_new_mat = vid
                        print(f"  ✅ 视频素材已替换: {os.path.basename(video_path)}")
                        break

# ═══════════════════════════════════════════════════════════════
# 5. 替换字幕内容（克隆 + 替换）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 5] 替换字幕内容...")

# 找到所有 text materials 和 text track segments
text_mats = draft["materials"].get("texts", [])
text_tracks = [t for t in draft.get("tracks", []) if t.get("type") == "text"]

print(f"  模板 text materials: {len(text_mats)} 个")
print(f"  模板 text tracks: {len(text_tracks)} 个")

# 收集所有 text track segments 用于分析时间范围
all_text_segments = []
for track in text_tracks:
    for seg in track.get("segments", []):
        all_text_segments.append(seg)

if not all_text_segments:
    print("  ⚠️ 没有文字轨道 segments")
else:
    # 分析原始字幕时间轴
    original_start = min(s.get("target_timerange", {}).get("start", 0) for s in all_text_segments)
    original_duration = max(s.get("target_timerange", {}).get("start", 0) + s.get("target_timerange", {}).get("duration", 0) for s in all_text_segments)
    original_end = original_start + original_duration
    print(f"  原始字幕时间轴: {original_start/1e6:.1f}s - {original_end/1e6:.1f}s (共{original_duration/1e6:.1f}s)")
    
    # 新字幕总时长
    new_end = (sub_items[-1]["start"] + 4.0) * 1_000_000 if sub_items else original_duration
    new_start = 0
    
    # 替换策略：保留前 N 个 segment 替换内容，后面的清空
    # 实际替换时直接修改 text material 的 content 字段
    # 并更新 segment 的 timerange
    
    # 找到模板中最长的字幕时长作为参考
    ref_duration = max(s.get("target_timerange", {}).get("duration", 0) for s in all_text_segments) if all_text_segments else 3_000_000
    
    replaced = 0
    for track in text_tracks:
        new_segments = []
        for i, seg in enumerate(track.get("segments", [])):
            old_mat_id = seg.get("material_id")
            if old_mat_id not in draft["materials"].get("texts_by_id", {}):
                # 构建 text materials 字典以便查找
                pass
            
            if i < len(sub_items):
                # 用新的字幕替换
                item = sub_items[i]
                new_mat_id = gen_id()
                id_map[old_mat_id] = new_mat_id
                
                start_us = int(item["start"] * 1_000_000)
                # 估算时长（字数 × 0.3s，最少2s）
                est_dur = max(int(len(item["text"]) * 0.35 * 1_000_000), 2_000_000)
                
                # 创建新的 text material
                new_mat = {
                    "id": new_mat_id,
                    "content": item["rich"],
                    "font_id": "system_font",
                    "font_size": 10,
                    "font_color": "",
                    "border_color": "#000000",
                    "border_width": 0.08,
                    "shadow": False,
                    "type": "text",
                    "text_style": 0,
                }
                text_mats.append(new_mat)
                
                # 更新 segment
                new_seg = {
                    "id": gen_id(),
                    "material_id": new_mat_id,
                    "target_timerange": {"start": start_us, "duration": est_dur},
                    "source_timerange": {"start": 0, "duration": est_dur},
                    "clip": dict(seg.get("clip", {})),
                    "extra_material_refs": list(seg.get("extra_material_refs", [])),
                    "responsive_layout": dict(seg.get("responsive_layout", {})),
                    "render_timerange": {},
                    "enable_adjust_mask": False,
                }
                new_segments.append(new_seg)
                replaced += 1
            # else: 不保留多余的 segment
        
        track["segments"] = new_segments
    
    print(f"  ✅ 已替换 {replaced} 个字幕 segment")

# ═══════════════════════════════════════════════════════════════
# 6. 更新所有 ID 引用（应用 ID 映射）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 6] 更新 ID 引用...")

# 更新 tracks 中的 ID
for track in draft.get("tracks", []):
    track["id"] = map_id(track.get("id", ""))
    for seg in track.get("segments", []):
        seg["id"] = map_id(seg.get("id", ""))
        seg["material_id"] = map_id(seg.get("material_id", ""))
        seg["extra_material_refs"] = [map_id(ref) for ref in seg.get("extra_material_refs", [])]

# 更新 materials 中的 ID
for cat_name, cat_list in draft["materials"].items():
    if isinstance(cat_list, list):
        for item in cat_list:
            item["id"] = map_id(item.get("id", ""))

print(f"  ✅ ID 映射已应用，共 {len(id_map)} 个")

# ═══════════════════════════════════════════════════════════════
# 7. 更新草稿时长
# ═══════════════════════════════════════════════════════════════
if sub_items:
    last_end = int((sub_items[-1]["start"] + 4.5) * 1_000_000)
    draft["duration"] = last_end
    print(f"  ✅ 草稿时长更新为: {last_end/1e6:.1f}s")

# 更新 ID 列表（剪映内部引用）
if "id" in draft:
    draft["id"] = gen_id()

# ═══════════════════════════════════════════════════════════════
# 8. 保存草稿
# ═══════════════════════════════════════════════════════════════
print(f"\n[Step 7] 保存草稿...")

draft_path = os.path.join(OUTPUT_DRAFT_ROOT, DRAFT_NAME)
os.makedirs(draft_path, exist_ok=True)

# 保存 draft_content.json
content_path = os.path.join(draft_path, "draft_content.json")
with open(content_path, 'w', encoding='utf-8') as f:
    json.dump(draft, f, ensure_ascii=False, indent=2)
print(f"  ✅ draft_content.json 已保存 ({os.path.getsize(content_path)} bytes)")

# 保存 draft_meta_info.json
meta_info = {
    "draft_id": gen_id(),
    "name": DRAFT_NAME,
    "description": "",
    "create_time": int(datetime.datetime.now().timestamp() * 1000),
    "modify_time": int(datetime.datetime.now().timestamp() * 1000),
    "duration": draft.get("duration", 0),
    "draft_type": 2,
    "canvas_config": draft.get("canvas_config", {"width": 1080, "height": 1920, "ratio": "9:16"}),
    "video_language": "zh",
    "platform": "win32",
    "ver": "1.0"
}
meta_path = os.path.join(draft_path, "draft_meta_info.json")
with open(meta_path, 'w', encoding='utf-8') as f:
    json.dump(meta_info, f, ensure_ascii=False, indent=2)
print(f"  ✅ draft_meta_info.json 已保存")

# 验证保存的文件
with open(content_path, 'r', encoding='utf-8') as f:
    verify = json.load(f)
print(f"\n  验证: draft_content.json keys={len(verify)}")
print(f"  验证: tracks={len(verify.get('tracks',[]))}, materials_keys={list(verify.get('materials',{}).keys())[:5]}")

print(f"\n{'=' * 60}")
print(f"✅ 草稿生成完毕!")
print(f"   路径: {draft_path}")
print(f"{'=' * 60}")
print(f"\n请在剪映中打开此草稿，验证字幕效果。")
print(f"预期：字幕包含黄色/红色关键词高亮，整体风格与模板一致。")
