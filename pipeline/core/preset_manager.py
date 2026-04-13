import json
import os

def load_preset(preset_name="yanlv_preset"):
    current_dir = os.path.dirname(os.path.abspath(__file__))
    preset_path = os.path.join(current_dir, "..", "presets", f"{preset_name}.json")
    preset_path = os.path.abspath(preset_path)
    
    with open(preset_path, "r", encoding="utf-8") as f:
        return json.load(f)
