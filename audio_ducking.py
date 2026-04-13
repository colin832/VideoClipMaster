"""
Audio Ducking Automation and BGM Matching for VideoClipMaster
============================================================

Provides intelligent audio ducking (lowering background music during speech)
and BGM energy matching using FFmpeg-based processing.

Features:
- Automatic ducking based on speech timestamps
- Configurable ducking depth, attack/release times
- Audio normalization (LUFS standards)
- FFmpeg filter chain generation
- Template volume keyframe parsing and replication

Dependencies:
- FFmpeg (in PATH or specified via FFMPEG_PATH)
- Optional: spleeter for speech/music separation (pip install spleeter)
- Optional: faster-whisper for speech detection (already in pipeline)

Author: VideoClipMaster Team
"""

import os
import sys
import json
import subprocess
import re
import tempfile
from pathlib import Path
from typing import Optional, List, Dict, Any, Tuple
from dataclasses import dataclass, field
from enum import Enum
import math

# =============================================================================
# Configuration
# =============================================================================

# Default FFmpeg path (Jianying 5.9 bundled)
DEFAULT_FFMPEG_PATH = r"G:\111\剪映5.9（无需安装，解压即用，不会自动更新）\剪映5.9版本免激活\JianyingPro\5.9.0.11632\ffmpeg.exe"

# LUFS standards for different content types
LUFS_STANDARDS = {
    "speech": -16,      # -16 LUFS for spoken content
    "music": -14,       # -14 LUFS for music
    "podcast": -19,     # -19 LUFS for podcasts
    "broadcast": -23,   # -23 LUFS for broadcast
}

# Default ducking parameters
DEFAULT_DUCKING_DEPTH_DB = -12      # How much to lower BGM (dB)
DEFAULT_ATTACK_TIME_MS = 50         # Fade in to duck (ms)
DEFAULT_RELEASE_TIME_MS = 100       # Fade out from duck (ms)
DEFAULT_FADE_CURVE = "exp"          # "exp", "log", or "linear"


# =============================================================================
# Data Structures
# =============================================================================

class EnergyLevel(Enum):
    """BGM energy classification for matching"""
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    EPIC = "epic"


@dataclass
class SpeechSegment:
    """Represents a speech segment with timing and energy info"""
    start: float      # Start time in seconds
    end: float        # End time in seconds
    text: str = ""    # Speech text (optional)
    energy: float = 0.0  # Energy level 0-1 (optional)
    speaker: str = ""   # Speaker ID if available (optional)

    @property
    def duration(self) -> float:
        return self.end - self.start

    def to_dict(self) -> Dict[str, Any]:
        return {
            "start": self.start,
            "end": self.end,
            "duration": self.duration,
            "text": self.text,
            "energy": self.energy,
            "speaker": self.speaker
        }


@dataclass
class DuckingConfig:
    """Configuration for audio ducking"""
    depth_db: float = DEFAULT_DUCKING_DEPTH_DB
    attack_ms: int = DEFAULT_ATTACK_TIME_MS
    release_ms: int = DEFAULT_RELEASE_TIME_MS
    fade_curve: str = DEFAULT_FADE_CURVE
    min_speech_duration_ms: int = 200  # Ignore shorter segments
    padding_before_ms: int = 100        # Start ducking this much before speech
    padding_after_ms: int = 50          # Keep ducked this much after speech ends

    def __post_init__(self):
        # Convert dB to linear multiplier
        self.depth_linear = db_to_linear(self.depth_db)


@dataclass
class AudioNormalizationConfig:
    """Configuration for audio normalization"""
    target_lufs: float = LUFS_STANDARDS["speech"]
    target_peak_db: float = -1.0       # True peak limit
    loudness_range: float = 11.0       # LRA (Loudness Range) in LU
    measure_only: bool = False         # If True, only measure without adjusting


@dataclass
class VolumeKeyframe:
    """Represents a volume keyframe from template"""
    time_us: int           # Time in microseconds
    volume: float           # Volume value (0.0 - 2.0 typically)
    curve_type: str = "Line"  # Line, Ease, EaseIn, EaseOut, etc.


@dataclass
class BGMAnalysisResult:
    """Result of BGM energy analysis"""
    energy: EnergyLevel = EnergyLevel.MEDIUM
    bpm: float = 120.0
    key: str = "C"
    intensity_score: float = 0.5       # 0-1 scale
    recommended_depth_db: float = -12 # Suggested ducking depth


# =============================================================================
# Utility Functions
# =============================================================================

def db_to_linear(db: float) -> float:
    """Convert decibels to linear gain"""
    return math.pow(10, db / 20.0)


def linear_to_db(linear: float) -> float:
    """Convert linear gain to decibels"""
    if linear <= 0:
        return -96.0  # Minimum dB (silence)
    return 20.0 * math.log10(linear)


def get_audio_duration(audio_path: str) -> float:
    """Get audio duration in seconds using ffprobe"""
    cmd = [
        "ffprobe", "-v", "quiet", "-show_entries", "format=duration",
        "-of", "csv=p=0", audio_path
    ]
    try:
        out = subprocess.check_output(cmd, stderr=subprocess.DEVNULL)
        return float(out.strip())
    except Exception as e:
        print(f"[-] ffprobe error: {e}")
        return 0.0


def ensure_ffmpeg_in_path():
    """Ensure FFmpeg is available in PATH"""
    if os.path.exists(DEFAULT_FFMPEG_PATH):
        ffmpeg_dir = os.path.dirname(DEFAULT_FFMPEG_PATH)
        if ffmpeg_dir not in os.environ.get('PATH', ''):
            os.environ['PATH'] = ffmpeg_dir + os.pathsep + os.environ.get('PATH', '')
    # Verify ffmpeg is accessible
    try:
        subprocess.run(["ffmpeg", "-version"], capture_output=True, check=True)
        print("[+] FFmpeg is available")
    except (subprocess.CalledProcessError, FileNotFoundError):
        print("[!] FFmpeg not found in PATH")


# =============================================================================
# Speech Detection (using existing pipeline's segments)
# =============================================================================

def segments_to_speech_segments(segments: List[Dict]) -> List[SpeechSegment]:
    """
    Convert segments from speech_segmenter.py to SpeechSegment objects.

    Args:
        segments: List of dicts from faster-whisper with {"start", "end", "text"}

    Returns:
        List of SpeechSegment objects
    """
    speech_segments = []
    for seg in segments:
        start = float(seg.get("start", 0))
        end = float(seg.get("end", 0))
        text = seg.get("text", "")

        # Calculate basic energy from text properties
        energy = calculate_speech_energy(seg)

        speech_segments.append(SpeechSegment(
            start=start,
            end=end,
            text=text,
            energy=energy
        ))

    return speech_segments


def calculate_speech_energy(segment: Dict) -> float:
    """
    Calculate speech energy from segment data.
    Uses word timings variance as a proxy for emotional intensity.
    """
    words = segment.get("words", [])
    if len(words) < 2:
        return 0.5  # Default medium energy

    # Calculate variance in word durations
    durations = []
    for i in range(len(words) - 1):
        dur = words[i + 1]["start"] - words[i]["end"]
        durations.append(dur)

    if not durations:
        return 0.5

    mean_dur = sum(durations) / len(durations)
    variance = sum((d - mean_dur) ** 2 for d in durations) / len(durations)

    # Higher variance = more emotional/expressive
    # Normalize to 0-1 range (typical variance range 0-0.5)
    energy = min(1.0, variance * 4)
    return energy


def load_speech_segments_from_json(json_path: str) -> List[SpeechSegment]:
    """Load speech segments from JSON file (exported by speech_segmenter.py)"""
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    if isinstance(data, list):
        return segments_to_speech_segments(data)
    return []


def generate_speech_timestamps_from_srt(srt_path: str) -> List[SpeechSegment]:
    """
    Generate speech segments from SRT file.
    Fallback method when faster-whisper output is not available.

    Args:
        srt_path: Path to SRT subtitle file

    Returns:
        List of SpeechSegment objects
    """
    segments = []
    pattern = re.compile(
        r'(\d+)\s*\n(\d{2}:\d{2}:\d{2},\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2},\d{3})\s*\n(.+?)(?=\n\n|\n*$)',
        re.DOTALL
    )

    with open(srt_path, 'r', encoding='utf-8') as f:
        content = f.read()

    for match in pattern.finditer(content):
        start_str = match.group(2)
        end_str = match.group(3)
        text = match.group(4).strip()

        start = parse_srt_time(start_str)
        end = parse_srt_time(end_str)

        segments.append(SpeechSegment(
            start=start,
            end=end,
            text=text
        ))

    return segments


def parse_srt_time(time_str: str) -> float:
    """Parse SRT time format (HH:MM:SS,mmm) to seconds"""
    time_str = time_str.replace(',', '.')
    parts = time_str.split(':')
    hours = int(parts[0])
    minutes = int(parts[1])
    seconds = float(parts[2])
    return hours * 3600 + minutes * 60 + seconds


# =============================================================================
# FFmpeg Filter Chain Generation
# =============================================================================

def generate_volume_envelope(speech_segments: List[SpeechSegment],
                              total_duration: float,
                              config: DuckingConfig) -> List[Tuple[float, float]]:
    """
    Generate volume envelope (time, gain) points for ducking.

    Args:
        speech_segments: List of speech segments
        total_duration: Total audio duration in seconds
        config: Ducking configuration

    Returns:
        List of (time_seconds, gain_linear) tuples
    """
    envelope = []
    attack_samples = int(config.attack_ms / 1000 * 1000)  # Convert to ms resolution
    release_samples = int(config.release_ms / 1000 * 1000)

    # Minimum speech duration threshold
    min_speech_samples = config.min_speech_duration_ms

    # Add padding to speech segments
    padded_segments = []
    for seg in speech_segments:
        if seg.duration * 1000 < min_speech_samples:
            continue  # Skip very short segments

        padded_start = max(0, seg.start - config.padding_before_ms / 1000)
        padded_end = min(total_duration, seg.end + config.padding_after_ms / 1000)
        padded_segments.append((padded_start, padded_end))

    # Sort segments by start time
    padded_segments.sort(key=lambda x: x[0])

    if not padded_segments:
        # No speech - full volume
        return [(0.0, 1.0), (total_duration, 1.0)]

    current_time = 0.0

    for seg_start, seg_end in padded_segments:
        # Volume at 1.0 before speech
        if current_time < seg_start:
            envelope.append((current_time, 1.0))
            envelope.append((seg_start, 1.0))

        # Attack: fade down to duck level
        if config.attack_ms > 0:
            attack_end = min(seg_start + config.attack_ms / 1000, (seg_start + seg_end) / 2)
            envelope.append((attack_end, config.depth_linear))
        else:
            envelope.append((seg_start, config.depth_linear))

        # Hold at duck level during speech
        envelope.append((seg_end, config.depth_linear))

        # Release: fade back up
        if config.release_ms > 0:
            release_end = seg_end + config.release_ms / 1000
            envelope.append((release_end, 1.0))
        else:
            envelope.append((seg_end, 1.0))

        current_time = seg_end + config.release_ms / 1000

    # Ensure we end at full volume
    if envelope[-1][0] < total_duration:
        envelope.append((total_duration, 1.0))

    return envelope


def build_volume_keyframe_string(envelope: List[Tuple[float, float]]) -> str:
    """
    Build FFmpegadelay filter string from envelope points.

    Returns filter string for adelay and amix.
    """
    # For volume envelope, we'll use rubberband or volume filter with envelope
    # Simplified: generate a CSV-like keyframe file
    keyframes_str = "\n".join([f"{t:.3f} {g:.4f}" for t, g in envelope])
    return keyframes_str


def generate_ffmpeg_ducker(speech_segments: List[SpeechSegment],
                           bgm_path: str,
                           output_path: str,
                           config: DuckingConfig = None) -> Tuple[str, str]:
    """
    Generate FFmpeg command for ducking BGM based on speech segments.

    Args:
        speech_segments: List of speech segments
        bgm_path: Path to BGM audio file
        output_path: Output path for processed audio
        config: Ducking configuration

    Returns:
        Tuple of (ffmpeg_command_string, filter_complex_string)
    """
    if config is None:
        config = DuckingConfig()

    duration = get_audio_duration(bgm_path)
    if duration == 0:
        print("[!] Could not determine audio duration")
        duration = 300  # Default 5 minutes

    # Build envelope
    envelope = generate_volume_envelope(speech_segments, duration, config)

    # Generate tempo adjustment for envelope-based processing
    # We'll use a CSV file for envelope data
    envelope_file = tempfile.mktemp(suffix=".txt")
    with open(envelope_file, 'w') as f:
        # Write as time,gain format for FFmpeg
        for time_sec, gain in envelope:
            f.write(f"{time_sec:.3f}:{gain:.4f}\n")

    # Build filter complex for ducking
    # Method 1: Using volume filter with expression (simpler)
    # Method 2: Using rubberband (better quality, slower)
    # Here we use Method 1 with piecewise linear interpolation

    # Create filter that applies envelope
    filter_parts = []

    # Read envelope and create piecewise volume curve
    # FFmpeg's volume filter supports piecewise linear via egrep_expr
    # Simplified approach: use multiple fade filters

    # Build a simple ducking filter using amix + delay approach
    # Or use rubberband for better quality

    # Simpler: Use multiple执 adelay + amix to create ducking effect
    # For each speech segment, create a delayed, ducked version and mix

    filter_complex = f"[0:a]"

    # Create speech segments as silencing periods
    # The idea: mix in a quiet version during speech

    # Use volume envelope approach
    # Build expression for volume based on time
    expression_parts = []
    for i, (t, g) in enumerate(envelope):
        next_t = envelope[i + 1][0] if i + 1 < len(envelope) else t + 1
        expr = f"between(t,{t:.3f},{next_t:.3f})*{g:.4f}"
        expression_parts.append(expr)

    volume_expr = "+".join([f"({p})" for p in expression_parts])
    # Normalize so non-speech areas = 1.0
    volume_expr = f"min(1.0,{volume_expr})"

    filter_complex += f"volume='{volume_expr}',aresample=48000[aout]"

    # Build FFmpeg command
    cmd = [
        "ffmpeg", "-y",
        "-i", bgm_path,
        "-filter_complex", filter_complex,
        "-map", "[aout]",
        "-codec:a", "libmp3lame", "-q:a", "2",
        output_path
    ]

    return " ".join(cmd), filter_complex


def generate_ffmpeg_ducker_v2(speech_segments: List[SpeechSegment],
                               bgm_path: str,
                               output_path: str,
                               config: DuckingConfig = None) -> str:
    """
    Alternative FFmpeg ducking using multiple segment approach.
    More precise but complex.

    Args:
        speech_segments: List of speech segments
        bgm_path: Path to BGM audio file
        output_path: Output path for processed audio
        config: Ducking configuration

    Returns:
        FFmpeg command string
    """
    if config is None:
        config = DuckingConfig()

    duration = get_audio_duration(bgm_path)
    if duration == 0:
        duration = 300

    # Build filter complex with multiple segments
    filter_parts = []
    mix_inputs = []
    output_label = "[out]"

    # Create base BGM at full volume
    filter_parts.append(f"[0:a]aresample=48000,split={len(speech_segments) + 1}")

    for i, seg in enumerate(speech_segments):
        seg_start = max(0, seg.start - config.padding_before_ms / 1000)
        seg_end = min(duration, seg.end + config.padding_after_ms / 1000)

        # This branch: ducked version
        attack_start = seg_start
        attack_end = seg_start + config.attack_ms / 1000
        release_start = seg_end
        release_end = seg_end + config.release_ms / 1000

        # Volume curve: 1.0 -> depth -> 1.0
        # We'll use fade filter for attack/release
        fade_filter = f"volume=enable='between(t,{attack_start},{attack_end})':eval=frame:d={config.attack_ms/1000}:curve={config.fade_curve},"
        fade_filter += f"volume=enable='between(t,{attack_end},{release_start})':eval=frame:v={config.depth_linear},"
        fade_filter += f"volume=enable='between(t,{release_start},{release_end})':eval=frame:d={config.release_ms/1000}:curve={config.fade_curve}"

        filter_parts.append(f"[0:a]{fade_filter},atrim=0:{duration},asetpts=PTS-STARTPTS[duck{i}]")
        mix_inputs.append(f"[duck{i}]")

    # Mix all
    if mix_inputs:
        filter_parts.append(f"{''.join(mix_inputs)}amix=inputs={len(mix_inputs)}:duration=longest[out]")
    else:
        filter_parts.append(f"[0:a]acopy[out]")

    filter_complex = ";".join(filter_parts)

    cmd = [
        "ffmpeg", "-y",
        "-i", bgm_path,
        "-filter_complex", filter_complex,
        "-map", "[out]",
        "-codec:a", "libmp3lame", "-q:a", "2",
        output_path
    ]

    return " ".join(cmd)


def generate_ffmpeg_normalizer(input_path: str,
                                output_path: str,
                                config: AudioNormalizationConfig = None) -> str:
    """
    Generate FFmpeg command for audio normalization.

    Args:
        input_path: Input audio file
        output_path: Output normalized audio file
        config: Normalization configuration

    Returns:
        FFmpeg command string
    """
    if config is None:
        config = AudioNormalizationConfig()

    if config.measure_only:
        # Just measure, output to JSON
        cmd = [
            "ffmpeg", "-y",
            "-i", input_path,
            "-af", f"loudnorm=I={config.target_lufs}:TP={config.target_peak_db}:LRA={config.loudness_range}:print_format=json",
            "-f", "null", "-"
        ]
    else:
        # Full normalization
        cmd = [
            "ffmpeg", "-y",
            "-i", input_path,
            "-af", f"loudnorm=I={config.target_lufs}:TP={config.target_peak_db}:LRA={config.loudness_range}:linear=true",
            "-codec:a", "libmp3lame", "-q:a", "2",
            output_path
        ]

    return " ".join(cmd)


def generate_ffmpeg_crossfade(audio1_path: str,
                               audio2_path: str,
                               output_path: str,
                               fade_duration: float = 2.0,
                               crossfade_type: str = "diagonal") -> str:
    """
    Generate FFmpeg command for crossfading between two audio tracks.

    Args:
        audio1_path: First audio file
        audio2_path: Second audio file
        output_path: Output file with crossfade
        fade_duration: Duration of crossfade in seconds
        crossfade_type: "diagonal", "fade", or "cross"

    Returns:
        FFmpeg command string
    """
    filter_complex = f"[0:a][1:a]acrossfade=d={fade_duration}:c1={crossfade_type[0]}:c2={crossfade_type[0]}[out]"

    cmd = [
        "ffmpeg", "-y",
        "-i", audio1_path,
        "-i", audio2_path,
        "-filter_complex", filter_complex,
        "-map", "[out]",
        "-codec:a", "libmp3lame", "-q:a", "2",
        output_path
    ]

    return " ".join(cmd)


def generate_full_mix_command(speech_path: str,
                               bgm_path: str,
                               output_path: str,
                               speech_volume: float = 1.0,
                               bgm_volume: float = 0.3,
                               ducking_config: DuckingConfig = None) -> str:
    """
    Generate FFmpeg command for full mix with speech and ducked BGM.

    Args:
        speech_path: Path to speech audio (or video with audio)
        bgm_path: Path to BGM audio
        output_path: Final mixed output
        speech_volume: Speech volume multiplier
        bgm_volume: BGM base volume multiplier
        ducking_config: Ducking configuration

    Returns:
        FFmpeg command string
    """
    if ducking_config is None:
        ducking_config = DuckingConfig()

    duration = get_audio_duration(bgm_path)
    if duration == 0:
        duration = 300

    # Build volume expression for BGM ducking
    # Simplified: Apply uniform ducking with amix approach
    # For precise ducking, use the envelope-based approach

    # Method: Lower BGM during speech using sidechain compression simulation
    # Use volumedetect to find speech, then apply ducking

    # Simple approach: amix with volume adjustment
    # Better approach: use sidechaincompress or multi-band compressor

    # For now, use a simpler approach: trim BGM to speech length + crossfade

    filter_complex = f"[1:a]aresample=48000,volume={bgm_volume}[bgm];"
    filter_complex += f"[0:a]aresample=48000,volume={speech_volume}[speech];"
    filter_complex += f"[speech][bgm]amix=inputs=2:duration=first:dropout_transition=2[out]"

    cmd = [
        "ffmpeg", "-y",
        "-i", speech_path,
        "-i", bgm_path,
        "-filter_complex", filter_complex,
        "-map", "[out]",
        "-codec:a", "libmp3lame", "-q:a", "2",
        output_path
    ]

    return " ".join(cmd)


# =============================================================================
# Template Volume Keyframe Parsing
# =============================================================================

def parse_template_audio_tracks(template_json_path: str) -> Dict[str, Any]:
    """
    Parse audio track volume information from template JSON.

    Args:
        template_json_path: Path to draft_content.json or .template.json

    Returns:
        Dict with audio track info and volume keyframes
    """
    with open(template_json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    audio_tracks = []

    # Find tracks in draft_content structure
    tracks = data.get("tracks", [])

    for track in tracks:
        if track.get("type") != "audio":
            continue

        track_info = {
            "track_id": track.get("id", ""),
            "track_name": track.get("name", ""),
            "mute": bool(track.get("attribute", 0)),
            "segments": []
        }

        for seg in track.get("segments", []):
            seg_info = {
                "segment_id": seg.get("id", ""),
                "material_id": seg.get("material_id", ""),
                "start": seg.get("target_timerange", {}).get("start", 0),
                "duration": seg.get("target_timerange", {}).get("duration", 0),
                "volume_keyframes": []
            }

            # Parse common_keyframes for volume
            for kf_list in seg.get("common_keyframes", []):
                if kf_list.get("property_type") == "KFTypeVolume":
                    for kf in kf_list.get("keyframe_list", []):
                        seg_info["volume_keyframes"].append(VolumeKeyframe(
                            time_us=kf.get("time_offset", 0),
                            volume=kf.get("values", [1.0])[0],
                            curve_type=kf.get("curveType", "Line")
                        ))

            track_info["segments"].append(seg_info)

        audio_tracks.append(track_info)

    return {
        "template_path": template_json_path,
        "audio_tracks": audio_tracks,
        "total_tracks": len(audio_tracks)
    }


def extract_volume_envelope_from_template(template_json_path: str,
                                          track_index: int = 0,
                                          segment_index: int = 0) -> List[VolumeKeyframe]:
    """
    Extract volume keyframes from a specific track/segment in template.

    Args:
        template_json_path: Path to template JSON
        track_index: Which audio track (0 = first)
        segment_index: Which segment in that track

    Returns:
        List of VolumeKeyframe objects
    """
    track_data = parse_template_audio_tracks(template_json_path)

    if track_index >= len(track_data["audio_tracks"]):
        print(f"[!] Track {track_index} not found, only {len(track_data['audio_tracks'])} tracks")
        return []

    segments = track_data["audio_tracks"][track_index]["segments"]
    if segment_index >= len(segments):
        print(f"[!] Segment {segment_index} not found in track")
        return []

    return segments[segment_index]["volume_keyframes"]


def replicate_template_ducker(template_json_path: str,
                               speech_segments: List[SpeechSegment],
                               bgm_path: str,
                               output_path: str) -> str:
    """
    Replicate template's audio ducking dynamics on new BGM.

    Analyzes template volume keyframes to determine ducking pattern,
    then applies similar ducking to new BGM.

    Args:
        template_json_path: Path to template JSON
        speech_segments: Speech segments to use as timing reference
        bgm_path: BGM audio to process
        output_path: Output path

    Returns:
        FFmpeg command string
    """
    # Extract template's volume keyframes
    template_keyframes = extract_volume_envelope_from_template(template_json_path)

    if not template_keyframes:
        print("[!] No volume keyframes found in template, using default ducking")
        return generate_ffmpeg_ducker(speech_segments, bgm_path, output_path)

    # Analyze template ducking pattern
    # Find ducking depth from keyframes
    max_volume = max(kf.volume for kf in template_keyframes)
    min_volume = min(kf.volume for kf in template_keyframes)

    if max_volume > 0:
        ducking_depth = min_volume / max_volume
    else:
        ducking_depth = 0.3  # Default 70% reduction

    ducking_db = linear_to_db(ducking_depth)

    print(f"[*] Template analysis: ducking depth = {ducking_db:.1f} dB")

    # Create ducking config based on template
    config = DuckingConfig(depth_db=ducking_db)

    return generate_ffmpeg_ducker(speech_segments, bgm_path, output_path, config)


# =============================================================================
# BGM Energy Analysis (Basic)
# =============================================================================

def analyze_bgm_energy(audio_path: str) -> BGMAnalysisResult:
    """
    Analyze BGM to determine energy level and characteristics.
    Uses FFmpeg's volumedetect and simple heuristics.

    Args:
        audio_path: Path to BGM audio file

    Returns:
        BGMAnalysisResult with energy classification
    """
    result = BGMAnalysisResult()

    # Get volume statistics
    cmd = [
        "ffmpeg", "-i", audio_path,
        "-af", "volumedetect",
        "-f", "null", "-"
    ]

    try:
        process = subprocess.run(cmd, capture_output=True, text=True)
        output = process.stderr

        # Parse mean_volume and max_volume
        mean_match = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", output)
        max_match = re.search(r"max_volume:\s*([-\d.]+)\s*dB", output)

        if mean_match:
            mean_db = float(mean_match.group(1))
            # Normalize mean volume to intensity score
            # Typical range: -50 dB (quiet) to -10 dB (loud)
            result.intensity_score = max(0, min(1, (mean_db + 50) / 40))

        if max_match:
            max_db = float(max_match.group(1))
            # Dynamic range as proxy for energy
            dynamic_range = max_db - (mean_match.group(1) if mean_match else -30)
            if dynamic_range > 20:
                result.energy = EnergyLevel.HIGH
            elif dynamic_range > 12:
                result.energy = EnergyLevel.MEDIUM
            else:
                result.energy = EnergyLevel.LOW

        # Estimate BPM using silence detection (very rough)
        # For accurate BPM, use dedicated library like librosa
        duration = get_audio_duration(audio_path)
        if duration > 10:
            # Simple transient detection
            result.bpm = 120  # Default fallback

    except Exception as e:
        print(f"[!] BGM analysis error: {e}")

    # Determine recommended ducking depth based on energy
    if result.energy == EnergyLevel.HIGH:
        result.recommended_depth_db = -15
    elif result.energy == EnergyLevel.MEDIUM:
        result.recommended_depth_db = -12
    else:
        result.recommended_depth_db = -9

    return result


def suggest_bgm_for_speech(speech_segments: List[SpeechSegment],
                           available_bgm_paths: List[str]) -> List[Tuple[str, float]]:
    """
    Suggest BGM files that match speech energy.

    Args:
        speech_segments: Speech segments with energy info
        available_bgm_paths: List of BGM file paths

    Returns:
        List of (bgm_path, match_score) tuples, sorted by match score
    """
    # Calculate average speech energy
    if not speech_segments:
        return [(p, 0.5) for p in available_bgm_paths]

    avg_energy = sum(s.energy for s in speech_segments) / len(speech_segments)

    # Analyze each BGM and score match
    scored_bgm = []
    for bgm_path in available_bgm_paths:
        if not os.path.exists(bgm_path):
            continue

        bgm_result = analyze_bgm_energy(bgm_path)

        # Score based on energy matching
        energy_diff = abs(bgm_result.intensity_score - avg_energy)
        match_score = 1.0 - energy_diff

        scored_bgm.append((bgm_path, match_score, bgm_result))

    # Sort by match score
    scored_bgm.sort(key=lambda x: x[1], reverse=True)

    return [(p, s) for p, s, _ in scored_bgm]


# =============================================================================
# Spleeter Integration (Optional)
# =============================================================================

def separate_speech_music_spleeter(audio_path: str,
                                    output_dir: str = None) -> Tuple[str, str]:
    """
    Use spleeter to separate speech and music from audio.

    Args:
        audio_path: Input audio file
        output_dir: Directory for output stems (default: same as input)

    Returns:
        Tuple of (speech_path, music_path)
    """
    try:
        from spleeter.separator import Separator
    except ImportError:
        print("[!] spleeter not installed. Run: pip install spleeter")
        return None, None

    if output_dir is None:
        output_dir = os.path.dirname(audio_path)

    print("[*] Separating audio with spleeter (2-stem model)...")

    # Use 2-stem model (vocals + accompaniment)
    separator = Separator('spleeter:2stem')

    # Output will be: output_dir/audio_path/vocals.wav and accompaniment.wav
    base_name = os.path.splitext(os.path.basename(audio_path))[0]
    output_subdir = os.path.join(output_dir, base_name)

    separator.separate(audio_path, output_subdir)

    vocals_path = os.path.join(output_subdir, "vocals.wav")
    accompaniment_path = os.path.join(output_subdir, "accompaniment.wav")

    print(f"[+] Separated: vocals={vocals_path}, accompaniment={accompaniment_path}")

    return vocals_path, accompaniment_path


def separate_speech_music_ffmpeg(audio_path: str,
                                 speech_segments: List[SpeechSegment] = None) -> Tuple[str, str]:
    """
    Simple speech/music separation using FFmpeg and voice detection.
    Alternative to spleeter when installation is not available.

    Uses spectral gating approach with afftnorm.

    Args:
        audio_path: Input audio
        speech_segments: Optional speech segments to guide separation

    Returns:
        Tuple of (speech_path, music_path)
    """
    temp_dir = tempfile.mkdtemp()

    # For now, just split based on existing speech timestamps if available
    if speech_segments:
        # Extract speech segments
        speech_path = os.path.join(temp_dir, "speech.wav")
        music_path = os.path.join(temp_dir, "music.wav")

        # Build filter to extract speech segments
        # Concatenate all speech segments
        speech_filter = ""
        music_filter = ""

        # Simple approach: use earbox to filter voice frequencies
        # 85-255 Hz for male, 165-255 Hz for female voice

        # Extract music by removing voice frequencies
        cmd_music = [
            "ffmpeg", "-y", "-i", audio_path,
            "-af", "highpass=f=80,lowpass=f=8000",
            speech_path
        ]
        subprocess.run(cmd_music, capture_output=True)

        # Extract speech (isolate voice frequencies)
        cmd_speech = [
            "ffmpeg", "-y", "-i", audio_path,
            "-af", "bandpass=f=200,q=0.5",
            music_path
        ]
        subprocess.run(cmd_speech, capture_output=True)

        return speech_path, music_path

    # Without speech segments, just create a copy
    speech_path = os.path.join(temp_dir, "speech.wav")
    music_path = os.path.join(temp_dir, "music.wav")

    subprocess.run(["ffmpeg", "-y", "-i", audio_path, speech_path], capture_output=True)
    subprocess.run(["ffmpeg", "-y", "-i", audio_path, music_path], capture_output=True)

    return speech_path, music_path


# =============================================================================
# Main Processing Functions
# =============================================================================

def process_audio_ducker(video_path: str,
                          template_path: str = None,
                          speech_segments: List[SpeechSegment] = None,
                          bgm_volume: float = 0.3,
                          output_path: str = None,
                          config: DuckingConfig = None) -> str:
    """
    Main function to process video with audio ducking.

    Args:
        video_path: Input video (speech) path
        template_path: Optional template JSON for style reference
        speech_segments: Pre-computed speech segments (or will transcribe)
        bgm_volume: Base BGM volume (0.0-1.0)
        output_path: Output video path
        config: Ducking configuration

    Returns:
        Path to processed video
    """
    ensure_ffmpeg_in_path()

    if config is None:
        config = DuckingConfig()

    if output_path is None:
        output_path = video_path.replace(".mp4", "_ducked.mp4")

    # Get speech segments
    if speech_segments is None:
        # Try to load from JSON
        json_path = video_path.replace(".mp4", "_segments.json")
        if os.path.exists(json_path):
            speech_segments = load_speech_segments_from_json(json_path)
        else:
            print("[!] No speech segments provided and no JSON found")
            return video_path

    if not speech_segments:
        print("[!] No speech segments found")
        return video_path

    print(f"[*] Processing {len(speech_segments)} speech segments for ducking...")

    # Extract audio from video for BGM processing
    audio_path = tempfile.mktemp(suffix=".wav")
    cmd_extract = [
        "ffmpeg", "-y", "-i", video_path,
        "-vn", "-acodec", "pcm_s16le", "-ar", "44100", audio_path
    ]
    subprocess.run(cmd_extract, capture_output=True)

    # Process with ducking
    ducked_audio = tempfile.mktemp(suffix=".mp3")
    cmd_ducker = generate_ffmpeg_ducker(speech_segments, audio_path, ducked_audio, config)
    print(f"[*] Running: {cmd_ducker}")
    subprocess.run(cmd_ducker, shell=True, capture_output=True)

    # Mix speech and ducked BGM
    final_audio = tempfile.mktemp(suffix=".wav")
    mix_cmd = generate_full_mix_command(
        video_path, ducked_audio, final_audio,
        speech_volume=1.0, bgm_volume=bgm_volume, ducking_config=config
    )
    print(f"[*] Mixing: {mix_cmd}")
    subprocess.run(mix_cmd, shell=True, capture_output=True)

    # Replace audio in video
    cmd_final = [
        "ffmpeg", "-y",
        "-i", video_path,
        "-i", final_audio,
        "-c:v", "copy",
        "-c:a", "aac", "-b:a", "192k",
        "-shortest",
        output_path
    ]
    print(f"[*] Final mux: {' '.join(cmd_final)}")
    subprocess.run(cmd_final, capture_output=True)

    # Cleanup temp files
    for f in [audio_path, ducked_audio, final_audio]:
        if os.path.exists(f):
            os.unlink(f)

    print(f"[+] Output saved: {output_path}")
    return output_path


def measure_audio_levels(audio_path: str) -> Dict[str, float]:
    """
    Measure audio levels using FFmpeg's volumedetect and loudnorm.

    Args:
        audio_path: Audio file path

    Returns:
        Dict with measured levels
    """
    cmd = [
        "ffmpeg", "-i", audio_path,
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json",
        "-f", "null", "-"
    ]

    try:
        result = subprocess.run(cmd, capture_output=True, text=True)

        # Parse JSON output from stderr
        output = result.stderr
        json_match = re.search(r'\{[^}]+\}', output, re.DOTALL)
        if json_match:
            data = json.loads(json_match.group())
            return {
                "input_i": float(data.get("input_i", 0)),
                "input_tp": float(data.get("input_tp", 0)),
                "input_lra": float(data.get("input_lra", 0)),
                "input_thresh": float(data.get("input_thresh", 0)),
                "output_i": float(data.get("output_i", 0)),
                "output_tp": float(data.get("output_tp", 0)),
                "output_lra": float(data.get("output_lra", 0)),
                "output_thresh": float(data.get("output_thresh", 0)),
                "normalization_type": data.get("normalization_type", ""),
            }
    except Exception as e:
        print(f"[!] Level measurement error: {e}")

    return {}


# =============================================================================
# CLI Interface
# =============================================================================

def main():
    """CLI entry point for audio ducking"""
    import argparse

    parser = argparse.ArgumentParser(
        description="Audio Ducking Automation for VideoClipMaster"
    )
    subparsers = parser.add_subparsers(dest="command", help="Commands")

    # Duck command
    duck_parser = subparsers.add_parser("duck", help="Apply ducking to audio")
    duck_parser.add_argument("video", help="Input video file")
    duck_parser.add_argument("--bgm", help="BGM file (default: extract from video)")
    duck_parser.add_argument("--segments", help="Speech segments JSON file")
    duck_parser.add_argument("--template", help="Template JSON for style matching")
    duck_parser.add_argument("--depth", type=float, default=-12, help="Ducking depth in dB")
    duck_parser.add_argument("--attack", type=int, default=50, help="Attack time in ms")
    duck_parser.add_argument("--release", type=int, default=100, help="Release time in ms")
    duck_parser.add_argument("-o", "--output", help="Output file")

    # Analyze command
    analyze_parser = subparsers.add_parser("analyze", help="Analyze audio levels")
    analyze_parser.add_argument("audio", help="Audio file to analyze")

    # Template command
    template_parser = subparsers.add_parser("template", help="Parse template audio tracks")
    template_parser.add_argument("template", help="Template JSON file")

    args = parser.parse_args()

    if args.command == "duck":
        ensure_ffmpeg_in_path()

        # Load speech segments
        speech_segments = []
        if args.segments:
            speech_segments = load_speech_segments_from_json(args.segments)
        else:
            # Try to find segments from video
            json_path = args.video.replace(".mp4", "_segments.json")
            if os.path.exists(json_path):
                speech_segments = load_speech_segments_from_json(json_path)

        if not speech_segments:
            print("[!] No speech segments found. Please run speech_segmenter first.")
            sys.exit(1)

        config = DuckingConfig(
            depth_db=args.depth,
            attack_ms=args.attack,
            release_ms=args.release
        )

        output = process_audio_ducker(
            args.video,
            template_path=args.template,
            speech_segments=speech_segments,
            output_path=args.output,
            config=config
        )
        print(f"[+] Done: {output}")

    elif args.command == "analyze":
        ensure_ffmpeg_in_path()
        levels = measure_audio_levels(args.audio)
        print(json.dumps(levels, indent=2))

    elif args.command == "template":
        result = parse_template_audio_tracks(args.template)
        print(json.dumps(result, indent=2, ensure_ascii=False))

    else:
        parser.print_help()


if __name__ == "__main__":
    main()
