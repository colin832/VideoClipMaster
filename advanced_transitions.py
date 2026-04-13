#!/usr/bin/env python3
"""
Advanced Transitions - Extend transition capabilities beyond basic FFmpeg xfade.

Provides Level 1-4 transition effects:
- Level 1: FFmpeg-native transitions (fade, dissolve, wipe)
- Level 2: FFmpeg filter chains (zoomblur, glitch, radialblur)
- Level 3: Multi-step effects requiring external assets (particle, lightning)
- Level 4: Unsupported transitions requiring manual intervention (3D rotate)

Usage:
    python advanced_transitions.py --transition "glitch" --duration 0.5 --preview

    from advanced_transitions import generate_transition_filter, apply_transitions_to_timeline
"""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Try to import transition_meta, but make it optional
try:
    import sys

    sys.path.insert(
        0,
        str(
            Path(__file__).parent
            / "jianying-editor-skill"
            / "scripts"
            / "vendor"
            / "pyJianYingDraft"
        ),
    )
    from metadata.transition_meta import TransitionType

    TRANSITION_META_AVAILABLE = True
except ImportError:
    TRANSITION_META_AVAILABLE = False


# Level 1: FFmpeg-native transitions (simple, fully supported)
LEVEL1_TRANSITIONS = {
    "fade": "fade",
    "dissolve": "xfade=transition=dissolve",
    "wipeleft": "xfade=transition=hlblur",
    "wiperight": "xfade=transition=hrblur",
    "wipeup": "xfade=transition=vu",
    "wipedown": "xfade=transition=vd",
    "slideleft": "xfade=transition=hl",
    "slideright": "xfade=transition=hr",
    "slideup": "xfade=transition=vu",
    "slidedown": "xfade=transition=vd",
    "blur": "xfade=transition=hlblur",
    "black": "xfade=transition=rectcrop",
    "white": "fade=in:st=0:d=0.5",
    "cut": "cut",
}

# Level 2: FFmpeg filter chains (complex but supported)
LEVEL2_TRANSITIONS = {
    "zoomblur": "zoompan=z='min(zoom+0.001,1.5)':d=25:x=iw/2-(iw/zoom/2):y=ih/2-(ih/zoom/2),setsar=1",
    "radialblur": "frei0r=filter0=radialblur:d=0.5",
    "glitch": "split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3",
    "pixelate": "pixdesctest",
    "circle": "frei0r=filter0=circle:d=0.5",
    "ripple": "frei0r=filter0=ripple:d=0.5",
    "scanline": "tvdenoise=m=1:0:p=1:1",
    "vhs": "curves=r='0/0 0.5/0.2 1/0.9':g='0/0 0.5/0.2 1/0.9':b='0/0 0.5/0.3 1/0.8',noise=alls=5",
    "chromatic": "chromaticAberration=dx=2:dy=2",
    "flash": "fade=in:st=0:d=0.1:white=1",
    "spiral": "frei0r=filter0=spiral:d=0.5",
    "lightning": "frei0r=filter0=lightning:d=0.5",
}

# Level 3: Multi-step effects (require external assets or complex setup)
LEVEL3_TRANSITIONS = {
    "particle": "CUSTOM",
    "lightning_bolt": "CUSTOM",
    "fire": "CUSTOM",
    "smoke": "CUSTOM",
    "confetti": "CUSTOM",
    "stars": "CUSTOM",
    "snow": "CUSTOM",
    "rain": "CUSTOM",
}

# Level 4: Unsupported (require manual intervention or professional software)
LEVEL4_TRANSITIONS = {
    "3d_rotate": "UNSUPPORTED",
    "3d_flip": "UNSUPPORTED",
    "3d_zoom": "UNSUPPORTED",
    "elastic": "UNSUPPORTED",
    "bounce": "UNSUPPORTED",
    "spring": "UNSUPPORTED",
    "morph": "UNSUPPORTED",
    "smooth": "UNSUPPORTED",  # CapCut smooth transition
}

# Combined transition map for quick lookup
TRANSITION_MAP: Dict[str, str] = {}
TRANSITION_MAP.update(LEVEL1_TRANSITIONS)
TRANSITION_MAP.update(LEVEL2_TRANSITIONS)
TRANSITION_MAP.update(LEVEL3_TRANSITIONS)
TRANSITION_MAP.update(LEVEL4_TRANSITIONS)


def classify_transition(transition_id: str) -> int:
    """
    Return complexity level (1-4) based on transition type.

    Args:
        transition_id: Transition identifier (name or ID)

    Returns:
        1-4 based on complexity:
        - Level 1: Simple FFmpeg-native transitions
        - Level 2: FFmpeg filter chain transitions
        - Level 3: Multi-step effects (may need external assets)
        - Level 4: Unsupported (require manual work or professional software)
    """
    transition_lower = transition_id.lower()

    if transition_lower in LEVEL1_TRANSITIONS:
        return 1
    elif transition_lower in LEVEL2_TRANSITIONS:
        return 2
    elif transition_lower in LEVEL3_TRANSITIONS:
        return 3
    elif transition_lower in LEVEL4_TRANSITIONS:
        return 4

    # Try to match CapCut Chinese names if meta is available
    if TRANSITION_META_AVAILABLE:
        for item in TransitionType:
            meta = item.value
            if hasattr(meta, "name"):
                if transition_lower in meta.name.lower():
                    if item.name in ["fade", "dissolve", "wipe"]:
                        return 1
                    elif item.name in ["glitch", "zoom"]:
                        return 2
                    elif item.name in ["particle", "fire"]:
                        return 3
                    else:
                        return 4

    return 4  # Default to unsupported


def is_supported(transition_id: str) -> bool:
    """
    Check if transition can be automated with FFmpeg.

    Args:
        transition_id: Transition identifier

    Returns:
        True if transition is Level 1-3 (automatable)
    """
    return classify_transition(transition_id) <= 3


def get_transition_level(transition_id: str) -> Tuple[int, str]:
    """
    Get transition level and its FFmpeg equivalent.

    Args:
        transition_id: Transition identifier

    Returns:
        Tuple of (level, ffmpeg_filter_or_status)
    """
    transition_lower = transition_id.lower()

    for level, transitions in [
        (1, LEVEL1_TRANSITIONS),
        (2, LEVEL2_TRANSITIONS),
        (3, LEVEL3_TRANSITIONS),
        (4, LEVEL4_TRANSITIONS),
    ]:
        if transition_lower in transitions:
            return (level, transitions[transition_lower])

    return (4, "UNKNOWN")


def generate_transition_filter(
    transition_type: str,
    duration: float = 0.5,
    direction: str = None,
    clip1_start: float = 0,
    clip2_start: float = 0,
) -> str:
    """
    Generate FFmpeg filter_complex command for transition.

    Args:
        transition_type: Type of transition (fade, glitch, zoomblur, etc.)
        duration: Transition duration in seconds
        direction: Direction for directional wipes (left, right, up, down)
        clip1_start: Start time of first clip
        clip2_start: Start time of second clip

    Returns:
        FFmpeg filter string, empty string if unsupported
    """
    transition_type = transition_type.lower()
    level, ffmpeg_filter = get_transition_level(transition_type)

    if level == 4 or ffmpeg_filter in ("CUSTOM", "UNSUPPORTED", "UNKNOWN"):
        return ""

    # Special handling for certain transitions
    if transition_type == "fade":
        # Cross-fade (dissolve)
        return f"xfade=transition=dissolve:duration={duration}:offset={clip1_start}"

    elif transition_type == "wipeleft":
        return f"xfade=transition=hlblur:duration={duration}:offset={clip1_start}"

    elif transition_type == "wiperight":
        return f"xfade=transition=hrblur:duration={duration}:offset={clip1_start}"

    elif transition_type == "wipeup":
        return f"xfade=transition=vu:duration={duration}:offset={clip1_start}"

    elif transition_type == "wipedown":
        return f"xfade=transition=vd:duration={duration}:offset={clip1_start}"

    elif transition_type == "zoomblur":
        # Custom zoom blur implementation
        zoom_amount = 1.0 + (duration * 0.5)
        return (
            f"zoompan=z='min(zoom+0.002,{zoom_amount})':d={int(duration * 25)}:"
            f"x=iw/2-(iw/zoom/2):y=ih/2-(ih/zoom/2),setsar=1"
        )

    elif transition_type == "glitch":
        # Glitch uses split + palettegen/paletteuse
        return f"split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3"

    elif transition_type in ["slideleft", "slideright", "slideup", "slidedown"]:
        # Direction-based slides
        direction_map = {
            "slideleft": "hl",
            "slideright": "hr",
            "slideup": "vu",
            "slidedown": "vd",
        }
        xfade_dir = direction_map.get(transition_type, "hl")
        return f"xfade=transition={xfade_dir}:duration={duration}:offset={clip1_start}"

    elif transition_type == "vhs":
        # VHS effect: color curves + noise
        return (
            "curves=r='0/0 0.5/0.2 1/0.9':g='0/0 0.5/0.2 1/0.9':"
            "b='0/0 0.5/0.3 1/0.8',noise=alls=5"
        )

    elif transition_type == "chromatic":
        # Chromatic aberration
        return f"chromaticAberration=dx={int(duration * 10)}:dy={int(duration * 10)}"

    elif transition_type == "flash":
        # Flash/white fade
        return f"fade=in:st=0:d={duration}:white=1"

    else:
        # Return the mapped filter if available
        if ffmpeg_filter and ffmpeg_filter not in ("CUSTOM", "UNSUPPORTED"):
            return ffmpeg_filter

        return ""


def generate_glitch_effect(
    duration: float = 0.5,
    intensity: str = "medium",
) -> List[str]:
    """
    Generate FFmpeg filters for glitch transition.

    Args:
        duration: Effect duration in seconds
        intensity: 'light', 'medium', or 'heavy'

    Returns:
        List of FFmpeg filter strings
    """
    intensity = intensity.lower()

    # Parameters based on intensity
    if intensity == "light":
        rgb_shift_x = 1
        rgb_shift_y = 0
        noise_amount = 3
        scanline_strength = 0.1
    elif intensity == "heavy":
        rgb_shift_x = 5
        rgb_shift_y = 3
        noise_amount = 15
        scanline_strength = 0.3
    else:  # medium
        rgb_shift_x = 2
        rgb_shift_y = 1
        noise_amount = 8
        scanline_strength = 0.2

    filters = []

    # RGB shift
    filters.append(
        f"separatefields,"
        f"setpts=PTS-STARTPTS+{duration}/(4*4),"
        f"translatex='if(eq(x,0),{rgb_shift_x},if(eq(x,1),-{rgb_shift_x},0))',"
        f"translatey='if(eq(y,0),{rgb_shift_y},if(eq(y,1),-{rgb_shift_y},0))',"
        f"weave,"
        f"format=yuva444p"
    )

    # Noise
    filters.append(f"noise=alls={noise_amount}:allf=t-u")

    # Scanlines
    filters.append(
        f"drawbox=x=0:y=0:w=iw:h=4:color=black@0.3:t=max,"
        f"drawbox=x=0:y=0:w=iw:h=2:color=black@{scanline_strength}:t=max"
    )

    # Combine into single filter chain
    combined = ";".join(
        [
            f"[0:v]split[s0][s1];"
            f"[s0]{filters[0]}[s2];"
            f"[s1]{filters[1]}[s3];"
            f"[s2][s3]blend=all_mode=addition[out]"
        ]
    )

    return [combined]


def get_fallback_for_unsupported(transition_id: str) -> str:
    """
    Return a reasonable fallback for unsupported transitions.

    Args:
        transition_id: The unsupported transition identifier

    Returns:
        A fallback transition string (usually 'cut' or 'fade')
    """
    unsupported_to_fallback = {
        "3d_rotate": "fade",
        "3d_flip": "fade",
        "3d_zoom": "zoomblur",
        "elastic": "fade",
        "bounce": "fade",
        "spring": "fade",
        "morph": "dissolve",
        "smooth": "dissolve",
    }

    return unsupported_to_fallback.get(
        transition_id.lower(), "cut"
    )


def create_transition_preview(
    transition_type: str,
    sample_clip: str,
    output_dir: str,
    duration: float = 0.5,
) -> Optional[str]:
    """
    Create a preview video with the transition applied.

    Args:
        transition_type: Type of transition to preview
        sample_clip: Path to a sample video clip
        output_dir: Directory to save preview
        duration: Duration of transition

    Returns:
        Path to preview video, None if failed
    """
    if not os.path.exists(sample_clip):
        print(f"Sample clip not found: {sample_clip}")
        return None

    os.makedirs(output_dir, exist_ok=True)
    output_path = os.path.join(
        output_dir, f"preview_{transition_type}_{int(duration * 1000)}.mp4"
    )

    # Get transition filter
    transition_filter = generate_transition_filter(
        transition_type, duration
    )

    if not transition_filter:
        print(f"Cannot create preview for unsupported transition: {transition_type}")
        # Create a simple preview with fallback
        transition_filter = generate_transition_filter("fade", duration)
        if not transition_filter:
            return None

    # For xfade transitions, we need two clips
    # Create a simple preview by applying the filter to the sample clip
    cmd = [
        "ffmpeg",
        "-y",
        "-stream_loop",
        "2",
        "-i",
        sample_clip,
        "-vf",
        transition_filter,
        "-t",
        str(duration * 3),
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        output_path,
    ]

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
        )
        if result.returncode == 0 and os.path.exists(output_path):
            return output_path
        else:
            print(f"FFmpeg error: {result.stderr}")
    except Exception as e:
        print(f"Preview creation failed: {e}")

    return None


def apply_transitions_to_timeline(
    timeline_json: dict,
    output_video: str,
    verbose: bool = False,
) -> dict:
    """
    Read CapCut/JianYing timeline JSON, apply transitions using FFmpeg.

    Expected timeline_json format:
    {
        "clips": [
            {"path": "clip1.mp4", "start": 0, "duration": 5},
            {"path": "clip2.mp4", "start": 5, "duration": 5}
        ],
        "transitions": [
            {
                "type": "fade",
                "clip1_index": 0,
                "clip2_index": 1,
                "duration": 0.5
            }
        ]
    }

    Args:
        timeline_json: Dictionary with clips and transitions
        output_video: Path to output video
        verbose: Print FFmpeg commands

    Returns:
        Dictionary with processing info:
        - success: bool
        - output_path: str
        - errors: list of error messages
    """
    result = {
        "success": False,
        "output_path": output_video,
        "errors": [],
        "transitions_applied": 0,
        "transitions_skipped": 0,
    }

    clips = timeline_json.get("clips", [])
    transitions = timeline_json.get("transitions", [])

    if not clips:
        result["errors"].append("No clips found in timeline")
        return result

    if len(clips) < 2:
        # No transitions needed with single clip
        result["success"] = True
        return result

    # Build FFmpeg filter complex for concatenation with transitions
    filter_parts = []
    input_args = []
    concat_parts = []

    for i, clip in enumerate(clips):
        if not os.path.exists(clip.get("path", "")):
            result["errors"].append(f"Clip not found: {clip.get('path')}")
            continue
        input_args.extend(["-i", clip["path"]])

    if result["errors"]:
        return result

    # Simple concatenation with transition handling
    # For a full implementation, this would need complex xfade handling
    for i, transition in enumerate(transitions):
        transition_type = transition.get("type", "cut")
        duration = transition.get("duration", 0.5)

        if not is_supported(transition_type):
            if verbose:
                print(
                    f"Transition {i} ({transition_type}) not supported, "
                    f"using fallback: {get_fallback_for_unsupported(transition_type)}"
                )
            transition_type = get_fallback_for_unsupported(transition_type)
            result["transitions_skipped"] += 1
        else:
            result["transitions_applied"] += 1

        transition_filter = generate_transition_filter(
            transition_type, duration
        )

        if transition_filter:
            filter_parts.append(transition_filter)

    # Build output command
    if filter_parts:
        filter_complex = ";".join(filter_parts)
        cmd = [
            "ffmpeg",
            "-y",
        ] + input_args + [
            "-filter_complex",
            filter_complex,
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-c:a",
            "aac",
            output_video,
        ]
    else:
        # Simple concatenation
        cmd = [
            "ffmpeg",
            "-y",
        ] + input_args + [
            "-filter_complex",
            "concat=n={}:v=1:a=1".format(len(clips)),
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-c:a",
            "aac",
            output_video,
        ]

    if verbose:
        print(f"Running: {' '.join(cmd)}")

    try:
        result_proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
        )
        if result_proc.returncode == 0:
            result["success"] = True
        else:
            result["errors"].append(result_proc.stderr)
    except Exception as e:
        result["errors"].append(str(e))

    return result


def list_supported_transitions() -> Dict[int, List[str]]:
    """
    Get all supported transitions organized by level.

    Returns:
        Dictionary mapping level (1-4) to list of transition names
    """
    return {
        1: list(LEVEL1_TRANSITIONS.keys()),
        2: list(LEVEL2_TRANSITIONS.keys()),
        3: list(LEVEL3_TRANSITIONS.keys()),
        4: list(LEVEL4_TRANSITIONS.keys()),
    }


def main():
    """Command-line interface for advanced transitions."""
    import argparse

    parser = argparse.ArgumentParser(
        description="Advanced Transitions - Level 2-3 effects beyond basic xfade"
    )
    parser.add_argument(
        "--transition",
        help="Transition type to preview (e.g., glitch, zoomblur)",
    )
    parser.add_argument(
        "--duration",
        type=float,
        default=0.5,
        help="Transition duration in seconds (default: 0.5)",
    )
    parser.add_argument(
        "--direction",
        choices=["left", "right", "up", "down"],
        help="Direction for directional transitions",
    )
    parser.add_argument(
        "--sample-clip",
        help="Path to sample video for preview",
    )
    parser.add_argument(
        "--output-dir",
        default=".",
        help="Output directory for preview (default: current directory)",
    )
    parser.add_argument(
        "--preview",
        action="store_true",
        help="Create a preview video with the transition",
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="List all supported transitions by level",
    )
    parser.add_argument(
        "--level",
        type=int,
        choices=[1, 2, 3, 4],
        help="Filter listing to specific level",
    )
    parser.add_argument(
        "--timeline",
        help="Path to timeline JSON file",
    )
    parser.add_argument(
        "--output",
        help="Output video path (for timeline processing)",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Print verbose FFmpeg commands",
    )

    args = parser.parse_args()

    if args.list:
        print("\n=== Supported Transitions by Level ===\n")
        levels = list_supported_transitions()

        level_descriptions = {
            1: "Level 1: FFmpeg-native (fully supported)",
            2: "Level 2: FFmpeg filter chains (supported)",
            3: "Level 3: Multi-step effects (experimental)",
            4: "Level 4: Unsupported (require manual work)",
        }

        for lvl in sorted(levels.keys()):
            if args.level and args.level != lvl:
                continue
            print(f"\n{level_descriptions[lvl]}")
            print("-" * 40)
            transitions = sorted(levels[lvl])
            # Print in columns
            for i in range(0, len(transitions), 4):
                row = transitions[i : i + 4]
                print("  " + ", ".join(row))

        print()
        return 0

    if args.preview and args.transition and args.sample_clip:
        if not os.path.exists(args.sample_clip):
            print(f"Error: Sample clip not found: {args.sample_clip}")
            return 1

        print(f"Creating preview for transition: {args.transition}")
        print(f"Duration: {args.duration}s")

        preview_path = create_transition_preview(
            args.transition,
            args.sample_clip,
            args.output_dir,
            args.duration,
        )

        if preview_path:
            print(f"Preview saved to: {preview_path}")
            return 0
        else:
            print("Failed to create preview")
            return 1

    if args.timeline and args.output:
        if not os.path.exists(args.timeline):
            print(f"Error: Timeline file not found: {args.timeline}")
            return 1

        print(f"Loading timeline from: {args.timeline}")
        with open(args.timeline, "r", encoding="utf-8") as f:
            timeline = json.load(f)

        result = apply_transitions_to_timeline(
            timeline,
            args.output,
            verbose=args.verbose,
        )

        print("\n=== Results ===")
        if result["success"]:
            print(f"Success! Output saved to: {result['output_path']}")
        else:
            print(f"Failed with errors: {result['errors']}")

        print(f"Transitions applied: {result['transitions_applied']}")
        print(f"Transitions skipped: {result['transitions_skipped']}")

        return 0 if result["success"] else 1

    if args.transition:
        level, ffmpeg_filter = get_transition_level(args.transition)
        supported = is_supported(args.transition)

        print(f"\n=== Transition: {args.transition} ===")
        print(f"Level: {level}")
        print(f"Supported: {'Yes' if supported else 'No'}")

        if not supported:
            print(
                f"Fallback: {get_fallback_for_unsupported(args.transition)}"
            )

        if ffmpeg_filter and ffmpeg_filter not in (
            "CUSTOM",
            "UNSUPPORTED",
            "UNKNOWN",
        ):
            print(f"FFmpeg filter: {ffmpeg_filter}")

            # Generate actual filter command
            filter_cmd = generate_transition_filter(
                args.transition,
                args.duration,
                args.direction,
            )
            if filter_cmd:
                print(f"Generated command: {filter_cmd}")

        return 0

    parser.print_help()
    return 0


if __name__ == "__main__":
    exit(main())
