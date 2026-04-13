"""
POC V8: 字幕变色 - 基于 V6 成功路径的修正版

关键发现：
- V6 (JyWrapper创建, 2字幕) 能打开
- V7 (JyWrapper创建后手动修改JSON, 4字幕) 崩溃
- 崩溃原因：手动修改JSON可能破坏了某些内部引用

V8策略：
1. 使用JyWrapper创建草稿（不手动修改JSON）
2. 使用正确的字幕文本（模拟实际场景）
3. 使用非重叠时间段
4. 让JyWrapper完成所有保存工作
"""

import sys
import os
import json
import time
import uuid

# 添加 jianying skill 到 path
PROJECT_ROOT = r"F:\CLAUDE CODE\VideoClipMaster"
SKILL_ROOT = os.path.join(PROJECT_ROOT, ".agent", "skills", "jianying-editor", "scripts")
sys.path.insert(0, SKILL_ROOT)

if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

# 测试字幕内容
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

def run_v8():
    """运行 V8 POC"""
    from jy_wrapper import JyProject
    
    # 生成项目名称
    timestamp = time.strftime("%m%d_%H%M")
    project_name = f"[POC验证]字幕变色V8_{timestamp}"
    
    print(f"=== V8 POC: {project_name} ===")
    print(f"测试字幕数量: {len(TEST_SUBTITLES)}")
    
    # 创建 JyProject
    try:
        project = JyProject(project_name, overwrite=True)
        print(f"✅ 项目创建成功")
    except Exception as e:
        print(f"❌ 项目创建失败: {e}")
        return
    
    # 使用非重叠时间段添加字幕
    # V6 的 overlap 问题是时间重叠导致的
    # V8 使用明确不重叠的时间
    
    print("\n=== 添加字幕 ===")
    added = []
    for i, sub in enumerate(TEST_SUBTITLES):
        print(f"\n字幕 {i+1}: {sub['text'][:20]}...")
        print(f"  时间: {sub['start']} + {sub['duration']}")
        print(f"  关键词: {sub['keywords']}")
        
        try:
            # V6 使用的默认样式
            # 字号 5, 黑色描边, 底部位置
            seg = project.add_text_simple(
                sub["text"],
                start_time=sub["start"],
                duration=sub["duration"],
                track_name="主字幕",
                # 不传递关键词颜色信息 - V6的add_text_simple不支持
            )
            print(f"  ✅ 添加成功")
            added.append(sub)
        except Exception as e:
            print(f"  ❌ 添加失败: {e}")
    
    print(f"\n成功添加 {len(added)}/{len(TEST_SUBTITLES)} 个字幕")
    
    # 保存项目
    print("\n=== 保存项目 ===")
    try:
        result = project.save()
        print(f"✅ 保存成功: {result}")
    except Exception as e:
        print(f"❌ 保存失败: {e}")
        import traceback
        traceback.print_exc()
        return
    
    # 验证保存的草稿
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
            
            # 尝试解析
            try:
                with open(content_path, 'rb') as f:
                    raw = f.read()
                # 检查是否有 JSON
                if b'{' in raw:
                    # 找到 JSON 开始
                    json_start = raw.find(b'{')
                    parsed = json.loads(raw[json_start:])
                    tracks = parsed.get("tracks", [])
                    mats = parsed.get("materials", {})
                    texts = mats.get("texts", [])
                    print(f"  ✅ JSON 解析成功")
                    print(f"  tracks: {len(tracks)}, texts: {len(texts)}")
                else:
                    print(f"  format: 自定义编码")
            except Exception as e:
                print(f"  JSON解析: {e}")
        
        # 检查子目录
        subdirs = [d for d in os.listdir(draft_path) 
                   if os.path.isdir(os.path.join(draft_path, d))]
        print(f"子目录: {len(subdirs)} 个")
        for d in subdirs[:5]:
            print(f"  {d}/")

    print(f"\n=== V8 完成 ===")
    print(f"请在剪映中打开: {project_name}")

if __name__ == "__main__":
    run_v8()
