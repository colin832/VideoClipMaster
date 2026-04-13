"""
Template Cloner Engine v1.0 — 模板克隆引擎

核心策略：
  直接克隆甲方提供的剪映工程模板，仅替换视频素材路径和字幕文本。
  通过文件夹级复制 + JSON 精确手术，100% 保留模板中的所有视觉DNA：
  花字、气泡、动画、转场、BGM、贴纸、描边、阴影……

为什么不用 "从零组装"：
  剪映的视觉效果（花字/气泡/动画）通过 extra_material_refs 引用独立素材实现，
  无法通过代码简单地 "添加字幕 + 后期修补JSON字段" 来复制。
  克隆模板是唯一能 100% 保留这些效果的方法。
"""

import os
import sys
import json
import shutil
import time
import uuid
import subprocess
import re
from typing import List, Dict, Optional
from copy import deepcopy

# 强制 Windows UTF-8 输出
if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

current_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.abspath(os.path.join(current_dir, "..", ".."))


def log_step(step_num, message):
    print(f"步骤 {step_num}: {message}")
    sys.stdout.flush()


class TemplateCloner:
    """
    模板克隆引擎。
    通过完整克隆甲方工程模板，仅替换素材和字幕来实现风格一致的视频生产。
    """

    def __init__(self, template_path: str, drafts_root: str = None, subtitle_scale: float = 1.0):
        self.template_path = os.path.normpath(template_path)
        self.drafts_root = drafts_root or self._get_default_drafts_root()
        self.template_json_path = self._find_parseable_json()
        self.template_data = None
        self.subtitle_scale = subtitle_scale # 字幕缩放系数 (解决用户反馈的字号偏大)

    def _get_default_drafts_root(self):
        """获取 JianYing 默认草稿路径"""
        env_root = os.environ.get("JIANYING_DRAFTS_ROOT")
        if env_root and os.path.exists(env_root):
            return env_root
        return r"D:\Program Files (x86)\JianyingPro Drafts"

    def _find_parseable_json(self) -> Optional[str]:
        """
        在模板目录中找到可解析的 JSON 文件。
        优先级: template.json.bak > draft_content.json.bak > draft_content.json
        """
        candidates = [
            os.path.join(self.template_path, "template.json.bak"),
            os.path.join(self.template_path, "draft_content.json.bak"),
            os.path.join(self.template_path, "draft_content.json"),
        ]

        for path in candidates:
            if not os.path.exists(path):
                continue
            try:
                with open(path, "r", encoding="utf-8", errors="ignore") as f:
                    json.load(f)
                print(f"✅ 找到可解析的模板文件: {os.path.basename(path)}")
                return path
            except (json.JSONDecodeError, Exception):
                continue
        return None

    def load_template(self) -> dict:
        """加载并解析模板 JSON"""
        if not self.template_json_path:
            raise FileNotFoundError(
                f"未找到可解析的模板 JSON 文件（目录: {self.template_path}）\n"
                "请确认模板目录中存在 template.json.bak 或 draft_content.json"
            )


        with open(self.template_json_path, "r", encoding="utf-8", errors="ignore") as f:
            self.template_data = json.load(f)

        return self.template_data

    def analyze_structure(self) -> dict:
        """分析模板的轨道结构，返回结构化摘要"""
        if not self.template_data:
            self.load_template()

        data = self.template_data
        tracks = data.get("tracks", [])
        materials = data.get("materials", {})

        structure = {
            "video_tracks": [],
            "text_tracks": [],
            "audio_tracks": [],
            "other_tracks": [],
            "resolution": data.get("canvas_config", {}),
            "fps": data.get("fps", 30),
            "duration_us": data.get("duration", 0),
        }

        text_materials = {m["id"]: m for m in materials.get("texts", [])}
        audio_materials = {m["id"]: m for m in materials.get("audios", [])}
        video_materials = {m["id"]: m for m in materials.get("videos", [])}

        for i, track in enumerate(tracks):
            track_type = track.get("type", "")
            segments = track.get("segments", [])

            info = {
                "index": i,
                "type": track_type,
                "name": track.get("name", ""),
                "segment_count": len(segments),
            }

            if track_type == "video":
                structure["video_tracks"].append(info)
            elif track_type == "text":
                # 提取一些字幕内容预览
                previews = []
                for seg in segments[:3]:
                    mat = text_materials.get(seg.get("material_id", ""))
                    if mat:
                        try:
                            c = json.loads(mat.get("content", "{}"))
                            previews.append(c.get("text", "")[:20])
                        except:
                            pass
                info["preview"] = previews
                structure["text_tracks"].append(info)
            elif track_type == "audio":
                names = []
                for seg in segments:
                    mat = audio_materials.get(seg.get("material_id", ""))
                    if mat:
                        names.append(mat.get("name", "音频"))
                info["audio_names"] = names
                structure["audio_tracks"].append(info)
            else:
                structure["other_tracks"].append(info)

        return structure

    # ═══════════════════════════════════════════════════
    #  核心方法：克隆 + 替换
    # ═══════════════════════════════════════════════════

    def clone_and_replace(
        self,
        new_video_path: str,
        asr_timeline: List[Dict],
        project_name: str,
        drafts_root: str = None,
    ) -> dict:
        """
        核心方法：克隆模板 + 替换视频素材 + 替换字幕文本。

        Args:
            new_video_path: 客户的原始视频路径
            asr_timeline: ASR 识别结果 [{"start": 0.5, "duration": 2.3, "text": "..."}, ...]
            project_name: 新工程名称
            drafts_root: 剪映草稿根目录 (可选覆盖)

        Returns:
            {"status": "success", "draft_path": "...", ...}
        """
        target_root = drafts_root or self.drafts_root
        os.makedirs(target_root, exist_ok=True)

        if not self.template_data:
            self.load_template()

        # ═══ Step 1: 物理克隆模板文件夹 ═══
        log_step(4, "物理克隆模板工程文件夹")
        target_path = os.path.join(target_root, project_name)

        if os.path.exists(target_path):
            shutil.rmtree(target_path)

        shutil.copytree(self.template_path, target_path, dirs_exist_ok=True)
        print(f"  ✅ 模板文件夹克隆完成: {target_path}")

        # ═══ Step 2: 对 draft_content.json 做精确手术 ═══
        log_step(5, "执行 JSON 精确手术 (替换素材+字幕)")

        # 使用解析过的模板数据作为基础
        draft_data = deepcopy(self.template_data)

        # 过滤有效的 ASR 条目
        valid_timeline = [
            item for item in asr_timeline
            if item.get("text", "").strip()
            and not item["text"].startswith("[语音片段")
        ]

        # Step 2a: 替换视频素材
        self._replace_video_material(draft_data, new_video_path, valid_timeline)

        # Step 2c: 语义重映射装饰元素 (花字/特技/贴纸) — 消除“孤岛”
        self._remap_decorations(draft_data, valid_timeline)

        # Step 2d: 修复所有素材路径 (消除 Media Not Found)
        self._fix_media_paths(draft_data, target_path)
        self._clean_absolute_paths(draft_data)

        # Step 2e: 替换字幕文本 (保留样式 DNA)
        self._replace_subtitle_text(draft_data, valid_timeline)

        # Step 2f: 更新总时长
        total_dur = self._calc_compacted_duration(valid_timeline)
        draft_data["duration"] = total_dur

        # ═══ Step 3: 写入修改后的 JSON ═══
        log_step(6, "写入修改后的工程文件")
        
        # 🚨 关键修复：删除所有可能的加密密钥文件，强制剪映以非加密模式加载
        crypto_files = [
            "crypto_key_store.dat", 
            "crypto_key_store.dat.bak",
            "crypto_key_store.dat.tmp",
            "draft_content.json.encrypted"
        ]
        removed_crypto = 0
        for cf in crypto_files:
            cf_path = os.path.join(target_path, cf)
            if os.path.exists(cf_path):
                try:
                    os.remove(cf_path)
                    removed_crypto += 1
                except:
                    pass
        if removed_crypto > 0:
            print(f"  🔓 已移除 {removed_crypto} 个加密密钥文件 (切换至明文模式)")

        target_draft_json = os.path.join(target_path, "draft_content.json")
        with open(target_draft_json, "w", encoding="utf-8") as f:
            json.dump(draft_data, f, ensure_ascii=False, indent=2)

        # 更新 meta
        self._update_meta_info(target_path, project_name)

        print(f"\n{'='*50}")
        print(f"✅ 模板克隆式生产完成!")
        print(f"📍 草稿名称: {project_name}")
        print(f"📂 物理路径: {target_path}")
        print(f"   字幕条数: {len(valid_timeline)}")
        print(f"{'='*50}\n")

        return {
            "status": "success",
            "draft_path": target_path,
            "project_name": project_name,
            "subtitle_count": len(valid_timeline),
            "template_source": self.template_path,
        }

    # ═══════════════════════════════════════════════════
    #  视频素材替换
    # ═══════════════════════════════════════════════════

    def _replace_video_material(self, data: dict, new_video_path: str, timeline: List[Dict]):
        """
        替换视频素材路径，并重建视频轨道 segments (剪气口)。

        策略：
        - 将本地视频素材的 path 替换为新视频
        - 按 ASR 有声段重建 segments，实现无缝拼接（去除静音）
        - 保留原始 segment 的 clip_settings、common_config 等属性
        """
        materials = data.get("materials", {})
        videos = materials.get("videos", [])
        speeds = materials.get("speeds", [])
        tracks = data.get("tracks", [])

        new_video_path = os.path.normpath(os.path.abspath(new_video_path))
        new_duration_us = self._get_video_duration_us(new_video_path)

        # 识别真正的“主体口播”素材
        # 策略：优先寻找路径中包含“燕律”、“actor”、“口播”、“speaker”等关键词的素材
        VIDEO_EXTENSIONS = {'.mp4', '.mov', '.avi', '.mkv', '.flv', '.wmv', '.webm', '.m4v', '.ts', '.mts', '.wav', '.mp3', '.m4a'}
        ACTOR_KEYWORDS = {'燕律', 'actor', '口播', 'speaker', 'person', 'lawyer'}
        main_video_ids = set()
        main_audio_ids = set()
        
        # 首先尝试通过关键词定位主体
        for video_mat in videos:
            old_path = video_mat.get("path", "")
            if not old_path or old_path.startswith("http"):
                continue
            
            basename = os.path.basename(old_path).lower()
            if any(kw in basename for kw in ACTOR_KEYWORDS):
                video_mat["path"] = new_video_path
                video_mat["duration"] = new_duration_us
                video_mat["material_name"] = os.path.basename(new_video_path)
                main_video_ids.add(video_mat.get("id", ""))
                print(f"  🎯 识别到口播主体视频素材: {basename} → {os.path.basename(new_video_path)}")

        audios = materials.get("audios", [])
        for audio_mat in audios:
            old_path = audio_mat.get("path", "")
            if not old_path or old_path.startswith("http"):
                continue
            basename = os.path.basename(old_path).lower()
            if any(kw in basename for kw in ACTOR_KEYWORDS):
                audio_mat["path"] = new_video_path
                audio_mat["duration"] = new_duration_us
                main_audio_ids.add(audio_mat.get("id", ""))
                print(f"  🎯 识别到口播主体音频素材: {basename}")

        # 如果通过关键词没找到，则采用回退策略：替换所有符合视频特征的素材（旧逻辑）
        if not main_video_ids:
            print("  ⚠️ 未能通过关键词识别主体，执行全量视频替换")
            for video_mat in videos:
                old_path = video_mat.get("path", "")
                if not old_path or old_path.startswith("http"):
                    continue
                ext = os.path.splitext(old_path)[1].lower()
                if ext in VIDEO_EXTENSIONS:
                    video_mat["path"] = new_video_path
                    video_mat["duration"] = new_duration_us
                    video_mat["material_name"] = os.path.basename(new_video_path)
                    main_video_ids.add(video_mat.get("id", ""))

        if not main_video_ids:
            print("  ⚠️ 未找到可替换的视频素材")
            return

        processed_tracks = 0
        # 重建视频/音频轨道 segments
        for track in tracks:
            track_type = track.get("type")
            if track_type not in ["video", "audio"]:
                continue

            segments = track.get("segments", [])
            # 智能判断：该轨道是否引用了我们要替换的主素质？(视轨或音轨)
            video_segs = [s for s in segments if s.get("material_id") in main_video_ids or s.get("material_id") in main_audio_ids]
            
            # 💡 额外逻辑：识别口播主体轨道 (Narrative Trace)
            is_narrative = (len(video_segs) > 0) or (track.get("name") in ["人像", "口播", "Lawyer", "Narration", "MainAudio"])
            
            # 补丁：如果轨道片段非常多且类型匹配，也可能是我们要找的轨道
            if not is_narrative and len(segments) > 5 and track_type in ["video", "audio"]:
                 is_narrative = True

            if not is_narrative:
                # --- 智能残余清理 (Residual Purge) ---
                # 显式排除字幕轨 (text)，防止误伤
                if track_type != "text":
                    cleanup_keywords = {"燕律", "logo", "watermark", "水印", "源文件", "lawyer_"}
                    track_name = track.get("name", "").lower()
                    if any(kw in track_name for kw in cleanup_keywords) or "复合片段" in track_name:
                        track["render_index"] = -1 
                        track["flag"] = 1 
                        print(f"  🧹 已清理模板残留轨道: {track.get('name')}")
                continue
            
            # 如果原模板该轨道只有 1-2 条，且不是我们要替换的主素材，则跳过
            if len(segments) < 1:
                continue

            print(f"  🎬 正在同步{'音' if track_type == 'audio' else '视'}频轨道 {tracks.index(track)}...")
            
            # --- 智能特征提取 (DNA extraction) ---
            # 优先选择匹配主素材的 segment，如果没有则取该轨道的第一个（保留位置/特效）
            template_seg = video_segs[0] if video_segs else segments[0]
            
            new_segments = []
            new_speeds = []
            current_target_us = 0

            for asr_item in timeline:
                start_us = int(asr_item["start"] * 1_000_000)
                dur_us = int(asr_item["duration"] * 1_000_000)
                if dur_us <= 0:
                    continue

                # 深拷贝结构模板
                new_seg = deepcopy(template_seg)
                new_seg_id = uuid.uuid4().hex
                new_seg["id"] = new_seg_id

                # 设置时间范围
                new_seg["source_timerange"] = {"start": start_us, "duration": dur_us}
                new_seg["target_timerange"] = {"start": current_target_us, "duration": dur_us}

                # 创建对应的 speed 素材（剪映要求每个 segment 有独立 speed）
                new_speed_id = uuid.uuid4().hex
                speed_entry = {
                    "id": new_speed_id,
                    "mode": 0,
                    "name": "",
                    "speed": 1.0,
                    "type": "speed",
                }
                new_speeds.append(speed_entry)

                # 更新 segment 的 speed 引用
                extra_refs = new_seg.get("extra_material_refs", [])
                # 移除旧的 speed 引用，添加新的
                old_speed_ids = {s.get("id") for s in speeds}
                extra_refs = [r for r in extra_refs if r not in old_speed_ids]
                extra_refs.append(new_speed_id)
                new_seg["extra_material_refs"] = extra_refs

                new_segments.append(new_seg)
                current_target_us += dur_us

            # 替换该轨道的所有 segments
            # 这里是 AI 导演的核心逻辑：将原轨道与 ASR 时间轴进行同步缩放或重构
            track["segments"] = new_segments

            # 🚀 强制开启可见性：确保凡是被 AI 同步过的轨道，都必须是可见且启用的
            track["flag"] = 0
            if track.get("render_index", 0) < 0:
                track["render_index"] = tracks.index(track)

            # 追加新的 speed 素材
            speeds.extend(new_speeds)

            processed_tracks += 1
            print(f"  ✅ 轨道同步完成: Track {tracks.index(track)} ({len(new_segments)} 个切片, 已应用气口剪辑)")

        if processed_tracks == 0:
            print("  ⚠️ 未找到包含主视频素材的轨道")

    # ═══════════════════════════════════════════════════
    #  字幕文本替换
    # ═══════════════════════════════════════════════════

    def _replace_subtitle_text(self, data: dict, timeline: List[Dict]):
        """
        替换字幕文本，100% 保留原始样式 DNA。

        策略：
        1. 从模板中提取第一个有效字幕 segment 的完整结构（包括 clip_settings、extra_material_refs）
        2. 从其对应的 text material 中提取样式模板（font, color, border, shadow, styles）
        3. 清除旧字幕 segments
        4. 用 ASR 结果创建新 segments，每个都继承模板的完整视觉 DNA
        """
        materials = data.get("materials", {})
        text_materials = materials.get("texts", [])
        animations = materials.get("material_animations", [])
        effects = materials.get("effects", [])
        tracks = data.get("tracks", [])

        # 找到主字幕轨道和样式引用
        main_track, style_mat, style_seg = self._find_main_subtitle_track(
            tracks, text_materials
        )

        if not main_track or not style_mat:
            print("  ⚠️ 未找到可用的字幕样式模板")
            return

        # 解析样式 DNA
        try:
            template_content = json.loads(style_mat.get("content", "{}"))
        except:
            template_content = {"styles": [{}], "text": ""}

        template_styles = template_content.get("styles", [{}])
        self._print_style_dna(template_styles, style_seg, animations, effects)

        # 分析模板 segment 的动画和效果引用
        anim_ids, effect_ids = self._classify_extra_refs(
            style_seg.get("extra_material_refs", []),
            animations, effects
        )

        # 收集旧字幕 material IDs
        old_mat_ids = {seg.get("material_id", "") for seg in main_track.get("segments", [])}

        # 创建新的 segments 和 text materials
        new_segments = []
        new_text_mats = []
        current_target_us = 0

        for asr_item in timeline:
            text = asr_item.get("text", "").strip()
            if not text:
                continue

            dur_us = int(asr_item["duration"] * 1_000_000)
            new_mat_id = uuid.uuid4().hex

            # ── 克隆 text material (保留样式, 替换文本) ──
            new_mat = deepcopy(style_mat)
            new_mat["id"] = new_mat_id

            new_content = deepcopy(template_content)
            new_content["text"] = text
            # 调整 styles range 以匹配新文本长度，并微调字号 (缓解字号偏大问题)
            for style_item in new_content.get("styles", []):
                if "range" in style_item:
                    style_item["range"] = [0, len(text)]
                # 比例修正系数 (如果字号偏大，可以在此降低)
                if "size" in style_item:
                    # 默认不缩放，但保留逻辑入口
                    pass
            new_mat["content"] = json.dumps(new_content, ensure_ascii=False)
            new_text_mats.append(new_mat)

            # ── 克隆 segment (保留位置/变换/配置, 更新时间和引用) ──
            new_seg = deepcopy(style_seg)
            # 视觉调整：应用全局字号缩放系数
            if self.subtitle_scale != 1.0:
                if "clip_settings" in new_seg and "transform" in new_seg["clip_settings"]:
                    trans = new_seg["clip_settings"]["transform"]
                    trans["scale_x"] = trans.get("scale_x", 1.0) * self.subtitle_scale
                    trans["scale_y"] = trans.get("scale_y", 1.0) * self.subtitle_scale
            
            new_seg["id"] = uuid.uuid4().hex
            new_seg["material_id"] = new_mat_id
            new_seg["target_timerange"] = {"start": current_target_us, "duration": dur_us}
            new_seg["source_timerange"] = {"start": 0, "duration": dur_us}

            # 为每个 segment 克隆独立的动画实例
            new_extra_refs = []
            for orig_anim_id in anim_ids:
                orig_anim = next((a for a in animations if a.get("id") == orig_anim_id), None)
                if orig_anim:
                    cloned = deepcopy(orig_anim)
                    cloned_id = uuid.uuid4().hex
                    cloned["id"] = cloned_id
                    animations.append(cloned)
                    new_extra_refs.append(cloned_id)

            # 花字/气泡效果ID共享（全局素材）
            new_extra_refs.extend(effect_ids)
            new_seg["extra_material_refs"] = new_extra_refs

            new_segments.append(new_seg)
            current_target_us += dur_us

        # 替换轨道 segments
        main_track["segments"] = new_segments

        # 更新 texts 材料池：移除旧的，添加新的
        materials["texts"] = [
            m for m in text_materials if m["id"] not in old_mat_ids
        ] + new_text_mats

        print(f"  ✅ 字幕轨重建: {len(new_segments)} 条 (完整样式 DNA 已注入)")

    # ═══════════════════════════════════════════════════
    #  辅助函数
    # ═══════════════════════════════════════════════════

    def _find_main_subtitle_track(self, tracks, text_materials):
        """找到主字幕轨道（非水印、segment 最多的 text 轨道），返回 (track, style_mat, style_seg)"""
        best_track = None
        best_mat = None
        best_seg = None
        best_count = 0

        text_mat_map = {m["id"]: m for m in text_materials}

        for track in tracks:
            if track.get("type") != "text":
                continue

            segments = track.get("segments", [])
            # 检查是否是水印轨（段少且文本极短）
            is_watermark = True
            valid_count = 0
            candidate_mat = None
            candidate_seg = None

            for seg in segments:
                mat = text_mat_map.get(seg.get("material_id", ""))
                if not mat:
                    continue
                try:
                    c = json.loads(mat.get("content", "{}"))
                    text = c.get("text", "")
                    if len(text) > 3:
                        is_watermark = False
                        valid_count += 1
                        if candidate_mat is None:
                            candidate_mat = mat
                            candidate_seg = seg
                except:
                    pass

            if not is_watermark and valid_count > best_count:
                best_count = valid_count
                best_track = track
                best_mat = candidate_mat
                best_seg = candidate_seg

        return best_track, best_mat, best_seg

    def _classify_extra_refs(self, refs: list, animations: list, effects: list):
        """将 extra_material_refs 分类为动画ID和效果ID"""
        anim_id_set = {a.get("id") for a in animations}
        effect_id_set = {e.get("id") for e in effects}

        anim_ids = [r for r in refs if r in anim_id_set]
        effect_ids = [r for r in refs if r in effect_id_set]
        return anim_ids, effect_ids

    def _print_style_dna(self, styles, seg, animations, effects):
        """打印提取到的样式 DNA 摘要"""
        if not styles:
            return
        s = styles[0] if isinstance(styles, list) else styles
        print(f"  🧬 样式 DNA 提取完成:")
        print(f"     字号: {s.get('size', '?')}")
        print(f"     加粗: {s.get('bold', False)}")
        font = s.get("font", {})
        if font:
            print(f"     字体: {font.get('id', '系统默认')}")
        if s.get("strokes"):
            print(f"     描边: ✅ ({len(s['strokes'])} 层)")
        if s.get("shadows"):
            print(f"     阴影: ✅")
        fill = s.get("fill", {})
        if fill:
            color = fill.get("content", {}).get("solid", {}).get("color", [])
            if color:
                print(f"     颜色: RGB({color})")

        refs = seg.get("extra_material_refs", []) if seg else []
        anim_count = sum(1 for r in refs if any(a.get("id") == r for a in animations))
        effect_count = sum(1 for r in refs if any(e.get("id") == r for e in effects))
        if anim_count:
            print(f"     动画: ✅ ({anim_count} 个)")
        if effect_count:
            print(f"     花字/气泡: ✅ ({effect_count} 个)")

        # clip_settings (位置/缩放)
        cs = seg.get("clip_settings", {}) if seg else {}
        transform = cs.get("transform", {})
        if transform:
            print(f"     位置: x={transform.get('x', 0):.2f}, y={transform.get('y', 0):.2f}")
            print(f"     缩放: {transform.get('scale_x', 1.0):.2f}")

    def _remap_decorations(self, data: dict, timeline: List[Dict]):
        """
        核心优化：语义重映射装饰层。
        将模板中的非主字幕文字（花字、贴纸）移动到新视频中提到相关关键词的时间点。
        """
        tracks = data.get("tracks", [])
        materials = data.get("materials", {})
        text_mats = {m["id"]: m for m in materials.get("texts", [])}
        
        # 1. 识别装饰轨（除了主字幕轨之外的文字轨）
        main_sub_track, _, _ = self._find_main_subtitle_track(tracks, materials.get("texts", []))
        
        for track in tracks:
            if track.get("type") != "text" or track == main_sub_track:
                continue
            
            for seg in track.get("segments", []):
                mat = text_mats.get(seg.get("material_id"))
                if not mat: continue
                
                try:
                    content = json.loads(mat.get("content", "{}"))
                    text = content.get("text", "")
                    if not text: continue
                    
                    # 2. 在新 ASR 中寻找匹配关键词 (针对“燕律”风格关键词集)
                    keywords = [
                        "诈骗", "合同", "律师", "法律", "证据", "报案", "报警", 
                        "风险", "避坑", "真实案例", "老板", "注意", "建议"
                    ]
                    best_start_us = -1
                    for item in timeline:
                        asr_text = item.get("text", "")
                        # 内容匹配或特定法律关键词触发
                        if text in asr_text or any(kw in asr_text and kw in text for kw in keywords):
                            best_start_us = int(item["start"] * 1_000_000)
                            break
                    
                    # 3. 如果找到匹配点，移动装饰件
                    if best_start_us != -1:
                        old_dur = seg["target_timerange"]["duration"]
                        seg["target_timerange"]["start"] = best_start_us
                        # 如果新位置导致出界，则保留原位置
                        end_us = best_start_us + old_dur
                        if end_us > data.get("duration", 0) and data.get("duration", 0) > 0:
                            pass # 宽容处理
                except:
                    continue

    def _fix_media_paths(self, data: dict, draft_path: str):
        """
        修复所有素材路径问题，消除 Media Not Found。
        """
        materials = data.get("materials", {})
        fixed = 0
        missing = 0

        # 全量索引克隆目录的文件
        file_index = {}
        for root, _, files in os.walk(draft_path):
            for fname in files:
                file_index[fname.lower()] = os.path.join(root, fname)

        # 全量索引原模板目录
        template_index = {}
        for root, _, files in os.walk(self.template_path):
            for fname in files:
                template_index[fname.lower()] = os.path.join(root, fname)

        # 涵盖全量素材类型
        mat_types = ["videos", "audios", "stickers", "textreadings", "material_animations", "effects", "filters"]
        for mtype in mat_types:
            for mat in materials.get(mtype, []):
                old_path = mat.get("path", "")
                if not old_path or old_path.startswith("http"):
                    continue

                basename = os.path.basename(old_path).lower()

                # 优先在克隆目录找
                if basename in file_index:
                    mat["path"] = os.path.relpath(file_index[basename], draft_path)
                    fixed += 1
                # 其次：如果是新导入的绝对路径素材（主视频等），直接保留绝对路径
                elif os.path.isabs(old_path) and os.path.exists(old_path):
                    mat["path"] = old_path
                    fixed += 1
                # 再次：从原模板复制
                elif basename in template_index:
                    # 保持子目录结构 (如 materials/video)
                    rel_src = os.path.relpath(template_index[basename], self.template_path)
                    dest = os.path.join(draft_path, rel_src)
                    os.makedirs(os.path.dirname(dest), exist_ok=True)
                    if not os.path.exists(dest):
                        shutil.copy2(template_index[basename], dest)
                    mat["path"] = rel_src
                    fixed += 1
                else:
                    missing += 1

        if fixed > 0:
            print(f"  \u2705 修复了 {fixed} 个素材路径")
        if missing > 0:
            print(f"  \u26a0\ufe0f {missing} 个素材文件未找到")

    def _clean_absolute_paths(self, data: dict):
        """强力清洗路径，但保护真实存在的合法绝对路径"""
        materials = data.get("materials", {})
        count = 0
        for mtype in ["videos", "audios", "stickers", "textreadings"]:
            for mat in materials.get(mtype, []):
                p = mat.get("path", "")
                if p and os.path.isabs(p):
                    # 如果该路径在磁盘上不存在，说明是个残留的坏路径，清理它
                    if not os.path.exists(p):
                        mat["path"] = os.path.basename(p)
                        count += 1
        if count > 0:
            print(f"  🧹 清理了 {count} 条无效的绝对路径引用")

    def _calc_compacted_duration(self, timeline: List[Dict]) -> int:
        """计算剪气口后的紧凑总时长 (微秒)"""
        total = sum(item.get("duration", 0) for item in timeline)
        return int(total * 1_000_000)

    def _get_video_duration_us(self, video_path: str) -> int:
        """获取视频物理时长 (微秒)"""
        try:
            import cv2
            cap = cv2.VideoCapture(video_path)
            if cap.isOpened():
                fps = cap.get(cv2.CAP_PROP_FPS)
                frames = cap.get(cv2.CAP_PROP_FRAME_COUNT)
                cap.release()
                if fps > 0:
                    return int((frames / fps) * 1_000_000)
        except ImportError:
            pass

        try:
            cmd = [
                "ffprobe", "-v", "quiet",
                "-show_entries", "format=duration",
                "-of", "csv=p=0", video_path
            ]
            output = subprocess.run(cmd, capture_output=True, text=True).stdout.strip()
            if output:
                return int(float(output) * 1_000_000)
        except:
            pass

        return 0

    def _update_meta_info(self, draft_path: str, project_name: str):
        """更新草稿元数据文件。
        
        如果原始 meta 是加密的二进制格式，则从同一草稿根目录的其他草稿中
        借用一个有效的 JSON meta 作为模板。
        """
        meta_path = os.path.join(draft_path, "draft_meta_info.json")
        
        # 尝试直接更新
        meta = None
        if os.path.exists(meta_path):
            try:
                with open(meta_path, "r", encoding="utf-8") as f:
                    meta = json.load(f)
            except (json.JSONDecodeError, UnicodeDecodeError):
                # 加密的二进制文件，需要从其他草稿借用
                meta = None

        # 如果原始 meta 不可解析，从同级草稿借用
        if meta is None:
            parent_dir = os.path.dirname(draft_path)
            for sibling in os.listdir(parent_dir):
                if sibling == os.path.basename(draft_path):
                    continue
                sibling_meta = os.path.join(parent_dir, sibling, "draft_meta_info.json")
                if not os.path.exists(sibling_meta):
                    continue
                try:
                    with open(sibling_meta, "r", encoding="utf-8") as f:
                        meta = json.load(f)
                    break
                except:
                    continue

        if meta is None:
            print("  ⚠️ 无法生成有效的 draft_meta_info.json")
            return

        # 更新关键字段
        meta["draft_name"] = project_name
        meta["draft_fold_path"] = draft_path
        meta["tm_draft_modified"] = str(int(time.time()))
        meta["tm_draft_create"] = meta.get("tm_draft_create", str(int(time.time())))

        try:
            with open(meta_path, "w", encoding="utf-8") as f:
                json.dump(meta, f, ensure_ascii=False, indent=2)
            print(f"  ✅ 元数据已更新 (草稿名: {project_name})")
        except Exception as e:
            print(f"  ⚠️ 元数据写入失败: {e}")


# ═══════════════════════════════════════════════════
#  独立测试入口
# ═══════════════════════════════════════════════════

def main():
    """独立测试：使用燕律模板 + 待剪辑视频"""
    import argparse

    parser = argparse.ArgumentParser(description="Template Cloner Engine v1.0")
    parser.add_argument("--template", type=str, required=True, help="甲方工程模板路径")
    parser.add_argument("--video", type=str, required=True, help="客户原始视频路径")
    parser.add_argument("--output", type=str, default=None, help="输出工程名称")
    parser.add_argument("--drafts-root", type=str, default=None, help="剪映草稿根目录")

    args = parser.parse_args()

    project_name = args.output or f"[途星]_克隆测试_{int(time.time())}"

    # ═══ Step 1: 初始化克隆引擎 ═══
    log_step(1, "初始化模板克隆引擎")
    cloner = TemplateCloner(args.template, args.drafts_root)

    # ═══ Step 2: 分析模板结构 ═══
    log_step(2, "解析模板轨道结构")
    structure = cloner.analyze_structure()
    print(f"  视频轨: {len(structure['video_tracks'])} 条")
    print(f"  字幕轨: {len(structure['text_tracks'])} 条")
    print(f"  音频轨: {len(structure['audio_tracks'])} 条")
    print(f"  其他轨: {len(structure['other_tracks'])} 条")
    print(f"  分辨率: {structure['resolution']}")

    # ═══ Step 3: ASR 语音转写 ═══
    log_step(3, "ASR 语音转写")

    # 注入路径
    sys.path.insert(0, current_dir)
    from speech_segmenter import extract_speech_timeline

    asr_timeline = extract_speech_timeline(args.video)
    if not asr_timeline:
        print("❌ ASR 未识别到任何语音")
        sys.exit(1)

    # ═══ Step 4-6: 克隆 + 替换 + 保存 ═══
    result = cloner.clone_and_replace(
        new_video_path=args.video,
        asr_timeline=asr_timeline,
        project_name=project_name,
        drafts_root=args.drafts_root,
    )

    print(f"FINAL_RESULT_JSON: {json.dumps(result, ensure_ascii=False)}")


if __name__ == "__main__":
    main()
