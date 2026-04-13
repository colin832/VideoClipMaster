#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
Whisper ASR 测试脚本 - UTF-8 编码版本
"""
import sys
import os

# 强制 UTF-8 编码
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

import whisper
import subprocess
import json
import tempfile

def main():
    print("=" * 60)
    print("Whisper Local ASR Test (UTF-8 Version)")
    print("=" * 60)
    
    # 配置
    video_path = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/待剪辑1.mov"
    ffmpeg_path = "C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe"
    
    print(f"[1] Video: {video_path}")
    print(f"[2] FFmpeg: {ffmpeg_path}")
    print(f"[3] Video exists: {os.path.exists(video_path)}")
    
    if not os.path.exists(video_path):
        print("ERROR: Video not found!")
        return
    
    # 使用项目目录下的音频文件
    audio_path = "f:/CLAUDE CODE/VideoClipMaster/verification/temp_audio.wav"
    print(f"[4] Audio path: {audio_path}")
    
    # 提取音频
    print("[5] Extracting audio with FFmpeg...")
    cmd = [
        ffmpeg_path, '-y', '-i', video_path,
        '-vn', '-acodec', 'pcm_s16le',
        '-ar', '16000', '-ac', '1',
        audio_path
    ]
    
    result = subprocess.run(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE
    )
    
    if os.path.exists(audio_path):
        size = os.path.getsize(audio_path)
        print(f"[6] Audio extracted! Size: {size / 1024:.2f} KB")
    else:
        print("[ERROR] Audio extraction failed!")
        print(f"FFmpeg stderr: {result.stderr.decode('utf-8', errors='replace')[:200]}")
        return
    
    # 加载 Whisper 模型
    print("[7] Loading Whisper model (small, CPU)...")
    try:
        model = whisper.load_model("small", device="cpu")
        print("[8] Model loaded!")
    except Exception as e:
        print(f"[ERROR] Model load failed: {e}")
        return
    
    # 运行转写 - 尝试不同的方式
    print("[9] Running transcription...")
    try:
        # 首先检查文件是否存在
        if not os.path.exists(audio_path):
            print(f"[ERROR] Audio file not found: {audio_path}")
            return
        
        print(f"[9a] Audio file exists, size: {os.path.getsize(audio_path)}")
        
        # 使用 load_audio 直接加载
        audio_data = whisper.load_audio(audio_path)
        print(f"[9b] Audio loaded, shape: {audio_data.shape}")
        
        # 运行转写
        result = model.transcribe(
            audio,
            language='zh',
            verbose=False,
            task='transcribe'
        )
        print("[10] Transcription complete!")
    except Exception as e:
        print(f"[ERROR] Transcription failed: {e}")
        import traceback
        traceback.print_exc()
        return
    
    # 清理临时文件
    try:
        os.remove(audio_path)
        print("[11] Temp audio file cleaned")
    except:
        pass
    
    # 输出结果
    print("\n" + "=" * 60)
    print("SUCCESS: Whisper ASR completed!")
    print("=" * 60)
    
    text = result.get('text', '')
    print(f"\nTranscribed Text ({len(text)} chars):")
    print("-" * 40)
    print(text)
    
    segments = result.get('segments', [])
    print(f"\nSubtitle Segments ({len(segments)} total):")
    print("-" * 40)
    for i, seg in enumerate(segments):
        start = seg.get('start', 0)
        end = seg.get('end', 0)
        seg_text = seg.get('text', '').strip()
        print(f"  [{i+1:2d}] {start:6.1f}s - {end:6.1f}s: {seg_text}")
    
    # 保存结果
    output_path = "verification/whisper_result.json"
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(f"\nResult saved to: {output_path}")
    
    print("\n" + "=" * 60)

if __name__ == "__main__":
    main()
