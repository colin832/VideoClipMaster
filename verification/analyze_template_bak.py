#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
分析 template.json.bak 文件
验证 antigravity 发现的"影子账本"漏洞
"""
import json
import os
import sys

# Windows UTF-8
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
sys.stderr.reconfigure(encoding='utf-8', errors='replace')

TEMPLATE_BAK = "f:/CLAUDE CODE/VideoClipMaster/data/assets/yanlv/燕律_工程模板/template.json.bak"
OUTPUT_FILE = "verification/template_bak_analysis.json"

def analyze_template():
    print("=" * 60)
    print("📋 Template.json.bak 分析器")
    print("=" * 60)
    
    if not os.path.exists(TEMPLATE_BAK):
        print(f"❌ 文件不存在: {TEMPLATE_BAK}")
        return
    
    size = os.path.getsize(TEMPLATE_BAK)
    print(f"📁 文件大小: {size / 1024:.1f} KB")
    
    with open(TEMPLATE_BAK, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    print(f"\n✅ JSON解析成功!")
    print(f"\n顶层keys: {list(data.keys())}")
    
    # 分析tracks
    tracks = data.get('tracks', [])
    print(f"\n📊 Tracks总数: {len(tracks)}")
    
    type_count = {}
    for t in tracks:
        t_type = t.get('type', 'unknown')
        type_count[t_type] = type_count.get(t_type, 0) + 1
    
    print(f"轨道类型分布: {type_count}")
    
    # 提取字幕样式
    text_styles = []
    for t in tracks:
        if t.get('type') == 'text':
            track_name = t.get('track_name', 'unnamed')
            segments = t.get('segments', [])
            print(f"\n📝 文字轨道: {track_name}, 片段数: {len(segments)}")
            
            for i, seg in enumerate(segments[:3]):  # 只看前3个片段
                text = seg.get('text', '')[:50]
                text_config = seg.get('text_config', {})
                style_id = seg.get('style_id', '')
                print(f"  [{i}] text={text!r}, style_id={style_id}")
                print(f"      text_config keys: {list(text_config.keys())[:6]}")
                
                if text_config:
                    style = {
                        'track_name': track_name,
                        'text': text,
                        'style_id': style_id,
                        'font': text_config.get('font', 'unknown'),
                        'font_size': text_config.get('font_size', 'unknown'),
                        'color': text_config.get('color', 'unknown'),
                        'bold': text_config.get('bold', False),
                    }
                    text_styles.append(style)
    
    # 分析canvas_config
    canvas = data.get('canvas_config', {})
    print(f"\n🎨 Canvas配置:")
    print(f"  width: {canvas.get('width')}")
    print(f"  height: {canvas.get('height')}")
    print(f"  background: {canvas.get('background_color', 'unknown')}")
    
    # 保存结果
    result = {
        'file_size': size,
        'keys': list(data.keys()),
        'track_count': len(tracks),
        'type_distribution': type_count,
        'canvas': canvas,
        'text_styles': text_styles[:10],  # 限制数量
    }
    
    with open(OUTPUT_FILE, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    
    print(f"\n✅ 详细分析结果已保存到: {OUTPUT_FILE}")
    print("=" * 60)

if __name__ == "__main__":
    analyze_template()
