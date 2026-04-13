#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
深度分析 template.json.bak - 检查复刻口播视频还缺哪些参数
"""
import json
import sys
import os

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

TEMPLATE_BAK = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/燕律_工程模板/template.json.bak"
OUTPUT_FILE = "verification/template_complete_analysis.json"

def analyze_complete_template():
    print("=" * 60)
    print("🔍 复刻口播视频 - 参数完整性分析")
    print("=" * 60)
    
    with open(TEMPLATE_BAK, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    # 1. 检查字幕轨道的完整信息
    print("\n📝 文字轨道(Text Tracks)深度分析:")
    tracks = data.get('tracks', [])
    text_tracks = [t for t in tracks if t.get('type') == 'text']
    
    missing_params = {
        'position': [],
        'font_family': [],
        'alignment': [],
        'stroke': [],
        'shadow': [],
        'background': [],
        'animation': [],
        'timing': [],
    }
    
    for i, track in enumerate(text_tracks):
        track_name = track.get('track_name', f'track_{i}')
        segments = track.get('segments', [])
        print(f"\n  轨道[{i}]: {track_name}, 片段数: {len(segments)}")
        
        # 分析segment的完整结构
        if segments:
            seg = segments[0]
            print(f"    Segment keys: {list(seg.keys())}")
            
            # 检查是否有位置信息
            if 'clip' in seg:
                clip = seg['clip']
                print(f"    clip keys: {list(clip.keys())}")
                if 'transform' in clip:
                    transform = clip['transform']
                    print(f"    transform: {transform}")
                    if 'x' in transform or 'y' in transform:
                        missing_params['position'].append(track_name)
            
            # 检查是否有样式ID引用
            style_id = seg.get('style_id', '')
            material_id = seg.get('material_id', '')
            print(f"    style_id: {style_id}")
            print(f"    material_id: {material_id}")
            
            # 检查text_config
            text_config = seg.get('text_config', {})
            print(f"    text_config: {text_config}")
            
            # 检查timerange
            timerange = seg.get('target_timerange', {})
            print(f"    timerange: {timerange}")
            
            # 检查keyframes
            keyframes = seg.get('keyframes', [])
            if keyframes:
                print(f"    keyframes: {len(keyframes)} 个")
    
    # 2. 检查 materials.texts 的完整结构
    print("\n" + "="*60)
    print("📦 Materials.Texts 完整字段分析:")
    texts = data.get('materials', {}).get('texts', [])
    if texts:
        first_text = texts[0]
        print(f"  第一个text材质keys: {list(first_text.keys())}")
        print(f"  完整内容:")
        print(json.dumps(first_text, ensure_ascii=False, indent=4))
    
    # 3. 检查 materials.material_animations
    print("\n" + "="*60)
    print("✨ Material Animations 分析:")
    animations = data.get('materials', {}).get('material_animations', [])
    if animations:
        print(f"  动画数量: {len(animations)}")
        # 显示几个动画的结构
        for i, anim in enumerate(animations[:2]):
            print(f"\n  动画[{i}] keys: {list(anim.keys())}")
            if 'animation' in anim:
                print(f"    animation: {json.dumps(anim['animation'], ensure_ascii=False)[:300]}")
    
    # 4. 检查 shapes
    print("\n" + "="*60)
    print("🎭 Shapes 分析:")
    shapes = data.get('materials', {}).get('shapes', [])
    if shapes:
        print(f"  形状数量: {len(shapes)}")
        for i, shape in enumerate(shapes[:2]):
            print(f"\n  形状[{i}] keys: {list(shape.keys())}")
            print(f"    完整: {json.dumps(shape, ensure_ascii=False)[:500]}")
    
    # 5. 检查 canvas_config 完整信息
    print("\n" + "="*60)
    print("🖼️ Canvas Config 完整分析:")
    canvas = data.get('canvas_config', {})
    print(f"  完整canvas_config: {json.dumps(canvas, ensure_ascii=False)}")
    
    # 6. 检查 keyframes
    keyframes = data.get('keyframes', [])
    print(f"\n  keyframes数量: {len(keyframes)}")
    
    # 7. 检查 config
    config = data.get('config', {})
    print(f"\n⚙️ Config keys: {list(config.keys())}")
    
    # 8. 检查 extra_info
    extra = data.get('extra_info', {})
    print(f"\n📋 Extra_info: {json.dumps(extra, ensure_ascii=False)[:500]}")
    
    # 9. 分析还缺什么参数
    print("\n" + "="*60)
    print("📊 参数完整性分析:")
    
    required_for_replica = {
        'canvas': ['width', 'height', 'ratio'],
        'subtitle': ['font', 'font_size', 'color', 'position', 'alignment', 'stroke', 'shadow', 'background', 'animation'],
        'timing': ['start_time', 'duration', 'in/out_animation'],
        'effects': ['transitions', 'effects', 'filters'],
    }
    
    current = {
        'canvas': list(canvas.keys()) if canvas else [],
        'texts_keys': list(texts[0].keys()) if texts else [],
    }
    
    print(f"\n当前canvas参数: {current['canvas']}")
    print(f"当前text参数keys: {current['texts_keys']}")
    
    # 检查缺失
    print("\n⚠️ 缺失的关键参数:")
    print("  1. 字幕位置 - 需要 x, y 坐标或相对位置")
    print("  2. 字体名称 - 当前是 'unknown'")
    print("  3. 描边设置 - stroke_width, stroke_color")
    print("  4. 阴影设置 - shadow_offset, shadow_color, shadow_blur")
    print("  5. 背景框 - background_color, background_opacity, border_radius")
    print("  6. 行间距 - line_spacing")
    print("  7. 字幕对齐 - text_align (left/center/right)")
    print("  8. 进场/退场动画 - in_animation, out_animation")
    print("  9. 转场效果 - transition_type")
    print("  10. 安全区域 - safe_area (字幕不能太靠边)")
    
    result = {
        'canvas': canvas,
        'texts_sample': texts[:3] if texts else [],
        'shapes_count': len(shapes),
        'animations_count': len(animations),
        'keyframes_count': len(keyframes),
        'missing_params': list(missing_params.keys()),
        'recommendations': {
            'position': '需要从clip.transform或额外配置中提取',
            'font': '建议使用黑体/思源黑体作为后备',
            'stroke': '可能未启用描边',
            'shadow': '可能未启用阴影',
            'background': '可能使用透明背景',
        }
    }
    
    with open(OUTPUT_FILE, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    
    print(f"\n✅ 完整分析已保存到: {OUTPUT_FILE}")
    print("=" * 60)
    
    return result

if __name__ == "__main__":
    analyze_complete_template()
