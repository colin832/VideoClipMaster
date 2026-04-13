"""
VideoClipMaster Batch Processor
用于实现第 4 步：读取文件夹中的多个生素材，结合 `dynamic_rules.json`（如果在第 3 步生成了），
进行批量发版，自动生成多份剪映草稿。
"""

import os
import argparse
import glob
import subprocess
import time
import json
from pathlib import Path

def main():
    parser = argparse.ArgumentParser(description="VideoClipMaster Batch Processor")
    parser.add_argument("--batch-dir", required=True, help="存放待处理原始视频的目录")
    parser.add_argument("--preset", type=str, default="yanlv_preset", help="生成预设名称")
    parser.add_argument("--template", type=str, default=None, help="参考的 JianYing 工程模板草稿路径")
    parser.add_argument("--drafts-root", type=str, default=None, help="输出草稿的目标路径")
    
    args = parser.parse_args()
    
    batch_dir = args.batch_dir
    
    if not os.path.exists(batch_dir):
        print(f"❌ 批量目录不存在: {batch_dir}")
        return
        
    # 支持多种视频格式
    video_files = []
    for ext in ("*.mp4", "*.mov", "*.avi"):
        video_files.extend(glob.glob(os.path.join(batch_dir, ext)))
        
    if not video_files:
        print(f"⚠️ 在 {batch_dir} 中未找到任何视频文件！")
        return
        
    print("=" * 60)
    print(f"🚀 [Batch Mode] 启动批量生产线")
    print(f"📁 目标目录: {batch_dir}")
    print(f"📑 发现素材数: {len(video_files)} 个")
    print("=" * 60)
    
    # 构建基础命令
    base_cmd = ["python", os.path.join(os.path.dirname(__file__), "generative_builder.py")]
    base_cmd.extend(["--preset", args.preset])
    if args.template:
        base_cmd.extend(["--template", args.template])
    if args.drafts_root:
        base_cmd.extend(["--drafts-root", args.drafts_root])
        
    success_count = 0
    failure_count = 0
    
    start_time = time.time()
    
    for idx, video_path in enumerate(video_files, 1):
        filename = os.path.basename(video_path)
        base_name = os.path.splitext(filename)[0]
        draft_name = f"[途星]批产_{base_name}_{idx}"
        
        print(f"\n[{idx}/{len(video_files)}] 👉 开始处理: {filename}")
        
        cmd = base_cmd + ["--video", video_path, "--output", draft_name]
        
        try:
            # 运行生成器
            proc = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8')
            
            # 由于子进程可能抛出很多进度信息，这里我们只截取关键结果
            output = proc.stdout
            if proc.returncode == 0:
                print(f"✅ [{filename}] 处理完成！草稿工程名: {draft_name}")
                success_count += 1
            else:
                print(f"❌ [{filename}] 处理失败，退出码: {proc.returncode}")
                # 打印最后几行错误信息
                if proc.stderr:
                    print("   [错误详情]:", proc.stderr.strip().split('\n')[-3:])
                failure_count += 1
                
        except Exception as e:
            print(f"❌ [{filename}] 发生未捕获异常: {e}")
            failure_count += 1
            
    end_time = time.time()
    
    print("\n" + "=" * 60)
    print("📈 [Batch Mode] 批量生产报告")
    print(f"⏱️ 总耗时: {end_time - start_time:.1f} 秒")
    print(f"✅ 成功: {success_count} 个")
    print(f"❌ 失败: {failure_count} 个")
    if os.path.exists(os.path.join(os.path.dirname(__file__), "..", "presets", "dynamic_rules.json")):
         print("✨ 提示：本次批量生成已应用您的自进化偏差规则 (dynamic_rules.json)")
    print("=" * 60)

if __name__ == "__main__":
    main()
