import json
import os

draft_path = r'D:\Program Files (x86)\JianyingPro Drafts\[途星]_SiliconFlow_ASR_Test_Final\draft_content.json'

def audit():
    if not os.path.exists(draft_path):
        print(f"Draft not found: {draft_path}")
        return

    with open(draft_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    print(f"=== Draft Virtual Audit: {os.path.basename(os.path.dirname(draft_path))} ===")
    print(f"Duration: {data['duration'] / 1000000:.2f}s")
    print(f"Canvas: {data['canvas_config']['width']}x{data['canvas_config']['height']} ({data['canvas_config']['ratio']})")
    
    tracks = data['tracks']
    print(f"Total Tracks: {len(tracks)}")
    
    for i, track in enumerate(tracks):
        t_type = track['type']
        segments = track['segments']
        print(f"\nTrack {i} [{t_type}]: {len(segments)} segments")
        
        if segments:
            # Check for overlaps
            last_end = 0
            overlaps = 0
            for j, seg in enumerate(segments):
                start = seg['target_timerange']['start']
                duration = seg['target_timerange']['duration']
                end = start + duration
                
                if start < last_end:
                    overlaps += 1
                
                # Check for big gaps
                if start > last_end + 100000: # 0.1s gap
                    pass # Some gaps are okay between segments if ASR detected silence
                    
                last_end = end
            
            if overlaps:
                print(f"  [WARNING] Found {overlaps} overlaps in this track!")
            else:
                print(f"  [OK] No overlaps found.")
            
            # Type specific checks
            if t_type == 'text':
                texts = []
                for seg in segments:
                    # Resolve material
                    mat_id = seg['material_id']
                    content = ""
                    for mat in data['materials']['texts']:
                        if mat['id'] == mat_id:
                            try:
                                content_json = json.loads(mat['content'])
                                content = content_json.get('text', '')
                            except:
                                content = mat.get('content', '')
                            break
                    texts.append(content)
                
                print(f"  Subtitle Preview (first 3): {texts[:3]}")
                print(f"  Timeline Coverage: {segments[0]['target_timerange']['start']/1000000:.2f}s -> {segments[-1]['target_timerange']['start']/1000000 + segments[-1]['target_timerange']['duration']/1000000:.2f}s")

if __name__ == "__main__":
    audit()
