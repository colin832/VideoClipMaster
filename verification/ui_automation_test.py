"""
使用 UI Automation 自动化测试草稿
通过控制剪映界面来打开草稿
"""
import sys
import os
import time

# 设置 UTF-8 输出
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

JIANYING_EXE = r"C:\Users\56701\AppData\Local\JianyingPro\Apps\JianyingPro.exe"

try:
    import uiautomation as uia
    print(f"uiautomation loaded: {uia}")
except ImportError as e:
    print(f"Failed to import uiautomation: {e}")
    sys.exit(1)

def launch_jianying():
    """启动剪映"""
    print("Launching JianYing...")
    os.startfile(JIANYING_EXE)
    time.sleep(5)  # 等待启动
    
def find_jianying_window():
    """查找剪映窗口"""
    win = uia.WindowControl(searchDepth=1, Name='剪映专业版')
    if win.Exists(3):
        print("Found JianYing window")
        return win
    return None

def find_draft_on_home(win, draft_name):
    """在首页查找草稿"""
    # 尝试多种方法找草稿
    drafts = win.TextControls(searchDepth=10, Name=draft_name)
    for draft in drafts:
        if draft.Name == draft_name:
            return draft
    return None

def test_draft_via_ui(draft_name, timeout=30):
    """通过 UI Automation 测试草稿"""
    # 确保剪映在首页
    win = find_jianying_window()
    if not win:
        print("  JianYing window not found, launching...")
        launch_jianying()
        time.sleep(8)
        win = find_jianying_window()
        if not win:
            return "WINDOW_NOT_FOUND", 0
    
    # 查找草稿
    print(f"  Looking for draft: {draft_name}")
    draft = find_draft_on_home(win, draft_name)
    
    if not draft:
        print(f"  Draft not found on home page")
        return "DRAFT_NOT_FOUND", 0
    
    # 点击草稿
    print(f"  Clicking draft...")
    draft.Click()
    
    # 等待进入编辑页
    time.sleep(5)
    
    # 检查是否在编辑页
    win2 = find_jianying_window()
    if win2 and "MainWindow" in win2.ClassName:
        print(f"  Entered edit page!")
        return "OK", 5
    
    return "UNKNOWN", 0

# 测试
print("=== UI Automation Draft Test ===")

# 1. 确保剪映启动
win = find_jianying_window()
if not win:
    print("Starting JianYing...")
    launch_jianying()
    time.sleep(8)
    win = find_jianying_window()

if win:
    print(f"JianYing is running, ClassName: {win.ClassName}")
    
    # 测试 segment_test
    print("\n=== Testing segment_test ===")
    status, elapsed = test_draft_via_ui("segment_test", timeout=30)
    print(f"Result: {status} (elapsed: {elapsed:.1f}s)")
else:
    print("Failed to start JianYing")
