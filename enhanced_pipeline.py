#!/usr/bin/env python3
"""
Enhanced Video Pipeline - 完整增强流水线
=========================================

整合所有风格匹配模块，端到端生产口播视频：
1. 解析模板项目
2. ASR 语音识别
3. 生成剪辑蓝图 (规则 + 可选 LLM)
4. 应用颜色风格 (LUT)
5. 应用转场效果
6. 音频 ducking
7. 输出最终视频

Usage:
    python enhanced_pipeline.py --input "video.mp4" --template "template.json" --output "output/"

    # 启用 LLM 辅助
    ENABLE_LLM_DIRECTOR=true python enhanced_pipeline.py --input "video.mp4" --llm

    # 风格匹配模式
    python enhanced_pipeline.py --input "video.mp4" --style-video "style.mp4" --output "output/"
"""

import os
import sys
import io
import json
import time
import tempfile
import subprocess
from pathlib import Path
from typing import Dict, List, Optional, Any, Tuple

# Fix GBK encoding on Chinese Windows
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

current_dir = Path(__file__).parent.absolute()
PROJECT_ROOT = current_dir

# 导入内部模块
# 添加 jianying-editor-skill 到路径
skill_root = current_dir / "jianying-editor-skill"
os.environ["JY_SKILL_ROOT"] = str(skill_root)
sys.path.insert(0, str(skill_root / "scripts"))

# 导入风格匹配模块
try:
    from color_grader import (
        match_video_color_style,
        extract_key_frames,
        analyze_color_profile,
        generate_cube_lut,
        apply_lut_to_video
    )
    COLOR_GRADER_AVAILABLE = True
except ImportError as e:
    print(f"[Warning] color_grader 模块导入失败: {e}")
    COLOR_GRADER_AVAILABLE = False

try:
    from advanced_transitions import (
        apply_transitions_to_timeline,
        generate_transition_filter,
        classify_transition,
        get_fallback_for_unsupported,
        is_supported
    )
    ADVANCED_TRANSITIONS_AVAILABLE = True
except ImportError as e:
    print(f"[Warning] advanced_transitions 模块导入失败: {e}")
    ADVANCED_TRANSITIONS_AVAILABLE = False

try:
    from audio_ducking import (
        process_audio_ducker,
        load_speech_segments_from_json,
        SpeechSegment,
        DuckingConfig,
        segments_to_speech_segments
    )
    AUDIO_DUCKING_AVAILABLE = True
except ImportError as e:
    print(f"[Warning] audio_ducking 模块导入失败: {e}")
    AUDIO_DUCKING_AVAILABLE = False

try:
    from ai_director import (
        parse_style_intent,
        generate_blueprint_with_llm,
        generate_blueprint_rule_based,
        suggest_cut_points
    )
    AI_DIRECTOR_AVAILABLE = True
except ImportError as e:
    print(f"[Warning] ai_director 模块导入失败: {e}")
    AI_DIRECTOR_AVAILABLE = False

try:
    from template_parser import parse_template
    from speech_segmenter import transcribe, save_segments_json
    from style_applicator import apply_template_to_project
    TEMPLATE_PARSER_AVAILABLE = True
except ImportError as e:
    print(f"[Warning] template_parser 模块导入失败: {e}")
    TEMPLATE_PARSER_AVAILABLE = False


# =============================================================================
# 配置
# =============================================================================

DEFAULT_OUTPUT_DIR = "output"
DEFAULT_LUT_NAME = "generated_style.cube"
DEFAULT_TRANSITION = "dissolve"
DEFAULT_TRANSITION_DURATION = 0.5

# 燕律视频规格 (从客户需求参考)
YANLV_SPEC = {
    "resolution": {"width": 1080, "height": 1920},
    "subtitle_colors": ["#ffde00", "#ab2c3b", "#2d2d2d", "#a74f59"],
    "default_subtitle_color": "#ffffff",
    "format": "1080x1920竖屏"
}


# =============================================================================
# 工具函数
# =============================================================================

def get_video_duration(video_path: str) -> float:
    """获取视频时长"""
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        video_path
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        return float(result.stdout.strip())
    except Exception:
        return 0.0


def get_video_metadata(video_path: str) -> dict:
    """获取视频元数据"""
    metadata = {
        "duration": get_video_duration(video_path),
        "path": video_path,
        "exists": os.path.exists(video_path)
    }

    if not metadata["exists"]:
        return metadata

    try:
        cmd = [
            "ffprobe", "-v", "quiet",
            "-print_format", "json",
            "-show_streams", video_path
        ]
        result = subprocess.run(cmd, capture_output=True)
        if result.returncode == 0:
            data = json.loads(result.stdout.decode('utf-8', errors='replace'))
            for stream in data.get("streams", []):
                if stream.get("codec_type") == "video":
                    metadata["width"] = stream.get("width", 1080)
                    metadata["height"] = stream.get("height", 1920)
                    metadata["fps"] = eval(stream.get("r_frame_rate", "30/1"))
                    break
    except Exception:
        pass

    return metadata


def ensure_dir(path: str) -> str:
    """确保目录存在"""
    if not path:
        path = DEFAULT_OUTPUT_DIR
    os.makedirs(path, exist_ok=True)
    return path


def cleanup_temp_files(files: List[str]):
    """清理临时文件"""
    for f in files:
        try:
            if os.path.exists(f):
                os.remove(f)
        except Exception:
            pass


# =============================================================================
# Step 1: 模板解析
# =============================================================================

def parse_template_project(template_path: str) -> dict:
    """
    解析模板项目文件

    Args:
        template_path: 模板 JSON 文件路径或草稿名

    Returns:
        dict: 模板规范
    """
    if not TEMPLATE_PARSER_AVAILABLE:
        print("[Warning] template_parser 不可用，使用简化解析")
        # 尝试直接读取 JSON
        if os.path.exists(template_path):
            with open(template_path, 'r', encoding='utf-8') as f:
                return json.load(f)
        return {}

    try:
        template_spec = parse_template(draft_path=template_path) if os.path.exists(template_path) else parse_template(draft_name=template_path)
        return template_spec
    except Exception as e:
        print(f"[Warning] 模板解析失败: {e}")
        return {}


def analyze_template_style(template_spec: dict) -> dict:
    """
    分析模板风格

    Args:
        template_spec: 模板规范

    Returns:
        dict: 风格分析结果
    """
    if AI_DIRECTOR_AVAILABLE:
        return parse_style_intent(template_spec)

    # 简化实现
    return {
        "mood": "unknown",
        "pace": "medium",
        "style": "unknown",
        "keywords": []
    }


# =============================================================================
# Step 2: 语音识别
# =============================================================================

def extract_speech(input_video: str, method: str = "auto") -> List[dict]:
    """
    执行语音识别

    Args:
        input_video: 输入视频路径
        method: ASR 方法 (auto/whisper/gemini/minimax)

    Returns:
        List of speech segments
    """
    if not TEMPLATE_PARSER_AVAILABLE:
        print("[Warning] speech_segmenter 不可用，返回空列表")
        return []

    try:
        segments = transcribe(input_video, method=method)
        return segments
    except Exception as e:
        print(f"[Warning] 语音识别失败: {e}")
        return []


# =============================================================================
# Step 3: 剪辑蓝图生成
# =============================================================================

def generate_clipping_blueprint(
    video_metadata: dict,
    template_analysis: dict,
    speech_segments: List[dict],
    use_llm: bool = False
) -> dict:
    """
    生成剪辑蓝图

    Args:
        video_metadata: 视频元数据
        template_analysis: 模板分析结果
        speech_segments: 语音片段
        use_llm: 是否使用 LLM

    Returns:
        dict: 剪辑蓝图
    """
    if use_llm and AI_DIRECTOR_AVAILABLE:
        os.environ["ENABLE_LLM_DIRECTOR"] = "true"
        return generate_blueprint_with_llm(video_metadata, template_analysis, speech_segments)
    elif AI_DIRECTOR_AVAILABLE:
        return generate_blueprint_rule_based(video_metadata, speech_segments)
    else:
        # 简化实现
        return {
            "pace": "medium",
            "transition_interval": 3.0,
            "recommended_transitions": ["dissolve", "fade"],
            "cut_points": suggest_cut_points(speech_segments, video_metadata.get("duration", 60)),
            "bgm_volume": 0.2
        }


# =============================================================================
# Step 4: 颜色风格应用
# =============================================================================

def apply_color_style(
    input_video: str,
    style_video: str,
    output_dir: str,
    output_name: str = "color_graded.mp4"
) -> Tuple[str, dict]:
    """
    应用颜色风格 (如果有风格参考视频)

    Args:
        input_video: 输入视频
        style_video: 风格参考视频
        output_dir: 输出目录
        output_name: 输出文件名

    Returns:
        Tuple of (output_path, color_profile)
    """
    if not COLOR_GRADER_AVAILABLE:
        print("[Info] 跳过颜色风格 (color_grader 不可用)")
        return input_video, {}

    if not style_video or not os.path.exists(style_video):
        print("[Info] 无风格参考视频，跳过颜色匹配")
        return input_video, {}

    output_path = os.path.join(output_dir, output_name)
    ensure_dir(output_dir)

    print(f"[Step 4] 应用颜色风格: {style_video}")
    result = match_video_color_style(input_video, style_video, output_path)

    if result.get("success"):
        print(f"[Step 4] 颜色风格应用成功: {result.get('lut_path')}")
        return output_path, result.get("profile", {})
    else:
        print(f"[Step 4] 颜色风格应用失败: {result.get('error')}")
        return input_video, {}


# =============================================================================
# Step 5: 转场应用
# =============================================================================

def apply_transitions(
    video_clips: List[dict],
    blueprint: dict,
    output_dir: str,
    output_name: str = "with_transitions.mp4"
) -> Tuple[str, dict]:
    """
    应用转场效果

    Args:
        video_clips: 视频片段列表 [{"path": str, "start": float, "duration": float}]
        blueprint: 剪辑蓝图
        output_dir: 输出目录
        output_name: 输出文件名

    Returns:
        Tuple of (output_path, result_dict)
    """
    if not ADVANCED_TRANSITIONS_AVAILABLE:
        print("[Info] 跳过转场应用 (advanced_transitions 不可用)")
        # 返回第一个视频
        if video_clips:
            return video_clips[0].get("path", ""), {"skipped": True}
        return "", {"error": "No clips"}

    if len(video_clips) < 2:
        print("[Info] 视频片段少于2个，跳过转场")
        return video_clips[0].get("path", "") if video_clips else "", {"skipped": True}

    output_path = os.path.join(output_dir, output_name)
    ensure_dir(output_dir)

    # 构建时间线 JSON
    timeline = {
        "clips": video_clips,
        "transitions": []
    }

    # 从蓝图中获取转场建议
    recommended_transitions = blueprint.get("recommended_transitions", [DEFAULT_TRANSITION])
    transition_interval = blueprint.get("transition_interval", DEFAULT_TRANSITION_DURATION)

    # 生成转场
    for i in range(len(video_clips) - 1):
        transition_type = recommended_transitions[i % len(recommended_transitions)]
        timeline["transitions"].append({
            "type": transition_type,
            "clip1_index": i,
            "clip2_index": i + 1,
            "duration": transition_interval
        })

    print(f"[Step 5] 应用 {len(timeline['transitions'])} 个转场")
    result = apply_transitions_to_timeline(timeline, output_path)

    if result.get("success"):
        print(f"[Step 5] 转场应用成功: {output_path}")
    else:
        print(f"[Step 5] 转场应用失败: {result.get('errors')}")

    return output_path, result


# =============================================================================
# Step 6: 音频处理 (Ducking)
# =============================================================================

def process_audio(
    input_video: str,
    speech_segments: List[dict],
    output_dir: str,
    output_name: str = "final.mp4"
) -> Tuple[str, dict]:
    """
    处理音频 (Ducking)

    Args:
        input_video: 输入视频
        speech_segments: 语音片段
        output_dir: 输出目录
        output_name: 输出文件名

    Returns:
        Tuple of (output_path, result_dict)
    """
    if not AUDIO_DUCKING_AVAILABLE:
        print("[Info] 跳过音频处理 (audio_ducking 不可用)")
        return input_video, {"skipped": True}

    if not speech_segments:
        print("[Info] 无语音片段，跳过音频处理")
        return input_video, {"skipped": True}

    output_path = os.path.join(output_dir, output_name)
    ensure_dir(output_dir)

    print(f"[Step 6] 处理音频 ducking ({len(speech_segments)} 段)")

    try:
        # 转换语音片段格式
        speech_segs = segments_to_speech_segments(speech_segments)

        # 创建 ducking 配置
        config = DuckingConfig(
            depth_db=-12,
            attack_ms=50,
            release_ms=100
        )

        result = process_audio_ducker(
            input_video,
            speech_segments=speech_segs,
            output_path=output_path,
            config=config
        )

        print(f"[Step 6] 音频处理完成: {result}")
        return result, {"success": True}

    except Exception as e:
        print(f"[Step 6] 音频处理失败: {e}")
        return input_video, {"error": str(e)}


# =============================================================================
# 主流程
# =============================================================================

def enhanced_video_pipeline(
    input_video: str,
    template_project: str = None,
    style_video: str = None,
    output_dir: str = DEFAULT_OUTPUT_DIR,
    use_llm: bool = False,
    asr_method: str = "auto",
    output_name: str = "final.mp4"
) -> dict:
    """
    完整增强流水线

    Steps:
    1. 解析模板项目
    2. ASR 语音识别
    3. 生成剪辑蓝图 (规则 + 可选 LLM)
    4. 应用颜色风格 (LUT)
    5. 应用转场效果
    6. 音频 ducking
    7. 输出最终视频

    Args:
        input_video: 输入视频路径
        template_project: 模板项目路径 (可选)
        style_video: 风格参考视频路径 (可选)
        output_dir: 输出目录
        use_llm: 是否使用 LLM 辅助
        asr_method: ASR 方法
        output_name: 最终输出文件名

    Returns:
        dict: 处理结果
    """
    start_time = time.time()
    result = {
        "success": False,
        "input_video": input_video,
        "output_video": None,
        "steps": {},
        "errors": [],
        "elapsed_seconds": 0
    }

    # 验证输入
    if not os.path.exists(input_video):
        result["errors"].append(f"输入视频不存在: {input_video}")
        return result

    ensure_dir(output_dir)

    temp_files = []
    temp_color_graded = input_video

    try:
        # ─── Step 1: 模板解析 ───
        print("\n" + "=" * 50)
        print("[Step 1] 解析模板项目")
        template_spec = {}
        if template_project:
            template_spec = parse_template_project(template_project)
            template_analysis = analyze_template_style(template_spec)
        else:
            template_analysis = {
                "mood": "unknown",
                "pace": "medium",
                "style": "unknown",
                "keywords": []
            }
        result["steps"]["template_parsing"] = {"success": True, "analysis": template_analysis}
        print(f"[Step 1] 模板解析完成: {template_analysis}")

        # ─── Step 2: 语音识别 ───
        print("\n" + "-" * 50)
        print("[Step 2] 语音识别")
        video_metadata = get_video_metadata(input_video)
        speech_segments = extract_speech(input_video, method=asr_method)
        result["steps"]["speech_recognition"] = {
            "success": True,
            "segments_count": len(speech_segments)
        }
        print(f"[Step 2] 语音识别完成: {len(speech_segments)} 段")

        # 保存语音片段
        if speech_segments:
            segments_path = os.path.join(output_dir, "speech_segments.json")
            with open(segments_path, 'w', encoding='utf-8') as f:
                json.dump(speech_segments, f, ensure_ascii=False, indent=2)
            print(f"[Step 2] 语音片段已保存: {segments_path}")

        # ─── Step 3: 剪辑蓝图 ───
        print("\n" + "-" * 50)
        print(f"[Step 3] 生成剪辑蓝图 (LLM: {'启用' if use_llm else '禁用'})")
        blueprint = generate_clipping_blueprint(
            video_metadata,
            template_analysis,
            speech_segments,
            use_llm=use_llm
        )
        result["steps"]["blueprint"] = {
            "success": True,
            "pace": blueprint.get("pace", "unknown"),
            "transition_interval": blueprint.get("transition_interval", 0),
            "cut_points_count": len(blueprint.get("cut_points", []))
        }
        print(f"[Step 3] 剪辑蓝图: pace={blueprint.get('pace')}, "
              f"transitions={len(blueprint.get('recommended_transitions', []))}")

        # ─── Step 4: 颜色风格 ───
        print("\n" + "-" * 50)
        print(f"[Step 4] 应用颜色风格")
        if style_video and os.path.exists(style_video):
            temp_color_graded, color_profile = apply_color_style(
                input_video, style_video, output_dir, "color_graded.mp4"
            )
            result["steps"]["color_grading"] = {
                "success": True,
                "lut_path": color_profile.get("lut_path"),
                "profile": color_profile
            }
        else:
            print("[Step 4] 跳过 (无风格参考视频)")
            result["steps"]["color_grading"] = {"skipped": True}

        # ─── Step 5: 转场应用 ───
        print("\n" + "-" * 50)
        print("[Step 5] 应用转场")
        video_clips = [
            {
                "path": temp_color_graded,
                "start": 0,
                "duration": video_metadata.get("duration", 30)
            }
        ]

        if len(video_clips) >= 2:
            output_with_transitions, transition_result = apply_transitions(
                video_clips, blueprint, output_dir, "with_transitions.mp4"
            )
            result["steps"]["transitions"] = transition_result
        else:
            output_with_transitions = temp_color_graded
            result["steps"]["transitions"] = {"skipped": True}

        # ─── Step 6: 音频处理 ───
        print("\n" + "-" * 50)
        print("[Step 6] 音频处理 (Ducking)")
        final_output = os.path.join(output_dir, output_name)
        final_output, audio_result = process_audio(
            output_with_transitions,
            speech_segments,
            output_dir,
            output_name
        )
        result["steps"]["audio"] = audio_result

        # ─── 完成 ───
        elapsed = time.time() - start_time
        result["success"] = True
        result["output_video"] = final_output
        result["elapsed_seconds"] = round(elapsed, 1)

        print("\n" + "=" * 50)
        print(f"✅ 增强流水线完成!")
        print(f"   输入: {input_video}")
        print(f"   输出: {final_output}")
        print(f"   耗时: {elapsed:.1f}秒")
        print(f"   语音片段: {len(speech_segments)} 段")
        print(f"   剪辑节奏: {blueprint.get('pace', 'unknown')}")
        print("=" * 50)

    except Exception as e:
        result["errors"].append(str(e))
        import traceback
        result["traceback"] = traceback.format_exc()
        print(f"\n❌ 流水线异常: {e}")
        print(traceback.format_exc())

    finally:
        # 清理临时文件
        if temp_files:
            print(f"\n[Cleanup] 清理临时文件...")
            cleanup_temp_files(temp_files)

    return result


# =============================================================================
# CLI
# =============================================================================

def main():
    """命令行入口"""
    import argparse

    parser = argparse.ArgumentParser(
        description="Enhanced Video Pipeline - 完整增强流水线",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # 基本用法
  python enhanced_pipeline.py --input video.mp4 --template template.json

  # 启用 LLM 辅助
  ENABLE_LLM_DIRECTOR=true python enhanced_pipeline.py --input video.mp4 --llm

  # 风格匹配模式
  python enhanced_pipeline.py --input video.mp4 --style-video style.mp4 --output output/

  # 完整流程
  python enhanced_pipeline.py -i video.mp4 -t template.json -s style.mp4 -o output/ -llm
"""
    )

    parser.add_argument("-i", "--input", required=True, help="输入视频路径")
    parser.add_argument("-t", "--template", help="模板项目路径 (可选)")
    parser.add_argument("-s", "--style-video", help="风格参考视频路径 (可选)")
    parser.add_argument("-o", "--output", default=DEFAULT_OUTPUT_DIR, help="输出目录")
    parser.add_argument("--llm", action="store_true", help="启用 LLM 辅助")
    parser.add_argument("--asr-method", default="auto", choices=["auto", "whisper", "gemini", "minimax"],
                        help="ASR 方法")
    parser.add_argument("--output-name", default="final.mp4", help="最终输出文件名")
    parser.add_argument("-v", "--verbose", action="store_true", help="详细输出")

    args = parser.parse_args()

    # 执行流水线
    result = enhanced_video_pipeline(
        input_video=args.input,
        template_project=args.template,
        style_video=args.style_video,
        output_dir=args.output,
        use_llm=args.llm,
        asr_method=args.asr_method,
        output_name=args.output_name
    )

    # 返回退出码
    return 0 if result.get("success") else 1


if __name__ == "__main__":
    sys.exit(main())
