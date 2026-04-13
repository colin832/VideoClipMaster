"""探索 script.materials.texts 的内部结构"""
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

def run_inspect():
    """探索 text material 的内部结构"""
    timestamp = time.strftime("%m%d_%H%M")
    project_name = f"[调试]材料结构_{timestamp}"
    drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
    
    print("=== 探索 script.materials.texts 结构 ===")
    
    project = JyProject(project_name, overwrite=True, drafts_root=drafts_root)
    print(f"项目创建成功")
    
    # 添加一个测试字幕
    seg = project.add_text_simple(
        "测试文本abc",
        start_time="1s",
        duration="3s",
        track_name="主字幕",
    )
    
    print(f"\n=== Segment 信息 ===")
    print(f"segment_id: {seg.segment_id}")
    print(f"material_id: {seg.material_id}")
    print(f"Segment 对象类型: {type(seg)}")
    print(f"Segment 属性: {[a for a in dir(seg) if not a.startswith('_')]}")
    
    # 检查 segment 的内部结构
    if hasattr(seg, 'material'):
        print(f"\nsegment.material: {type(seg.material)}")
        print(f"material 属性: {[a for a in dir(seg.material) if not a.startswith('_')]}")
        if hasattr(seg.material, 'content'):
            print(f"material.content: {repr(seg.material.content[:200] if len(seg.material.content) > 200 else seg.material.content)}")
    
    # 检查 script.materials.texts
    print(f"\n=== script.materials 结构 ===")
    script = project.script
    print(f"script.materials 类型: {type(script.materials)}")
    print(f"materials 属性: {[a for a in dir(script.materials) if not a.startswith('_')]}")
    
    # texts 列表
    if hasattr(script.materials, 'texts'):
        texts = script.materials.texts
        print(f"\ntexts 列表: {len(texts)} items")
        for i, t in enumerate(texts):
            print(f"\n  Text {i}:")
            print(f"    类型: {type(t)}")
            print(f"    属性: {[a for a in dir(t) if not a.startswith('_')]}")
            
            # 检查 content
            if hasattr(t, 'content'):
                content = t.content
                print(f"    content: {repr(content[:200] if len(content) > 200 else content)}")
            
            # 检查其他关键属性
            for attr in ['id', 'text', 'styles', 'material_id', 'name', 'type']:
                if hasattr(t, attr):
                    val = getattr(t, attr, None)
                    if val:
                        print(f"    {attr}: {repr(val)[:100]}")
    
    # 检查 save() 前后的 content 变化
    print(f"\n=== 序列化测试 ===")
    try:
        # dumps() 方法
        dumped = script.dumps()
        print(f"dumps() 返回类型: {type(dumped)}")
        print(f"dumps() 长度: {len(dumped):,}")
        
        # 尝试解析 dumps() 的内容
        if isinstance(dumped, str):
            data = json.loads(dumped)
            texts_in_dumps = data.get('materials', {}).get('texts', [])
            print(f"dumps 中 texts 数量: {len(texts_in_dumps)}")
            if texts_in_dumps:
                print(f"第一个 text 的 keys: {list(texts_in_dumps[0].keys())}")
                print(f"第一个 text content: {texts_in_dumps[0].get('content', 'N/A')[:100]}")
    except Exception as e:
        print(f"dumps 解析失败: {e}")

if __name__ == "__main__":
    run_inspect()
