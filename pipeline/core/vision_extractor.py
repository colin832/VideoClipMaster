import os
import cv2
import numpy as np

def extract_from_cover(draft_dir):
    """
    使用纯本地 OpenCV 视觉技术从草稿封面图中提取字幕的大致位置与颜色特征。
    作为高版本剪映 e5Bav8bJ 动态加密且无备用明文时的终极降维提取方案。
    """
    cover_path = os.path.join(draft_dir, "draft_cover.jpg")
    
    if not os.path.exists(cover_path):
        # 常见命名回退
        fallback_covers = [f for f in os.listdir(draft_dir) if f.endswith('封面.jpg') or f.endswith('cover.jpg')]
        if fallback_covers:
            cover_path = os.path.join(draft_dir, fallback_covers[0])
        else:
            print("⚠️ 未找到封面图，视觉分析失败，将使用绝对默认骨架。")
            return _get_default_dna()

    try:
        print(f"👁️ 触发机器视觉(CV)侧链提取: {os.path.basename(cover_path)}")
        # 解决中文路径读取问题
        img = cv2.imdecode(np.fromfile(cover_path, dtype=np.uint8), -1)
        if img is None:
            return _get_default_dna()
            
        h, w, _ = img.shape
        
        # 1. 区域限制：通常字幕位于画面中间偏下 (下半部分)
        roi_top = int(h * 0.5)
        roi_bottom = int(h * 0.95)
        roi = img[roi_top:roi_bottom, :]
        
        # 2. 图像预处理与文字区域边缘检测
        gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
        # 形态学梯度增强文字边缘
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
        grad = cv2.morphologyEx(gray, cv2.MORPH_GRADIENT, kernel)
        
        _, thresh = cv2.threshold(grad, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
        
        # 膨胀连接字符
        kernel_dilate = cv2.getStructuringElement(cv2.MORPH_RECT, (15, 5))
        thresh = cv2.dilate(thresh, kernel_dilate, iterations=2)
        
        # 寻找轮廓
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        # 选出最像字幕的轮廓（又宽又扁，位于中间）
        best_contour = None
        max_score = -1
        target_y, target_x = 0, 0
        
        for cnt in contours:
            x, y, w_cnt, h_cnt = cv2.boundingRect(cnt)
            aspect_ratio = w_cnt / float(h_cnt) if h_cnt > 0 else 0
            # 滤除太小或太细的噪点
            if w_cnt > 50 and h_cnt > 15 and aspect_ratio > 1.5:
                # 距离中心的偏移 (越居中分越高)
                center_dist = abs((x + w_cnt/2) - w/2)
                score = w_cnt * h_cnt - (center_dist * 5)
                if score > max_score:
                    max_score = score
                    best_contour = cnt
                    target_y = y + h_cnt/2 + roi_top # 映射回原图
                    target_x = x + w_cnt/2
        
        # 如果未识别到明显文字区，使用默认位置
        if max_score == -1:
            jy_y = -0.75 # 剪映引擎坐标 (0是中心，1是顶部，-1是底部)
            main_color = "#FFFFFF"
        else:
            # 将物理 Y 坐标转化为剪映画布域坐标 (-1.0 到 1.0)
            jy_y = 1.0 - (target_y / (h / 2.0))
            
            # 提取该区域的主色调 (Font Color)
            x, y, w_cnt, h_cnt = cv2.boundingRect(best_contour)
            # 取矩形中间区域，避开描边
            cx_start = int(x + w_cnt*0.3)
            cx_end = int(x + w_cnt*0.7)
            cy_start = int(y + h_cnt*0.3)
            cy_end = int(y + h_cnt*0.7)
            
            if cx_end > cx_start and cy_end > cy_start:
                text_roi = roi[cy_start:cy_end, cx_start:cx_end]
                # 转换为 HSV 计算平均亮度，直接提取 RGB 中位数
                median_bgr = np.median(text_roi, axis=(0, 1))
                main_color = f"#{int(median_bgr[2]):02x}{int(median_bgr[1]):02x}{int(median_bgr[0]):02x}"
            else:
                main_color = "#FFFFFF"

        print(f"✅ OpenCV 视觉侦测完毕 -> 推算中心位 Y: {jy_y:.3f}, 主色标: {main_color}")
        return _build_analysis(jy_y, main_color, w, h)
        
    except Exception as e:
        print(f"⚠️ 机器视觉执行异常: {e}")
        return _get_default_dna()
        
def _build_analysis(jy_y, color, width=1080, height=1920):
    return {
        "resolution": {"width": width, "height": height},
        "fps": 30,
        "duration_us": 60000000,
        "source_draft": "VISION_EXTRACTED_FALLBACK",
        "text_styles": [{
            "id": "AIGC_CV_STYLE",
            "type": "text",
            "content": "AI 视觉推断字幕",
            "role": "subtitle_body",
            "style": {
                "font_color": color,
                "position": {"x": 0.0, "y": jy_y},
                "font_size": 18,
                "stroke_color": "#000000" if color != "#000000" else "#FFFFFF",
                "stroke_width": 0.05
            }
        }],
        "tracks": [],
        "audio_tracks": [],
        "sticker_tracks": [],
        "transitions": []
    }

def _get_default_dna():
    return _build_analysis(-0.75, "#FFFFFF")

if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:
        res = extract_from_cover(sys.argv[1])
        print(res)
