#!/usr/bin/env python3
"""
Color Grader - Generate .cube LUT files and FFmpeg color grading commands
from CapCut template videos to match visual style.

This module provides tools to:
- Extract representative frames from videos
- Analyze color characteristics (temperature, saturation, contrast, etc.)
- Generate standard .cube LUT files
- Generate FFmpeg filter chains for color grading
- Map CapCut filter IDs to LUT files

Usage:
    python color_grader.py --style-video "path/to/style.mp4" --input-video "path/to/input.mov" --output "output.mp4"

    # Or use as a module
    from color_grader import match_video_color_style
    result = match_video_color_style("input.mov", "style.mp4", "output.mp4")
"""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
from pathlib import Path
from typing import List, Optional

import numpy as np
from PIL import Image

# Try to import filter_meta, but make it optional
try:
    import sys

    sys.path.insert(
        0,
        str(Path(__file__).parent / "jianying-editor-skill" / "scripts" / "vendor" / "pyJianYingDraft"),
    )
    from metadata.filter_meta import FilterType

    FILTER_META_AVAILABLE = True
except ImportError:
    FILTER_META_AVAILABLE = False


def get_video_duration(video_path: str) -> float:
    """Get video duration in seconds using ffprobe."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        video_path,
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        return float(result.stdout.strip())
    except (subprocess.CalledProcessError, ValueError, FileNotFoundError):
        return 10.0  # Default fallback


def extract_key_frames(video_path: str, num_frames: int = 5) -> list[str]:
    """
    Extract key frames from video using FFmpeg.

    Samples at start, 25%, 50%, 75%, and end positions.
    Handles different aspect ratios by extracting at consistent intervals.

    Args:
        video_path: Path to the video file
        num_frames: Number of frames to extract (default 5)

    Returns:
        List of temporary image file paths
    """
    if not os.path.exists(video_path):
        raise FileNotFoundError(f"Video file not found: {video_path}")

    duration = get_video_duration(video_path)
    temp_dir = tempfile.mkdtemp(prefix="color_grader_")
    frame_paths = []

    # Calculate timestamps at evenly spaced intervals
    if num_frames == 1:
        timestamps = [duration * 0.5]
    else:
        timestamps = [duration * i / (num_frames - 1) for i in range(num_frames)]

    for i, timestamp in enumerate(timestamps):
        output_path = os.path.join(temp_dir, f"frame_{i:02d}.png")

        cmd = [
            "ffmpeg",
            "-y",
            "-ss",
            str(timestamp),
            "-i",
            video_path,
            "-vframes",
            "1",
            "-q:v",
            "2",
            "-vf",
            "scale=1280:-1",
            output_path,
        ]

        try:
            subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                check=True,
            )
            if os.path.exists(output_path):
                frame_paths.append(output_path)
        except subprocess.CalledProcessError as e:
            print(f"Warning: Failed to extract frame at {timestamp}s: {e}")

    if not frame_paths:
        raise ValueError(f"Could not extract any frames from {video_path}")

    return frame_paths


def analyze_color_profile(frames: list[str]) -> dict:
    """
    Analyze color characteristics from a list of frame images.

    Args:
        frames: List of paths to frame images

    Returns:
        Dictionary containing:
        - avg_color_temp: 'warm' | 'cool' | 'neutral'
        - saturation: float (0-2, 1=normal)
        - contrast: float (0-2, 1=normal)
        - brightness: float (0-2, 1=normal)
        - color_cast: {'r': bool, 'g': bool, 'b': bool}
    """
    if not frames:
        raise ValueError("No frames provided for analysis")

    r_values, g_values, b_values = [], [], []
    saturations = []
    brightness_values = []
    contrasts = []

    for frame_path in frames:
        try:
            with Image.open(frame_path) as img:
                # Convert to RGB if necessary
                if img.mode != "RGB":
                    img = img.convert("RGB")

                # Resize for faster processing
                img = img.resize((320, 180), Image.Resampling.LANCZOS)
                img_array = np.array(img, dtype=np.float32) / 255.0

                # Calculate average color channels
                r_values.append(np.mean(img_array[:, :, 0]))
                g_values.append(np.mean(img_array[:, :, 1]))
                b_values.append(np.mean(img_array[:, :, 2]))

                # Calculate saturation (std of color channels relative to mean)
                channel_std = np.std(img_array, axis=(0, 1))
                channel_mean = np.mean(img_array, axis=(0, 1))
                # Saturation = std / mean (normalized)
                sat = np.mean(channel_std / (channel_mean + 1e-8))
                saturations.append(sat * 3)  # Scale to roughly 0-2 range

                # Calculate brightness (overall luminance)
                brightness_values.append(
                    0.299 * np.mean(img_array[:, :, 0])
                    + 0.587 * np.mean(img_array[:, :, 1])
                    + 0.114 * np.mean(img_array[:, :, 2])
                )

                # Calculate contrast (std of luminance)
                lum = (
                    0.299 * img_array[:, :, 0]
                    + 0.587 * img_array[:, :, 1]
                    + 0.114 * img_array[:, :, 2]
                )
                contrasts.append(np.std(lum) * 3)  # Scale to roughly 0-2 range

        except Exception as e:
            print(f"Warning: Could not analyze frame {frame_path}: {e}")
            continue

    if not r_values:
        raise ValueError("Could not analyze any frames")

    # Average across all frames
    avg_r = np.mean(r_values)
    avg_g = np.mean(g_values)
    avg_b = np.mean(b_values)
    avg_sat = np.mean(saturations)
    avg_brightness = np.mean(brightness_values)
    avg_contrast = np.mean(contrasts)

    # Determine color temperature based on R/B ratio
    rb_ratio = avg_r / (avg_b + 1e-8)
    if rb_ratio > 1.15:
        color_temp = "warm"
    elif rb_ratio < 0.87:
        color_temp = "cool"
    else:
        color_temp = "neutral"

    # Determine color cast (is any channel significantly dominant?)
    max_channel = max(avg_r, avg_g, avg_b)
    min_channel = min(avg_r, avg_g, avg_b)
    threshold = 0.15  # 15% difference threshold

    color_cast = {
        "r": (max_channel - avg_r) < threshold and avg_r < max_channel - threshold,
        "g": (max_channel - avg_g) < threshold and avg_g < max_channel - threshold,
        "b": (max_channel - avg_b) < threshold and avg_b < max_channel - threshold,
    }

    # Normalize saturation to 0-2 range (1=normal)
    saturation = max(0.0, min(2.0, avg_sat))
    if saturation < 0.3:
        saturation = 0.3  # Minimum saturation floor
    elif saturation > 1.5:
        saturation = 1.0 + (saturation - 1.0) * 0.5  # Dampen extreme saturation

    # Normalize contrast to 0-2 range (1=normal)
    contrast = max(0.0, min(2.0, avg_contrast))
    if contrast < 0.3:
        contrast = 0.3  # Minimum contrast floor
    elif contrast > 1.5:
        contrast = 1.0 + (contrast - 1.0) * 0.5  # Dampen extreme contrast

    # Normalize brightness to 0-2 range (1=normal)
    brightness = max(0.0, min(2.0, avg_brightness))
    if brightness < 0.15:
        brightness = 0.15
    elif brightness > 0.85:
        brightness = 1.0 + (brightness - 0.5) * 0.5

    return {
        "avg_color_temp": color_temp,
        "saturation": float(saturation),
        "contrast": float(contrast),
        "brightness": float(brightness),
        "color_cast": {k: bool(v) for k, v in color_cast.items()},
        "raw_values": {
            "r": float(avg_r),
            "g": float(avg_g),
            "b": float(avg_b),
        },
    }


def generate_cube_lut(profile: dict, output_path: str, size: int = 33) -> str:
    """
    Generate a standard 33x33x33 .cube LUT file based on color profile.

    The LUT applies corrections for:
    - Color temperature (warm/cool adjustment)
    - Saturation
    - Contrast
    - Brightness
    - Color cast removal

    Args:
        profile: Color profile dict from analyze_color_profile
        output_path: Path to write the .cube file
        size: LUT size (default 33x33x33)

    Returns:
        Path to the generated .cube file
    """
    size = int(size)
    if size < 2 or size > 65:
        raise ValueError("LUT size must be between 2 and 65")

    # Calculate adjustments based on profile
    temp = profile.get("avg_color_temp", "neutral")
    saturation = profile.get("saturation", 1.0)
    contrast = profile.get("contrast", 1.0)
    brightness = profile.get("brightness", 1.0)
    color_cast = profile.get("color_cast", {"r": False, "g": False, "b": False})

    # Build LUT data
    lut_data = []

    # Write header
    header = f"""# Generated by Color Grader
TITLE "Generated LUT"
LUT_3D_SIZE {size}
DOMAIN_MIN 0.0 0.0 0.0
DOMAIN_MAX 1.0 1.0 1.0

"""

    for b_idx in range(size):
        for g_idx in range(size):
            for r_idx in range(size):
                # Normalize indices to 0-1 range
                r = r_idx / (size - 1)
                g = g_idx / (size - 1)
                b = b_idx / (size - 1)

                # Apply brightness adjustment
                r = r * brightness
                g = g * brightness
                b = b * brightness

                # Apply contrast adjustment (around 0.5 midpoint)
                midpoint = 0.5
                r = midpoint + (r - midpoint) * contrast
                g = midpoint + (g - midpoint) * contrast
                b = midpoint + (b - midpoint) * contrast

                # Apply saturation adjustment
                gray = 0.299 * r + 0.587 * g + 0.114 * b
                r = gray + (r - gray) * saturation
                g = gray + (g - gray) * saturation
                b = gray + (b - gray) * saturation

                # Apply color temperature adjustment
                if temp == "warm":
                    r = r * 1.08
                    b = b * 0.92
                elif temp == "cool":
                    r = r * 0.92
                    b = b * 1.08

                # Apply color cast correction
                if color_cast.get("r"):
                    r = r * 0.95
                if color_cast.get("g"):
                    g = g * 0.95
                if color_cast.get("b"):
                    b = b * 0.95

                # Clamp to valid range
                r = max(0.0, min(1.0, r))
                g = max(0.0, min(1.0, g))
                b = max(0.0, min(1.0, b))

                lut_data.append(f"{r:.6f} {g:.6f} {b:.6f}")

    # Write file
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(header)
        f.write("\n".join(lut_data))

    return output_path


def generate_ffmpeg_color_commands(profile: dict) -> list[str]:
    """
    Generate FFmpeg filter commands for color grading.

    Args:
        profile: Color profile dict from analyze_color_profile

    Returns:
        List of FFmpeg filter strings
    """
    commands = []

    temp = profile.get("avg_color_temp", "neutral")
    saturation = profile.get("saturation", 1.0)
    contrast = profile.get("contrast", 1.0)
    brightness = profile.get("brightness", 1.0)
    color_cast = profile.get("color_cast", {"r": False, "g": False, "b": False})

    # Brightness filter (offset from 0)
    brightness_offset = (brightness - 1.0) * 0.5  # Map 0-2 to -0.5 to 0.5
    if abs(brightness_offset) > 0.02:
        commands.append(f"eq=brightness={brightness_offset:.3f}")

    # Contrast filter
    if abs(contrast - 1.0) > 0.05:
        commands.append(f"eq=contrast={contrast:.3f}")

    # Saturation filter
    if abs(saturation - 1.0) > 0.05:
        commands.append(f"eq=saturation={saturation:.3f}")

    # Color temperature via color balance
    if temp == "warm":
        # Add red, reduce blue
        commands.append("colorbalance=rs=0.1:bs=-0.1")
    elif temp == "cool":
        # Add blue, reduce red
        commands.append("colorbalance=rs=-0.1:bs=0.1")

    # Color cast correction via color balance
    corrections = []
    if color_cast.get("r"):
        corrections.append("rs=-0.05")
    if color_cast.get("g"):
        corrections.append("gs=-0.05")
    if color_cast.get("b"):
        corrections.append("bs=-0.05")

    if corrections:
        commands.append(f"colorbalance={':'.join(corrections)}")

    # If no specific adjustments, return empty list
    if not commands:
        return []

    return commands


def map_capcut_filter_to_lut(filter_id: str, filter_meta_path: str = None) -> Optional[str]:
    """
    Cross-reference CapCut filter IDs to known LUT files.

    Args:
        filter_id: CapCut filter ID string
        filter_meta_path: Optional path to filter metadata JSON

    Returns:
        Path to corresponding LUT file if found, None otherwise
    """
    # Filter ID to LUT mapping (subset of common filters)
    filter_lut_map = {
        # Built-in mappings from FilterType if available
    }

    # If filter_meta is available, try to get filter name and create LUT
    if FILTER_META_AVAILABLE:
        try:
            # Search through FilterType enum for matching ID
            for item in FilterType:
                meta = item.value
                if hasattr(meta, "filter_id") and meta.filter_id == filter_id:
                    filter_name = meta.name
                    # Generate LUT filename based on filter name
                    lut_name = f"{filter_name.lower().replace(' ', '_')}.cube"
                    return lut_name
        except Exception:
            pass

    # Check filter_meta_path if provided
    if filter_meta_path and os.path.exists(filter_meta_path):
        try:
            with open(filter_meta_path, "r", encoding="utf-8") as f:
                meta_data = json.load(f)
                for filter_data in meta_data.get("filters", []):
                    if filter_data.get("id") == filter_id:
                        filter_name = filter_data.get("name", "unknown")
                        lut_name = (
                            f"{filter_name.lower().replace(' ', '_')}.cube"
                        )
                        return lut_name
        except Exception as e:
            print(f"Warning: Could not read filter meta: {e}")

    # Check direct mapping
    if filter_id in filter_lut_map:
        return filter_lut_map[filter_id]

    return None


def match_video_color_style(
    input_video: str,
    style_video: str,
    output_video: str,
    num_frames: int = 5,
) -> dict:
    """
    Complete pipeline to match color style from style_video to input_video.

    Steps:
    1. Extract frames from style_video
    2. Analyze color profile
    3. Generate LUT file
    4. Apply to input_video using FFmpeg
    5. Return processing info

    Args:
        input_video: Path to input video
        style_video: Path to style reference video
        output_video: Path to output video
        num_frames: Number of frames to extract for analysis

    Returns:
        Dictionary containing processing info:
        - lut_path: Path to generated LUT file
        - ffmpeg_commands: List of FFmpeg filter commands
        - profile: Color analysis profile
        - success: bool
        - error: str (if failed)
    """
    result = {
        "lut_path": None,
        "ffmpeg_commands": None,
        "profile": None,
        "success": False,
        "error": None,
    }

    try:
        # Step 1: Extract frames from style video
        print(f"Extracting frames from style video: {style_video}")
        frames = extract_key_frames(style_video, num_frames)
        print(f"Extracted {len(frames)} frames")

        # Step 2: Analyze color profile
        print("Analyzing color profile...")
        profile = analyze_color_profile(frames)
        result["profile"] = profile
        print(f"Profile: temp={profile['avg_color_temp']}, "
              f"sat={profile['saturation']:.2f}, "
              f"contrast={profile['contrast']:.2f}, "
              f"brightness={profile['brightness']:.2f}")

        # Step 3: Generate LUT
        lut_dir = os.path.dirname(output_video) or "."
        lut_path = os.path.join(lut_dir, "generated_style.cube")
        print(f"Generating LUT: {lut_path}")
        generate_cube_lut(profile, lut_path)
        result["lut_path"] = lut_path

        # Step 4: Generate FFmpeg commands
        commands = generate_ffmpeg_color_commands(profile)
        result["ffmpeg_commands"] = commands

        # Step 5: Apply to input video
        print(f"Applying color grading to: {input_video}")

        if commands:
            # Build FFmpeg command with filters
            filter_chain = ",".join(commands)
            cmd = [
                "ffmpeg",
                "-y",
                "-i",
                input_video,
                "-vf",
                filter_chain,
                "-c:a",
                "copy",
                output_video,
            ]
        else:
            # No grading needed, just copy
            cmd = [
                "ffmpeg",
                "-y",
                "-i",
                input_video,
                "-c:v",
                "copy",
                "-c:a",
                "copy",
                output_video,
            ]

        print(f"Running: {' '.join(cmd)}")
        process_result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
        )

        if process_result.returncode != 0:
            result["error"] = process_result.stderr
            print(f"FFmpeg error: {process_result.stderr}")
        else:
            result["success"] = True
            print(f"Output saved to: {output_video}")

    except Exception as e:
        result["error"] = str(e)
        print(f"Pipeline error: {e}")

    finally:
        # Cleanup temp frames
        if frames:
            for frame in frames:
                try:
                    os.remove(frame)
                except Exception:
                    pass
            try:
                os.rmdir(os.path.dirname(frames[0]))
            except Exception:
                pass

    return result


def apply_lut_to_video(
    input_video: str,
    lut_path: str,
    output_video: str,
) -> bool:
    """
    Apply a .cube LUT file to a video using FFmpeg.

    Args:
        input_video: Path to input video
        lut_path: Path to .cube LUT file
        output_video: Path to output video

    Returns:
        True if successful, False otherwise
    """
    if not os.path.exists(lut_path):
        print(f"LUT file not found: {lut_path}")
        return False

    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        input_video,
        "-vf",
        f"lut3d='{lut_path}'",
        "-c:a",
        "copy",
        output_video,
    ]

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            check=True,
        )
        return True
    except subprocess.CalledProcessError as e:
        print(f"FFmpeg error: {e.stderr}")
        return False


def main():
    """Command-line interface for color grader."""
    import argparse

    parser = argparse.ArgumentParser(
        description="Color Grader - Match video color styles using LUT generation"
    )
    parser.add_argument(
        "--style-video",
        required=True,
        help="Path to style reference video (CapCut template)",
    )
    parser.add_argument(
        "--input-video",
        required=True,
        help="Path to input video to be color graded",
    )
    parser.add_argument(
        "--output",
        required=True,
        help="Path to output video",
    )
    parser.add_argument(
        "--lut-output",
        help="Optional: Path to save generated .cube LUT file",
    )
    parser.add_argument(
        "--num-frames",
        type=int,
        default=5,
        help="Number of frames to extract for analysis (default: 5)",
    )
    parser.add_argument(
        "--generate-lut-only",
        action="store_true",
        help="Only generate LUT, don't apply to video",
    )

    args = parser.parse_args()

    # Validate input files exist
    if not os.path.exists(args.style_video):
        print(f"Error: Style video not found: {args.style_video}")
        return 1

    if not os.path.exists(args.input_video):
        print(f"Error: Input video not found: {args.input_video}")
        return 1

    # Create output directory if needed
    output_dir = os.path.dirname(args.output)
    if output_dir and not os.path.exists(output_dir):
        os.makedirs(output_dir)

    try:
        if args.generate_lut_only:
            # Only generate LUT
            print("Extracting frames...")
            frames = extract_key_frames(args.style_video, args.num_frames)
            print(f"Analyzing color profile from {len(frames)} frames...")
            profile = analyze_color_profile(frames)

            lut_path = args.lut_output or "generated_style.cube"
            print(f"Generating LUT: {lut_path}")
            generate_cube_lut(profile, lut_path)

            print(f"\nColor Profile:")
            print(f"  Temperature: {profile['avg_color_temp']}")
            print(f"  Saturation: {profile['saturation']:.2f}")
            print(f"  Contrast: {profile['contrast']:.2f}")
            print(f"  Brightness: {profile['brightness']:.2f}")
            print(f"  Color Cast: {profile['color_cast']}")
            print(f"\nLUT saved to: {lut_path}")

            # Cleanup
            for frame in frames:
                try:
                    os.remove(frame)
                except Exception:
                    pass

        else:
            # Full pipeline
            result = match_video_color_style(
                args.input_video,
                args.style_video,
                args.output,
                args.num_frames,
            )

            print("\n--- Results ---")
            if result["success"]:
                print(f"Success! Output saved to: {args.output}")
                print(f"LUT file: {result['lut_path']}")
                print(f"FFmpeg commands: {result['ffmpeg_commands']}")
            else:
                print(f"Failed: {result['error']}")
                return 1

    except Exception as e:
        print(f"Error: {e}")
        return 1

    return 0


if __name__ == "__main__":
    exit(main())
