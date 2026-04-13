"""分析模板中所有文字材质，输出样式分布"""
import json

with open('F:/CLAUDE CODE/yanlvsucai/燕律_工程模板/template.json.bak', 'r', encoding='utf-8') as f:
    data = json.load(f)

texts = data.get('materials', {}).get('texts', [])

# 按 font_color 分组统计
from collections import defaultdict
by_color = defaultdict(list)

for t in texts:
    content = t.get('content', '')
    fc = t.get('font_color', '')
    bc = t.get('border_color', '')
    bw = t.get('border_width', 0)
    fs = t.get('font_size', 0)
    by_color[fc].append({
        'content': content[:50],
        'border_color': bc,
        'border_width': round(bw, 3),
        'font_size': round(fs, 2),
        'shadow': t.get('shadow', False),
    })

print(f"Total texts: {len(texts)}")
print(f"\nUnique font colors: {len(by_color)}")
for color, items in sorted(by_color.items(), key=lambda x: -len(x[1])):
    print(f"\nColor={color} (count={len(items)}):")
    for item in items[:5]:
        print(f"  | border={item['border_color']} w={item['border_width']} | fs={item['font_size']} | shadow={item['shadow']} | '{item['content']}'")
    if len(items) > 5:
        print(f"  ... and {len(items)-5} more")
