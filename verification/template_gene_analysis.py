"""
Phase 1 POC: 模板基因提取与克隆验证
验证目标：从 template.json.bak 提取字幕样式原型，克隆生成新草稿，
         用剪映打开确认视觉效果与模板一致。
"""

import json
import os
import sys
import shutil
import uuid
import copy
import datetime

# 强制 UTF-8
if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

# ═══════════════════════════════════════════════════════════════
# 1. 加载模板
# ═══════════════════════════════════════════════════════════════
TEMPLATE_PATH = r"F:\CLAUDE CODE\yanlvsucai\燕律_工程模板\template.json.bak"
OUTPUT_DRAFT_ROOT = r"D:\Program Files (x86)\JianyingPro Drafts"

print("=" * 60)
print("Phase 1 POC: 模板基因克隆验证")
print("=" * 60)

with open(TEMPLATE_PATH, 'r', encoding='utf-8') as f:
    template = json.load(f)

print(f"✅ 模板加载成功: version={template.get('new_version')}")
print(f"   分辨率: {template.get('canvas_config')}")
print(f"   时长: {template.get('duration')} us ({int(template.get('duration',0))/1e6:.1f}s)")

# ═══════════════════════════════════════════════════════════════
# 2. 提取模板基因库
# ═══════════════════════════════════════════════════════════════
print("\n[Step 1] 提取模板基因库...")

materials = template.get("materials", {})
all_texts = {m["id"]: m for m in materials.get("texts", [])}
all_animations = {m["id"]: m for m in materials.get("material_animations", [])}
all_effects = {m["id"]: m for m in materials.get("video_effects", [])}

genes = {
    "canvas_config": template.get("canvas_config"),
    "version": template.get("new_version"),
    "body_subtitles": [],   # 正文字幕原型
    "highlight_subtitles": [],  # 特效字原型
    "title_subtitles": [],  # 标题原型
    "watermarks": [],       # 水印原型
    "audio_tracks": [],     # 音频轨道原型
    "video_track": None,    # 视频轨道原型
    "all_text_materials": {},  # 所有文字材质
}

def identify_role(content, track_name):
    """识别字幕角色"""
    content_lower = content.lower()
    track_lower = track_name.lower()
    if "watermark" in track_lower or "水印" in content:
        return "watermark"
    if "title" in track_lower or "标题" in content or "燕律" in content:
        return "title"
    if len(content) < 6 or any(kw in content for kw in ["律师", "起诉", "赔偿", "法条", "啊", "嗯", "哦"]):
        return "highlight"
    return "body"

def extract_text_style(text_mat, segment, all_texts, all_animations):
    """提取单个文字的完整样式"""
    mat_id = text_mat.get("id", "")
    extra_refs = segment.get("extra_material_refs", [])
    
    # 收集动画引用
    anim_refs = []
    for ref_id in extra_refs:
        if ref_id in all_animations:
            anim_refs.append({
                "id": ref_id,
                "name": all_animations[ref_id].get("name", ""),
                "type": all_animations[ref_id].get("type", "")
            })
    
    clip_settings = segment.get("clip_settings", {})
    transform = clip_settings.get("transform", {})
    
    return {
        "segment_id": segment.get("id", ""),
        "material_id": mat_id,
        "content": text_mat.get("content", ""),
        "font_id": text_mat.get("font_id", ""),
        "font_size": text_mat.get("font_size", 10),
        "font_color": text_mat.get("font_color", "#FFFFFF"),
        "border_color": text_mat.get("border_color", "#000000"),
        "border_width": text_mat.get("border_width", 0),
        "shadow": text_mat.get("shadow", False),
        "shadow_color": text_mat.get("shadow_color", "#000000"),
        "shadow_alpha": text_mat.get("shadow_alpha", 0),
        "shadow_distance": text_mat.get("shadow_distance", 0),
        "shadow_angle": text_mat.get("shadow_angle", 0),
        "shadow_blur": text_mat.get("shadow_smoothing", 0),
        "transform_x": transform.get("x", 0),
        "transform_y": transform.get("y", 0),
        "transform_scale_x": transform.get("scale_x", 1.0),
        "transform_scale_y": transform.get("scale_y", 1.0),
        "transform_rotation": transform.get("rotation", 0),
        "anim_refs": anim_refs,
        "extra_material_refs": extra_refs,
        "target_timerange": segment.get("target_timerange", {}),
    }

# 扫描所有轨道
for track in template.get("tracks", []):
    track_type = track.get("type", "")
    track_name = track.get("name", "")
    segments = track.get("segments", [])
    
    if track_type == "text":
        for seg in segments:
            mat_id = seg.get("material_id")
            if mat_id in all_texts:
                text_mat = all_texts[mat_id]
                content = text_mat.get("content", "")
                role = identify_role(content, track_name)
                style = extract_text_style(text_mat, seg, all_texts, all_animations)
                
                bucket_map = {
                    "body": genes["body_subtitles"],
                    "highlight": genes["highlight_subtitles"],
                    "title": genes["title_subtitles"],
                    "watermark": genes["watermarks"],
                }
                bucket_map[role].append(style)
                
                # 保留原始素材
                genes["all_text_materials"][mat_id] = {
                    "original": copy.deepcopy(text_mat),
                    "role": role
                }
    
    elif track_type == "audio":
        all_audios = {m["id"]: m for m in materials.get("audios", [])}
        for seg in segments:
            mat_id = seg.get("material_id")
            if mat_id in all_audios:
                audio_mat = all_audios[mat_id]
                genes["audio_tracks"].append({
                    "segment_id": seg.get("id", ""),
                    "material_id": mat_id,
                    "material_name": audio_mat.get("name", ""),
                    "material_path": audio_mat.get("path", ""),
                    "volume": seg.get("common_config", {}).get("volume", 1.0),
                    "target_timerange": seg.get("target_timerange", {}),
                    "source_timerange": seg.get("source_timerange", {}),
                })
    
    elif track_type == "video":
        if genes["video_track"] is None and segments:
            genes["video_track"] = {
                "track_id": track.get("id", ""),
                "track_name": track_name,
                "segment_count": len(segments),
                "first_segment": copy.deepcopy(segments[0]),
            }

# 统计
print(f"   正文字幕原型: {len(genes['body_subtitles'])} 个")
print(f"   特效字原型:   {len(genes['highlight_subtitles'])} 个")
print(f"   标题原型:     {len(genes['title_subtitles'])} 个")
print(f"   水印原型:     {len(genes['watermarks'])} 个")
print(f"   音频轨道:      {len(genes['audio_tracks'])} 个")

# 打印特效字详情
print("\n[Step 2] 特效字样式详情:")
for i, h in enumerate(genes["highlight_subtitles"][:8]):
    print(f"   [{i+1}] '{h['content'][:20]}' | color={h['font_color']} | border={h['border_color']} w={h['border_width']} | scale={h['transform_scale_x']:.2f} | anims={[a['name'] for a in h['anim_refs']]}")

print("\n[Step 3] 正文字幕样式详情:")
if genes["body_subtitles"]:
    b = genes["body_subtitles"][0]
    print(f"   '{b['content'][:30]}' | color={b['font_color']} | border={b['border_color']} w={b['border_width']} | font_size={b['font_size']} | scale={b['transform_scale_x']:.2f}")
    print(f"   transform: x={b['transform_x']}, y={b['transform_y']}")
    print(f"   shadow: enabled={b['shadow']}, blur={b['shadow_blur']}, distance={b['shadow_distance']}")
    print(f"   anim_refs: {b['anim_refs']}")

# ═══════════════════════════════════════════════════════════════
# 3. 保存基因库到 JSON
# ═══════════════════════════════════════════════════════════════
genes_out_path = os.path.join(os.path.dirname(__file__), "template_genes.json")
with open(genes_out_path, 'w', encoding='utf-8') as f:
    # 不保存完整的 original text materials 以减小文件
    json.dump(genes, f, ensure_ascii=False, indent=2)
print(f"\n✅ 基因库已保存: {genes_out_path}")

# ═══════════════════════════════════════════════════════════════
# 4. POC 克隆验证：生成测试草稿
# ═══════════════════════════════════════════════════════════════
print("\n" + "=" * 60)
print("[Step 4] 生成 POC 测试草稿")
print("=" * 60)

# 模拟 ASR 结果（用几个测试句子）
test_sentences = [
    {"start": 0, "duration": 3.0, "text": "今天我们聊聊关于劳动合同的法律问题"},
    {"start": 3.2, "duration": 2.5, "text": "签订合同一定要谨慎"},
    {"start": 5.9, "duration": 3.5, "text": "未签合同可以要求双倍工资赔偿"},
    {"start": 9.6, "duration": 2.8, "text": "燕律提醒您注意维权时效"},
]

def new_uuid():
    return str(uuid.uuid4()).upper()

def clone_text_segment(gene, new_text, new_start_s, new_duration_s, new_materials_map):
    """克隆一个文字片段原型，生成新的 segment 和 material"""
    new_mat_id = new_uuid()
    new_seg_id = new_uuid()
    start_us = int(new_start_s * 1_000_000)
    duration_us = int(new_duration_s * 1_000_000)
    
    # 克隆 material
    new_mat = {
        "id": new_mat_id,
        "content": new_text,
        "font_id": gene.get("font_id", ""),
        "font_size": gene.get("font_size", 10),
        "font_color": gene.get("font_color", "#FFFFFF"),
        "border_color": gene.get("border_color", "#000000"),
        "border_width": gene.get("border_width", 0),
        "shadow": gene.get("shadow", False),
        "shadow_color": gene.get("shadow_color", "#000000"),
        "shadow_alpha": gene.get("shadow_alpha", 0),
        "shadow_angle": gene.get("shadow_angle", 0),
        "shadow_distance": gene.get("shadow_distance", 0),
        "shadow_smoothing": gene.get("shadow_blur", 0),
        "type": "text",
        "text_style": 0,
        "font_name": gene.get("font_id", ""),
        "bold": False,
        "italic": False,
        "underline": False,
        "strike_through": False,
        "background": False,
        "background_color": "#000000",
        "background_alpha": 0,
        "line_spacing": 0,
        "align": 1,
        "margin_x": 0,
        "margin_y": 0,
        "text_mode": 0,
        "g": 0,
    }
    
    # 克隆 segment
    new_seg = {
        "id": new_seg_id,
        "material_id": new_mat_id,
        "target_timerange": {
            "start": start_us,
            "duration": duration_us
        },
        "source_timerange": {
            "start": 0,
            "duration": duration_us
        },
        "clip": {
            "transform": {
                "x": gene.get("transform_x", 0),
                "y": gene.get("transform_y", 0),
                "scale_x": gene.get("transform_scale_x", 1.0),
                "scale_y": gene.get("transform_scale_y", 1.0),
                "rotation": gene.get("transform_rotation", 0)
            },
            "flip": {}
        },
        "extra_material_refs": gene.get("extra_material_refs", [])[:],  # 浅拷贝动画引用
        "responsive_layout": {},
        "render_timerange": {},
        "enable_adjust_mask": False,
    }
    
    new_materials_map[new_mat_id] = new_mat
    return new_seg

# 创建新草稿的 draft_content.json
canvas = genes["canvas_config"]
body_gene = genes["body_subtitles"][0] if genes["body_subtitles"] else genes["highlight_subtitles"][0]
highlight_gene = genes["highlight_subtitles"][0] if genes["highlight_subtitles"] else body_gene

# 构建新草稿内容
new_materials = {
    "texts": [],
    "audios": [],
    "stickers": [],
    "videos": [],
    "images": [],
    "video_effects": [],
    "transitions": [],
    "material_animations": list(materials.get("material_animations", [])),
}

new_tracks = [
    {
        "id": new_uuid(),
        "type": "video",
        "name": "视频",
        "segments": [
            {
                "id": new_uuid(),
                "material_id": "",  # 需要填入实际视频 material id
                "target_timerange": {"start": 0, "duration": int(15 * 1_000_000)},
                "source_timerange": {"start": 0, "duration": int(15 * 1_000_000)},
                "clip": {"transform": {"x": 0, "y": 0, "scale_x": 1.0, "scale_y": 1.0}, "flip": {}},
                "responsive_layout": {},
                "render_timerange": {},
                "enable_adjust_mask": False,
                "extra_material_refs": [],
            }
        ],
        "render_index": 0
    },
    {
        "id": new_uuid(),
        "type": "text",
        "name": "主字幕",
        "segments": [],
        "render_index": 1
    }
]

# 注入测试字幕
new_materials_map = {}
video_mat_id = new_uuid()
new_tracks[0]["segments"][0]["material_id"] = video_mat_id

# 添加视频 material（占位，实际替换时填真实路径）
new_materials["videos"].append({
    "id": video_mat_id,
    "name": "test_video.mp4",
    "path": r"F:\CLAUDE CODE\yanlvsucai\待剪辑1.mov",
    "duration": int(15 * 1_000_000),
    "type": "video"
})

# 注入字幕
for sent in test_sentences:
    # 判断是否有关键词 → 用特效字样式
    is_keyword = any(kw in sent["text"] for kw in ["赔偿", "双倍", "维权", "燕律"])
    gene = highlight_gene if is_keyword else body_gene
    
    new_seg = clone_text_segment(gene, sent["text"], sent["start"], sent["duration"], new_materials_map)
    new_tracks[1]["segments"].append(new_seg)

new_materials["texts"] = list(new_materials_map.values())

# 完整的 draft_content
draft_content = {
    "new_version": template.get("new_version", "140.0.0"),
    "duration": int(15 * 1_000_000),
    "canvas_config": {
        "height": canvas.get("height", 1920),
        "ratio": canvas.get("ratio", "9:16"),
        "width": canvas.get("width", 1080)
    },
    "tracks": new_tracks,
    "materials": new_materials,
}

# ═══════════════════════════════════════════════════════════════
# 5. 保存测试草稿
# ═══════════════════════════════════════════════════════════════
test_draft_name = f"[POC测试]字幕克隆验证_{datetime.datetime.now().strftime('%m%d_%H%M')}"
test_draft_path = os.path.join(OUTPUT_DRAFT_ROOT, test_draft_name)

os.makedirs(test_draft_path, exist_ok=True)

# 保存 draft_content.json
draft_content_path = os.path.join(test_draft_path, "draft_content.json")
with open(draft_content_path, 'w', encoding='utf-8') as f:
    json.dump(draft_content, f, ensure_ascii=False, indent=2)

# 保存 draft_meta_info.json（剪映必需）
meta_info = {
    "draft_id": str(uuid.uuid4()).upper(),
    "name": test_draft_name,
    "description": "",
    "create_time": int(datetime.datetime.now().timestamp() * 1000),
    "modify_time": int(datetime.datetime.now().timestamp() * 1000),
    "duration": int(15 * 1_000_000),
    "draft_type": 2,
    "canvas_config": {
        "height": canvas.get("height", 1920),
        "ratio": canvas.get("ratio", "9:16"),
        "width": canvas.get("width", 1080)
    },
    "video_language": "zh",
    "platform": "win32",
    "ver": "1.0"
}

meta_info_path = os.path.join(test_draft_path, "draft_meta_info.json")
with open(meta_info_path, 'w', encoding='utf-8') as f:
    json.dump(meta_info, f, ensure_ascii=False, indent=2)

print(f"\n✅ POC 测试草稿已生成!")
print(f"   路径: {test_draft_path}")
print(f"   字幕数: {len(test_sentences)}")
print(f"   特效字: {sum(1 for s in test_sentences if any(kw in s['text'] for kw in ['赔偿','双倍','维权','燕律']))} 个")
print(f"   正文字: {sum(1 for s in test_sentences if not any(kw in s['text'] for kw in ['赔偿','双倍','维权','燕律']))} 个")

print(f"\n📋 请用剪映打开以下草稿验证效果:")
print(f"   {test_draft_path}")
print(f"\n预期效果：")
print(f"   - 字幕样式（颜色、描边、位置、字号）应与模板完全一致")
print(f"   - 关键词（赔偿/双倍/维权/燕律）应使用特效字样式")
print(f"   - 字幕应出现在竖屏 9:16 画面下方")
