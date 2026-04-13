"""检查 JyWrapper 创建的字幕 segment 的实际结构"""
import sys
import os
import json

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

PROJECT_ROOT = r"F:\CLAUDE CODE\VideoClipMaster"
SKILL_ROOT = os.path.join(PROJECT_ROOT, ".agent", "skills", "jianying-editor", "scripts")
sys.path.insert(0, SKILL_ROOT)

OUTPUT = []
def log(msg):
    OUTPUT.append(str(msg))

log("Testing JyWrapper segment structure...")

try:
    from jy_wrapper import JyProject
    import pyJianYingDraft as draft_mod
    
    # 创建测试项目
    project = JyProject(
        f"[DEBUG]segment_test",
        width=1080,
        height=1920,
        overwrite=True,
        drafts_root=r"D:\Program Files (x86)\JianyingPro Drafts"
    )
    
    # 添加一个字幕
    seg = project.add_text_simple(
        text="测试字幕内容",
        start_time="1s",
        duration="3s",
        track_name="测试字幕"
    )
    
    log(f"Segment type: {type(seg)}")
    log(f"Segment dir: {[x for x in dir(seg) if not x.startswith('_')]}")
    
    # 检查所有属性
    for attr in dir(seg):
        if not attr.startswith('_'):
            try:
                val = getattr(seg, attr)
                if not callable(val):
                    log(f"  {attr}: {repr(val)[:80]}")
            except:
                pass
    
    project.save()
    
    # 读取 draft_content.json 看实际 ID
    dc_path = os.path.join(project.draft_dir, "draft_content.json")
    with open(dc_path, 'r', encoding='utf-8') as f:
        dc = json.load(f)
    
    log("")
    log(f"Draft path: {project.draft_dir}")
    log(f"Tracks: {len(dc.get('tracks', []))}")
    
    for track in dc.get('tracks', []):
        if track.get('type') == 'text':
            log(f"Text track: {track['name']} | segments={len(track.get('segments', []))}")
            for s in track.get('segments', []):
                log(f"  Segment: id={s['id']} | material_id={s['material_id']}")
    
    mats = dc.get('materials', {}).get('texts', [])
    log(f"Text materials: {len(mats)}")
    for m in mats:
        content = m.get('content', '')
        log(f"  Mat: id={m['id']} | content={repr(content)[:60]}")
    
except Exception as e:
    import traceback
    log(f"ERROR: {e}")
    log(traceback.format_exc())

with open('plans/jy_segment_debug.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(OUTPUT))
print("Done")
