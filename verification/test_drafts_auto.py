"""
自动化草稿测试 - 通过命令行启动剪映测试各草稿
"""
import sys
import os
import subprocess
import time
import psutil

JIANYING_EXE = r"C:\Users\56701\AppData\Local\JianyingPro\Apps\JianyingPro.exe"
DRAFTS_ROOT = r"D:\Program Files (x86)\JianyingPro Drafts"

# 检查剪映是否存在
if not os.path.exists(JIANYING_EXE):
    print(f"JianYing not found at: {JIANYING_EXE}")
    sys.exit(1)

print(f"JianYing path: {JIANYING_EXE}")
print(f"Exe size: {os.path.getsize(JIANYING_EXE):,} bytes")

# 测试草稿列表
TEST_DRAFTS = [
    "[POC验证]字幕克隆v3_0412_1836",
    "[POC验证]字幕替换v5_0412_1845",
    "[POC验证]字幕变色v6_0412_1849",
    "[POC验证]字幕变色v7_0412_1851",
    "[POC验证]字幕变色V9_0412_1934",
    "[POC验证]字幕变色V12_0412_1943",
]

def is_jianying_running():
    for proc in psutil.process_iter(['name']):
        try:
            if 'JianYing' in proc.info['name'] or 'jianying' in proc.info['name'].lower():
                return True
        except:
            pass
    return False

def kill_all_jianying():
    """杀死所有剪映进程"""
    killed = []
    for proc in psutil.process_iter(['name', 'pid']):
        try:
            if 'JianYing' in proc.info['name'] or 'jianying' in proc.info['name'].lower():
                proc.kill()
                killed.append(proc.info['pid'])
        except:
            pass
    return killed

def test_draft(draft_name, timeout=15):
    """测试单个草稿是否能打开（不崩溃）"""
    draft_path = os.path.join(DRAFTS_ROOT, draft_name)
    if not os.path.exists(draft_path):
        return "NOT_FOUND", 0
    
    # 先关闭现有的剪映
    initial_killed = kill_all_jianying()
    if initial_killed:
        print(f"  Killed existing processes: {initial_killed}")
    time.sleep(2)
    
    # 启动剪映
    print(f"  Launching JianYing...")
    start_time = time.time()
    
    try:
        # 尝试带草稿路径启动
        proc = subprocess.Popen(
            [JIANYING_EXE, draft_path],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE
        )
        
        # 等待一段时间看进程是否崩溃
        crashed = False
        for i in range(timeout):
            time.sleep(1)
            poll = proc.poll()
            if poll is not None:
                # 进程已退出
                elapsed = time.time() - start_time
                if poll != 0:
                    crashed = True
                    return f"CRASHED (exit code {poll})", elapsed
                else:
                    return f"EXITED (code {poll})", elapsed
            
            # 检查是否有新的剪映进程启动
            running = is_jianying_running()
            if not running and i > 2:
                # 进程不在了但还没退出（可能崩溃了）
                elapsed = time.time() - start_time
                return f"PROCESS_GONE", elapsed
        
        # 进程还在运行，认为稳定打开
        elapsed = time.time() - start_time
        
        # 关闭剪映
        kill_all_jianying()
        
        return "OK", elapsed
        
    except Exception as e:
        return f"ERROR: {e}", 0

# 先检查是否有剪映在运行
print("\n=== 初始状态 ===")
if is_jianying_running():
    print("JianYing is running, killing all instances...")
    kill_all_jianying()
    time.sleep(2)
else:
    print("JianYing is not running")

# 测试每个草稿
print("\n=== 草稿测试 ===")
results = []
for name in TEST_DRAFTS:
    print(f"\nTesting: {name}")
    status, elapsed = test_draft(name, timeout=15)
    results.append((name, status, elapsed))
    print(f"  Result: {status} (elapsed: {elapsed:.1f}s)")

# 汇总
print("\n" + "="*60)
print("=== 测试结果汇总 ===")
for name, status, elapsed in results:
    print(f"  {name}: {status}")

# 清理
print("\n=== 清理 ===")
kill_all_jianying()
print("Done")
