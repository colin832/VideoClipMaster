#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
视频样式提取器 - 通过分析样片视频提取模板样式参数
绕过剪映版本加密问题，直接从视频中分析颜色/字体/布局
"""

import sys
import os
import json
import tempfile
import subprocess

# Windows UTF-8 编码修复
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

# 视频路径和ffmpeg路径
VIDEO_PATH = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/样片.mp4"
FFMPEG_PATH = "C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe"
FFPROBE_PATH = "C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffprobe.exe"
OUTPUT_DIR = "verification/video_frames"

def extract_frames_with_ffmpeg(video_path, output_dir, fps=0.5):
    """使用ffmpeg提取视频帧"""
    os.makedirs(output_dir, exist_ok=True)
    
    cmd = [
        FFMPEG_PATH, "-y", "-i", video_path,
        "-vf", f"fps={fps}",
        "-q:v", "2",
        os.path.join(output_dir, "frame_%03d.jpg")
    ]
    
    result = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8')
    if result.returncode != 0:
        print(f"❌ ffmpeg错误: {result.stderr[:500]}")
        return []
    
    frames = sorted([f for f in os.listdir(output_dir) if f.endswith('.jpg')])
    print(f"✅ 提取了 {len(frames)} 帧到 {output_dir}")
    return frames

def check_video_info(video_path):
    """获取视频基本信息"""
    cmd = [FFPROBE_PATH, "-v", "error", 
           "-show_entries", "stream=codec_name,width,height,duration",
           "-of", "json", video_path]
    
    result = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8')
    if result.returncode == 0:
        try:
            info = json.loads(result.stdout)
            print(f"📹 视频信息: {json.dumps(info, indent=2, ensure_ascii=False)}")
            return info
        except json.JSONDecodeError:
            pass
    
    # ffprobe失败，尝试直接用ffmpeg获取信息
    cmd = [FFMPEG_PATH, "-i", video_path]
    result = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='ignore')
    print(f"📹 视频信息获取 (ffmpeg):\n{result.stderr[:1000]}")
    return None

if __name__ == "__main__":
    print("=" * 60)
    print("🎬 视频样式提取器 - 验证测试")
    print("=" * 60)
    
    # 1. 检查视频文件
    if not os.path.exists(VIDEO_PATH):
        print(f"❌ 视频文件不存在: {VIDEO_PATH}")
        sys.exit(1)
    
    # 2. 获取视频信息
    print("\n[1] 获取视频信息...")
    video_info = check_video_info(VIDEO_PATH)
    
    # 3. 提取帧
    print("\n[2] 提取视频帧...")
    frames = extract_frames_with_ffmpeg(VIDEO_PATH, OUTPUT_DIR, fps=0.5)
    
    if frames:
        print(f"\n📁 提取的帧文件:")
        for i, frame in enumerate(frames[:6]):  # 只显示前6帧
            frame_path = os.path.join(OUTPUT_DIR, frame)
            size = os.path.getsize(frame_path)
            print(f"   {i+1}. {frame} ({size/1024:.1f} KB)")
    
    print("\n" + "=" * 60)
    print("💡 下一步: 将帧图片发送给AI模型分析样式")
    print("=" * 60)
