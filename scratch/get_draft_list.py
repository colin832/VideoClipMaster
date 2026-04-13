import os
import json

drafts_root = r"D:\Program Files (x86)\JianyingPro Drafts"
output_file = r"f:\CLAUDE CODE\VideoClipMaster\scratch\draft_list.txt"

files = os.listdir(drafts_root)
with open(output_file, "w", encoding="utf-8") as f:
    for name in files:
        f.write(name + "\n")

print(f"Draft list written to {output_file}")
