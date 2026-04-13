import os
import json
import sys
import re
from pathlib import Path

# 获取项目根目录进行绝对引用
current_dir = os.path.dirname(os.path.abspath(__file__))
project_root = os.path.abspath(os.path.join(current_dir, "..", ".."))

# 注入 API Client
_antigravity_skill_paths = [
    os.path.join(project_root, ".agent", "skills", "antigravity-api-skill"),
    r"C:\Users\56701\.gemini\antigravity\skills\antigravity-api-skill",
]

AntigravityClient = None
for _p in _antigravity_skill_paths:
    _libs = os.path.join(_p, "libs")
    if os.path.exists(_libs):
        sys.path.insert(0, _libs)
        try:
            from api_client import AntigravityClient as _AC
            AntigravityClient = _AC
            break
        except ImportError:
            pass

def _extract_draft_text_materials(draft_path):
    """提取草稿中的所有文本参数，返回 {text_content: segment_properties} 映射"""
    content_file = os.path.join(draft_path, "draft_content.json")
    if not os.path.exists(content_file):
        return {}

    with open(content_file, "r", encoding="utf-8") as f:
        data = json.load(f)

    # 我们关注的是文本轨道 (type='text')
    text_tracks = [t for t in data.get("tracks", []) if t.get("type") == "text"]
    text_materials = data.get("materials", {}).get("texts", [])
    
    mat_map = {m["id"]: m for m in text_materials}
    segments_data = {}
    
    for track in text_tracks:
        for segment in track.get("segments", []):
            mat_id = segment.get("material_id")
            if mat_id in mat_map:
                mat = mat_map[mat_id]
                content_str = mat.get("content", "")
                clean_text = re.sub(r'<[^>]+>', '', content_str)
                
                if clean_text:
                    cs = segment.get("clip_settings", {})
                    transform = cs.get("transform", {})
                    segments_data[clean_text] = {
                        "text": clean_text,
                        "font_id": mat.get("font_id"),
                        "font_size": mat.get("font_size"),
                        "font_color": mat.get("font_color"),
                        "transform_x": transform.get("x", 0.0),
                        "transform_y": transform.get("y", -0.8),
                        "scale": transform.get("scale_x", 1.0)
                    }
    return segments_data

def compare_drafts(original_draft_path, modified_draft_path, user_feedback=""):
    """
    第一步：计算两个工程文件的物理 JSON 差异
    第二步：结合用户的文字反馈，交由 AI 进行意图推断和规则抽象
    """
    print(f"🔍 [Delta Engine] 正在对比草稿差异...")
    orig_mats = _extract_draft_text_materials(original_draft_path)
    mod_mats = _extract_draft_text_materials(modified_draft_path)
    
    deltas = []
    
    for txt, orig_props in orig_mats.items():
        if txt in mod_mats:
            mod_props = mod_mats[txt]
            
            # 计算差异
            delta = {"text": txt}
            has_diff = False
            
            for key in ["font_size", "font_color", "transform_x", "transform_y", "scale"]:
                orig_v = orig_props.get(key)
                mod_v = mod_props.get(key)
                if orig_v != mod_v and mod_v is not None:
                    delta[f"orig_{key}"] = orig_v
                    delta[f"new_{key}"] = mod_v
                    if isinstance(orig_v, (int, float)) and isinstance(mod_v, (int, float)):
                        delta[key+"_offset"] = round(mod_v - orig_v, 3)
                    has_diff = True
            
            if has_diff:
                deltas.append(delta)
    
    if not deltas and not user_feedback:
        print("😴 [Delta Engine] 物理参数无变化，且无文字反馈。")
        return None
        
    print(f"📊 提取到 {len(deltas)} 段具有修改的底层属性！正在启动 AI 推断规则...")
    return _infer_learning_rule(deltas, user_feedback)

def _infer_learning_rule(deltas, user_feedback):
    """调用大模型提炼出下一次生成的固定规则"""
    if AntigravityClient is None:
        print("⚠️ 未找到 Antigravity Client，使用简单均值降级算法")
        if not deltas: return {}
        # 降级算法：取偏移平均值
        avg_y_offset = sum([d.get("transform_y_offset", 0) for d in deltas]) / len(deltas)
        avg_scale_offset = sum([d.get("scale_offset", 0) for d in deltas]) / len(deltas)
        return {
            "global_offsets": {
                "transform_y_offset": avg_y_offset,
                "scale_offset": avg_scale_offset
            }
        }
    
    client = AntigravityClient()
    
    prompt = f"""你是一个智能视频剪辑系统的“规则学习引擎”。
用户刚刚修改了我们初版的剪映草稿，我们提取了物理差异：
```json
{json.dumps(deltas[:10], ensure_ascii=False)} 
// 只展示了前 10 个修改点
```

用户还附带了一段意图说明（可能为空）：
"{user_feedback}"

请综合物理差异数据的规律和用户反馈，总结出一个结构化的补偿规则（即：以后我再遇到这种模板，底层参数该集体加减多少偏移量？）。

请严格按照以下 JSON 输出，不要输出任何额外的废话文字：
```json
{{
  "global_offsets": {{
    "transform_y_offset": 0.0,
    "transform_x_offset": 0.0,
    "scale_offset": 0.0
  }},
  "color_overrides": {{
    // 如果用户强调整体颜色不对，这里可以写 "#FF0000"
  }},
  "learned_logic": "一句话解释你学到了什么"
}}
```
如果某些维度没产生共性变化，保持 0.0 即可。
"""

    try:
        resp = client.chat_completion(
            [{"role": "user", "content": prompt}],
            model="gemini-3-flash",
            temperature=0.1
        )
        # 获取全部响应内容
        content = ""
        for chunk in resp.iter_lines():
            line = chunk.decode('utf-8')
            if line.startswith('data: '):
                data_str = line[6:]
                if data_str == '[DONE]': break
                try:
                    j = json.loads(data_str)
                    content += j.get('choices', [{}])[0].get('delta', {}).get('content', '')
                except:
                    pass
        
        # 提取 JSON 块
        import re
        m = re.search(r'\{.*\}', content, re.DOTALL)
        if m:
            rule = json.loads(m.group(0))
            print(f"🤖 [Agent Learning] 已自我进化规则: {rule.get('learned_logic')}")
            _save_dynamic_rules(rule)
            return rule
        return {}
    except Exception as e:
        print(f"⚠️ 大模型规则推理失败: {e}")
        return {}

def _save_dynamic_rules(rule):
    """持久化规则到 rules_db.json"""
    db_path = os.path.join(project_root, "pipeline", "presets", "dynamic_rules.json")
    try:
        os.makedirs(os.path.dirname(db_path), exist_ok=True)
        # 简单覆盖存储，真实场景可以是增量或预设绑定的 ID
        with open(db_path, "w", encoding="utf-8") as f:
            json.dump(rule, f, ensure_ascii=False, indent=2)
        print(f"💾 规则已保存至 {db_path}")
    except Exception as e:
        print(f"⚠️ 保存规则失败 {e}")

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--v1", required=True, help="AI 首次生成的草稿路径")
    parser.add_argument("--v2", required=True, help="用户微调后的草稿路径")
    parser.add_argument("--feedback", default="", help="用户口语化反馈")
    args = parser.parse_args()
    
    compare_drafts(args.v1, args.v2, args.feedback)
