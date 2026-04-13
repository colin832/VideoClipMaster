import json
import re

def parse_time_to_seconds(time_str):
    if type(time_str) in [int, float]:
        return float(time_str)
    return float(str(time_str).replace('s', ''))

def apply_keyword_colors_advanced(timeline, preset):
    """
    高级算法：比例时间轴切分术。
    解决痛点：由于剪映 API 对富文本(RichText)加密，我们无法在一个字幕块里设置双色。
    本算法通过查找关键词在字符串中的位置(index)，按照『字符位置比例』拆分时间戳，
    生成多个无缝连接的单色变种字幕块，从而在视觉上达到句子中特定词语高亮变色的极客效果！
    """
    keyword_styles = preset.get("keyword_styles", {})
    base_color = preset.get("global_settings", {}).get("base_color", "#FFFFFF")
    
    # 按照长度降序，防止子词被提前匹配
    sorted_kws = sorted(keyword_styles.keys(), key=len, reverse=True)
    
    advanced_timeline = []
    
    for item in timeline:
        original_text = item["text"]
        start_s = parse_time_to_seconds(item.get("start", 0))
        duration_s = parse_time_to_seconds(item.get("duration", 0))
        end_s = start_s + duration_s
        
        # 寻找命中的所有关键词
        matches = []
        for kw in sorted_kws:
            for m in re.finditer(re.escape(kw), original_text):
                matches.append({
                    "kw": kw,
                    "start_idx": m.start(),
                    "end_idx": m.end(),
                    "style": keyword_styles[kw]
                })
        
        # 如果没有匹配，保留原样
        if not matches:
            item["color"] = base_color
            advanced_timeline.append(item)
            continue
            
        # 根据匹配进行非重叠的碎片化裁剪
        matches = sorted(matches, key=lambda x: x["start_idx"])
        safe_matches = []
        last_end = 0
        for m in matches:
            if m["start_idx"] >= last_end:
                safe_matches.append(m)
                last_end = m["end_idx"]
                
        # 开始时域切片
        total_len = len(original_text)
        current_idx = 0
        
        for m in safe_matches:
            # 前置普通无色文本块
            if m["start_idx"] > current_idx:
                pre_text = original_text[current_idx:m["start_idx"]]
                pre_start = start_s + (current_idx / total_len) * duration_s
                pre_duration = (len(pre_text) / total_len) * duration_s
                advanced_timeline.append({
                    "start": f"{pre_start:.3f}s",
                    "duration": f"{pre_duration:.3f}s",
                    "text": pre_text,
                    "color": base_color
                })
                
            # 关键词高亮块
            kw_start = start_s + (m["start_idx"] / total_len) * duration_s
            kw_duration = (len(m["kw"]) / total_len) * duration_s
            advanced_timeline.append({
                "start": f"{kw_start:.3f}s",
                "duration": f"{kw_duration:.3f}s",
                "text": m["kw"],
                "color": m["style"].get("color", base_color)
            })
            current_idx = m["end_idx"]
            
        # 后置剩余文本块
        if current_idx < total_len:
            post_text = original_text[current_idx:]
            post_start = start_s + (current_idx / total_len) * duration_s
            post_duration = (len(post_text) / total_len) * duration_s
            advanced_timeline.append({
                "start": f"{post_start:.3f}s",
                "duration": f"{post_duration:.3f}s",
                "text": post_text,
                "color": base_color
            })
            
    return advanced_timeline

if __name__ == "__main__":
    # 测试切分效果
    preset = {
        "global_settings": {"base_color": "#FFFFFF"},
        "keyword_styles": {"律师": {"color": "#ffde00"}, "陷阱": {"color": "#ab2c3b"}}
    }
    mock_in = [{"start": "2.0s", "duration": "4.0s", "text": "小心虚假律师的合同陷阱啊"}]
    # 总长12字符。律师位于4-6。陷阱位于9-11
    res = apply_keyword_colors_advanced(mock_in, preset)
    for r in res:
        print(f"[{r['start']} -> 加 {r['duration']}] Text: {r['text']} (Color: {r['color']})")