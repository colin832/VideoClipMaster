"""
Phase 1 POC v5: 极度保守策略
原则：
  1. 复制完整模板目录（包括所有资源文件：音频、贴纸、动效等）
  2. 只替换 template.json.bak 中的字幕文本内容
  3. 不修改任何时间轴、轨道结构、ID、样式
  4. 不改变任何其他内容

目标：验证剪映能否正确处理 rich text JSON 中的 from/to 索引与新文本不匹配的情况
"""

import json
import os
import sys
import shutil
import datetime

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

TEMPLATE_DIR = r"F:\CLAUDE CODE\yanlvsucai\燕律_工程模板"
OUTPUT_DRAFT_ROOT = r"D:\Program Files (x86)\JianyingPro Drafts"
DRAFT_NAME = f"[POC验证]字幕替换v5_{datetime.datetime.now().strftime('%m%d_%H%M')}"

print("=" * 60)
print("Phase 1 POC v5: 极度保守策略")
print("=" * 60)

# ═══════════════════════════════════════════════════════════════
# 1. 复制完整模板目录
# ═══════════════════════════════════════════════════════════════
print("\n[Step 1] 复制完整模板目录...")
draft_path = os.path.join(OUTPUT_DRAFT_ROOT, DRAFT_NAME)

if os.path.exists(draft_path):
    shutil.rmtree(draft_path)
shutil.copytree(TEMPLATE_DIR, draft_path)
print(f"  ✅ 已复制到: {draft_path}")

# ═══════════════════════════════════════════════════════════════
# 2. 加载 template.json.bak（唯一需要修改的文件）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 2] 加载 template.json.bak...")

template_bak_path = os.path.join(draft_path, "template.json.bak")
with open(template_bak_path, 'r', encoding='utf-8') as f:
    draft = json.load(f)

print(f"  ✅ 加载成功: {len(draft)} 个顶层字段")

# ═══════════════════════════════════════════════════════════════
# 3. 分析字幕轨道（不修改，只分析）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 3] 分析字幕轨道...")

text_mats = draft["materials"].get("texts", [])
text_tracks = [t for t in draft["tracks"] if t["type"] == "text"]

print(f"  text materials: {len(text_mats)}")
print(f"  text tracks: {len(text_tracks)}")

# 建立 id -> material 映射
mat_map = {m["id"]: m for m in text_mats}

# 找到有混合色 styles 的字幕（有 from/to 索引的）
mixed_color_mats = []
for m in text_mats:
    content_str = m.get("content", "")
    if content_str.startswith("{"):
        try:
            obj = json.loads(content_str)
            if len(obj.get("styles", [])) > 1:
                mixed_color_mats.append((m, obj))
        except:
            pass

print(f"  混合色 materials: {len(mixed_color_mats)}")

# ═══════════════════════════════════════════════════════════════
# 4. 准备新的字幕内容（使用关键词变色）
# ═══════════════════════════════════════════════════════════════
print("\n[Step 4] 准备新字幕内容...")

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

def build_rich_text(text):
    """构建剪映 rich text JSON（匹配模板格式）"""
    # 为每个字符分配颜色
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
    
    # 合并相邻同色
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
    
    return json.dumps({"text": text, "styles": styles}, ensure_ascii=False)

# 测试字幕内容
test_texts = [
    "用人单位未签劳动合同，可以主张双倍工资赔偿",
    "一旦被认定为合同诈骗罪，性质就彻底变了",
    "诈骗罪的构成需要满足四个要件",
    "罗某因违法分包被刑事拘留",
]

# ═══════════════════════════════════════════════════════════════
# 5. 核心替换：只替换 text materials 的 content 字段
# ═══════════════════════════════════════════════════════════════
print("\n[Step 5] 替换字幕内容（只改 content，不动任何其他字段）...")

replaced = 0
for i, m in enumerate(text_mats):
    if i < len(test_texts):
        # 用新文本替换 content
        new_content = build_rich_text(test_texts[i])
        old_content_preview = m.get("content", "")[:60] if isinstance(m.get("content"), str) else str(m.get("content"))[:60]
        m["content"] = new_content
        replaced += 1
        print(f"  [{i+1}] 替换: '{old_content_preview}' -> '{test_texts[i][:40]}'")

print(f"  ✅ 共替换 {replaced} 个字幕 materials")

# ═══════════════════════════════════════════════════════════════
# 6. 保存修改后的文件
# ═══════════════════════════════════════════════════════════════
print("\n[Step 6] 保存修改后的文件...")

# 写回 template.json.bak
with open(template_bak_path, 'w', encoding='utf-8') as f:
    json.dump(draft, f, ensure_ascii=False, indent=2)
print(f"  ✅ template.json.bak 已保存 ({os.path.getsize(template_bak_path)//1024}KB)")

# 同时更新 draft_content.json（如果存在）
draft_content_path = os.path.join(draft_path, "draft_content.json")
if os.path.exists(draft_content_path):
    # 读取 draft_content.json（可能是加密的）
    with open(draft_content_path, 'r', encoding='utf-8', errors='replace') as f:
        raw = f.read(100)
    if raw.startswith('342ablME'):
        print("  ⚠️ draft_content.json 已加密，无法同步更新（不影响验证）")
    else:
        # 尝试解析并同步
        try:
            with open(draft_content_path, 'r', encoding='utf-8') as f:
                dc = json.load(f)
            # 同步替换 text materials
            dc_mats = dc.get("materials", {}).get("texts", [])
            for i, m in enumerate(dc_mats):
                if i < len(test_texts):
                    m["content"] = build_rich_text(test_texts[i])
            with open(draft_content_path, 'w', encoding='utf-8') as f:
                json.dump(dc, f, ensure_ascii=False, indent=2)
            print("  ✅ draft_content.json 也已同步更新")
        except Exception as e:
            print(f"  ⚠️ draft_content.json 同步失败: {e}")
else:
    print("  ⚠️ draft_content.json 不存在")

# ═══════════════════════════════════════════════════════════════
# 7. 保存 README
# ═══════════════════════════════════════════════════════════════
readme_path = os.path.join(draft_path, "README_v5.txt")
with open(readme_path, 'w', encoding='utf-8') as f:
    f.write(f"""=== POC v5 说明 ===

策略：极度保守 - 只替换字幕文本内容，不动任何其他内容

替换的字幕（前 {replaced} 个）：
""")
    for i, t in enumerate(test_texts):
        keywords = [kw for kw in KEYWORD_COLORS if kw in t]
        f.write(f"  [{i+1}] '{t}' | 关键词: {keywords}\n")
    f.write(f"""
验证目标：
  - 检查字幕文字是否正确替换
  - 检查关键词（赔偿/双倍/合同/诈骗/违法）是否变色
  - 如果 from/to 索引与新文本不匹配，观察剪映的处理行为

关键：这个版本的 from/to 索引是针对新文本重新计算的，应该完全匹配
""")

print(f"\n{'=' * 60}")
print(f"✅ v5 草稿已生成!")
print(f"   路径: {draft_path}")
print(f"{'=' * 60}")
print(f"\n验证重点：")
print(f"  1. 字幕文字是否正确显示新文本")
print(f"  2. 关键词（赔偿/双倍/诈骗/合同/违法）是否变色")
print(f"  3. 如果只有部分文字变色，说明 from/to 索引在新文本上有偏移")
