#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
深度分析 template.json.bak
检查 materials 和 config 中的样式定义
"""
import json
import os
import sys

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

TEMPLATE_BAK = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/燕律_工程模板/template.json.bak"
OUTPUT_FILE = "verification/template_deep_analysis.json"

def analyze_deep():
    print("=" * 60)
    print("🔍 Template.json.bak 深度分析")
    print("=" * 60)
    
    with open(TEMPLATE_BAK, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    # 1. 检查 materials
    materials = data.get('materials', {})
    print(f"\n📦 Materials: {type(materials).__name__}")
    if isinstance(materials, dict):
        print(f"   keys: {list(materials.keys())}")
        for key in list(materials.keys())[:5]:
            val = materials[key]
            if isinstance(val, list):
                print(f"   {key}: list with {len(val)} items")
            elif isinstance(val, dict):
                print(f"   {key}: dict with keys {list(val.keys())[:5]}")
            else:
                print(f"   {key}: {type(val).__name__} = {str(val)[:50]}")
    
    # 2. 检查 config
    config = data.get('config', {})
    print(f"\n⚙️ Config: {type(config).__name__}")
    if isinstance(config, dict):
        print(f"   keys: {list(config.keys())}")
        # 检查是否有text_styles
        if 'text_styles' in config:
            print(f"   text_styles: {json.dumps(config['text_styles'], ensure_ascii=False)[:500]}")
    
    # 3. 检查 extra_info
    extra = data.get('extra_info', {})
    print(f"\n📋 Extra_info: {type(extra).__name__}")
    if isinstance(extra, dict):
        print(f"   keys: {list(extra.keys())}")
    
    # 4. 检查一个完整的text segment
    tracks = data.get('tracks', [])
    for t in tracks:
        if t.get('type') == 'text' and t.get('segments'):
            seg = t['segments'][0]
            print(f"\n📝 完整Text Segment示例:")
            print(json.dumps(seg, ensure_ascii=False, indent=2)[:1000])
            break
    
    # 5. 检查sticker轨道（可能包含样式信息）
    print(f"\n🎫 Sticker轨道检查:")
    for t in tracks:
        if t.get('type') == 'sticker':
            segs = t.get('segments', [])
            if segs:
                first_seg = segs[0]
                print(f"   sticker segment keys: {list(first_seg.keys())}")
                # 检查是否有style相关字段
                for k in first_seg.keys():
                    if 'style' in k.lower() or 'color' in k.lower() or 'font' in k.lower():
                        print(f"   {k}: {str(first_seg[k])[:100]}")
                break
    
    # 6. 检查keyframes
    keyframes = data.get('keyframes', [])
    print(f"\n🔑 Keyframes: {len(keyframes)} items")
    if keyframes:
        print(f"   First keyframe: {json.dumps(keyframes[0], ensure_ascii=False)[:300]}")
    
    # 保存完整分析
    result = {
        'materials_keys': list(materials.keys()) if isinstance(materials, dict) else str(type(materials)),
        'config_keys': list(config.keys()) if isinstance(config, dict) else str(type(config)),
        'extra_keys': list(extra.keys()) if isinstance(extra, dict) else str(type(extra)),
        'keyframes_count': len(keyframes),
    }
    
    with open(OUTPUT_FILE, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    
    print(f"\n✅ 深度分析已保存到: {OUTPUT_FILE}")
    print("=" * 60)

if __name__ == "__main__":
    analyze_deep()
