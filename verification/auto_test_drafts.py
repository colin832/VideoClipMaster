"""
自动化草稿测试 - 使用 UI Automation 控制剪映
"""
import sys
import os
import time
import subprocess

PROJECT_ROOT = r"F:\CLAUDE CODE\VideoClipMaster"
SKILL_PATH = os.path.join(PROJECT_ROOT, ".agent", "skills", "jianying-editor", "examples")
sys.path.insert(0, SKILL_PATH)

# 检查 uia 模块是否可用
try:
    import uia
    print(f"✅ uia 模块可用: {uia}")
except ImportError as e:
    print(f"❌ uia 模块不可用: {e}")
    print("尝试安装 pywinauto...")
    subprocess.run([sys.executable, "-m", "pip", "install", "pywinauto", "-q"])
    try:
        import uia
        print(f"✅ uia 模块安装成功")
    except:
        print(f"❌ pywinauto 安装失败")

# 检查剪映进程
def check_jianying_process():
    """检查剪映是否在运行"""
    import psutil
    for proc in psutil.process_iter(['name', 'pid']):
        if 'JianYing' in proc.info['name'] or 'jianying' in proc.info['name'].lower():
            print(f"  找到进程: {proc.info['name']} (PID: {proc.info['pid']})")
            return True
    return False

print("\n=== 检查剪映进程 ===")
if check_jianying_process():
    print("剪映正在运行")
else:
    print("剪映未运行")

# 列出所有 POC 草稿
drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
print("\n=== 可用的 POC 草稿 ===")
test_drafts = [
    "[POC验证]字幕克隆v3_0412_1836",
    "[POC验证]字幕替换v5_0412_1845",
    "[POC验证]字幕变色v6_0412_1849",
    "[POC验证]字幕变色v7_0412_1851",
    "[POC验证]字幕变色V9_0412_1934",
    "[POC验证]字幕变色V12_0412_1943",
]

for name in test_drafts:
    path = os.path.join(drafts_root, name)
    if os.path.exists(path):
        # 检查文件数量
        files = [f for f in os.listdir(path) if os.path.isfile(os.path.join(path, f))]
        print(f"  ✅ {name}: {len(files)} 个文件")
    else:
        print(f"  ❌ {name}: 不存在")

print("\n=== 自动化测试说明 ===")
print("由于剪映崩溃会导致 UI Automation 连接失败，")
print("建议使用以下方法验证：")
print("1. 通过命令行启动剪映并传入草稿路径")
print("2. 监控进程是否在一定时间内退出（崩溃）")
print("3. 不崩溃则说明草稿可以打开")
