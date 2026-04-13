#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
TeleAI/TeleSpeechASR 测试脚本
使用硅基流动平台的 ASR API
"""
import sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

import os
import json
import base64
import subprocess
import tempfile
import requests

# 配置
VIDEO_PATH = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/待剪辑1.mov"
FFMPEG_PATH = "C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe"

# TeleAI API 配置
API_KEY = "sk-fgtdnbepogcdhxzqmyjhysmtpmpfgppfrmkdgnmewsgmykqh"
BASE_URL = "https://api.siliconflow.cn/v1/audio/transcriptions"

def extract_audio(video_path):
    """提取音频"""
    audio_path = "f:/CLAUDE CODE/VideoClipMaster/verification/teleai_audio.wav"
    
    print(f"[1] Video: {video_path}")
    print(f"[2] Audio: {audio_path}")
    
    if not os.path.exists(video_path):
        print("[ERROR] Video not found!")
        return None
    
    # 提取音频
    cmd = [FFMPEG_PATH, '-y', '-i', video_path, '-vn', '-acodec', 'pcm_s16le', '-ar', '16000', '-ac', '1', audio_path]
    result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    
    if os.path.exists(audio_path):
        size = os.path.getsize(audio_path)
        print(f"[3] Audio extracted! Size: {size / 1024:.2f} KB")
        return audio_path
    else:
        print(f"[ERROR] Audio extraction failed!")
        return None

def call_teleai_asr(audio_path):
    """调用 TeleAI ASR API"""
    print(f"\n[4] Calling TeleAI ASR API...")
    print(f"[5] API URL: {BASE_URL}")
    
    try:
        # 读取音频文件
        with open(audio_path, 'rb') as f:
            audio_data = f.read()
        
        print(f"[6] Audio size: {len(audio_data) / 1024:.2f} KB")
        
        # 调用 API - 使用 multipart/form-data
        response = requests.post(
            BASE_URL,
            headers={
                'Authorization': f'Bearer {API_KEY}',
            },
            files={
                'file': ('audio.wav', audio_data, 'audio/wav'),
            },
            data={
                'model': 'FunAudioLLM/SenseVoiceSmall',
                'language': 'zh',
            }
        )
        
        print(f"[7] Response status: {response.status_code}")
        
        if response.ok:
            result = response.json()
            print(f"\n[SUCCESS] TeleAI ASR completed!")
            print(f"Result: {json.dumps(result, ensure_ascii=False, indent=2)}")
            return result
        else:
            print(f"[ERROR] API error: {response.status_code}")
            print(f"Response: {response.text[:500]}")
            return None
            
    except Exception as e:
        print(f"[ERROR] API call failed: {e}")
        return None

def main():
    print("=" * 60)
    print("TeleAI/TeleSpeechASR Test")
    print("=" * 60)
    
    # 1. 提取音频
    audio_path = extract_audio(VIDEO_PATH)
    if not audio_path:
        return
    
    # 2. 调用 ASR
    result = call_teleai_asr(audio_path)
    
    # 3. 清理
    try:
        os.remove(audio_path)
        print("\n[Cleanup] Temp file removed")
    except:
        pass
    
    print("\n" + "=" * 60)
    if result:
        print("SUCCESS: TeleAI ASR test completed!")
        
        # 提取文本
        text = result.get('text', '')
        print(f"\nTranscribed Text ({len(text)} chars):")
        print("-" * 40)
        print(text)
        
        # 保存结果
        with open('verification/teleai_result.json', 'w', encoding='utf-8') as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        print(f"\nResult saved to: verification/teleai_result.json")
    else:
        print("FAILED: TeleAI ASR test failed")
    print("=" * 60)

if __name__ == "__main__":
    main()
