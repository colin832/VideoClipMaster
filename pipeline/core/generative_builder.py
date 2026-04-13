"""
VideoClipMaster Generative Pipeline v2.0

修复：
- 增加 --template / --sample / --spec 参数接收
- 增加模板解析步骤：从用户指定的剪映工程模板提取字幕样式/分辨率
- ASR 使用 Gemini Flash API (云端)
- 输出结构化中间数据供前端展示
"""

import os
import sys
import argparse
import json
import time

# 强制 Windows UTF-8 输出（避免 GBK emoji 编码崩溃）
if os.name == 'nt':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

# Get project root for absolute imports
current_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.abspath(os.path.join(current_dir, "..", ".."))

# Inject Jianying Skill into path
skill_root = os.path.join(project_root, ".agent", "skills", "jianying-editor")
sys.path.insert(0, os.path.join(skill_root, "scripts"))

# Import pipeline modules
from preset_manager import load_preset
from speech_segmenter import extract_speech_timeline
from keyword_highlighter import apply_keyword_colors_advanced
from asset_generator import AssetGenerator
from video_disassembler import VideoDisassembler
from director_brain import DirectorBrain
from jy_wrapper import JyProject
from template_cloner import TemplateCloner
import vision_extractor


def log_step(step_num, message):
    """按照 Node.js Executor 要求的格式打印步骤"""
    print(f"步骤 {step_num}: {message}")
    sys.stdout.flush()


def get_video_metadata(video_path):
    """使用 OpenCV 提取物理特征"""
    import cv2
    meta = {"duration": 0, "width": 0, "height": 0, "fps": 0}
    try:
        cap = cv2.VideoCapture(video_path)
        if cap.isOpened():
            meta["width"] = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            meta["height"] = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            meta["fps"] = cap.get(cv2.CAP_PROP_FPS)
            frame_count = cap.get(cv2.CAP_PROP_FRAME_COUNT)
            if meta["fps"] > 0:
                meta["duration"] = frame_count / meta["fps"]
        cap.release()
    except Exception as e:
        print(f"⚠️ 物理特征探测异常: {e}")
    return meta


def analyze_template(template_path):
    """
    深度解析剪映项目模板，提取语义与精准技术参数的映射矩阵。
    """
    template_path = os.path.normpath(template_path)
    candidates = _find_draft_content(template_path)
    
    if not candidates:
        print(f"⚠️ 模板内容文件不存在")
        return None
    
    print(f"📋 正在进行深度导演级解析 [密文穿透模式]: {os.path.basename(os.path.dirname(template_path))}")
    
    content = None
    for content_path in candidates:
        try:
            with open(content_path, "r", encoding="utf-8", errors="ignore") as f:
                # 尝试解析 JSON。如果是 342ablME 加密的 Base64，这里会抛出 JSONDecodeError
                content = json.load(f)
                print(f"✅ 成功命中未加密底层模型: {os.path.basename(content_path)}")
                # 更新真正的源草稿路径为穿透成功的路径
                template_path = content_path
                break
        except BaseException as e:
            continue
            
    if not content:
        print(f"⚠️ 致命错误: 该版本剪映进行了最高级别的纯净加密 (无附属明文)。")
        print(f"👁️ 切换至备选项: 尝试调用本地视觉系统读取 draft_cover.jpg 进行特征推断...")
        analysis = vision_extractor.extract_from_cover(template_path)
        return analysis
    
    analysis = {
        "resolution": {
            "width": content.get("canvas_config", {}).get("width", 1080),
            "height": content.get("canvas_config", {}).get("height", 1920)
        },
        "fps": content.get("fps", 30),
        "duration_us": content.get("duration", 0),
        "source_draft": _find_draft_content(template_path),
        "text_styles": [],
        "tracks": [],
        "audio_tracks": [],
        "sticker_tracks": [],
        "transitions": [],
    }
    
    materials = content.get("materials", {})
    all_texts = {m["id"]: m for m in materials.get("texts", [])}
    all_animations = {m["id"]: m for m in materials.get("material_animations", [])}
    all_stickers = {m["id"]: m for m in materials.get("stickers", [])}
    all_audios = {m["id"]: m for m in materials.get("audios", [])}
    all_effects = {m["id"]: m for m in materials.get("video_effects", [])}
    
    # 转场映射
    all_transitions = {m["id"]: m for m in materials.get("transitions", [])}
    transition_counts = {}

    # 深度扫描轨道与片段
    for i, track in enumerate(content.get("tracks", [])):
        track_type = track.get("type", "")
        track_name = track.get("name", "")
        segments = track.get("segments", [])
        
        # 轨道汇总信息
        analysis["tracks"].append({
            "index": i,
            "type": track_type,
            "name": track_name,
            "render_index": track.get("render_index", 0),
            "segment_count": len(segments)
        })

        for seg in segments:
            mat_id = seg.get("material_id")
            
            # --- 字幕样式提取 ---
            if track_type == "text" and mat_id in all_texts:
                mat = all_texts[mat_id]
                extra_refs = seg.get("extra_material_refs", [])
                
                # 提取动画
                seg_anims = []
                for ref_id in extra_refs:
                    if ref_id in all_animations:
                        anim = all_animations[ref_id]
                        seg_anims.append({
                            "id": anim.get("id"),
                            "type": anim.get("type"), # intro, outro, loop
                            "name": anim.get("name", "动画"),
                            "duration": anim.get("duration", 0) / 1000000.0
                        })

                # 提取变换
                clip_settings = seg.get("clip_settings", {})
                transform = clip_settings.get("transform", {})
                
                style_entry = {
                    "role": _identify_role(mat.get("content", ""), track_name),
                    "font_id": mat.get("font_id"),
                    "font_size": mat.get("font_size", 10),
                    "font_color": mat.get("font_color", "#FFFFFF"),
                    "position": {"x": transform.get("x", 0.0), "y": transform.get("y", 0.0)},
                    "scale": transform.get("scale_x", 1.0),
                    "animations": seg_anims,
                    "stroke": {"color": mat.get("border_color", "#000000"), "width": mat.get("border_width", 0.0)},
                    "shadow": {
                        "enable": mat.get("shadow", False),
                        "color": mat.get("shadow_color", "#000000"),
                        "alpha": mat.get("shadow_alpha", 0.0),
                        "blur": mat.get("shadow_smoothing", 0.0),
                        "distance": mat.get("shadow_distance", 0.0)
                    },
                    "sample_text": mat.get("content", "")[:20]
                }
                analysis["text_styles"].append(style_entry)

            # --- 贴纸提取 ---
            elif track_type == "sticker" and mat_id in all_stickers:
                mat = all_stickers[mat_id]
                analysis["sticker_tracks"].append({
                    "index": i,
                    "material_id": mat_id,
                    "name": mat.get("name", "贴纸"),
                    "material_type": "sticker",
                    "animation_refs": seg.get("extra_material_refs", [])
                })

            # --- 音频提取 ---
            elif track_type == "audio" and mat_id in all_audios:
                mat = all_audios[mat_id]
                analysis["audio_tracks"].append({
                    "index": i,
                    "role": "bgm" if "bgm" in track_name.lower() else "sfx",
                    "material_id": mat_id,
                    "material_name": mat.get("name", "音频"),
                    "material_path": mat.get("path", ""),
                    "duration_us": seg.get("target_timerange", {}).get("duration", 0),
                    "volume": seg.get("common_config", {}).get("volume", 1.0)
                })

            # --- 转场统计 ---
            extra_material_refs = seg.get("extra_material_refs", [])
            for ref_id in extra_material_refs:
                if ref_id in all_transitions:
                    tr_name = all_transitions[ref_id].get("name", "转场")
                    transition_counts[tr_name] = transition_counts.get(tr_name, 0) + 1

    # 汇总转场
    for name, count in transition_counts.items():
        analysis["transitions"].append({"name": name, "count": count})

    # 去重字幕样式
    analysis["text_styles"] = _deduplicate_styles(analysis["text_styles"])
    
    print(f"✅ 深度解析完成: 提取到 {len(analysis['text_styles'])} 组样式, {len(analysis['sticker_tracks'])} 个贴纸, {len(analysis['audio_tracks'])} 个音频")
    return analysis

def _find_draft_content(path):
    candidates = [
        os.path.join(path, "template.json.bak"),
        os.path.join(path, "draft_content.json"),
        os.path.join(path, "draft_content.json.bak"),
        os.path.join(path, "template.json")
    ]
    if os.path.isfile(path) and path.endswith('.json'):
        return [path]
    
    found = []
    for c in candidates:
        if os.path.exists(c): 
            found.append(c)
    return found

def _identify_role(content, track_name):
    content = content.lower()
    if "watermark" in track_name.lower() or "水印" in content: return "watermark"
    if "title" in track_name.lower() or "标题" in content: return "title"
    if "highlight" in track_name.lower() or len(content) < 5: return "subtitle_highlight"
    return "subtitle_body"

def _deduplicate_styles(styles):
    seen = {}
    unique = []
    for s in styles:
        key = f"{s['role']}_{s['font_id']}_{s['font_size']}"
        if key not in seen:
            seen[key] = True
            unique.append(s)
    return unique
    
    return analysis


def _extract_color(style):
    """从样式中提取字体颜色"""
    # 剪映的颜色存储方式多样，尝试几种
    color = style.get("fill", {}).get("content", {}).get("color", None)
    if color:
        if isinstance(color, list) and len(color) >= 3:
            return f"#{int(color[0]*255):02x}{int(color[1]*255):02x}{int(color[2]*255):02x}"
        return str(color)
    return style.get("font_color", "#FFFFFF")


def _extract_stroke_width(style):
    """提取描边宽度"""
    stroke = style.get("stroke", {}) or {}
    return stroke.get("width", 0)


def _extract_stroke_color(style):
    """提取描边颜色"""
    stroke = style.get("stroke", {}) or {}
    color = stroke.get("color", None)
    if color and isinstance(color, list) and len(color) >= 3:
        return f"#{int(color[0]*255):02x}{int(color[1]*255):02x}{int(color[2]*255):02x}"
    return stroke.get("color", "#000000") if stroke else "#000000"


def merge_template_into_preset(preset, template_analysis):
    """将模板分析参数合并到预设中，模板优先"""
    if not template_analysis:
        return preset
    
    merged = dict(preset)
    
    # 用模板的字幕样式覆盖预设的 global_settings
    primary_style = template_analysis.get("primary_text_style")
    if primary_style:
        gs = merged.get("global_settings", {})
        gs["font_size"] = primary_style.get("font_size", gs.get("font_size", 15))
        gs["stroke_width"] = primary_style.get("stroke_width", gs.get("stroke_width", 2))
        gs["font_color"] = primary_style.get("font_color", gs.get("base_color", "#FFFFFF"))
        gs["stroke_color"] = primary_style.get("stroke_color", gs.get("stroke_color", "#000000"))
        merged["global_settings"] = gs
    
    # 合并分辨率信息
    merged["resolution"] = template_analysis.get("resolution", {"width": 1080, "height": 1920})
    merged["fps"] = template_analysis.get("fps", 30)
    
    return merged


import re

def sanitize_project_name(name):
    """
    极度严格的命名清洗，确保在 Windows 下不出错。
    强制前缀 [途星]
    """
    if not name:
        return f"[途星]_新产草稿_{int(time.time())}"
    
    # 强制前缀
    if not name.startswith("[途星]"):
        name = f"[途星]_{name}"
        
    # 移除非法字符
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name)
    # 移除末尾句点或空格
    name = name.strip().strip(".")
    
    # 长度限制
    if len(name) > 60:
        name = name[:60]
        
    return name or f"[途星]_未知任务_{int(time.time())}"

def check_drafts_root(path):
    """验证草稿目录的可写性"""
    if not path: return True
    path = os.path.normpath(path)
    if not os.path.exists(path):
        try:
            os.makedirs(path)
        except:
            print(f"❌ 错误: 无法创建工程目录 -> {path}")
            return False
            
    # 尝试写入测试文件
    test_file = os.path.join(path, ".vcm_write_test")
    try:
        with open(test_file, "w") as f:
            f.write("test")
        os.remove(test_file)
        return True
    except Exception as e:
        print(f"❌ 路径权限错误: 无法在 {path} 写入文件 -> {e}")
        return False

def _legacy_main():
    parser = argparse.ArgumentParser(description="VideoClipMaster Generative Pipeline v2.0")
    parser.add_argument("--video", type=str, help="Path to source video file")
    parser.add_argument("--preset", type=str, default="yanlv_preset", help="Preset name")
    parser.add_argument("--output", type=str, help="Desired draft name")
    parser.add_argument("--template", type=str, default=None, help="JianYing template draft path")
    parser.add_argument("--sample", type=str, default=None, help="Reference sample video path")
    parser.add_argument("--spec", type=str, default=None, help="Specification document path")
    parser.add_argument("--drafts-root", type=str, default=r"D:\Program Files (x86)\JianyingPro Drafts", help="Custom JianYing drafts root folder")
    
    args = parser.parse_args()

    # 注入全局路径配置
    if args.drafts_root:
        os.environ["JIANYING_DRAFTS_ROOT"] = args.drafts_root
        print(f"[*] 注入自定义草稿路径: {args.drafts_root}")

    # ═══ 步骤 1: 加载预设配置 ═══
    log_step(1, "加载生成式引擎与预设配置")
    preset = load_preset(args.preset)
    
    # 路径解析
    video_path = args.video
    if not video_path:
        assets = preset.get("assets", {})
        video_path = os.path.normpath(os.path.join(project_root, assets.get("main_video", "")))
    
    if not os.path.exists(video_path):
        print(f"❌ 错误: 视频文件不存在 -> {video_path}")
        sys.exit(1)

    # ═══ 步骤 1: 物理特征探测 ═══
    log_step(1, "探测原始视频物理特征 (真实时长/分辨率)")
    video_meta = get_video_metadata(video_path)
    print(f"VIDEO_METADATA_JSON: {json.dumps(video_meta)}")
    if video_meta["duration"] > 0:
        print(f"✅ 物理探测完成: 时长 {video_meta['duration']:.2f}s, 分辨率 {video_meta['width']}x{video_meta['height']}")
    else:
        print(f"⚠️ 物理特征探测失败，将影响后续进度显示")

    # ═══ 步骤 2: 模板工程解析 ═══
    template_analysis = None
    if args.template:
        log_step(2, f"解析剪映工程模板: {os.path.basename(args.template)}")
        template_analysis = analyze_template(args.template)
        if template_analysis:
            # 输出模板分析数据供前端 SSE 展示
            print(f"TEMPLATE_ANALYSIS_JSON: {json.dumps(template_analysis, ensure_ascii=False)}")
            # 合并模板参数到预设
            preset = merge_template_into_preset(preset, template_analysis)
            print(f"✅ 模板参数已合并到预设配置")
        else:
            print(f"⚠️ 模板解析失败，使用默认预设继续")
    else:
        log_step(2, "未指定模板，使用默认预设配置")

    # ═══ 步骤 3: 视频语义拆解与 ASR ═══
    log_step(3, "智能视频语义拆解与 ASR 语音转写")
    
    # AI 语义拆解 (Disassembly)
    disassembly_res = None
    director_strategy = None
    try:
        disassembler = VideoDisassembler()
        disassembly_res = disassembler.disassemble(video_path)
        if disassembly_res:
            print(f"VIDEO_DISASSEMBLY_JSON: {json.dumps(disassembly_res, ensure_ascii=False)}")
            
            # MiniMax 导演级决策 (Director Brain)
            if template_analysis:
                brain = DirectorBrain()
                director_strategy = brain.generate_strategy(template_analysis, disassembly_res)
                if director_strategy:
                    print(f"DIRECTOR_STRATEGY_JSON: {json.dumps(director_strategy, ensure_ascii=False)}")
    except Exception as e:
        print(f"⚠️ 视频拆解与导演决策失败: {e}")

    try:
        raw_timeline = extract_speech_timeline(video_path)
        if not raw_timeline:
            print("⚠️ 警告: 未识别到任何语音，将产生空白字轨")
            raw_timeline = []
    except Exception as e:
        print(f"❌ ASR 识别失败: {e}")
        raw_timeline = []

    # ═══ 步骤 4: 关键词语义标注 ═══
    log_step(4, "智能关键词语义标注与变色处理")
    try:
        final_timeline = apply_keyword_colors_advanced(raw_timeline, preset)
    except Exception as e:
        print(f"❌ 关键词处理失败: {e}")
        final_timeline = raw_timeline

    # ═══ 步骤 5: 初始化剪映工程 ═══
    log_step(5, "初始化剪映工程流水线")
    
    # 统一命名规范
    raw_name = args.output or f"智剪_{int(time.time())}"
    project_name = sanitize_project_name(raw_name)
    
    # 路径自检
    target_root = args.drafts_root
    if not check_drafts_root(target_root):
        print(f"⚠️ 警告: 用户指定路径 {target_root} 不可写，系统将尝试寻找 JianYing 默认路径。")
        target_root = None # 触发 JyProject 内部 fallback
    
    # 初始化 AI 素材生成器
    asset_gen = AssetGenerator()
    
    try:
        # 使用模板的分辨率初始化项目
        resolution = preset.get("resolution", {"width": 1080, "height": 1920})
        fps = preset.get("fps", 30)
        # 修复: 显式传递 drafts_root 确保工程创建在用户指定的盘符
        jy = JyProject(project_name, overwrite=True, drafts_root=target_root, width=resolution['width'], height=resolution['height'])
        print(f"✅ 工程初始化成功: {project_name}")
        print(f"📍 物理路径锚定: {jy.root}")
    except Exception as e:
        print(f"❌ 剪映工程初始化失败: {e}")
        sys.exit(1)

    # ═══ 步骤 6: 压入多轨素材 (并执行智能剪气口) ═══
    log_step(6, "执行智能剪气口与素材入轨 (Video)")
    
    # 执行无缝拼接（剪去无声区间）并重算时间戳
    current_target_time = 0.0
    for item in final_timeline:
        try:
            original_start = item["start"]
            duration = item.get("duration", 2.0)
            
            # 使用 add_clip 切片插入视频轨
            jy.add_clip(video_path, source_start=original_start, duration=duration, target_start=current_target_time, track_name="VideoTrack")
            
            # 更新为压实后的新时间错
            item["target_start"] = current_target_time
            current_target_time += duration
        except Exception as e:
            print(f"⚠️ 视频片段裁切跳过: {e}")
            item["target_start"] = item["start"] # 失败时回退

    # 压入 BGM 轨
    assets = preset.get("assets", {})
    bgm_path = os.path.normpath(os.path.join(project_root, assets.get("bgm", "")))
    if os.path.exists(bgm_path):
        jy.add_media_safe(bgm_path, track_name="AudioTrack")

    # ═══ 步骤 7: 生成字幕轴 (并绑定模板特征) ═══
    log_step(7, f"生成并渲染字幕轴 ({len(final_timeline)} 条)")
    
    # 获取主字幕的参数预案
    primary_style = {}
    if template_analysis and template_analysis.get("text_styles"):
        primary_style = next((s for s in template_analysis["text_styles"] if s["role"] == "subtitle_body"), template_analysis["text_styles"][0])
    
    subtitle_count = 0
    generated_text_ids = []
    
    # 使用 speech_segmenter 返回的片段精确控制时长，实现基础的“剪气口”逻辑，
    # 但真实视频层的切割需要在视频轨进行。我们目前只针对字幕进行对齐。
    for item in final_timeline:
        try:
            # 基础入轨使用新的偏移时间
            seg = jy.add_text_simple(
                item["text"], 
                start_time=item.get("target_start", item["start"]), 
                duration=item["duration"]
            )
            # 记录以备后置精准属性补丁打包
            if hasattr(seg, 'material_id'):
                generated_text_ids.append((seg.material_id, item))
            subtitle_count += 1
        except Exception as e:
            print(f"⚠️ 字幕块写入跳过: {e}")

    # ═══ 步骤 8: 多模态素材增强 ═══
    log_step(8, "多模态语义素材增强 (Stickers & SFX)")
    matched_assets = 0
    generated_assets = 0
    
    try:
        asset_triggers = preset.get("asset_triggers", {})
        sfx_triggers = preset.get("sfx_triggers", {})
        
        for item in final_timeline:
            text = item.get("text", "")
            # 此处同样需替换为紧凑后的新时间戳
            start_time = item.get("target_start", item.get("start", 0))
            
            # 1. 贴纸增强 - 优先尝试本地预设
            asset_found = False
            for kw, config in asset_triggers.items():
                if kw in text:
                    asset_path = os.path.join(project_root, "data", "assets", "stock", config["path"])
                    if os.path.exists(asset_path):
                        jy.add_media_safe(
                            asset_path, 
                            start_time=start_time, 
                            duration=f"{config['duration']}s", 
                            track_name="AssetTrack"
                        )
                        matched_assets += 1
                        asset_found = True
                        break
            
            # 2. 如果本地没匹配到，尝试 AI 生成贴纸
            if not asset_found and len(text) > 4:
                # 贴纸生成条件：文本长度>=5 且 (有情感符号 或 长度>=10)
                if "!" in text or "?" in text or len(text) >= 10:
                    kw = text.replace("!", "").replace("?", "").split(" ")[0][:4]
                    sticker_path = asset_gen.generate_sticker(kw)
                    if sticker_path:
                        jy.add_media_safe(
                            sticker_path,
                            start_time=start_time,
                            duration="2s",
                            track_name="AI_Sticker_Track"
                        )
                        generated_assets += 1
                        print(f"✨ AI 生成并插入贴纸: {kw}")

            # 3. 音效增强 - 优先预设
            sfx_found = False
            for kw, sfx_rel_path in sfx_triggers.items():
                if kw in text:
                    sfx_path = os.path.join(project_root, "data", "assets", "stock", sfx_rel_path)
                    if os.path.exists(sfx_path):
                        jy.add_media_safe(
                            sfx_path, 
                            start_time=start_time, 
                            track_name="SFX_Track"
                        )
                        matched_assets += 1
                        sfx_found = True
                        break

            # 如果没匹配到音效，让 MiniMax 建议
            if not sfx_found and len(text) > 5:
                sfx_desc = asset_gen.generate_sfx_description(text)
                if sfx_desc and len(sfx_desc) < 30:
                    print(f"🎵 MiniMax 建议音效: {sfx_desc}")

    except Exception as e:
        print(f"⚠️ 素材增强失败: {e}")

    # ═══ 步骤 9: 保存工程并执行参数级物理热修补 ═══
    log_step(9, "保存工程并进行 100% 导演级参数注入复刻")
    try:
        result = jy.save()
        draft_path = result.get("draft_path", "")
        
        # 补丁：对齐 JSON 内精确坐标与字体信息
        if draft_path and template_analysis and generated_text_ids:
            draft_json_path = os.path.join(draft_path, "draft_content.json")
            if os.path.exists(draft_json_path):
                with open(draft_json_path, "r", encoding="utf-8") as f:
                    dj = json.load(f)
                
                # 建立字典便于修改
                mat_texts = {m["id"]: m for m in dj.get("materials", {}).get("texts", [])}
                
                # 读取学习到的动态规则
                dynamic_rules = {}
                rules_path = os.path.join(project_root, "pipeline", "presets", "dynamic_rules.json")
                if os.path.exists(rules_path):
                    try:
                        with open(rules_path, "r", encoding="utf-8") as rf:
                            dynamic_rules = json.load(rf)
                    except:
                        pass
                global_offsets = dynamic_rules.get("global_offsets", {})
                
                # 遍历所有被生成的文字块，进行基因覆盖
                for track in dj.get("tracks", []):
                    if track.get("type") == "text":
                        for seg in track.get("segments", []):
                            mat_id = seg.get("material_id")
                            if mat_id in mat_texts:
                                mt = mat_texts[mat_id]
                                # 套用主字幕样式
                                mt["font_id"] = primary_style.get("font_id", mt.get("font_id"))
                                mt["font_size"] = primary_style.get("font_size", mt.get("font_size"))
                                mt["font_color"] = primary_style.get("font_color", mt.get("font_color"))
                                mt["text_color"] = mt["font_color"] # Jianying 冗余字段
                                
                                # 修复边框与阴影
                                strk = primary_style.get("stroke", {})
                                if strk:
                                    mt["border_color"] = strk.get("color", mt.get("border_color"))
                                    mt["border_width"] = strk.get("width", mt.get("border_width"))
                                
                                # 修改坐标与变换
                                cs = seg.get("clip_settings", {})
                                pos = primary_style.get("position", {})
                                if "transform" not in cs:
                                    cs["transform"] = {"x": 0.0, "y": -0.8}
                                cs["transform"]["x"] = pos.get("x", cs["transform"].get("x")) + global_offsets.get("transform_x_offset", 0.0)
                                cs["transform"]["y"] = pos.get("y", cs["transform"].get("y")) + global_offsets.get("transform_y_offset", 0.0)
                                cs["transform"]["scale_x"] = primary_style.get("scale", 1.0) + global_offsets.get("scale_offset", 0.0)
                                cs["transform"]["scale_y"] = cs["transform"]["scale_x"]
                                seg["clip_settings"] = cs
                                
                                # 如果有颜色等 rich-text 内容，则可能需要更新 content (这里做简单覆盖或由剪映自适应)
                
                # 保存热修复
                with open(draft_json_path, "w", encoding="utf-8") as f:
                    json.dump(dj, f, ensure_ascii=False, indent=2)
                print(f"🧬 基因灌注成功! 已将参考工程的视觉样式 1:1 注入到新草稿中。")

        print("\n" + "="*50)
        print("✅ VCM 导演级复制完成！")
        print(f"📍 目标草稿名称: {project_name}")
        print(f"📂 本地绝对路径: {draft_path}")
        print("="*50 + "\n")

        # 构建完整结果 JSON
        final_result = {
            "status": "success",
            "draft_path": draft_path,
            "project_name": project_name,
            "timeline_count": len(final_timeline),
            "subtitle_count": subtitle_count,
            "matched_assets": matched_assets,
            "template_used": template_analysis is not None,
            "template_name": template_analysis.get("source_name", "") if template_analysis else "",
            "resolution": preset.get("resolution", {"width": 1080, "height": 1920}),
            "fps": preset.get("fps", 30),
            "director_cloned": True
        }
        
        print(f"FINAL_RESULT_JSON: {json.dumps(final_result, ensure_ascii=False)}")
    except Exception as e:
        print(f"❌ 生成或保存失败: {e}")
        print(f"FINAL_RESULT_JSON: {json.dumps({'status': 'failed', 'error': str(e)})}")
        sys.exit(1)


def main():
    """V3.0 入口：优先使用模板克隆架构，无模板时降级到从零组装"""
    import argparse as _ap

    # 预解析参数，仅为判断是否有 --template
    pre_parser = _ap.ArgumentParser(add_help=False)
    pre_parser.add_argument("--template", type=str, default=None)
    pre_parser.add_argument("--video", type=str, default=None)
    pre_parser.add_argument("--output", type=str, default=None)
    pre_parser.add_argument("--preset", type=str, default="yanlv_preset")
    pre_parser.add_argument("--drafts-root", type=str,
                            default=r"D:\Program Files (x86)\JianyingPro Drafts")
    pre_parser.add_argument("--sample", type=str, default=None)
    pre_parser.add_argument("--spec", type=str, default=None)
    pre_args, _ = pre_parser.parse_known_args()

    # --- 强力验证模板路径 ---
    template_path = pre_args.template
    if template_path:
        template_path = os.path.normpath(os.path.abspath(template_path))
        if not os.path.exists(template_path):
             print(f"\n❌ 错误: 指定的模板路径不存在: {template_path}")
             # 尝试在草稿根目录下查找
             alt_path = os.path.join(pre_args.drafts_root, os.path.basename(pre_args.template))
             if os.path.exists(alt_path):
                 print(f"💡 自动纠偏: 找到了模板副本: {alt_path}")
                 pre_args.template = alt_path
             else:
                 print(f"📍 当前探测到的草稿目录内容: ")
                 try:
                     print(os.listdir(pre_args.drafts_root))
                 except: pass
                 sys.exit(1) # 强力止损，不允许在损坏路径下运行
        
        # ═══ 🚀 V3.0 模板克隆路径 (推荐) ═══
        print("\n" + "="*50)
        print("🚀 VideoClipMaster v3.0 — 模板克隆架构 (导演增强版)")
        print("="*50 + "\n")
        _run_clone_path(pre_args)
    else:
        # ═══ 降级路径 (仅限从未指定模板时) ═══
        print("\n" + "="*50)
        print("⚙️ VideoClipMaster v2.0 — 从零组装模式 (无模板)")
        print("="*50 + "\n")
        _legacy_main()


def _run_clone_path(args):
    """V3.0 模板克隆执行路径"""

    if args.drafts_root:
        os.environ["JIANYING_DRAFTS_ROOT"] = args.drafts_root
        print(f"[*] 注入自定义草稿路径: {args.drafts_root}")

    # ═══ 步骤 1: 初始化 ═══
    log_step(1, "初始化模板克隆引擎")

    # 视频路径
    video_path = args.video
    if not video_path:
        preset = load_preset(args.preset)
        assets = preset.get("assets", {})
        video_path = os.path.normpath(
            os.path.join(project_root, assets.get("main_video", ""))
        )

    if not os.path.exists(video_path):
        print(f"❌ 视频文件不存在: {video_path}")
        sys.exit(1)

    # 物理特征探测
    video_meta = get_video_metadata(video_path)
    print(f"VIDEO_METADATA_JSON: {json.dumps(video_meta)}")
    if video_meta["duration"] > 0:
        dur = video_meta["duration"]
        w, h = video_meta["width"], video_meta["height"]
        print(f"\u2705 物理探测完成: 时长 {dur:.2f}s, 分辨率 {w}x{h}")

    # ═══ 步骤 2: 分析模板 ═══
    log_step(2, f"解析模板轨道结构: {os.path.basename(args.template)}")
    cloner = TemplateCloner(args.template, args.drafts_root)
    structure = cloner.analyze_structure()
    print(f"  视频轨: {len(structure['video_tracks'])} 条")
    print(f"  字幕轨: {len(structure['text_tracks'])} 条")
    print(f"  音频轨: {len(structure['audio_tracks'])} 条 (BGM/SFX 将原样保留)")
    print(f"  其他轨: {len(structure['other_tracks'])} 条 (贴纸/特效 将原样保留)")

    # 输出模板分析供前端展示
    template_analysis = analyze_template(args.template)
    if template_analysis:
        print(f"TEMPLATE_ANALYSIS_JSON: {json.dumps(template_analysis, ensure_ascii=False)}")

    # ═══ 步骤 3: ASR 语音转写 ═══
    log_step(3, "ASR 语音转写")
    try:
        raw_timeline = extract_speech_timeline(video_path)
        if not raw_timeline:
            print("\u26a0\ufe0f 未识别到任何语音")
            raw_timeline = []
    except Exception as e:
        print(f"\u274c ASR 失败: {e}")
        raw_timeline = []

    # ═══ 步骤 4-6: 克隆 + 替换 + 保存 ═══
    raw_name = args.output or f"智剪_{int(time.time())}"
    project_name = sanitize_project_name(raw_name)

    try:
        result = cloner.clone_and_replace(
            new_video_path=video_path,
            asr_timeline=raw_timeline,
            project_name=project_name,
            drafts_root=args.drafts_root,
        )
        result["resolution"] = structure.get("resolution", {})
        result["fps"] = structure.get("fps", 30)
        result["director_cloned"] = True
        print(f"FINAL_RESULT_JSON: {json.dumps(result, ensure_ascii=False)}")
    except Exception as e:
        print(f"\u274c 模板克隆失败: {e}")
        import traceback; traceback.print_exc()
        print(f"FINAL_RESULT_JSON: {json.dumps({'status': 'failed', 'error': str(e)})}")
        sys.exit(1)


if __name__ == "__main__":
    main()
