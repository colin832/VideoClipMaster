"""
AI Director Core (AI Director Agent)
Responsible for coordinating template assets and material features, outputting precise editing blueprints (Project Blueprint).

Enhanced Features:
- parse_style_intent(): Analyze template style parameters, extract emotional keywords
- generate_blueprint_with_llm(): LLM-assisted editing decisions
- generate_blueprint_rule_based(): Rule-based editing decisions fallback
- suggest_cut_points(): Generate cut point suggestions with variation
"""
import os
import json
import random
from pathlib import Path
from typing import Dict, List, Optional, Any

# LLM configuration switch (disabled by default, enable via environment variable)
USE_LLM = os.getenv("ENABLE_LLM_DIRECTOR", "false").lower() == "true"

# Ollama default address
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:7b")


class AiDirector:
    def __init__(self):
        pass

    def create_blueprint(self, template_spec, asr_segments, config):
        """
        Generate a 'verdict' based on template and materials.
        """
        blueprint = {
            "resolution": template_spec.get("resolution", {"width": 1080, "height": 1920}),
            "main_video": {
                "track_id": None,
                "role": "main_video",
                "apply_keyframes": True
            },
            "subtitles": {
                "style_template_id": None,
                "role": "subtitle"
            },
            "decorations": [],
            "bgm": {
                "keep_template": True,
                "volume": 0.2
            }
        }

        # 1. Identify main video track (find lowest level or most segments)
        tracks = template_spec.get("tracks_summary", [])
        video_tracks = [t for t in tracks if t["type"] == "video"]
        if video_tracks:
            best_v = max(video_tracks, key=lambda x: (x.get("segment_count", 0) * 10) - x.get("render_index", 0))
            blueprint["main_video"]["track_id"] = best_v["track_id"]
            blueprint["main_video"]["role"] = "main_video"
            print(f"[AI Director] Main video track: {best_v['track_id']} (segments: {best_v['segment_count']}, level: {best_v['render_index']})")

        # 2. Identify subtitle style
        text_styles = template_spec.get("text_styles", [])
        sub_styles = [s for s in text_styles if s["role"] == "subtitle"]
        if sub_styles:
            blueprint["subtitles"]["style_template_id"] = sub_styles[0]["material_id"]

        # 3. Identify decorations (watermarks, borders)
        for ts in text_styles:
            if ts["role"] in ["watermark", "title"]:
                blueprint["decorations"].append({
                    "material_id": ts["material_id"],
                    "role": ts["role"],
                    "content": ts["text_content"]
                })

        return blueprint


def parse_style_intent(template_analysis: dict) -> dict:
    """
    Analyze template style parameters and extract emotional keywords.

    Args:
        template_analysis: Template analysis result containing text_styles, effects, transitions etc.

    Returns:
        dict: {
            "mood": "energetic" | "calm" | "dramatic" | "warm" | "modern" | "unknown",
            "pace": "fast" | "medium" | "slow",
            "style": "modern" | "classic" | "vintage" | "minimal" | "playful" | "unknown",
            "keywords": List[str]  # extracted keywords
        }
    """
    result = {
        "mood": "unknown",
        "pace": "medium",
        "style": "unknown",
        "keywords": []
    }

    # Extract style keywords from text_styles
    text_styles = template_analysis.get("text_styles", [])

    # Color keyword mapping
    warm_colors = {"#ffde00", "#ffb347", "#ff6b6b", "#ffa07a", "#ffd700", "yellow", "orange", "red"}
    cool_colors = {"#4a90d9", "#6b5b95", "#2d2d2d", "#5b5b5b", "blue", "purple", "gray"}
    energetic_colors = {"#ffde00", "#ff6b6b", "#ff4d4d", "red", "yellow"}

    # Collect all style text
    all_text = []
    for style in text_styles:
        if "text_content" in style:
            all_text.append(style["text_content"].lower())
        if "color" in style:
            all_text.append(style["color"].lower())

    text_combined = " ".join(all_text)

    # Analyze color tendency
    color_matches_warm = sum(1 for c in warm_colors if c.lower() in text_combined)
    color_matches_cool = sum(1 for c in cool_colors if c.lower() in text_combined)
    color_matches_energetic = sum(1 for c in energetic_colors if c.lower() in text_combined)

    # Analyze effect keywords
    effects = template_analysis.get("effects", [])
    effect_text = " ".join([e.get("name", "").lower() for e in effects])

    # Determine mood
    if color_matches_energetic >= 2 or "glitch" in effect_text or "flash" in effect_text:
        result["mood"] = "energetic"
        result["keywords"].append("dynamic")
    elif color_matches_warm >= 2 or "warm" in text_combined:
        result["mood"] = "warm"
        result["keywords"].append("warm")
    elif color_matches_cool >= 2 or "cool" in text_combined:
        result["mood"] = "calm"
        result["keywords"].append("calm")
    elif "3d" in effect_text or "rotate" in effect_text:
        result["mood"] = "dramatic"
        result["keywords"].append("dramatic")

    # Determine pace (based on transition frequency and effect complexity)
    transitions = template_analysis.get("transitions", [])
    if len(transitions) > 10:
        result["pace"] = "fast"
        result["keywords"].append("fast_paced")
    elif len(transitions) < 3:
        result["pace"] = "slow"
        result["keywords"].append("slow_paced")

    # Determine style
    if "blur" in effect_text or "glass" in effect_text:
        result["style"] = "modern"
        result["keywords"].append("modern")
    elif "vhs" in effect_text or "noise" in effect_text:
        result["style"] = "vintage"
        result["keywords"].append("vintage")
    elif "particle" in effect_text or "sparkle" in effect_text:
        result["style"] = "playful"
        result["keywords"].append("playful")
    elif "minimal" in text_combined or "simple" in text_combined:
        result["style"] = "minimal"
        result["keywords"].append("minimal")

    # Extract subtitle style info
    subtitle_styles = [s for s in text_styles if s.get("role") == "subtitle"]
    if subtitle_styles:
        result["subtitle_style"] = {
            "color": subtitle_styles[0].get("color", "#ffffff"),
            "fontsize": subtitle_styles[0].get("fontsize", 24),
            "has_stroke": subtitle_styles[0].get("has_stroke", False),
            "has_shadow": subtitle_styles[0].get("has_shadow", False)
        }

    return result


def generate_blueprint_with_llm(
    video_metadata: dict,
    template_analysis: dict,
    speech_timeline: list
) -> dict:
    """
    Use LLM to generate editing blueprint.

    Args:
        video_metadata: Video metadata (duration, type, etc.)
        template_analysis: Template analysis result (from parse_style_intent)
        speech_timeline: Speech timeline (list of {start, end, text})

    Returns:
        dict: Contains style description and editing strategy suggestions
    """
    if not USE_LLM:
        return generate_blueprint_rule_based(video_metadata, speech_timeline)

    try:
        import urllib.request
        import urllib.error

        prompt = f"""Analyze the following video editing style suggestions:

Video duration: {video_metadata.get('duration', 0)}s
Video type: {video_metadata.get('type', 'unknown')}
Template style: {json.dumps(template_analysis, ensure_ascii=False)}

Speech segments ({len(speech_timeline)} segments):
{chr(10).join([f"  [{s.get('start', 0):.1f}-{s.get('end', 0):.1f}]: {s.get('text', '')[:50]}" for s in speech_timeline[:10]])}

Please provide (JSON format):
{{
    "recommended_pace": "fast/medium/slow",
    "recommended_transitions": ["fade", "dissolve", "slide"],
    "recommended_music_style": "description",
    "emphasis_timing": [{{"time": 10.5, "reason": "key info"}}],
    "editing_strategy": "detailed description"
}}
"""

        payload = {
            "model": OLLAMA_MODEL,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": 0.3,
                "num_predict": 500
            }
        }

        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            f"{OLLAMA_HOST}/api/generate",
            data=data,
            headers={"Content-Type": "application/json"}
        )

        with urllib.request.urlopen(req, timeout=30) as response:
            result_text = response.read().decode("utf-8")
            result_data = json.loads(result_text)

        llm_response = result_data.get("response", "")

        # Parse LLM response (simplified)
        try:
            # Try to extract JSON
            import re
            json_match = re.search(r'\{[^{}]*\}', llm_response, re.DOTALL)
            if json_match:
                return json.loads(json_match.group())
        except (json.JSONDecodeError, Exception):
            pass

        # Fallback: return LLM raw response
        return {
            "llm_response": llm_response,
            "pace": template_analysis.get("pace", "medium"),
            "style": template_analysis.get("style", "unknown"),
            "strategy": "LLM analysis complete"
        }

    except Exception as e:
        print(f"[AI Director] LLM call failed: {e}, using rule fallback")
        return generate_blueprint_rule_based(video_metadata, speech_timeline)


def generate_blueprint_rule_based(
    video_metadata: dict,
    speech_timeline: list
) -> dict:
    """
    Rule-based editing decisions (fallback when LLM unavailable).

    Args:
        video_metadata: Video metadata
        speech_timeline: Speech timeline

    Returns:
        dict: Editing blueprint
    """
    duration = video_metadata.get("duration", 60)
    video_type = video_metadata.get("type", "speech")

    # Determine editing pace based on video duration
    if duration < 30:
        pace = "fast"
        transition_interval = 2.0  # One transition every 2 seconds
    elif duration < 60:
        pace = "medium"
        transition_interval = 3.5
    else:
        pace = "slow"
        transition_interval = 5.0

    # Adjust based on speech segment count
    num_segments = len(speech_timeline)
    if num_segments > 20:
        #碎剪 mode: cut every sentence
        transition_interval = duration / (num_segments * 1.5)
        pace = "fast"
    elif num_segments > 5:
        transition_interval = duration / (num_segments * 1.2)

    # Recommended transition types
    if pace == "fast":
        transitions = ["fade", "dissolve", "wipeleft"]
    elif pace == "medium":
        transitions = ["dissolve", "slideleft", "slideright"]
    else:
        transitions = ["dissolve", "fade", "slideup"]

    # Generate cut points
    cut_points = suggest_cut_points(speech_timeline, duration, pace)

    return {
        "pace": pace,
        "transition_interval": transition_interval,
        "recommended_transitions": transitions,
        "cut_points": cut_points,
        "bgm_volume": 0.2,
        "style": video_metadata.get("style", "unknown"),
        "strategy": "rule_based_generation"
    }


def suggest_cut_points(
    speech_timeline: list,
    video_duration: float,
    style: str = "auto"
) -> list:
    """
    Generate cut point suggestions with variation.

    Rules:
    - Don't always cut at the same position
    - Consider speech rhythm (don't cut in the middle of sentences)
    - Consider emotional rhythm (pause before/after key moments)
    - Add randomness within style constraints

    Args:
        speech_timeline: Speech timeline list of {start, end, text}
        video_duration: Total video duration
        style: "auto", "fast", "medium", "slow"

    Returns:
        list of dict: [{"time": float, "reason": str, "type": str}]
    """
    cut_points = []

    if not speech_timeline:
        # No speech: cut at fixed intervals
        interval = 3.0 if style == "slow" else (2.0 if style == "medium" else 1.5)
        t = interval
        while t < video_duration - 0.5:
            cut_points.append({
                "time": t,
                "reason": "fixed_interval_cut",
                "type": "time_based"
            })
            t += interval + random.uniform(-0.3, 0.3)  # Add random offset
        return cut_points

    # Analyze speech segments
    for i, seg in enumerate(speech_timeline):
        seg_start = seg.get("start", 0)
        seg_end = seg.get("end", 0)
        seg_text = seg.get("text", "")

        # Don't cut in the middle of sentences - cut at sentence boundaries
        if i < len(speech_timeline) - 1:
            next_start = speech_timeline[i + 1].get("start", seg_end)

            # Cut at current segment end time (considering gap with next segment)
            gap = next_start - seg_end

            if style == "fast":
                # Fast editing: stay close to speech boundaries
                cut_time = seg_end - 0.1 + random.uniform(-0.1, 0.1)
            elif style == "slow":
                # Slow pace: cut at midpoint pause
                mid_point = (seg_start + seg_end) / 2
                cut_time = mid_point + random.uniform(-0.5, 0.5)
            else:
                # Medium pace: at natural pause points
                if gap > 0.5:
                    # Significant pause: cut in the middle of pause
                    cut_time = seg_end + gap / 2 + random.uniform(-0.2, 0.2)
                else:
                    # No significant pause: cut at 2/3 of segment
                    cut_time = seg_start + (seg_end - seg_start) * 0.7

            cut_time = max(0.5, min(video_duration - 0.5, cut_time))

            # Add variation - occasionally add B-roll cut points
            variation = random.random()
            if variation < 0.1 and len(seg_text) > 10:
                # 10% chance to add extra cut at keyword
                keywords = extract_keywords_from_text(seg_text)
                if keywords:
                    kw_pos = seg_text.find(keywords[0])
                    if kw_pos >= 0:
                        keyword_time = seg_start + kw_pos / len(seg_text) * (seg_end - seg_start)
                        cut_points.append({
                            "time": keyword_time,
                            "reason": f"keyword '{keywords[0]}' emphasis",
                            "type": "keyword_highlight"
                        })

            cut_points.append({
                "time": cut_time,
                "reason": f"sentence_end: {seg_text[:30]}...",
                "type": "speech_boundary"
            })

    # Add intro/outro cut points
    if cut_points and cut_points[0]["time"] > 1.0:
        cut_points.insert(0, {
            "time": 0.5,
            "reason": "keep_short_intro",
            "type": "intro"
        })

    # Sort and deduplicate (merge too-close adjacent points)
    cut_points.sort(key=lambda x: x["time"])
    merged = []
    for cp in cut_points:
        if not merged or cp["time"] - merged[-1]["time"] > 0.5:
            merged.append(cp)

    return merged


def extract_keywords_from_text(text: str) -> list:
    """Extract keywords from text (simple implementation)"""
    # Common keyword patterns
    patterns = [
        "important", "key", "note", "must", "special",
        "most", "first", "core", "emphasis"
    ]

    found = []
    for p in patterns:
        if p in text.lower():
            found.append(p)

    return found[:3]  # Return max 3


def analyze_and_plan(template_spec, asr_segments, config):
    """
    Integrated analysis and planning function.
    Prefers LLM, falls back to rules.
    """
    director = AiDirector()
    blueprint = director.create_blueprint(template_spec, asr_segments, config)

    # If LLM is enabled, do enhanced analysis
    if USE_LLM:
        video_metadata = {
            "duration": config.get("video_duration", 60),
            "type": config.get("video_type", "speech"),
            "style": "unknown"
        }

        template_analysis = parse_style_intent(template_spec)
        llm_blueprint = generate_blueprint_with_llm(
            video_metadata,
            template_analysis,
            asr_segments
        )

        # Merge LLM suggestions into blueprint
        if "recommended_transitions" in llm_blueprint:
            blueprint["recommended_transitions"] = llm_blueprint["recommended_transitions"]
        if "pace" in llm_blueprint:
            blueprint["pace"] = llm_blueprint["pace"]
        if "cut_points" in llm_blueprint:
            blueprint["cut_points"] = llm_blueprint["cut_points"]

    return blueprint
