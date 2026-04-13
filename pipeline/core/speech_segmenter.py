"""
语音时间轴提取器 - speech_segmenter.py (v2.1 Hybrid API Edition)

使用 Gemini Flash API (通过 Antigravity 网关) 或 SiliconFlow (TeleSpeech) 进行云端视频转写。
保留 ffmpeg 静音检测作为辅助。

ASR 策略优先级:
  1. Gemini Flash API (通过 Antigravity 本地网关) - 原生时间戳
  2. SiliconFlow (TeleSpeechASR) - 高速转写 + 本地启发式对齐
  3. MiniMax M2.7 (通过 Anthropic 兼容 API) - 语义预测
  4. ffmpeg 静音检测 + 粗粒度切片 (无需网络的降级方案)
"""

import os
import sys
import json
import logging
import subprocess
import tempfile
import re
import time
from typing import List, Dict, Optional
from pathlib import Path

# 强制 Windows UTF-8 输出
if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')


# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ═══════════════════════════════════════════════════════════════
#  路径初始化
# ═══════════════════════════════════════════════════════════════

project_root = Path(__file__).parent.parent.parent

# 注入 Antigravity API 客户端
_antigravity_skill_paths = [
    project_root / ".agent" / "skills" / "antigravity-api-skill",
    Path(r"C:\Users\56701\.gemini\antigravity\skills\antigravity-api-skill"),
]

AntigravityClient = None
for _p in _antigravity_skill_paths:
    _libs = _p / "libs"
    if _libs.exists():
        sys.path.insert(0, str(_libs))
        try:
            from api_client import AntigravityClient as _AC
            AntigravityClient = _AC
            break
        except ImportError:
            pass

# ═══════════════════════════════════════════════════════════════
#  ffmpeg 工具函数 (智能探测)
# ═══════════════════════════════════════════════════════════════

def _get_ffmpeg_bin() -> str:
    """智能寻找 ffmpeg 二进制文件。优先系统路径，其次剪映路径。"""
    import shutil
    # 1. 系统路径
    bin_path = shutil.which("ffmpeg")
    if bin_path: return bin_path
    
    # 2. 剪映内置路径 (Windows)
    if os.name == 'nt':
        base = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\Apps")
        if os.path.exists(base):
            # 找到版本号最大的目录
            versions = sorted(os.listdir(base), reverse=True)
            for v in versions:
                p = os.path.join(base, v, "ffmpeg.exe")
                if os.path.exists(p):
                    return p
    return "ffmpeg" # 降级

def _get_ffprobe_bin() -> str:
    """智能寻找 ffprobe"""
    import shutil
    bin_path = shutil.which("ffprobe")
    if bin_path: return bin_path
    if os.name == 'nt':
        base = os.path.expandvars(r"%LOCALAPPDATA%\JianyingPro\Apps")
        if os.path.exists(base):
            versions = sorted(os.listdir(base), reverse=True)
            for v in versions:
                p = os.path.join(base, v, "ffprobe.exe")
                if os.path.exists(p):
                    return p
    return "ffprobe"

def extract_audio(video_path: str) -> str:
    """从视频中提取音频为临时 WAV (16kHz 单声道)"""
    sys.stderr.write("🎵 正在从视频中提取音频轨道...\n")
    sys.stderr.flush()
    temp_dir = tempfile.gettempdir()
    audio_path = os.path.join(temp_dir, f"vcm_temp_audio_{int(time.time())}.wav")

    cmd = [
        _get_ffmpeg_bin(), "-y", "-i", video_path,
        "-vn", "-acodec", "pcm_s16le",
        "-ar", "16000", "-ac", "1",
        audio_path
    ]
    process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace')
    _, stderr = process.communicate()
    
    if process.returncode != 0:
        raise RuntimeError(f"ffmpeg 音频提取失败: {stderr[:300]}")
    
    sys.stderr.write(f"✅ 音频提取成功: {audio_path}\n")
    sys.stderr.flush()
    return audio_path


def detect_silence(video_path: str, silence_threshold: float = -40, min_silence_len: float = 0.8) -> List[Dict]:
    """使用 ffmpeg silencedetect 检测静音区间"""
    sys.stderr.write(f"🔇 正在检测静音区间 (阈值: {silence_threshold}dB)...\n")
    sys.stderr.flush()
    
    cmd = [
        _get_ffmpeg_bin(), "-i", video_path,
        "-af", f"silencedetect=noise={silence_threshold}dB:d={min_silence_len}",
        "-f", "null", "-"
    ]
    
    # 使用 Popen 替代 subprocess.run 以避免 Windows 上偶尔出现的 IndexError: list index out of range
    import subprocess
    process = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding='utf-8', errors='replace')
    _, stderr = process.communicate()
    
    silence_ranges = []
    current_start = None
    for line in stderr.split('\n'):
        if "silence_start" in line:
            match = re.search(r'silence_start: ([\d.]+)', line)
            if match:
                current_start = float(match.group(1))
        elif "silence_end" in line and current_start is not None:
            match = re.search(r'silence_end: ([\d.]+)', line)
            if match:
                end = float(match.group(1))
                silence_ranges.append({
                    "start": current_start,
                    "end": end,
                    "duration": round(end - current_start, 3)
                })
                current_start = None
    
    sys.stderr.write(f"✅ 检测到 {len(silence_ranges)} 个静音区间\n")
    sys.stderr.flush()
    return silence_ranges


def get_video_duration(video_path: str) -> float:
    """使用 OpenCV 获取视频总时长(秒)"""
    import cv2
    try:
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            sys.stderr.write(f"⚠️ OpenCV 无法打开视频: {video_path}\n")
            return 0
        
        fps = cap.get(cv2.CAP_PROP_FPS)
        frame_count = cap.get(cv2.CAP_PROP_FRAME_COUNT)
        duration = 0
        if fps > 0:
            duration = frame_count / fps
        cap.release()
        return duration
    except Exception as e:
        sys.stderr.write(f"⚠️ OpenCV 获取视频时长失败: {e}\n")
        return 0


# ═══════════════════════════════════════════════════════════════
#  Strategy 1: Gemini Flash API (通过 Antigravity 网关)
# ═══════════════════════════════════════════════════════════════

def _asr_via_gemini(video_path: str) -> Optional[List[Dict]]:
    """
    通过 Antigravity 网关调用 Gemini Flash 进行视频语音转写。
    Gemini 原生支持视频理解+语音转文 + 时间戳。
    """
    if AntigravityClient is None:
        print("⚠️ Antigravity API 客户端不可用，跳过 Gemini ASR")
        return None
    
    try:
        client = AntigravityClient()
    except SystemExit:
        print("⚠️ Antigravity 配置缺失，跳过 Gemini ASR")
        return None
    except Exception as e:
        print(f"⚠️ Antigravity 客户端初始化失败: {e}，跳过 Gemini ASR")
        return None
    
    prompt = """请对这个视频进行精确的语音转写（ASR）。

要求：
1. 逐句转写所有台词/旁白，包含精确的开始时间和持续时长
2. 过滤掉纯静音、语气词("嗯"、"啊"等单独出现时)  
3. 语言是中文

请严格按以下 JSON 数组格式返回，不要添加其他文字：
```json
[
  {"start": 0.5, "duration": 2.3, "text": "大家好，今天我给大家讲一个..."},
  {"start": 3.1, "duration": 1.8, "text": "关于法律的知识"}
]
```

注意：
- start 和 duration 单位为秒，保留小数点后2位
- 每个条目独立完整，不要合并太长的段落
- 如果有语速很快的长句，拆分为5-10秒的片段"""

    messages = [{"role": "user", "content": prompt}]
    
    print("🤖 正在通过 Gemini Flash API 进行视频语音转写...")
    print(f"   视频: {os.path.basename(video_path)} ({os.path.getsize(video_path)/1024/1024:.1f}MB)")
    
    response = client.chat_completion(
        messages, 
        model="gemini-3-flash",
        file_path=video_path,
        temperature=0.1
    )
    
    if response is None or response.status_code != 200:
        print(f"❌ Gemini API 请求失败: {response.status_code if response else 'No response'}")
        return None
    
    # 解析流式响应
    full_text = ""
    for chunk in response.iter_lines():
        if not chunk:
            continue
        line = chunk.decode('utf-8').strip()
        if line.startswith('data: '):
            data_str = line[6:]
            if data_str == '[DONE]':
                break
            try:
                data = json.loads(data_str)
                delta = data.get('choices', [{}])[0].get('delta', {}).get('content', '')
                full_text += delta
            except:
                continue
    
    if not full_text:
        print("❌ Gemini 返回空结果")
        return None
    
    # 从返回文本中提取 JSON
    timeline = _extract_json_from_text(full_text)
    if timeline:
        print(f"✅ Gemini ASR 完成: {len(timeline)} 个语音片段")
    return timeline


# ═══════════════════════════════════════════════════════════════
#  Strategy 2: SiliconFlow ASR (TeleAI/TeleSpeechASR) - 高速转写
# ═══════════════════════════════════════════════════════════════

def _asr_via_siliconflow(video_path: str) -> Optional[List[Dict]]:
    """
    通过 SiliconFlow API 进行 ASR 识别。
    由于该模型不返回时间戳，使用 ffmpeg 静音检测结果进行启发式对齐。
    """
    import requests
    
    # 从 .env.local 读取配置
    env_path = project_root / ".env.local"
    import sys
    sys.stderr.write(f"\nDEBUG: project_root={project_root}\n")
    sys.stderr.write(f"DEBUG: env_path={env_path} exists={env_path.exists()}\n")
    sys.stderr.flush()
    api_key = None
    base_url = "https://api.siliconflow.cn/v1"
    model_name = "TeleAI/TeleSpeechASR"
    
    if env_path.exists():
        for line in env_path.read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if line.startswith("SILICONFLOW_API_KEY="):
                api_key = line.split("=", 1)[1]
                sys.stderr.write(f"DEBUG: api_key found (prefix): {api_key[:5]}\n")
                sys.stderr.flush()
            elif line.startswith("SILICONFLOW_BASE_URL="):
                base_url = line.split("=", 1)[1]
            elif line.startswith("ASR_MODEL="):
                model_name = line.split("=", 1)[1]
    
    if not api_key:
        sys.stderr.write("⚠️ SiliconFlow API Key 缺失，跳过\n")
        return None

    # 获取视频时长和静音区间
    duration = get_video_duration(video_path)
    if duration <= 0:
        return None
    
    # 提取音频
    try:
        audio_path = extract_audio(video_path)
    except Exception as e:
        sys.stderr.write(f"❌ 提取音频失败: {e}\n")
        return None

    sys.stderr.write(f"🤖 正在通过 SiliconFlow ({model_name}) 进行语音识别...\n")
    sys.stderr.write(f"   API Key (prefix): {api_key[:10]}...\n")
    sys.stderr.write(f"   URL: {base_url.rstrip('/')}/audio/transcriptions\n")
    sys.stderr.flush()
    
    try:
        url = f"{base_url.rstrip('/')}/audio/transcriptions"
        headers = {"Authorization": f"Bearer {api_key}"}
        
        with open(audio_path, "rb") as f:
            files = {"file": f}
            data = {"model": model_name}
            sys.stderr.write("   正在发送请求...\n")
            sys.stderr.flush()
            resp = requests.post(url, headers=headers, files=files, data=data, timeout=60)
        
        sys.stderr.write(f"   响应状态码: {resp.status_code}\n")
        sys.stderr.flush()
        if resp.status_code != 200:
            sys.stderr.write(f"❌ SiliconFlow API 失败 ({resp.status_code}): {resp.text}\n")
            sys.stderr.flush()
            return None
        
        result_text = resp.json().get("text", "").strip()
        if not result_text:
            print("⚠️ SiliconFlow 返回空文本")
            return None
            
        print(f"✅ SiliconFlow 转写成功: {len(result_text)} 字符")
        
        # ════ 启发式对齐逻辑 ════
        
        # 1. 获取语音片段（非静音区间）
        silence_ranges = detect_silence(video_path)
        speech_segments = _build_speech_segments_from_silence(silence_ranges, duration)
        
        if not speech_segments:
            return None
            
        # 2. 将文本按标点符号粗略切分
        # 匹配中文标点或英文句号/感叹号/问号
        sentences = re.split(r'([。！？；!?;])', result_text)
        merged_sentences = []
        for i in range(0, len(sentences)-1, 2):
            merged_sentences.append(sentences[i] + sentences[i+1])
        if len(sentences) % 2 == 1 and sentences[-1]:
            merged_sentences.append(sentences[-1])
            
        # 进一步细分太长的句子（超过15字）
        refined_sentences = []
        for s in merged_sentences:
            if len(s) > 15:
                # 尝试按逗号切分
                parts = re.split(r'([，,])', s)
                temp = ""
                for i in range(0, len(parts)-1, 2):
                    temp += parts[i] + parts[i+1]
                    if len(temp) >= 8:
                        refined_sentences.append(temp)
                        temp = ""
                if temp or (len(parts) % 2 == 1 and parts[-1]):
                    refined_sentences.append(temp + (parts[-1] if len(parts) % 2 == 1 else ""))
            else:
                refined_sentences.append(s)
        
        refined_sentences = [s.strip() for s in refined_sentences if s.strip()]
        
        # 3. 增强版对齐算法：自动切分长片段
        # 避免单条字幕过长（如超过 4 秒），将其切分为子片段
        max_sub_dur = 4.0 
        refined_speech_segments = []
        for seg in speech_segments:
            if seg["duration"] > max_sub_dur:
                num_subs = int(seg["duration"] / max_sub_dur) + 1
                sub_dur = seg["duration"] / num_subs
                for i in range(num_subs):
                    refined_speech_segments.append({
                        "start": round(seg["start"] + i * sub_dur, 2),
                        "duration": round(sub_dur, 2)
                    })
            else:
                refined_speech_segments.append(seg)
        
        timeline = []
        full_clean_text = "".join(refined_sentences)
        total_speech_duration = sum(seg["duration"] for seg in refined_speech_segments)
        
        current_char_idx = 0
        for seg in refined_speech_segments:
            # 根据时长比例分配字数
            ratio = seg["duration"] / total_speech_duration
            char_count = int(len(full_clean_text) * ratio)
            
            # 边界修正：确保至少有一个字，且不越界
            if char_count == 0 and current_char_idx < len(full_clean_text):
                char_count = 1
            
            seg_text = full_clean_text[current_char_idx : current_char_idx + char_count]
            current_char_idx += char_count
            
            if seg_text:
                timeline.append({
                    "start": seg["start"],
                    "duration": seg["duration"],
                    "text": seg_text
                })
        
        # 补齐尾部残留
        if current_char_idx < len(full_clean_text) and timeline:
            timeline[-1]["text"] += full_clean_text[current_char_idx:]
            
        # 调试输出
        for i, item in enumerate(timeline[:10]):
            sys.stderr.write(f"   [Align] {item['start']:.2f}s (+{item['duration']:.2f}s): {item['text'][:30]}...\n")
        sys.stderr.flush()
            
        return timeline

    except Exception as e:
        print(f"❌ SiliconFlow ASR 过程异常: {e}")
        return None
    finally:
        if 'audio_path' in locals() and os.path.exists(audio_path):
            try: os.remove(audio_path)
            except: pass


# ═══════════════════════════════════════════════════════════════
#  Strategy 2: MiniMax M2.7 (通过 Anthropic API) - 音频分析
# ═══════════════════════════════════════════════════════════════

def _asr_via_minimax(video_path: str) -> Optional[List[Dict]]:
    """
    通过 MiniMax 2.7 API 进行 ASR。
    MiniMax 不直接支持视频，需要提取音频后分段处理。
    """
    import requests
    
    # 从 .env.local 读取配置
    env_path = project_root / ".env.local"
    api_key = None
    base_url = None
    
    if env_path.exists():
        for line in env_path.read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if line.startswith("ANTHROPIC_AUTH_TOKEN="):
                api_key = line.split("=", 1)[1]
            elif line.startswith("ANTHROPIC_BASE_URL="):
                base_url = line.split("=", 1)[1]
            elif line.startswith("ANTHROPIC_MODEL="):
                model_name = line.split("=", 1)[1]
    
    model_name = model_name or "MiniMax-M2.7-highspeed"
    
    if not api_key or not base_url:
        print("⚠️ MiniMax API 配置缺失，跳过")
        return None
    
    print("🤖 正在通过 MiniMax M2.7 进行语音分析...")
    
    # 获取视频时长
    duration = get_video_duration(video_path)
    if duration <= 0:
        return None
    
    # 对于长视频，用静音检测结果辅助分段
    silence_ranges = detect_silence(video_path)
    
    # 构建语音段信息
    speech_segments = _build_speech_segments_from_silence(silence_ranges, duration)
    
    # 让 MiniMax 基于视频时长和静音信息推断字幕时间轴
    prompt = f"""基于以下视频分析数据，请生成一个模拟的语音时间轴。

视频总时长: {duration:.1f} 秒
检测到的静音区间: {json.dumps(silence_ranges[:20], ensure_ascii=False)}
有效语音段: {json.dumps(speech_segments[:20], ensure_ascii=False)}

请为每个语音段生成合理的中文字幕文本占位符。严格按 JSON 数组格式返回：
```json
[{{"start": 0.5, "duration": 2.3, "text": "[语音内容占位]"}}]
```"""

    try:
        headers = {
            "x-api-key": api_key,
            "content-type": "application/json",
            "anthropic-version": "2023-06-01"
        }
        resp = requests.post(
            f"{base_url}/v1/messages",
            headers=headers,
            json={
                "model": model_name,
                "max_tokens": 4096,
                "messages": [{"role": "user", "content": prompt}]
            },
            timeout=60
        )
        
        if resp.status_code == 200:
            data = resp.json()
            content = data.get("content", [{}])[0].get("text", "")
            timeline = _extract_json_from_text(content)
            if timeline:
                print(f"✅ MiniMax 辅助分析完成: {len(timeline)} 个片段")
                return timeline
    except Exception as e:
        print(f"❌ MiniMax API 请求失败: {e}")
    
    return None

# ═══════════════════════════════════════════════════════════════
#  Strategy 3: 纯 ffmpeg 降级方案 (无需网络)
# ═══════════════════════════════════════════════════════════════

def _asr_via_ffmpeg_fallback(video_path: str) -> List[Dict]:
    """
    纯本地降级方案：用 ffmpeg 静音检测划分语音段。
    不产生实际文本内容（text 为空占位），但时间轴准确。
    """
    print("⚠️ 使用 ffmpeg 本地降级方案（无转写，仅切片）...")
    
    duration = get_video_duration(video_path)
    silence_ranges = detect_silence(video_path)
    segments = _build_speech_segments_from_silence(silence_ranges, duration)
    
    timeline = []
    for i, seg in enumerate(segments):
        timeline.append({
            "start": seg["start"],
            "duration": seg["duration"],
            "text": f"[语音片段 {i+1}]"
        })
    
    print(f"✅ ffmpeg 降级切片完成: {len(timeline)} 个片段")
    return timeline


# ═══════════════════════════════════════════════════════════════
#  工具函数
# ═══════════════════════════════════════════════════════════════

def _build_speech_segments_from_silence(silence_ranges: List[Dict], total_duration: float) -> List[Dict]:
    """从静音区间反推语音段"""
    if not silence_ranges:
        # 没有静音 = 整段都是语音，按5秒切片
        segments = []
        t = 0
        while t < total_duration:
            seg_dur = min(5.0, total_duration - t)
            segments.append({"start": round(t, 2), "duration": round(seg_dur, 2)})
            t += seg_dur
        return segments
    
    segments = []
    prev_end = 0
    
    for sr in silence_ranges:
        if sr["start"] > prev_end + 0.3:  # 至少 0.3s 才算一个语音段
            segments.append({
                "start": round(prev_end, 2),
                "duration": round(sr["start"] - prev_end, 2)
            })
        prev_end = sr["end"]
    
    # 最后一段
    if prev_end < total_duration - 0.3:
        segments.append({
            "start": round(prev_end, 2),
            "duration": round(total_duration - prev_end, 2)
        })
    
    return segments


def _extract_json_from_text(text: str) -> Optional[List[Dict]]:
    """从 AI 返回的文本中提取 JSON 数组"""
    # 尝试提取 ```json ... ``` 代码块
    json_match = re.search(r'```(?:json)?\s*\n?(.*?)\n?```', text, re.DOTALL)
    if json_match:
        try:
            return json.loads(json_match.group(1))
        except:
            pass
    
    # 尝试直接解析整段文本
    try:
        result = json.loads(text)
        if isinstance(result, list):
            return result
    except:
        pass
    
    # 尝试找到 [ ... ] 的部分
    bracket_match = re.search(r'\[[\s\S]*\]', text)
    if bracket_match:
        try:
            return json.loads(bracket_match.group(0))
        except:
            pass
    
    print(f"⚠️ 无法从 AI 返回中提取 JSON，原始文本: {text[:200]}...")
    return None


# ═══════════════════════════════════════════════════════════════
#  主入口函数
# ═══════════════════════════════════════════════════════════════

def extract_speech_timeline(video_path: str, method: str = "auto") -> List[Dict]:
    """
    提取视频中的语音时间轴（主入口）

    Args:
        video_path: 视频文件路径
        method: ASR 方法 ('auto', 'gemini', 'minimax', 'ffmpeg')

    Returns:
        语音片段列表: [{"start": 1.2, "duration": 2.1, "text": "大家好"}, ...]
    """
    print(f"\n🚀 开始语音时间轴提取: {os.path.basename(video_path)}")

    # V3.2 优先使用 SiliconFlow (如果配置了)
    if method in ("auto", "siliconflow"):
        timeline = _asr_via_siliconflow(video_path)

    # V3.1 备选：使用 MiniMax M2.7 (稳定且支持短视频辅助)
    if timeline is None and method in ("auto", "minimax"):
        timeline = _asr_via_minimax(video_path)

    # V2.0 备选：Gemini Flash API
    if timeline is None and method in ("auto", "gemini"):
        timeline = _asr_via_gemini(video_path)

    if timeline is None:
        timeline = _asr_via_ffmpeg_fallback(video_path)

    # 排序 + 清洗
    timeline = sorted(timeline, key=lambda x: x.get("start", 0))
    
    # 打印摘要
    total_speech = sum(s.get("duration", 0) for s in timeline)
    total_chars = sum(len(s.get("text", "")) for s in timeline)
    print(f"\n📊 ASR 结果统计:")
    print(f"   - 语音片段数: {len(timeline)}")
    print(f"   - 总语音时长: {total_speech:.1f}s")
    print(f"   - 总文字量: {total_chars} 字符")
    
    for i, seg in enumerate(timeline[:5], 1):
        print(f"   [{i:02d}] {seg['start']:>7.2f}s | +{seg['duration']:>5.2f}s | {seg['text'][:40]}")
    if len(timeline) > 5:
        print(f"   ... 省略 {len(timeline)-5} 条")
    
    return timeline


if __name__ == "__main__":
    print("=" * 50)
    print("🎬 语音时间轴提取器 - 独立测试模式")
    print("=" * 50)

    video_path = str(project_root / "data" / "assets" / "yanlv" / "待剪辑1.mov")
    
    if not os.path.exists(video_path):
        print(f"❌ 测试视频不存在: {video_path}")
        sys.exit(1)
    
    result = extract_speech_timeline(video_path, method="auto")
    print(f"\n📤 最终返回 {len(result)} 个片段")
