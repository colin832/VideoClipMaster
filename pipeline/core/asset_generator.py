import os
import sys
import json
import time
from pathlib import Path

# Add project root and skill libs to path
project_root = Path(__file__).parent.parent.parent
skill_root = project_root / ".agent" / "skills" / "antigravity-api-skill"
sys.path.append(str(skill_root / "libs"))
sys.path.append(str(skill_root / "scripts"))

try:
    from api_client import AntigravityClient
except ImportError:
    # Attempt to find it in the global skill path if project-local fails
    global_skill_root = Path(r"C:\Users\56701\.gemini\antigravity\skills\antigravity-api-skill")
    sys.path.append(str(global_skill_root / "libs"))
    from api_client import AntigravityClient

class AssetGenerator:
    """
    Multimodal Asset Engine powered by MiniMax 2.7 Highspeed.
    Responsible for generating stickers, SFX, and B-roll descriptions.
    """
    def __init__(self, model="gemini-3.1-flash-image"):
        self.client = AntigravityClient()
        self.model = model
        self.asset_dir = project_root / "generated_assets"
        self.asset_dir.mkdir(exist_ok=True)
        self.stickers_dir = self.asset_dir / "stickers"
        self.stickers_dir.mkdir(exist_ok=True)
        self.sfx_dir = self.asset_dir / "sfx"
        self.sfx_dir.mkdir(exist_ok=True)

    def generate_sticker(self, keyword, style="cyberpunk/neon", ratio="1:1"):
        """
        Generates a transparent sticker for a given keyword.
        """
        prompt = f"A high-quality, professional sticker design of '{keyword}'. {style} style, isolated on white background (to be keyed out), clean edges, vector art, 4k resolution."
        print(f"[*] Generating sticker for: {keyword}...")
        
        # Call the image generation API
        # AntigravityClient.generate_image returns choice with URL or base64
        res = self.client.generate_image(prompt, size=ratio)
        
        if not res or "choices" not in res:
            print(f"[-] Failed to generate sticker for {keyword}")
            return None

        content = res["choices"][0].get("message", {}).get("content", "")
        # The logic here mirrors the generate_image.py script to extract the actual file
        # For simulation, we'll assume it saves to a predictable path or return the first match
        return self._extract_and_save_image(content, f"sticker_{keyword}_{int(time.time())}", self.stickers_dir)

    def generate_sfx_description(self, context_text):
        """
        Uses MiniMax 2.7 Highspeed to determine the best SFX for a moment.
        """
        prompt = f"Given this speech segment: '{context_text}', what short sound effect (SFX) would enhance it? Return only the SFX description in one line, e.g., 'Digital notification bing' or 'Gavel strike'."
        
        messages = [{"role": "user", "content": prompt}]
        # Calling chat_completion with MiniMax 2.7 Highspeed (mimicked via agent choice logic)
        response = self.client.chat_completion(messages, model="gemini-3-flash")
        
        # Capture streaming response into a single string
        full_text = ""
        for chunk in response:
            try:
                line = chunk.decode('utf-8').strip()
                if line.startswith('data: '):
                    data = json.loads(line[6:])
                    delta = data['choices'][0]['delta'].get('content', '')
                    full_text += delta
            except:
                continue
        
        return full_text.strip()

    def _extract_and_save_image(self, content, filename_base, output_dir):
        """
        Helper to extract image data from AI response and save to file.
        """
        import re
        import base64
        import requests

        # 1. Base64 Check (Stickers are often provided as data URIs)
        b64_matches = re.findall(r"data:image\/[a-zA-Z]+;base64,([a-zA-Z0-9+/=]+)", content)
        if b64_matches:
            try:
                img_data = base64.b64decode(b64_matches[0])
                save_path = output_dir / f"{filename_base}.png"
                save_path.write_bytes(img_data)
                return str(save_path)
            except Exception as e:
                print(f"[-] Base64 decode error: {e}")

        # 2. URL Check
        urls = re.findall(r"http[s]?://(?:[a-zA-Z]|[0-9]|[$-_@.&+]|[!*\\(\\),]|(?:%[0-9a-fA-F][0-9a-fA-F]))+", content)
        if urls:
            try:
                resp = requests.get(urls[0], timeout=30)
                if resp.status_code == 200:
                    save_path = output_dir / f"{filename_base}.png"
                    save_path.write_bytes(resp.content)
                    return str(save_path)
            except Exception as e:
                print(f"[-] URL download error: {e}")

        return None

if __name__ == "__main__":
    # Test Run
    gen = AssetGenerator()
    # test_sticker = gen.generate_sticker("lawyer gavel")
    # print(f"Result: {test_sticker}")
    sfx = gen.generate_sfx_description("被告人，请陈述事实")
    print(f"Suggested SFX: {sfx}")
