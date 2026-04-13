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

class VideoDisassembler:
    """
    Semantic Video Disassembly Engine powered by Gemini Vision.
    Breaks down video into meaningful segments and styles.
    """
    def __init__(self):
        self.client = AntigravityClient()

    def disassemble(self, video_path: str):
        """
        Performs deep semantic analysis of the video content.
        """
        print(f"🎬 正在开始智能视频拆解: {os.path.basename(video_path)}")
        
        prompt = """你是一个专业的视频导演和剪辑专家。请对这个视频进行“语义拆解”。

要求：
1. 识别视频的整体风格（例如：科普口播、生活Vlog、搞笑剧情等）。
2. 将视频拆分为有意义的“情节段落”或“镜头组”。
3. 为每个段落提供：开始时间、结束时间、内容描述（发生了什么）、以及视觉特征（背景、动作等）。
4. 识别视频中的关键主体（如：出镜人物、重要道具）。

请严格按以下 JSON 格式返回分析结果，不要包含任何多余文字：
```json
{
  "summary": {
    "style": "视频风格描述",
    "topic": "核心主题",
    "tone": "情感基调（如专业、欢快）"
  },
  "disassembly": [
    {
      "start": 0.0,
      "end": 5.2,
      "content": "内容简述",
      "visuals": "视觉特征/背景描述",
      "action": "主体动作描述"
    }
  ],
  "key_elements": ["主体1", "主体2"]
}
```
注意：如果视频较短，拆解可以精细到秒；如果较长，请按逻辑段落拆解。"""

        messages = [{"role": "user", "content": prompt}]
        
        try:
            # 使用 Gemini-3-Flash 模型进行视频理解
            # AntigravityClient 会自动处理文件上传和上下文关联
            response = self.client.chat_completion(
                messages, 
                model="gemini-3-flash",
                file_path=video_path,
                temperature=0.1
            )
            
            if not response or response.status_code != 200:
                print(f"[-] Gemini Vision 请求失败: {response.status_code if response else 'No response'}")
                return self._get_fallback_disassembly(video_path)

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
                print(f"✅ 语义拆解完成: 识别到 {len(result.get('disassembly', []))} 个关键段落")
                return result
            else:
                return self._get_fallback_disassembly(video_path)
                
        except Exception as e:
            print(f"[-] 智能拆解执行异常: {e}")
            return self._get_fallback_disassembly(video_path)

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

    def _get_fallback_disassembly(self, video_path):
        """降级方案：返回基础元数据拆解"""
        print("⚠️ 降级使用基础元数据拆解")
        return {
            "summary": {"style": "未知", "topic": "视频剪辑", "tone": "平衡"},
            "disassembly": [
                {"start": 0.0, "end": 10.0, "content": "视频开头段落", "visuals": "基础视觉层", "action": "常规动作"}
            ],
            "key_elements": ["主画面"]
        }

if __name__ == "__main__":
    if len(sys.argv) > 1:
        v_path = sys.argv[1]
        dis = VideoDisassembler()
        res = dis.disassemble(v_path)
        print(json.dumps(res, indent=2, ensure_ascii=False))
