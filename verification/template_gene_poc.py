"""
Phase 1 POC 增强版：完整实现富文本字幕克隆
关键发现：
  - 所有49个文字材质都使用 rich text JSON 格式: {"text":"...","styles":[...]}
  - styles 数组的每个条目定义了文字颜色: styles[].fill.content.solid.color (RGB浮点数组)
  - 颜色汇总: #ffffff(白), #ffde00(黄), #dd0000(红), #fdff48(亮黄), #000000(黑), 渐变
  - 字幕片段不是"整句单色"，而是同一字幕块内的不同文字有不同的颜色
  - border 宽度: body=0.08, title=0

验证目标：
  生成一个剪映可打开的草稿，字幕使用模板富文本格式，
  包含白色正文+黄色关键词变色效果，与甲方规范一致
"""

import json
import os
import sys
import uuid
import copy
import datetime

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

TEMPLATE_PATH = r"F:\CLAUDE CODE\yanlvsucai\燕律_工程模板\template.json.bak"
OUTPUT_DRAFT_ROOT = r"D:\Program Files (x86)\JianyingPro Drafts"

print("=" * 60)
print("Phase 1 POC: 富文本字幕克隆验证")
print("=" * 60)

# ═══════════════════════════════════════════════════════════════
# 1. 加载模板并建立富文本基因库
# ═══════════════════════════════════════════════════════════════
with open(TEMPLATE_PATH, 'r', encoding='utf-8') as f:
    template = json.load(f)

canvas = template.get("canvas_config", {})
materials = template.get("materials", {})
all_texts = {m["id"]: m for m in materials.get("texts", [])}
all_animations = {m["id"]: m for m in materials.get("material_animations", [])}

def rgb_to_hex(rgb_list):
    if isinstance(rgb_list, list) and len(rgb_list) >= 3:
        return f"#{int(rgb_list[0]*255):02x}{int(rgb_list[1]*255):02x}{int(rgb_list[2]*255):02x}"
    return "#ffffff"

def parse_rich_text(content_str):
    """解析剪映富文本 JSON，返回 (纯文本, styles数组)"""
    if not content_str.startswith('{'):
        return content_str, []
    try:
        obj = json.loads(content_str)
        text = obj.get('text', '')
        styles = obj.get('styles', [])
        parsed_styles = []
        for s in styles:
            fill = s.get('fill', {})
            content = fill.get('content', {})
            render_type = content.get('render_type', 'solid')
            if render_type == 'solid':
                color_arr = content.get('solid', {}).get('color', [])
                parsed_styles.append({
                    'from': s.get('from', 0),
                    'to': s.get('to', len(text)),
                    'color': rgb_to_hex(color_arr)
                })
            elif render_type == 'gradient':
                g = content.get('gradient', {})
                parsed_styles.append({
                    'from': s.get('from', 0),
                    'to': s.get('to', len(text)),
                    'color': 'gradient',
                    'gradient': {
                        'angle': g.get('angle', 0),
                        'color': rgb_to_hex(g.get('color', [])),
                        'target_color': rgb_to_hex(g.get('target_color', []))
                    }
                })
        return text, parsed_styles
    except:
        return content_str, []

# 按颜色分类提取基因原型
gene_library = {
    "#ffffff": None,  # 白色正文基因
    "#ffde00": None,  # 黄色高亮基因
    "#dd0000": None,  # 红色高亮基因
    "#fdff48": None,  # 亮黄基因
    "#000000": None,  # 黑色基因
    "gradient": None, # 渐变基因
    "title": None,    # 标题基因 (燕律)
}

print(f"\n[Step 1] 建立富文本基因库...")
segments_by_track = {}
for track in template.get("tracks", []):
    if track.get("type") == "text":
        track_name = track.get("name", "")
        for seg in track.get("segments", []):
            mat_id = seg.get("material_id")
            if mat_id not in all_texts:
                continue
            text_mat = all_texts[mat_id]
            content_str = text_mat.get("content", "")
            pure_text, parsed_styles = parse_rich_text(content_str)
            
            if not parsed_styles:
                dominant_color = "#ffffff"
            else:
                # 取第一个style的颜色作为主要颜色
                dominant_color = parsed_styles[0].get("color", "#ffffff")
            
            clip_settings = seg.get("clip_settings", {})
            transform = clip_settings.get("transform", {})
            
            gene_entry = {
                "material": copy.deepcopy(text_mat),
                "segment": copy.deepcopy(seg),
                "pure_text": pure_text,
                "parsed_styles": parsed_styles,
                "dominant_color": dominant_color,
                "border_color": text_mat.get("border_color", ""),
                "border_width": text_mat.get("border_width", 0),
                "font_size": text_mat.get("font_size", 10),
                "track_name": track_name,
                "transform_x": transform.get("x", 0),
                "transform_y": transform.get("y", 0),
                "anim_refs": seg.get("extra_material_refs", []),
            }
            
            # 优先保存
            if dominant_color in gene_library and gene_library[dominant_color] is None:
                gene_library[dominant_color] = gene_entry
            elif dominant_color == "gradient" and gene_library["gradient"] is None:
                gene_library["gradient"] = gene_entry
            elif "燕律" in pure_text or "title" in track_name.lower():
                if gene_library["title"] is None:
                    gene_library["title"] = gene_entry

print("  基因库:")
for color, gene in gene_library.items():
    if gene:
        print(f"    {color}: '{gene['pure_text'][:30]}' | border={gene['border_color']} w={gene['border_width']:.3f} | fs={gene['font_size']:.1f}")

# ═══════════════════════════════════════════════════════════════
# 2. 构建富文本内容生成器
# ═══════════════════════════════════════════════════════════════
def build_rich_text_json(text, styles_hex):
    """
    给定纯文本和每个字符的颜色数组，构建剪映富文本 JSON
    styles_hex: list of color strings like '#ffde00' for each character
    """
    if not styles_hex:
        # 无颜色，返回简单格式
        return text
    
    # 合并相邻同色字符，生成 styles 数组
    segments = []
    current_color = None
    current_start = 0
    
    for i, c in enumerate(styles_hex):
        if c != current_color:
            if current_color is not None:
                segments.append({
                    "fill": {
                        "content": {
                            "render_type": "solid",
                            "solid": {
                                "color": hex_to_rgb(current_color)
                            }
                        }
                    }
                })
            current_color = c
            current_start = i
    
    # 添加最后一个segment
    if current_color is not None:
        segments.append({
            "fill": {
                "content": {
                    "render_type": "solid",
                    "solid": {
                        "color": hex_to_rgb(current_color)
                    }
                }
            }
        })
    
    # 重新计算 from/to
    styled_result = []
    current_color = None
    char_index = 0
    for i, c in enumerate(styles_hex):
        if c != current_color:
            if current_color is not None:
                # 关闭前一个style
                prev = styled_result[-1]
                prev['to'] = i
            current_color = c
            styled_result.append({
                "fill": {
                    "content": {
                        "render_type": "solid",
                        "solid": {
                            "color": hex_to_rgb(current_color)
                        }
                    }
                }
            })
    if styled_result:
        styled_result[-1]['to'] = len(styles_hex)
    
    return json.dumps({
        "text": text,
        "styles": styled_result
    }, ensure_ascii=False)

def hex_to_rgb(hex_color):
    """#RRGGBB -> [R/255, G/255, B/255]"""
    hex_color = hex_color.lstrip('#')
    if len(hex_color) == 6:
        r = int(hex_color[0:2], 16) / 255.0
        g = int(hex_color[2:4], 16) / 255.0
        b = int(hex_color[4:6], 16) / 255.0
        return [round(r, 4), round(g, 4), round(b, 4)]
    return [1.0, 1.0, 1.0]

def build_styles_for_text(text, keyword_color_map):
    """
    根据关键词为每个字符分配颜色
    keyword_color_map: dict like {"赔偿": "#ffde00", "诈骗": "#dd0000"}
    """
    result = ["#ffffff"] * len(text)
    
    # 按长度降序匹配关键词
    sorted_kws = sorted(keyword_color_map.keys(), key=len, reverse=True)
    for kw, color in sorted_kws:
        idx = 0
        while True:
            pos = text.find(kw, idx)
            if pos == -1:
                break
            for i in range(pos, pos + len(kw)):
                result[i] = color
            idx = pos + 1
    
    return result

# ═══════════════════════════════════════════════════════════════
# 3. 生成测试字幕内容
# ═══════════════════════════════════════════════════════════════
print(f"\n[Step 2] 生成测试字幕内容...")

# 甲方规范中的关键词颜色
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
}

test_cases = [
    {
        "text": "用人单位未签劳动合同，劳动者可以主张双倍工资赔偿",
        "keywords": ["未签", "双倍", "赔偿"],
        "role": "body_with_highlight"
    },
    {
        "text": "一旦被认定为合同诈骗罪，事情的性质就彻底变了",
        "keywords": ["合同诈骗罪"],
        "role": "body_with_highlight"
    },
    {
        "text": "诈骗罪的构成需要满足四个要件",
        "keywords": ["诈骗罪"],
        "role": "body_with_highlight"
    },
    {
        "text": "罗某因违法分包被刑拘",
        "keywords": ["违法", "刑拘"],
        "role": "body_with_highlight"
    },
]

subtitle_items = []
current_time = 0.0
for tc in test_cases:
    text = tc["text"]
    styles_hex = build_styles_for_text(text, KEYWORD_COLORS)
    rich_content = build_rich_text_json(text, styles_hex)
    duration = max(len(text) * 0.3, 3.0)  # 粗略估计
    
    subtitle_items.append({
        "text": text,
        "rich_content": rich_content,
        "styles_hex": styles_hex,
        "start": current_time,
        "duration": duration,
        "keywords_found": [kw for kw in KEYWORD_COLORS if kw in text]
    })
    current_time += duration + 0.2  # 0.2s间隔

print(f"  生成 {len(subtitle_items)} 条字幕")
for item in subtitle_items:
    unique_colors = set(item["styles_hex"])
    print(f"    '{item['text'][:40]}'")
    print(f"      颜色: {sorted(unique_colors)} | 关键词: {item['keywords_found']}")

# ═══════════════════════════════════════════════════════════════
# 4. 构建 draft_content.json
# ═══════════════════════════════════════════════════════════════
print(f"\n[Step 3] 构建草稿 JSON...")

def new_uuid():
    return str(uuid.uuid4()).upper()

# 克隆白色正文基因作为基础
body_gene = gene_library.get("#ffffff") or gene_library.get("gradient") or gene_library.get("#000000")
title_gene = gene_library.get("title")

total_duration_us = int((current_time + 2.0) * 1_000_000)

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
        "segments": [{
            "id": new_uuid(),
            "material_id": "",  # 占位
            "target_timerange": {"start": 0, "duration": total_duration_us},
            "source_timerange": {"start": 0, "duration": total_duration_us},
            "clip": {"transform": {"x": 0, "y": 0, "scale_x": 1.0, "scale_y": 1.0}, "flip": {}},
            "responsive_layout": {},
            "render_timerange": {},
            "enable_adjust_mask": False,
            "extra_material_refs": [],
        }],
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

# 添加视频素材
video_mat_id = new_uuid()
new_tracks[0]["segments"][0]["material_id"] = video_mat_id
video_mat = {
    "id": video_mat_id,
    "name": "待剪辑1.mov",
    "path": r"F:\CLAUDE CODE\yanlvsucai\待剪辑1.mov",
    "duration": total_duration_us,
    "type": "video",
    "volume": 1.0,
    "bitrate_info": "",
    "media_recognize_type": 0,
    "is_muted": False,
    "has_audio": True
}
new_materials["videos"].append(video_mat)

# 添加字幕
for item in subtitle_items:
    start_us = int(item["start"] * 1_000_000)
    duration_us = int(item["duration"] * 1_000_000)
    mat_id = new_uuid()
    seg_id = new_uuid()
    
    # 构建 text material（使用富文本格式）
    text_mat = {
        "id": mat_id,
        "content": item["rich_content"],
        "font_id": body_gene["material"].get("font_id", "") if body_gene else "",
        "font_size": body_gene["material"].get("font_size", 10) if body_gene else 8.0,
        "font_color": "",
        "border_color": body_gene["border_color"] if body_gene else "#000000",
        "border_width": body_gene["border_width"] if body_gene else 0.08,
        "shadow": False,
        "shadow_color": "#000000",
        "shadow_alpha": 0,
        "shadow_angle": 0,
        "shadow_distance": 0,
        "shadow_smoothing": 0,
        "type": "text",
        "text_style": 0,
        "font_name": body_gene["material"].get("font_id", "") if body_gene else "",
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
    new_materials["texts"].append(text_mat)
    
    # 构建 segment
    seg = {
        "id": seg_id,
        "material_id": mat_id,
        "target_timerange": {"start": start_us, "duration": duration_us},
        "source_timerange": {"start": 0, "duration": duration_us},
        "clip": {
            "transform": {
                "x": body_gene.get("transform_x", 0) if body_gene else 0,
                "y": body_gene.get("transform_y", 0) if body_gene else 0,
                "scale_x": 1.0,
                "scale_y": 1.0,
                "rotation": 0
            },
            "flip": {}
        },
        "extra_material_refs": body_gene.get("anim_refs", [])[:] if body_gene else [],
        "responsive_layout": {},
        "render_timerange": {},
        "enable_adjust_mask": False,
    }
    new_tracks[1]["segments"].append(seg)

draft_content = {
    "new_version": template.get("new_version", "140.0.0"),
    "duration": total_duration_us,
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
print(f"\n[Step 4] 保存测试草稿...")

test_draft_name = f"[POC验证]富文本字幕_{datetime.datetime.now().strftime('%m%d_%H%M')}"
test_draft_path = os.path.join(OUTPUT_DRAFT_ROOT, test_draft_name)
os.makedirs(test_draft_path, exist_ok=True)

# 保存 draft_content.json
draft_content_path = os.path.join(test_draft_path, "draft_content.json")
with open(draft_content_path, 'w', encoding='utf-8') as f:
    json.dump(draft_content, f, ensure_ascii=False, indent=2)

# 保存 draft_meta_info.json
meta_info = {
    "draft_id": new_uuid(),
    "name": test_draft_name,
    "description": "",
    "create_time": int(datetime.datetime.now().timestamp() * 1000),
    "modify_time": int(datetime.datetime.now().timestamp() * 1000),
    "duration": total_duration_us,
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
meta_path = os.path.join(test_draft_path, "draft_meta_info.json")
with open(meta_path, 'w', encoding='utf-8') as f:
    json.dump(meta_info, f, ensure_ascii=False, indent=2)

# 写入预览信息
preview_path = os.path.join(test_draft_path, "README_验证说明.txt")
with open(preview_path, 'w', encoding='utf-8') as f:
    f.write(f"""=== POC 验证说明 ===

生成时间: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
草稿路径: {test_draft_path}

【验证步骤】
1. 打开剪映专业版
2. 点击"打开草稿" → 导航到上述路径
3. 确认草稿能正常打开，无报错

【预期效果】
- 竖屏 9:16 (1080x1920) 画面
- 字幕出现在画面下方
- "赔偿"、"双倍"、"合同诈骗罪"、"诈骗罪"、"违法" 等关键词显示为黄色/红色
- 其他文字显示为白色
- 字幕有黑色描边

【字幕颜色逻辑】
- 白色 #ffffff: 普通正文
- 黄色 #ffde00: 关键词高亮（律师、赔偿、双倍、合同、刑事、维权等）
- 红色 #dd0000: 严重关键词（诈骗）
- 亮黄 #fdff48: 合同相关

【测试字幕内容】
""")
    for item in subtitle_items:
        unique_colors = sorted(set(item["styles_hex"]))
        f.write(f"  [{item['start']:.1f}s] {item['text']}\n")
        f.write(f"           颜色: {unique_colors} | 关键词: {item['keywords_found']}\n")

print(f"\n{'=' * 60}")
print(f"✅ POC 草稿已生成!")
print(f"   路径: {test_draft_path}")
print(f"   字幕: {len(subtitle_items)} 条 (含富文本关键词变色)")
print(f"{'=' * 60}")
print(f"\n请用剪映打开该草稿验证字幕效果!")
print(f"预期: 关键词(赔偿/双倍/诈骗/合同等)显示黄色或红色，其余白色")
