"""
Phase 1 POC v7 FINAL: JyWrapper 创建 + 直接 JSON 修改
修复：使用正确的属性名 segment_id 和 material_id
"""

import sys
import os
import json
import datetime

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

PROJECT_ROOT = r"F:\CLAUDE CODE\VideoClipMaster"
SKILL_ROOT = os.path.join(PROJECT_ROOT, ".agent", "skills", "jianying-editor", "scripts")
sys.path.insert(0, SKILL_ROOT)

print("=" * 60)
print("Phase 1 POC v7 FINAL")
print("=" * 60)

from jy_wrapper import JyProject

DRAFT_NAME = f"[POC验证]字幕变色v7_{datetime.datetime.now().strftime('%m%d_%H%M')}"

# ═══════════════════════════════════════════════════════════════
# 1. 创建工程
# ═══════════════════════════════════════════════════════════════
print("\n[Step 1] 创建工程...")
project = JyProject(
    DRAFT_NAME,
    width=1080,
    height=1920,
    overwrite=True,
    drafts_root=r"D:\Program Files (x86)\JianyingPro Drafts"
)
print(f"  ✅ {project.name}")

# ═══════════════════════════════════════════════════════════════
# 2. 添加字幕（占位）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 2] 添加字幕占位...")

def hex_to_rgb_floats(h):
    h = h.lstrip('#')
    if len(h) == 6:
        return [round(int(h[i:i+2], 16)/255.0, 4) for i in (0, 2, 4)]
    return [1.0, 1.0, 1.0]

KEYWORD_COLORS = {
    "律师": "#ffde00", "赔偿": "#ffde00", "双倍": "#ffde00",
    "合同": "#fdff48", "诈骗": "#dd0000", "违法": "#ffde00",
    "刑事": "#ffde00", "维权": "#ffde00", "非法": "#ffde00",
}

test_sentences = [
    {"text": "用人单位未签劳动合同，可以主张双倍工资赔偿", "start": 1.0, "duration": 9.0},
    {"text": "一旦被认定为合同诈骗罪，性质就彻底变了", "start": 12.0, "duration": 8.0},
    {"text": "诈骗罪的构成需要满足四个要件", "start": 22.0, "duration": 7.0},
    {"text": "罗某因违法分包被刑事拘留", "start": 31.0, "duration": 6.0},
]

segment_records = []
for s in test_sentences:
    seg = project.add_text_simple(
        text=s["text"],
        start_time=s["start"],
        duration=s["duration"],
        track_name="主字幕"
    )
    keywords = [kw for kw in KEYWORD_COLORS if kw in s["text"]]
    # 关键：使用 segment_id 和 material_id 属性！
    seg_id = seg.segment_id
    mat_id = seg.material_id
    segment_records.append({
        "segment_id": seg_id,
        "material_id": mat_id,
        "text": s["text"],
        "start": s["start"],
        "duration": s["duration"],
        "keywords": keywords
    })
    print(f"  ✅ [{s['start']}s] '{s['text'][:40]}'")
    print(f"       seg_id={seg_id[:20]}... mat_id={mat_id[:20]}... keywords={keywords}")

# ═══════════════════════════════════════════════════════════════
# 3. 保存
# ═══════════════════════════════════════════════════════════════
print("\n[Step 3] 保存...")
result = project.save()
print(f"  ✅ {result}")

# ═══════════════════════════════════════════════════════════════
# 4. 修改 JSON（注入 rich text）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 4] 修改 JSON（注入关键词变色）...")

draft_path = project.draft_dir
dc_path = os.path.join(draft_path, "draft_content.json")

with open(dc_path, 'r', encoding='utf-8') as f:
    dc = json.load(f)

text_mats = dc["materials"].get("texts", [])
# 建立 mat_id -> material 映射
mat_map = {m["id"]: m for m in text_mats}

replaced = 0
for rec in segment_records:
    mat_id = rec["material_id"]
    text = rec["text"]
    
    if mat_id in mat_map:
        # 构建 rich text
        char_colors = ["#ffffff"] * len(text)
        for kw in sorted(KEYWORD_COLORS.keys(), key=len, reverse=True):
            kw_len = len(kw)
            i = 0
            while i <= len(text) - kw_len:
                if text[i:i+kw_len] == kw:
                    for j in range(i, i+kw_len):
                        char_colors[j] = KEYWORD_COLORS[kw]
                    i += kw_len
                else:
                    i += 1
        
        styles = []
        i = 0
        while i < len(text):
            color = char_colors[i]
            start = i
            while i < len(text) and char_colors[i] == color:
                i += 1
            styles.append({
                "fill": {
                    "content": {
                        "render_type": "solid",
                        "solid": {
                            "color": hex_to_rgb_floats(color)
                        }
                    }
                },
                "from": start,
                "to": i
            })
        
        rich_content = json.dumps({"text": text, "styles": styles}, ensure_ascii=False)
        mat_map[mat_id]["content"] = rich_content
        replaced += 1
        print(f"  ✅ '{text[:40]}' | {len(styles)} styles | keywords={rec['keywords']}")
    else:
        print(f"  ⚠️ mat_id={mat_id[:20]}... not found in materials")

print(f"  共替换 {replaced} 个字幕 materials")

# ═══════════════════════════════════════════════════════════════
# 5. 写回
# ═══════════════════════════════════════════════════════════════
print("\n[Step 5] 写回 JSON...")
with open(dc_path, 'w', encoding='utf-8') as f:
    json.dump(dc, f, ensure_ascii=False, indent=2)
print(f"  ✅ {os.path.getsize(dc_path)//1024}KB")

# 验证
with open(dc_path, 'r', encoding='utf-8') as f:
    v = json.load(f)
for m in v["materials"].get("texts", [])[:4]:
    content = m.get("content", "")
    if isinstance(content, str) and content.startswith("{"):
        obj = json.loads(content)
        s_list = obj.get("styles", [])
        print(f"  '{obj['text'][:40]}' | {len(s_list)} styles")
        for s in s_list[:3]:
            c = s.get("fill",{}).get("content",{}).get("solid",{}).get("color",[])
            if c:
                h = f"#{int(c[0]*255):02x}{int(c[1]*255):02x}{int(c[2]*255):02x}"
                print(f"    from={s.get('from')} to={s.get('to')} {h}")

print(f"\n{'=' * 60}")
print(f"✅ v7 FINAL 生成完毕!")
print(f"   草稿名: {DRAFT_NAME}")
print(f"   路径: {draft_path}")
print(f"{'=' * 60}")
print(f"\n请在剪映中打开此草稿，验证字幕变色效果。")
