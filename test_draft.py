import json
import sys

draft_path = "F:/CLAUDE CODE/yanlvsucai/燕律_工程模板/draft_content.json"
try:
    with open(draft_path, "r", encoding="utf-8") as f:
        data = json.load(f)
        tracks = data.get("tracks", [])
        materials = data.get("materials", {})
        
        print(f"Total Tracks: {len(tracks)}")
        for t in tracks:
            print(f"- Type: {t.get('type')}, segments: {len(t.get('segments', []))}")
            
        print(f"\nMaterials:")
        for k, v in materials.items():
            if isinstance(v, list):
                print(f"- {k}: {len(v)} items")
            else:
                print(f"- {k}: {v}")
except Exception as e:
    print(f"Error: {e}")
