"""检查 v7 生成的 draft_content.json"""
import json
import os

OUTPUT = []
def log(msg):
    OUTPUT.append(str(msg))

DRAFT_PATH = r"D:\Program Files (x86)\JianyingPro Drafts\[POC验证]字幕变色v7_0412_1851"
CONTENT_PATH = os.path.join(DRAFT_PATH, "draft_content.json")

log(f"File exists: {os.path.exists(CONTENT_PATH)}")
log(f"Size: {os.path.getsize(CONTENT_PATH)} bytes")

with open(CONTENT_PATH, 'r', encoding='utf-8') as f:
    content = f.read()

# 检查是否是有效的 JSON
try:
    dc = json.loads(content)
    log("JSON 解析: OK")
    log(f"Top-level keys: {list(dc.keys())}")
except json.JSONDecodeError as e:
    log(f"JSON 解析 ERROR: {e}")
    # 找出错误位置
    lines = content.split('\n')
    for i, line in enumerate(lines):
        try:
            json.loads(line)
        except:
            log(f"Error near line {i+1}: {line[:100]}")
            break

# 检查 text materials
if 'dc' in dir():
    mats = dc.get('materials', {}).get('texts', [])
    log(f"Text materials: {len(mats)}")
    for i, m in enumerate(mats[:2]):
        log(f"\nText material {i}:")
        for k, v in sorted(m.items()):
            log(f"  {k}: {repr(v)[:100]}")

# 检查 tracks
if 'dc' in dir():
    tracks = dc.get('tracks', [])
    log(f"\nTracks: {len(tracks)}")
    for t in tracks:
        if t.get('type') == 'text':
            log(f"Text track: {t.get('name')}")
            for s in t.get('segments', []):
                log(f"  Seg: id={s.get('id','')[:20]} mat={s.get('material_id','')[:20]}")

# 对比：模板中的 text material 格式
log("\n\n=== 模板 text material 格式对比 ===")
TEMPLATE_PATH = r"F:\CLAUDE CODE\yanlvsucai\燕律_工程模板\template.json.bak"
with open(TEMPLATE_PATH, 'r', encoding='utf-8') as f:
    tmpl = json.load(f)
tmpl_texts = tmpl.get('materials', {}).get('texts', [])
if tmpl_texts:
    log(f"Template text material keys: {sorted(tmpl_texts[0].keys())}")
    log(f"Template text material sample:")
    for k, v in sorted(tmpl_texts[0].items()):
        log(f"  {k}: {repr(v)[:100]}")

# 检查JyWrapper生成的v7的text material keys
if 'dc' in dir():
    mats = dc.get('materials', {}).get('texts', [])
    if mats:
        log(f"\nV7 text material keys: {sorted(mats[0].keys())}")

with open('plans/v7_draft_inspection.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(OUTPUT))
print("Done")
