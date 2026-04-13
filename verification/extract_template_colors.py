#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
从 template.json.bak 提取颜色和样式定义
"""
import json
import sys
import os

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

TEMPLATE_BAK = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/燕律_工程模板/template.json.bak"
OUTPUT_FILE = "verification/template_styles.json"

def extract_styles():
    print("=" * 60)
    print("🎨 从 Template.json.bak 提取样式")
    print("=" * 60)
    
    with open(TEMPLATE_BAK, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    materials = data.get('materials', {})
    
    # 1. 提取颜色定义
    colors = materials.get('material_colors', [])
    print(f"\n🎨 Material Colors: {len(colors)} 个")
    color_list = []
    for c in colors[:20]:
        name = c.get('name', 'unnamed')
        # 尝试获取颜色值
        if 'color' in c:
            color_list.append({'name': name, 'color': c['color']})
        elif 'rgba' in c:
            color_list.append({'name': name, 'rgba': c['rgba']})
        elif 'rgb' in c:
            color_list.append({'name': name, 'rgb': c['rgb']})
        else:
            color_list.append({'name': name, 'raw': str(c)[:100]})
    
    # 2. 提取文本材质
    texts = materials.get('texts', [])
    print(f"\n📝 Text材质: {len(texts)} 个")
    text_styles = []
    for t in texts[:10]:
        style = {
            'id': t.get('id', ''),
            'text': t.get('text', '')[:50],
            'font': t.get('font', 'unknown'),
            'font_size': t.get('font_size', 'unknown'),
        }
        # 尝试获取颜色
        for key in ['color', 'text_color', 'font_color', 'fill', 'stroke']:
            if key in t:
                style[key] = t[key]
        text_styles.append(style)
        print(f"  - {style}")
    
    # 3. 提取形状/贴纸
    shapes = materials.get('shapes', [])
    print(f"\n🎭 Shapes: {len(shapes)} 个")
    
    # 4. 动画效果
    animations = materials.get('material_animations', [])
    print(f"\n✨ Animations: {len(animations)} 个")
    
    # 5. Canvas信息
    canvas = data.get('canvas_config', {})
    print(f"\n🖼️ Canvas: {canvas.get('width')}x{canvas.get('height')} ({canvas.get('ratio', 'unknown')})")
    
    # 6. 整理输出
    result = {
        'canvas': canvas,
        'colors': color_list,
        'texts': text_styles[:20],
        'shapes_count': len(shapes),
        'animations_count': len(animations),
        'tracks_summary': {
            'video': len([t for t in data.get('tracks', []) if t.get('type') == 'video']),
            'text': len([t for t in data.get('tracks', []) if t.get('type') == 'text']),
            'sticker': len([t for t in data.get('tracks', []) if t.get('type') == 'sticker']),
            'audio': len([t for t in data.get('tracks', []) if t.get('type') == 'audio']),
        }
    }
    
    with open(OUTPUT_FILE, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    
    print(f"\n✅ 样式提取完成，已保存到: {OUTPUT_FILE}")
    print("=" * 60)
    
    return result

if __name__ == "__main__":
    extract_styles()
