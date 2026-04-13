"""对比模板的富文本格式和 V11 注入的格式"""
import os
import json
import sys
sys.stdout.reconfigure(encoding='utf-8')

# 检查模板的富文本格式
template_path = r"F:\CLAUDE CODE\yanlvsucai\燕律_工程模板\template.json.bak"

if os.path.exists(template_path):
    with open(template_path, 'r', encoding='utf-8') as f:
        template_data = json.load(f)
    
    texts = template_data.get("materials", {}).get("texts", [])
    print(f"=== 模板 Text Materials ===")
    print(f"Total texts: {len(texts)}")
    
    if texts:
        # 找一个有多种颜色的 text
        for i, t in enumerate(texts[:5]):
            content_str = t.get("content", "")
            try:
                content = json.loads(content_str) if isinstance(content_str, str) else content_str
                styles = content.get("styles", [])
                print(f"\n--- Text {i} (共{len(styles)}种颜色) ---")
                print(f"  content keys: {list(content.keys())}")
                print(f"  text字段: '{content.get('text', 'N/A')[:30]}'")
                print(f"  styles数量: {len(styles)}")
                
                # 打印每种颜色的详细信息
                for j, s in enumerate(styles[:5]):
                    fill = s.get("fill", {})
                    frm = s.get("from", 0)
                    to = s.get("to", 0)
                    
                    # 提取颜色
                    color_data = fill.get("content", {}).get("solid", {})
                    color = color_data.get("color", [])
                    alpha = color_data.get("alpha", "N/A")
                    
                    # 转换
                    if color:
                        rgb = [f"{c:.3f}" for c in color[:3]]
                        print(f"    Style {j}: from={frm} to={to} color=[{','.join(rgb)}] alpha={alpha}")
                        
            except Exception as e:
                print(f"  解析失败: {e}")
                print(f"  content: {content_str[:100]}")
else:
    print(f"模板文件不存在: {template_path}")

# 检查 V11 的富文本
print("\n\n=== V11 富文本格式 ===")
drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
v11_path = os.path.join(drafts_root, "[POC验证]字幕变色V11_0412_1940")

# V11 保存后的格式可能已经变了（save后变成编码格式）
# 所以我们需要从 dumps() 输出中获取
# 但我们已经知道 dumps() 输出是正确的

# 让我直接模拟 V11 的富文本格式
def hex_to_rgb_floats(hex_color):
    hex_color = hex_color.lstrip('#')
    return [int(hex_color[0:2], 16) / 255.0,
            int(hex_color[2:4], 16) / 255.0,
            int(hex_color[4:6], 16) / 255.0]

# 测试字幕1的富文本
text = "用人单位未签劳动合同，可以主张双倍工资赔偿"
char_colors = ["#ffffff"] * len(text)

keywords_colors = {"双倍": "#ffde00", "合同": "#ffde00", "赔偿": "#ffde00"}
for kw in sorted(keywords_colors.keys(), key=len, reverse=True):
    kw_len = len(kw)
    i = 0
    while i <= len(text) - kw_len:
        if text[i:i+kw_len] == kw:
            for j in range(i, i + kw_len):
                char_colors[j] = keywords_colors[kw]
            i += kw_len
        else:
            i += 1

styles = []
i = 0
while i < len(text):
    color = char_colors[i]
    start = i
    while i < len(text) and char_colors[i] == color:
        i += 1
    styles.append({
        "fill": {
            "content": {
                "render_type": "solid",
                "solid": {"color": hex_to_rgb_floats(color)}
            }
        },
        "from": start,
        "to": i
    })

print(f"\nV11 生成的富文本:")
print(f"  text: '{text}'")
print(f"  styles: {len(styles)}")
for j, s in enumerate(styles):
    color = s['fill']['content']['solid']['color']
    rgb = [f"{c:.3f}" for c in color]
    print(f"    Style {j}: from={s['from']} to={s['to']} color=[{','.join(rgb)}]")

# 检查模板text的完整字段
print("\n\n=== 模板 Text Material 完整字段 ===")
if texts:
    first_text = texts[0]
    print(f"字段数量: {len(first_text.keys())}")
    print(f"字段: {sorted(first_text.keys())}")
