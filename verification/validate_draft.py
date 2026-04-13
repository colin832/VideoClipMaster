"""诊断草稿 JSON 格式问题"""
import json
import os

OUTPUT = []

def log(msg):
    OUTPUT.append(str(msg))

# 读取生成的草稿
draft_path = r'D:\Program Files (x86)\JianyingPro Drafts\[POC验证]富文本字幕_0412_1833'
content_path = os.path.join(draft_path, 'draft_content.json')

log(f"Draft path exists: {os.path.exists(draft_path)}")
log(f"Content path exists: {os.path.exists(content_path)}")

try:
    with open(content_path, 'r', encoding='utf-8') as f:
        content = json.load(f)
    log("Content loaded OK")
    log(f"Top-level keys: {list(content.keys())}")
    log(f"Duration: {content.get('duration')}")
    log(f"Canvas: {content.get('canvas_config')}")
    for t in content.get('tracks', []):
        log(f"  {t['type']} | {t['name']} | segs={len(t.get('segments',[]))}")
    mats = content.get('materials', {})
    log(f"Materials keys: {list(mats.keys())}")
    texts = mats.get('texts', [])
    log(f"Texts: {len(texts)}")
    if texts:
        t0 = texts[0]
        log(f"First text keys: {list(t0.keys())}")
        content_str = t0.get('content', '')
        log(f"Content type: {type(content_str)}")
        log(f"Content starts with brace: {content_str.startswith('{')}")
        if content_str.startswith('{'):
            try:
                obj = json.loads(content_str)
                log(f"Parsed OK: text={repr(obj.get('text','')[:50])} styles={len(obj.get('styles',[]))}")
            except Exception as e:
                log(f"Parse error: {e}")
except Exception as e:
    log(f"ERROR: {e}")
    import traceback
    log(traceback.format_exc())

# 对比原始模板
log("")
log("=== TEMPLATE COMPARISON ===")
try:
    with open(r'F:\CLAUDE CODE\yanlvsucai\燕律_工程模板\template.json.bak', 'r', encoding='utf-8') as f:
        tmpl = json.load(f)
    log(f"Template keys: {list(tmpl.keys())}")
    tmpl_mats = tmpl.get('materials', {})
    log(f"Template materials keys: {list(tmpl_mats.keys())}")
    # 检查是否有 tracks.segments.segment_target_timerange 等关键字段
    for ti, track in enumerate(tmpl.get('tracks', [])[:3]):
        log(f"Track {ti}: {track['type']} | {track['name']}")
        for si, seg in enumerate(track.get('segments', [])[:2]):
            log(f"  Seg {si} keys: {list(seg.keys())}")
            if si == 0:
                mat_id = seg.get('material_id','')
                if mat_id in tmpl_mats.get('texts', []):
                    log(f"    Text material keys: {list(tmpl_mats['texts'][[m['id'] for m in tmpl_mats['texts']].index(mat_id)].keys())}")
except Exception as e:
    log(f"Template ERROR: {e}")

with open('plans/draft_validation.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(OUTPUT))
print("Done")
