"""查看剪映草稿目录结构"""
import os

OUTPUT = []

def log(msg):
    OUTPUT.append(str(msg))

DRAFTS_ROOT = r"D:\Program Files (x86)\JianyingPro Drafts"

log(f"Drafts root exists: {os.path.exists(DRAFTS_ROOT)}")

if os.path.exists(DRAFTS_ROOT):
    items = os.listdir(DRAFTS_ROOT)
    log(f"Items in drafts root: {len(items)}")
    
    # 显示前20个条目
    for item in sorted(items)[:20]:
        item_path = os.path.join(DRAFTS_ROOT, item)
        if os.path.isdir(item_path):
            # 检查是否有 draft_meta_info.json
            has_meta = os.path.exists(os.path.join(item_path, "draft_meta_info.json"))
            has_content = os.path.exists(os.path.join(item_path, "draft_content.json"))
            log(f"  [DIR] {item[:60]} | meta={has_meta} content={has_content}")
        else:
            log(f"  [FILE] {item[:60]}")
    
    # 也检查我们的 POC 草稿
    poc_items = [i for i in items if "POC" in i or "字幕" in i]
    if poc_items:
        log(f"\nPOC drafts found:")
        for item in poc_items:
            item_path = os.path.join(DRAFTS_ROOT, item)
            log(f"  {item}")
            if os.path.isdir(item_path):
                sub_items = os.listdir(item_path)
                log(f"    Contents: {sub_items[:10]}")

with open('plans/drafts_structure.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(OUTPUT))
print("Done")
