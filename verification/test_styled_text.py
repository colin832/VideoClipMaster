"""测试 add_styled_text() 创建的材料结构"""
import sys
import os
import json
import time

PROJECT_ROOT = r"F:\CLAUDE CODE\VideoClipMaster"
SKILL_ROOT = os.path.join(PROJECT_ROOT, ".agent", "skills", "jianying-editor", "scripts")
sys.path.insert(0, SKILL_ROOT)

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

from jy_wrapper import JyProject

def run_test():
    """测试 add_styled_text"""
    timestamp = time.strftime("%m%d_%H%M")
    project_name = f"[测试]花字_{timestamp}"
    drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
    
    print("=== 测试 add_styled_text ===")
    
    project = JyProject(project_name, overwrite=True, drafts_root=drafts_root)
    print(f"项目创建成功")
    
    # 测试花字样式
    # 红色花字 ID (从 rules/text.md)
    style_id = "7351316503771368713"  # 红色花字1
    
    print(f"\n添加花字字幕...")
    try:
        seg = project.add_styled_text(
            text="这是一个测试文本",
            style_id=style_id,
            start_time="1s",
            duration="3s",
            track_name="主字幕",
        )
        print(f"花字添加成功")
        print(f"  segment_id: {getattr(seg, 'segment_id', 'N/A')}")
        print(f"  material_id: {getattr(seg, 'material_id', 'N/A')}")
    except Exception as e:
        print(f"花字添加失败: {e}")
        import traceback
        traceback.print_exc()
    
    # 检查 dumps() 内容
    print(f"\n=== dumps() 分析 ===")
    script = project.script
    dumped = script.dumps()
    data = json.loads(dumped)
    
    texts = data.get("materials", {}).get("texts", [])
    print(f"texts 数量: {len(texts)}")
    
    if texts:
        t = texts[0]
        print(f"字段数量: {len(t.keys())}")
        print(f"字段: {sorted(t.keys())}")
        print(f"content: {t.get('content', 'N/A')[:100]}")
        
        # 检查是否有 effectStyle 或其他花字特有字段
        for k, v in t.items():
            if 'effect' in k.lower() or 'style' in k.lower():
                print(f"  {k}: {v}")
    
    # 保存
    print(f"\n=== 保存 ===")
    try:
        result = project.save()
        print(f"保存成功: {result}")
    except Exception as e:
        print(f"保存失败: {e}")

if __name__ == "__main__":
    run_test()
