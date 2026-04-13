import os
import json

draft_path = r'D:\Program Files (x86)\JianyingPro Drafts\[途星]_SiliconFlow_ASR_Test_Final'
video_path = r'f:\CLAUDE CODE\VideoClipMaster\data\assets\yanlv\待剪辑1.mov'

def repair():
    print(f"[*] 开始修复草稿: {draft_path}")
    
    # 1. 删除密匙文件
    crypto_files = ["crypto_key_store.dat", "crypto_key_store.dat.bak"]
    for f in crypto_files:
        p = os.path.join(draft_path, f)
        if os.path.exists(p):
            try:
                os.remove(p)
                print(f"  [OK] 已删除加密文件: {f}")
            except:
                pass

    # 2. 修复 JSON 路径
    content_path = os.path.join(draft_path, "draft_content.json")
    if not os.path.exists(content_path):
        print("[ERROR] 找不到 draft_content.json")
        return

    try:
        with open(content_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
    except Exception as e:
        print(f"[ERROR] JSON 读取失败: {e}")
        return

    # 修复路径
    fixed_count = 0
    for mat in data.get('materials', {}).get('videos', []):
        old_path = mat.get('path', '')
        if old_path == "待剪辑1.mov" or not os.path.exists(old_path):
             mat['path'] = video_path
             fixed_count += 1
             print(f"  [FIX] 路径修复: {old_path} -> {video_path}")

    if fixed_count > 0:
        with open(content_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        print(f"[DONE] 成功修复 {fixed_count} 条路径。")
    else:
        print("[INFO] 未发现需要修复的路径。")

if __name__ == "__main__":
    repair()
