"""
Whisper ASR 测试脚本
使用本地 Whisper 模型进行语音转写
"""
import whisper
import json
import subprocess
import os
import sys
import tempfile

# 配置
VIDEO_PATH = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/待剪辑1.mov"
FFMPEG_PATH = 'C:\\ffmpeg-5.1.2-essentials_build\\bin\\ffmpeg.exe'

def extract_audio(video_path):
    """提取音频为临时 WAV 文件"""
    temp_dir = tempfile.gettempdir()
    audio_path = os.path.join(temp_dir, "whisper_audio.wav")
    
    print("[1] Video path configured")
    print("[2] Audio output:", audio_path)
    
    if not os.path.exists(video_path):
        print("ERROR: Video file not found!")
        return None
    
    # 使用 PowerShell 调用 FFmpeg，避免编码问题
    ps_script = f'''
    & '{FFMPEG_PATH}' -y -i '{video_path}' -vn -acodec pcm_s16le -ar 16000 -ac 1 '{audio_path}'
    '''
    
    print("[3] Extracting audio with FFmpeg...")
    result = subprocess.run(
        ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', ps_script],
        shell=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE
    )
    
    if os.path.exists(audio_path):
        print("[OK] Audio extracted!")
        return audio_path
    else:
        print("ERROR: Audio extraction failed")
        return None

def run_whisper_asr(audio_path):
    """运行 Whisper ASR"""
    print("\n[4] Loading Whisper model...")
    
    try:
        model = whisper.load_model("small", device="cpu")
        print("[OK] Model loaded (CPU mode)!")
    except Exception as e:
        print(f"ERROR: Model load failed: {e}")
        return None
    
    print("\n[5] Running Whisper ASR...")
    try:
        result = model.transcribe(
            audio_path,
            language='zh',
            verbose=False,
            task='transcribe'
        )
        print("[OK] Transcription complete!")
        return result
    except Exception as e:
        print(f"ERROR: Transcription failed: {e}")
        return None

def main():
    print("=" * 60)
    print("Whisper Local ASR Test")
    print("=" * 60)
    
    # 1. 提取音频
    audio_path = extract_audio(VIDEO_PATH)
    if not audio_path:
        sys.exit(1)
    
    # 2. 运行 Whisper ASR
    result = run_whisper_asr(audio_path)
    
    # 3. 清理临时文件
    try:
        os.remove(audio_path)
        print("\n[Cleanup] Temp audio file removed")
    except:
        pass
    
    # 4. 输出结果
    print("\n" + "=" * 60)
    if result:
        print("SUCCESS: Whisper ASR completed!")
        print("=" * 60)
        
        print("\n--- Transcribed Text ---")
        print(result.get('text', ''))
        
        segments = result.get('segments', [])
        print(f"\n--- Subtitle Segments ({len(segments)} total) ---")
        for i, seg in enumerate(segments):
            start = seg.get('start', 0)
            end = seg.get('end', 0)
            text = seg.get('text', '').strip()
            print(f"  [{i+1}] {start:.1f}s - {end:.1f}s: {text}")
        
        # 保存结果到文件
        output_path = "verification/whisper_result.json"
        with open(output_path, 'w', encoding='utf-8') as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        print(f"\nResult saved to: {output_path}")
    else:
        print("ERROR: Whisper ASR failed")
    
    print("\n" + "=" * 60)

if __name__ == "__main__":
    main()
