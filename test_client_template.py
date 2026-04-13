import os
import sys
import shutil

skill_root = r"C:\Users\56701\.gemini\antigravity\skills\jianying-editor"
sys.path.insert(0, os.path.join(skill_root, "scripts"))
from jy_wrapper import JyProject

# Copy the template to drafts dir
src_dir = r"F:\CLAUDE CODE\yanlvsucai\燕律_工程模板"
drafts_dir = os.path.join(os.environ['LOCALAPPDATA'], "JianyingPro", "User Data", "Projects", "com.lveditor.draft")
dst_dir = os.path.join(drafts_dir, "燕律_工程模板_Test")

# If exists, remove it
if os.path.exists(dst_dir):
    try:
        shutil.rmtree(dst_dir)
    except Exception:
        pass

# Copy it
if not os.path.exists(dst_dir):
    shutil.copytree(src_dir, dst_dir)

# Initialize JyProject
try:
    project = JyProject("燕律_工程模板_Test")
    print("Project loaded successfully!")
    print(f"Draft path: {project.draft_dir}")
    print(f"Tracks: {len(project.content.get('tracks', []))}")
except Exception as e:
    import traceback
    traceback.print_exc()
