"""深入分析剪映富文本格式 - 最终版"""
import json
import traceback

OUTPUT = []

def log(msg):
    OUTPUT.append(str(msg))

try:
    with open('F:/CLAUDE CODE/yanlvsucai/燕律_工程模板/template.json.bak', 'r', encoding='utf-8') as f:
        data = json.load(f)
except Exception as e:
    OUTPUT.append(f"LOAD ERROR: {e}")
    OUTPUT.append(traceback.format_exc())
    with open('plans/rich_text_v2.txt', 'w', encoding='utf-8') as f:
        f.write('\n'.join(OUTPUT))
    print("ERROR:", e)
    exit(1)

def rgb_to_hex(rgb_list):
    if isinstance(rgb_list, list) and len(rgb_list) >= 3:
        try:
            return f"#{int(rgb_list[0]*255):02x}{int(rgb_list[1]*255):02x}{int(rgb_list[2]*255):02x}"
        except:
            return str(rgb_list)
    return str(rgb_list)

texts = data.get('materials', {}).get('texts', [])
log(f"Total texts: {len(texts)}")

all_colors = set()
all_texts_info = []

for i, t in enumerate(texts):
    content_str = t.get('content', '')
    bc = t.get('border_color', '')
    bw = t.get('border_width', 0)
    fs = t.get('font_size', 0)
    
    if not content_str.startswith('{'):
        continue
    
    try:
        content_obj = json.loads(content_str)
    except Exception as e:
        log(f"[{i}] JSON parse error: {e}")
        continue
    
    text_val = content_obj.get('text', '')
    styles = content_obj.get('styles', [])
    
    text_colors = []
    for si, style in enumerate(styles):
        fill = style.get('fill', {})
        fill_content = fill.get('content', {})
        render_type = fill_content.get('render_type', 'unknown')
        if render_type == 'solid':
            color_arr = fill_content.get('solid', {}).get('color', [])
            color_hex = rgb_to_hex(color_arr)
            text_colors.append(color_hex)
            all_colors.add(color_hex)
        elif render_type == 'gradient':
            gradient = fill_content.get('gradient', {})
            start_color = rgb_to_hex(gradient.get('color', [0,0,0]))
            end_color = rgb_to_hex(gradient.get('target_color', [0,0,0]))
            text_colors.append(f"GRAD({start_color}->{end_color})")
            all_colors.add(start_color)
            all_colors.add(end_color)
    
    if text_colors or bc:
        log(f"[{i+1}] text='{text_val[:40]}'")
        log(f"    border='{bc}' w={bw:.3f} | fs={fs:.1f}")
        log(f"    text_colors: {text_colors}")

log("\n=== 颜色汇总 ===")
for c in sorted(all_colors):
    log(f"  {c}")

with open('plans/rich_text_v2.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(OUTPUT))
print("Done. Results written to plans/rich_text_v2.txt")
