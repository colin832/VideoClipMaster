"""
POC V9: 在剪映草稿箱目录创建字幕变色草稿

V8 创建在用户数据目录（不在草稿箱中）
V9 明确指定草稿箱目录 D:\Program Files (x86)\JianyingPro Drafts
"""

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

TEST_SUBTITLES = [
    {
        "text": "用人单位未签劳动合同，可以主张双倍工资赔偿",
        "keywords": ["双倍", "合同", "赔偿"],
        "start": "1s",
        "duration": "5s",
    },
    {
        "text": "一旦被认定为合同诈骗罪，性质就彻底变了",
        "keywords": ["合同", "诈骗"],
        "start": "7s",
        "duration": "5s",
    },
    {
        "text": "诈骗罪的构成需要满足四个要件",
        "keywords": ["诈骗"],
        "start": "13s",
        "duration": "4s",
    },
    {
        "text": "罗某因违法分包被刑事拘留",
        "keywords": ["违法", "刑事"],
        "start": "18s",
        "duration": "4s",
    },
]

def run_v9():
    """运行 V9 POC - 在草稿箱目录创建"""
    timestamp = time.strftime("%m%d_%H%M")
    project_name = f"[POC验证]字幕变色V9_{timestamp}"
    
    # 明确指定草稿箱目录
    drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
    
    print(f"=== V9 POC: {project_name} ===")
    print(f"草稿箱目录: {drafts_root}")
    
    try:
        # 在草稿箱目录创建项目
        project = JyProject(project_name, overwrite=True, drafts_root=drafts_root)
        print(f"✅ 项目创建成功")
    except Exception as e:
        print(f"❌ 项目创建失败: {e}")
        import traceback
        traceback.print_exc()
        return
    
    # 添加字幕
    print("\n=== 添加字幕 ===")
    added = []
    for i, sub in enumerate(TEST_SUBTITLES):
        print(f"\n字幕 {i+1}: {sub['text'][:20]}...")
        print(f"  时间: {sub['start']} + {sub['duration']}")
        
        try:
            seg = project.add_text_simple(
                sub["text"],
                start_time=sub["start"],
                duration=sub["duration"],
                track_name="主字幕",
            )
            print(f"  ✅ 添加成功")
            added.append(sub)
        except Exception as e:
            print(f"  ❌ 添加失败: {e}")
    
    print(f"\n成功添加 {len(added)}/{len(TEST_SUBTITLES)} 个字幕")
    
    # 保存
    print("\n=== 保存项目 ===")
    try:
        result = project.save()
        print(f"✅ 保存成功")
    except Exception as e:
        print(f"❌ 保存失败: {e}")
        import traceback
        traceback.print_exc()
        return
    
    draft_path = result.get("draft_path") if isinstance(result, dict) else None
    if draft_path and os.path.exists(draft_path):
        print(f"\n=== 草稿已创建 ===")
        print(f"路径: {draft_path}")
        
        # 检查文件
        content_path = os.path.join(draft_path, "draft_content.json")
        if os.path.exists(content_path):
            size = os.path.getsize(content_path)
            with open(content_path, 'rb') as f:
                header = f.read(20)
            print(f"draft_content.json: {size:,} bytes")
            print(f"文件头: {header.hex()}")
            
            if header[:8] == b'342ablME':
                print(f"  格式: 342ablME 加密")
            elif header[:1] == b'{':
                print(f"  格式: 明文 JSON")
            else:
                print(f"  格式: 自定义编码")
        
        # 检查子目录
        subdirs = [d for d in os.listdir(draft_path) 
                   if os.path.isdir(os.path.join(draft_path, d))]
        print(f"子目录: {len(subdirs)} 个")
        for d in subdirs[:5]:
            print(f"  {d}/")
    
    print(f"\n=== V9 完成 ===")
    print(f"请在剪映草稿箱中查看: {project_name}")

if __name__ == "__main__":
    run_v9()
