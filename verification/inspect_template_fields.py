"""查看模板字幕和segment的完整字段"""
import json

OUTPUT = []

def log(msg):
    OUTPUT.append(str(msg))

with open('F:/CLAUDE CODE/yanlvsucai/燕律_工程模板/template.json.bak', 'r', encoding='utf-8') as f:
    data = json.load(f)

texts = data['materials']['texts']
# 找一个混合颜色的字幕
t = None
for x in texts:
    content_str = x.get('content', '')
    if content_str.startswith('{') and len(content_str) > 50:
        t = x
        break

if t:
    log('=== 字幕 material (混合色) ===')
    for k, v in sorted(t.items()):
        log(f'  {k}: {repr(v)[:120]}')

# 找 text track segment
for track in data['tracks']:
    if track['type'] == 'text' and track['segments']:
        seg = track['segments'][0]
        log('')
        log(f'=== Text segment ===')
        for k, v in sorted(seg.items()):
            log(f'  {k}: {repr(v)[:120]}')
        break

# 看看 video segment 的完整结构
for track in data['tracks']:
    if track['type'] == 'video' and track['segments']:
        seg = track['segments'][0]
        log('')
        log(f'=== Video segment ===')
        for k, v in sorted(seg.items()):
            log(f'  {k}: {repr(v)[:120]}')
        break

# 看看 template 顶层所有字段
log('')
log('=== Template 顶层字段 ===')
for k in sorted(data.keys()):
    v = data[k]
    if isinstance(v, list):
        log(f'  {k}: list[{len(v)}]')
    elif isinstance(v, dict):
        log(f'  {k}: dict[{len(v)}]')
    else:
        log(f'  {k}: {repr(v)[:60]}')

with open('plans/template_fields.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(OUTPUT))
print('Done')
