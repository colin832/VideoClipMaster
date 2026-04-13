import os
import sys
from pathlib import Path

# 将项目根目录添加到路径
project_root = Path(__file__).parent.parent
sys.path.insert(0, str(project_root / "pipeline" / "core"))

from speech_segmenter import extract_speech_timeline

def test_siliconflow_asr():
    print("🧪 开始测试 SiliconFlow ASR 集成...")
    
    # 测试视频路径
    video_path = str(project_root / "data" / "assets" / "yanlv" / "待剪辑1.mov")
    
    if not os.path.exists(video_path):
        print(f"❌ 测试视频不存在: {video_path}")
        return

    # 强制调用 siliconflow 方法
    print("\n--- 测试 SiliconFlow 模式 ---")
    result = extract_speech_timeline(video_path, method="siliconflow")
    
    if result:
        print(f"\n✅ SiliconFlow 测试成功! 提取到 {len(result)} 个片段")
        for i, seg in enumerate(result[:3]):
            print(f"  [{i}] {seg['start']}s: {seg['text']}")
    else:
        print("\n❌ SiliconFlow 测试失败")

if __name__ == "__main__":
    test_siliconflow_asr()
