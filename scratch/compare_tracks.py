import json
import os

template_path = r'D:\Program Files (x86)\JianyingPro Drafts\燕律爆款模板'
generated_path = r'D:\Program Files (x86)\JianyingPro Drafts\[途星]_SiliconFlow_ASR_Repair_OK'

def inspect_tracks(path, label):
    content_file = os.path.join(path, 'template.json.bak')
    if not os.path.exists(content_file):
        content_file = os.path.join(path, 'draft_content.json')
    
    if not os.path.exists(content_file):
        print(f"[{label}] File not found: {content_file}")
        return

    with open(content_file, 'r', encoding='utf-8') as f:
        data = json.load(f)

    print(f"\n=== {label} Track Analysis ===")
    tracks = data.get('tracks', [])
    print(f"Total Tracks: {len(tracks)}")
    
    materials = data.get('materials', {})
    video_mats = {m['id']: m for m in materials.get('videos', [])}

    for i, track in enumerate(tracks):
        segments = track.get('segments', [])
        t_type = track.get('type')
        t_name = track.get('name', 'unnamed')
        
        print(f"Track {i} [{t_type}] ({t_name}): {len(segments)} segments")
        if segments:
            first_seg = segments[0]
            mat_id = first_seg.get('material_id')
            mat = video_mats.get(mat_id, {})
            p = mat.get('path', 'n/a')
            print(f"  First Mat: {os.path.basename(p)}")
            # Check for effects/masks
            refs = first_seg.get('extra_material_refs', [])
            print(f"  Extra Refs: {len(refs)}")

if __name__ == "__main__":
    inspect_tracks(template_path, "TEMPLATE")
    inspect_tracks(generated_path, "GENERATED")
