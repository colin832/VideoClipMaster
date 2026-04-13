"""检查剪映版本和安装情况"""
import os
import sys
sys.stdout.reconfigure(encoding='utf-8')

user = os.environ.get("USERNAME", "56701")

# 检查剪映的 AppData 目录
appdata_local = os.environ.get("LOCALAPPDATA", f"C:\\Users\\{user}\\AppData\\Local")
jy_appdata = os.path.join(appdata_local, "JianyingPro")

print(f"=== 剪映 AppData: {jy_appdata} ===")
if os.path.exists(jy_appdata):
    items = os.listdir(jy_appdata)
    print(f"内容: {items}")
    
    # 检查 Apps 目录（版本）
    apps_dir = os.path.join(jy_appdata, "Apps")
    if os.path.exists(apps_dir):
        versions = os.listdir(apps_dir)
        print(f"\n已安装版本: {versions}")
        for v in versions:
            vpath = os.path.join(apps_dir, v)
            print(f"  {v}: {os.path.getsize(vpath):,} bytes")
else:
    print("JianYingPro AppData 不存在")

# 检查草稿箱目录
drafts_dir = r"D:\Program Files (x86)\JianyingPro Drafts"
print(f"\n=== 草稿箱: {drafts_dir} ===")
if os.path.exists(drafts_dir):
    # 找模板目录
    for name in os.listdir(drafts_dir):
        if "燕律" in name or "YLmuban" in name or "template" in name.lower():
            print(f"  找到模板相关: {name}")
            fp = os.path.join(drafts_dir, name)
            if os.path.isdir(fp):
                content_size = 0
                for root, dirs, files in os.walk(fp):
                    for f in files:
                        content_size += os.path.getsize(os.path.join(root, f))
                print(f"    大小: {content_size:,} bytes")

# 检查草稿箱主程序
prog_files = r"C:\Program Files (x86)"
jy_exe = os.path.join(prog_files, "JianYingPro", "JianYingPro.exe")
if os.path.exists(jy_exe):
    size = os.path.getsize(jy_exe)
    print(f"\n=== 剪映主程序: {jy_exe} ===")
    print(f"大小: {size:,} bytes")
    
    # 尝试获取版本信息
    import subprocess
    try:
        result = subprocess.run(
            ['powershell', '-Command', f"(Get-Item '{jy_exe}').VersionInfo.FileVersion"],
            capture_output=True, text=True, timeout=5
        )
        if result.returncode == 0:
            print(f"版本: {result.stdout.strip()}")
    except:
        pass
else:
    print(f"\n剪映主程序不存在: {jy_exe}")
    
    # 尝试其他路径
    alt_paths = [
        os.path.join(prog_files, "JianYing", "JianYingPro.exe"),
        os.path.join(prog_files, "CapCut", "CapCut.exe"),
    ]
    for p in alt_paths:
        if os.path.exists(p):
            print(f"找到替代: {p}")
