import os
import sys

# 1. 环境初始化
current_dir = os.path.dirname(os.path.abspath(__file__))
skill_root = os.path.join(current_dir, ".agent", "skills", "jianying-editor")
sys.path.insert(0, os.path.join(skill_root, "scripts"))

from jy_wrapper import JyProject, get_default_drafts_root
import core.vfx_ops
print(f"DEBUG: core.vfx_ops location: {core.vfx_ops.__file__}")
print(f"DEBUG: JyProject MRO: {JyProject.mro()}")

def test_technical_gems():
    print("--- Testing Technical Gems ---")
    
    # 1. 测试零配置路径探测
    root = get_default_drafts_root()
    print(f"Detected Drafts Root: {root}")
    if not os.path.exists(root):
        print("Detection failed or path doesn't exist.")
    
    # 2. 初始化项目
    project_name = "Tech_Gems_Verify_Project"
    try:
        project = JyProject(project_name, overwrite=True)
        print(f"Project '{project_name}' initialized.")
    except Exception as e:
        print(f"Initialization failed: {e}")
        return

    # 3. 测试自动对齐与变速 (Auto-Sync)
    video_path = os.path.abspath("data/assets/yanlv/样片.mp4")
    if os.path.exists(video_path):
        seg = project.add_media_safe(video_path, start_time="0s", target_duration="5s")
        if seg:
            print(f"Auto-Sync applied. Target: 5s, Source: {seg.source_timerange.duration/1e6}s")
    else:
        print("Skip Auto-Sync test: video missing.")

    # 4. 测试字幕关键词高亮 (Highlighting)
    project.add_text_simple(
        "Talking Head Keyword Test",
        start_time="1s",
        duration="3s",
        extra_styles=[
            {"range": [0, 7], "color": (1.0, 0.0, 0.0)}, 
            {"range": [8, 15], "color": (1.0, 1.0, 0.0)}  
        ]
    )
    print("Subtitle with keyword highlighting added.")

    # 5. 测试人像特效 (Portrait Effects)
    # 使用 \u 编码的中文字符串来避免源文件编码争议
    effect_name = "\u4eba\u5f71\u7206\u95ea" # "人影爆闪"
    project.add_character_effect(effect_name, start_time="0s", duration="5s")
    print("Portrait effects applied from library.")

    # 6. 保存项目
    project.save()
    print(f"Test project saved. Please open '{project_name}' in JianYing to verify.")

if __name__ == "__main__":
    test_technical_gems()
