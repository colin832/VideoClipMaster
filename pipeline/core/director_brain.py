import os
import sys
import json
from pathlib import Path

# Add project root and skill libs to path
project_root = Path(__file__).parent.parent.parent
skill_root = project_root / ".agent" / "skills" / "antigravity-api-skill"
sys.path.append(str(skill_root / "libs"))
sys.path.append(str(skill_root / "scripts"))

try:
    from api_client import AntigravityClient
except ImportError:
    global_skill_root = Path(r"C:\Users\56701\.gemini\antigravity\skills\antigravity-api-skill")
    sys.path.append(str(global_skill_root / "libs"))
    from api_client import AntigravityClient

class DirectorBrain:
    """
    AI Director Brain powered by MiniMax M2.7.
    Synthesizes technical parameters and semantic video data into a creative strategy.
    """
    def __init__(self):
        self.client = AntigravityClient()

    def generate_strategy(self, template_analysis: dict, video_disassembly: dict):
        """
        Generates a creative strategy report using MiniMax M2.7.
        """
        print("🧠 MiniMax 导演大脑正在思考中...")
        
        prompt = f"""你是一个顶级的视频创意导演。下面是我的“剪辑模板技术参数”和“原始素材视频拆解文告”。
请你综合这两者，写一份《导演级创意策略报告》，指导接下来的 AI 自动剪辑过程。

【模板技术参数矩阵】：
{json.dumps(template_analysis, indent=2, ensure_ascii=False)}

【视频素材深度拆解】：
{json.dumps(video_disassembly, indent=2, ensure_ascii=False)}

要求：
1. 分析模板的“视觉灵魂”：它的排版逻辑（如：重点标题的位置）、动效节奏（卡点还是顺滑）、整体调性。
2. 制定匹配策略：告知 AI 如何将视频拆解中的不同情节（Content）匹配到模板的不同样式（Roles）中。
3. 给出精准参数修正建议：如果模板的某些位置（X/Y）或动效（Animations）与视频内容不搭，请给出修正意见。
4. 语言风格：专业、精炼、充满创意洞察。

请严格返回以下格式的 JSON，不要包含其他文字：
```json
{{
  "creative_vibe": "一句话概括视觉灵魂",
  "director_insight": "深度导演洞察（200字以内）",
  "matching_rules": [
    {{ "role": "模板角色", "logic": "匹配逻辑建议" }}
  ],
  "parameter_tweaks": [
    {{ "target": "参数对象", "suggestion": "修正建议" }}
  ]
}}
```"""

        messages = [{"role": "user", "content": prompt}]
        
        try:
            # 使用 MiniMax M2.7 高速模型
            response = self.client.chat_completion(
                messages, 
                model="MiniMax-M2.7-highspeed",
                temperature=0.7
            )
            
            if not response or response.status_code != 200:
                print(f"[-] MiniMax 请求失败: {response.status_code if response else 'No response'}")
                return self._get_fallback_strategy()

            # 解析流式响应
            full_text = ""
            for chunk in response.iter_lines():
                if not chunk: continue
                line = chunk.decode('utf-8').strip()
                if line.startswith('data: '):
                    data_str = line[6:]
                    if data_str == '[DONE]': break
                    try:
                        data = json.loads(data_str)
                        delta = data.get('choices', [{}])[0].get('delta', {}).get('content', '')
                        full_text += delta
                    except: continue
            
            # 提取 JSON
            result = self._extract_json(full_text)
            if result:
                print("✅ MiniMax 导演策略报告生成完毕")
                return result
            else:
                return self._get_fallback_strategy()
                
        except Exception as e:
            print(f"[-] MiniMax 执行异常: {e}")
            return self._get_fallback_strategy()

    def _extract_json(self, text):
        import re
        match = re.search(r'```(?:json)?\s*\n?(.*?)\n?```', text, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(1))
            except: pass
        try:
            return json.loads(text)
        except: pass
        return None

    def _get_fallback_strategy(self):
        return {
            "creative_vibe": "基础剪辑模式",
            "director_insight": "未能获取 MiniMax 深度洞察，将按照模板默认逻辑进行匹配。",
            "matching_rules": [],
            "parameter_tweaks": []
        }
