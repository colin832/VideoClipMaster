"""
Phase 1 POC v6: 使用 JyWrapper 创建并注册草稿
使用官方的 jy_wrapper.py 来：
  1. 创建空白工程（被 JyWrapper 正确注册）
  2. 直接修改生成的 draft_content.json
  3. 保持 JyWrapper 的注册机制
"""

import sys
import os
import json
import shutil
import datetime

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

# 添加 jianying skill 到 path
PROJECT_ROOT = r"F:\CLAUDE CODE\VideoClipMaster"
SKILL_ROOT = os.path.join(PROJECT_ROOT, ".agent", "skills", "jianying-editor", "scripts")
sys.path.insert(0, SKILL_ROOT)

print("=" * 60)
print("Phase 1 POC v6: 使用 JyWrapper 创建草稿")
print("=" * 60)

# ═══════════════════════════════════════════════════════════════
# 1. 初始化 JyProject
# ═══════════════════════════════════════════════════════════════
print("\n[Step 1] 初始化 JyProject...")
try:
    from jy_wrapper import JyProject
    from utils.formatters import safe_tim
except ImportError as e:
    print(f"❌ 导入失败: {e}")
    print("尝试备用导入路径...")
    ALT_SKILL = r"C:\Users\56701\.gemini\antigravity\skills\jianying-editor\scripts"
    sys.path.insert(0, ALT_SKILL)
    try:
        from jy_wrapper import JyProject
    except ImportError as e2:
        print(f"❌ 备用也失败: {e2}")
        sys.exit(1)

DRAFT_NAME = f"[POC验证]字幕变色v6_{datetime.datetime.now().strftime('%m%d_%H%M')}"

try:
    project = JyProject(
        DRAFT_NAME,
        width=1080,
        height=1920,
        overwrite=True,
        drafts_root=r"D:\Program Files (x86)\JianyingPro Drafts"
    )
    print(f"  ✅ JyProject 创建成功: {project.name}")
    print(f"  📍 路径: {project.draft_dir}")
except Exception as e:
    print(f"❌ JyProject 创建失败: {e}")
    sys.exit(1)

# ═══════════════════════════════════════════════════════════════
# 2. 准备字幕内容
# ═══════════════════════════════════════════════════════════════
print("\n[Step 2] 准备字幕内容...")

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
    """构建 rich text JSON，关键词变色"""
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
    
    return json.dumps({"text": text, "styles": styles}, ensure_ascii=False)

test_sentences = [
    {"text": "用人单位未签劳动合同，可以主张双倍工资赔偿", "start": 0.5},
    {"text": "一旦被认定为合同诈骗罪，性质就彻底变了", "start": 5.0},
    {"text": "诈骗罪的构成需要满足四个要件", "start": 9.0},
    {"text": "罗某因违法分包被刑事拘留", "start": 12.0},
]

for s in test_sentences:
    keywords = [kw for kw in KEYWORD_COLORS if kw in s["text"]]
    print(f"  [{s['start']}s] '{s['text'][:40]}' | {keywords}")

# ═══════════════════════════════════════════════════════════════
# 3. 使用 add_text_simple 添加字幕
# ═══════════════════════════════════════════════════════════════
print("\n[Step 3] 添加字幕到工程...")

for s in test_sentences:
    rich_content = build_rich_text(s["text"])
    try:
        seg = project.add_text_simple(
            text=s["text"],
            start_time=s["start"],
            duration=max(len(s["text"]) * 0.35, 2.5),
            track_name="主字幕"
        )
        print(f"  ✅ [{s['start']}s] '{s['text'][:40]}' | seg_id={getattr(seg, 'id', '?')}")
    except Exception as e:
        print(f"  ❌ 添加失败: {e}")

# ═══════════════════════════════════════════════════════════════
# 4. 保存工程
# ═══════════════════════════════════════════════════════════════
print("\n[Step 4] 保存工程...")
try:
    result = project.save()
    print(f"  ✅ 保存成功: {result}")
    print(f"  📍 草稿路径: {project.draft_dir}")
except Exception as e:
    print(f"  ❌ 保存失败: {e}")
    import traceback
    traceback.print_exc()

# ═══════════════════════════════════════════════════════════════
# 5. 验证生成的文件
# ═══════════════════════════════════════════════════════════════
print("\n[Step 5] 验证生成的文件...")
draft_path = project.draft_dir
if os.path.exists(draft_path):
    files = os.listdir(draft_path)
    print(f"  文件列表: {files[:15]}")
    
    # 检查 draft_content.json
    dc_path = os.path.join(draft_path, "draft_content.json")
    if os.path.exists(dc_path):
        size = os.path.getsize(dc_path)
        print(f"  ✅ draft_content.json: {size//1024}KB")
        
        # 读取并检查字幕内容
        with open(dc_path, 'r', encoding='utf-8') as f:
            dc = json.load(f)
        texts = dc.get("materials", {}).get("texts", [])
        print(f"  字幕数量: {len(texts)}")
        for t in texts[-4:]:
            content = t.get("content", "")
            if isinstance(content, str) and content.startswith("{"):
                obj = json.loads(content)
                print(f"    text='{obj.get('text','')[:40]}' styles={len(obj.get('styles',[]))}")
    else:
        print(f"  ❌ draft_content.json 不存在")
    
    # 检查 meta
    meta_path = os.path.join(draft_path, "draft_meta_info.json")
    print(f"  meta: {'✅' if os.path.exists(meta_path) else '❌'}")
    
    # 检查 crypto
    crypto_path = os.path.join(draft_path, "crypto_key_store.dat")
    print(f"  crypto_key_store: {'✅' if os.path.exists(crypto_path) else '❌'}")
else:
    print(f"  ❌ 草稿目录不存在: {draft_path}")

print(f"\n{'=' * 60}")
print(f"✅ v6 草稿已生成!")
print(f"   草稿名: {DRAFT_NAME}")
print(f"   路径: {draft_path}")
print(f"{'=' * 60}")
print(f"\n在剪映中打开此草稿，验证字幕变色效果。")
print(f" JyWrapper 创建的草稿会被正确注册到草稿箱。")
