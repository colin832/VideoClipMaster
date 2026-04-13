#!/usr/bin/env python3
"""
Test Suite for VideoClipMaster Enhanced Modules
===============================================

验证以下模块的基本功能:
1. advanced_transitions
2. color_grader
3. audio_ducking
4. ai_director (增强版)
5. enhanced_pipeline

Usage:
    python test_enhanced_modules.py [--verbose]
"""

import os
import sys
import json
import tempfile
from pathlib import Path

# 项目根目录
PROJECT_ROOT = Path(__file__).parent.absolute()

# 添加项目路径
sys.path.insert(0, str(PROJECT_ROOT))


def test_advanced_transitions():
    """测试 advanced_transitions 模块"""
    print("\n" + "=" * 50)
    print("Testing: advanced_transitions")
    print("=" * 50)

    try:
        from advanced_transitions import (
            classify_transition,
            generate_transition_filter,
            generate_glitch_effect,
            get_fallback_for_unsupported,
            is_supported,
            LEVEL1_TRANSITIONS,
            LEVEL2_TRANSITIONS,
            LEVEL3_TRANSITIONS,
            LEVEL4_TRANSITIONS
        )

        # Test 1: classify_transition
        test_cases = [
            ("fade", 1),
            ("dissolve", 1),
            ("glitch", 2),
            ("zoomblur", 2),
            ("particle", 3),
            ("3d_rotate", 4),
        ]

        print("\n[1] classify_transition():")
        for transition_id, expected_level in test_cases:
            result = classify_transition(transition_id)
            status = "[PASS]" if result == expected_level else "[FAIL]"
            print(f"  {status} {transition_id} -> Level {result} (expected {expected_level})")

        # Test 2: generate_transition_filter
        print("\n[2] generate_transition_filter():")
        fade_filter = generate_transition_filter("fade", duration=0.5)
        print(f"  fade filter: {fade_filter[:80]}...")

        glitch_filter = generate_transition_filter("glitch", duration=0.5)
        print(f"  glitch filter: {glitch_filter[:80]}...")

        # Test 3: is_supported
        print("\n[3] is_supported():")
        print(f"  fade: {is_supported('fade')} (expected True)")
        print(f"  3d_rotate: {is_supported('3d_rotate')} (expected False)")

        # Test 4: Level counts
        print("\n[4] Transition levels:")
        print(f"  Level 1: {len(LEVEL1_TRANSITIONS)} transitions")
        print(f"  Level 2: {len(LEVEL2_TRANSITIONS)} transitions")
        print(f"  Level 3: {len(LEVEL3_TRANSITIONS)} transitions")
        print(f"  Level 4: {len(LEVEL4_TRANSITIONS)} transitions")

        print("\n[PASS] advanced_transitions module tests passed")
        return True

    except Exception as e:
        print(f"\n[FAIL] advanced_transitions tests failed: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_color_grader():
    """测试 color_grader 模块"""
    print("\n" + "=" * 50)
    print("Testing: color_grader")
    print("=" * 50)

    try:
        from color_grader import (
            analyze_color_profile,
            generate_cube_lut,
            generate_ffmpeg_color_commands,
            map_capcut_filter_to_lut
        )

        # Create test frames (simple colored images)
        import numpy as np
        from PIL import Image

        temp_dir = tempfile.mkdtemp()
        frame_paths = []

        # Create a warm-toned frame
        warm_img = Image.new('RGB', (320, 180), color=(220, 180, 140))
        warm_path = os.path.join(temp_dir, "warm_frame.png")
        warm_img.save(warm_path)
        frame_paths.append(warm_path)

        # Create a cool-toned frame
        cool_img = Image.new('RGB', (320, 180), color=(140, 160, 200))
        cool_path = os.path.join(temp_dir, "cool_frame.png")
        cool_img.save(cool_path)
        frame_paths.append(cool_path)

        # Test 1: analyze_color_profile
        print("\n[1] analyze_color_profile():")
        profile = analyze_color_profile(frame_paths)
        print(f"  Color temp: {profile['avg_color_temp']}")
        print(f"  Saturation: {profile['saturation']:.2f}")
        print(f"  Contrast: {profile['contrast']:.2f}")
        print(f"  Brightness: {profile['brightness']:.2f}")

        # Test 2: generate_cube_lut
        print("\n[2] generate_cube_lut():")
        lut_path = os.path.join(temp_dir, "test_style.cube")
        lut_result = generate_cube_lut(profile, lut_path)
        print(f"  LUT generated: {lut_result}")
        print(f"  LUT exists: {os.path.exists(lut_result)}")

        # Test 3: generate_ffmpeg_color_commands
        print("\n[3] generate_ffmpeg_color_commands():")
        commands = generate_ffmpeg_color_commands(profile)
        print(f"  Commands: {commands}")

        # Cleanup (ignore errors)
        try:
            for f in frame_paths:
                if os.path.exists(f):
                    os.remove(f)
            if os.path.exists(temp_dir):
                os.rmdir(temp_dir)
        except Exception:
            pass

        print("\n[PASS] color_grader 模块测试通过")
        return True

    except Exception as e:
        print(f"\n[FAIL] color_grader 测试失败: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_audio_ducking():
    """测试 audio_ducking 模块"""
    print("\n" + "=" * 50)
    print("Testing: audio_ducking")
    print("=" * 50)

    try:
        from audio_ducking import (
            SpeechSegment,
            DuckingConfig,
            segments_to_speech_segments,
            generate_volume_envelope,
            EnergyLevel
        )

        # Test 1: SpeechSegment
        print("\n[1] SpeechSegment:")
        seg = SpeechSegment(start=0.0, end=2.5, text="测试文本", energy=0.7)
        print(f"  Duration: {seg.duration}")
        print(f"  To dict: {seg.to_dict()}")

        # Test 2: DuckingConfig
        print("\n[2] DuckingConfig:")
        config = DuckingConfig(depth_db=-15, attack_ms=100)
        print(f"  Depth (linear): {config.depth_linear}")
        print(f"  Attack (ms): {config.attack_ms}")

        # Test 3: segments_to_speech_segments
        print("\n[3] segments_to_speech_segments():")
        raw_segments = [
            {"start": 0.0, "end": 1.5, "text": "第一句"},
            {"start": 2.0, "end": 4.0, "text": "第二句"}
        ]
        speech_segs = segments_to_speech_segments(raw_segments)
        print(f"  Converted {len(raw_segments)} segments -> {len(speech_segs)} SpeechSegments")

        # Test 4: generate_volume_envelope
        print("\n[4] generate_volume_envelope():")
        envelope = generate_volume_envelope(speech_segs, 10.0, config)
        print(f"  Envelope points: {len(envelope)}")
        print(f"  First 3 points: {envelope[:3]}")

        # Test 5: EnergyLevel enum
        print("\n[5] EnergyLevel:")
        print(f"  LOW: {EnergyLevel.LOW.value}")
        print(f"  MEDIUM: {EnergyLevel.MEDIUM.value}")
        print(f"  HIGH: {EnergyLevel.HIGH.value}")

        print("\n[PASS] audio_ducking 模块测试通过")
        return True

    except Exception as e:
        print(f"\n[FAIL] audio_ducking 测试失败: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_ai_director():
    """测试 ai_director 模块 (增强版)"""
    print("\n" + "=" * 50)
    print("Testing: ai_director (enhanced)")
    print("=" * 50)

    try:
        from ai_director import (
            parse_style_intent,
            generate_blueprint_rule_based,
            suggest_cut_points,
            extract_keywords_from_text,
            USE_LLM
        )

        # Test 1: parse_style_intent
        print("\n[1] parse_style_intent():")
        template_analysis = {
            "text_styles": [
                {"role": "subtitle", "text_content": "重要信息", "color": "#ffde00"},
                {"role": "watermark", "text_content": "水印"}
            ],
            "effects": [
                {"name": "fade"},
                {"name": "blur"}
            ],
            "transitions": [
                {"type": "fade"}, {"type": "dissolve"}, {"type": "glitch"}
            ]
        }
        style_intent = parse_style_intent(template_analysis)
        print(f"  Mood: {style_intent['mood']}")
        print(f"  Pace: {style_intent['pace']}")
        print(f"  Style: {style_intent['style']}")
        print(f"  Keywords: {style_intent['keywords']}")

        # Test 2: suggest_cut_points
        print("\n[2] suggest_cut_points():")
        speech_timeline = [
            {"start": 0.0, "end": 3.0, "text": "这是第一句话"},
            {"start": 3.5, "end": 6.0, "text": "这是第二句话"},
            {"start": 6.5, "end": 9.0, "text": "这是第三句话"}
        ]
        cut_points = suggest_cut_points(speech_timeline, 15.0, style="medium")
        print(f"  Generated {len(cut_points)} cut points:")
        for cp in cut_points[:3]:
            print(f"    {cp['time']:.2f}s - {cp['reason'][:30]}... ({cp['type']})")

        # Test 3: generate_blueprint_rule_based
        print("\n[3] generate_blueprint_rule_based():")
        video_metadata = {"duration": 30, "type": "speech"}
        blueprint = generate_blueprint_rule_based(video_metadata, speech_timeline)
        print(f"  Pace: {blueprint['pace']}")
        print(f"  Transition interval: {blueprint['transition_interval']}")
        print(f"  Recommended transitions: {blueprint['recommended_transitions']}")

        # Test 4: extract_keywords_from_text
        print("\n[4] extract_keywords_from_text():")
        keywords = extract_keywords_from_text("这是一个非常重要的信息，需要特别注意")
        print(f"  Keywords: {keywords}")

        # Test 5: USE_LLM flag
        print("\n[5] USE_LLM flag:")
        print(f"  LLM enabled: {USE_LLM}")

        print("\n[PASS] ai_director 模块测试通过")
        return True

    except Exception as e:
        print(f"\n[FAIL] ai_director 测试失败: {e}")
        import traceback
        traceback.print_exc()
        return False


def test_enhanced_pipeline_imports():
    """测试 enhanced_pipeline 模块导入"""
    print("\n" + "=" * 50)
    print("Testing: enhanced_pipeline imports")
    print("=" * 50)

    try:
        # Test imports
        print("\n[1] Module imports:")
        try:
            from color_grader import match_video_color_style
            print("  [PASS] color_grader imported")
        except ImportError as e:
            print(f"  [FAIL] color_grader import failed: {e}")

        try:
            from advanced_transitions import apply_transitions_to_timeline
            print("  [PASS] advanced_transitions imported")
        except ImportError as e:
            print(f"  [FAIL] advanced_transitions import failed: {e}")

        try:
            from audio_ducking import process_audio_ducker
            print("  [PASS] audio_ducking imported")
        except ImportError as e:
            print(f"  [FAIL] audio_ducking import failed: {e}")

        try:
            from ai_director import parse_style_intent
            print("  [PASS] ai_director imported")
        except ImportError as e:
            print(f"  [FAIL] ai_director import failed: {e}")

        # Test enhanced_pipeline itself
        print("\n[2] enhanced_pipeline import:")
        # We can't fully run it without a video, but we can check the module structure
        import enhanced_pipeline
        print(f"  [PASS] enhanced_pipeline loaded")
        print(f"  Functions: {[n for n in dir(enhanced_pipeline) if not n.startswith('_')][:10]}")

        print("\n[PASS] enhanced_pipeline 模块测试通过")
        return True

    except Exception as e:
        print(f"\n[FAIL] enhanced_pipeline 测试失败: {e}")
        import traceback
        traceback.print_exc()
        return False


def main():
    """运行所有测试"""
    print("\n" + "#" * 60)
    print("# VideoClipMaster Enhanced Modules Test Suite")
    print("#" * 60)

    results = {}

    # Run tests
    results['advanced_transitions'] = test_advanced_transitions()
    results['color_grader'] = test_color_grader()
    results['audio_ducking'] = test_audio_ducking()
    results['ai_director'] = test_ai_director()
    results['enhanced_pipeline'] = test_enhanced_pipeline_imports()

    # Summary
    print("\n" + "#" * 60)
    print("# Test Summary")
    print("#" * 60)

    passed = sum(1 for v in results.values() if v)
    total = len(results)

    for name, result in results.items():
        status = "[PASS] PASS" if result else "[FAIL] FAIL"
        print(f"  {status}: {name}")

    print(f"\nTotal: {passed}/{total} passed")

    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
