import sys
import os
import cv2
import numpy as np
import base64
from pathlib import Path
from .celery_app import celery_app
from .config import PROJECT_ROOT

# Ensure project root is in path to import original scripts
sys.path.append(str(PROJECT_ROOT))

# Lazy Global Models
seg_model = None
jaundice_model = None
skin_model = None

def load_models():
    """Loads models once per worker process."""
    global seg_model, jaundice_model, skin_model
    
    if seg_model is None:
        try:
            from segformer_utils import SegFormerWrapper
            print("Loading SegFormer...")
            seg_model = SegFormerWrapper()
        except Exception as e:
            print(f"Failed to load SegFormer: {e}")
            
    if jaundice_model is None:
        try:
            from inference import predict_frame
            # predict_frame loads model internally on first call
            # We just need reference to the function or pre-warm it
            print("Warming Jaundice Model...")
            jaundice_model = predict_frame # Function reference
        except Exception as e:
            print(f"Failed to load Jaundice Logic: {e}")

    if skin_model is None:
        try:
            from inference_skin import predict_skin_disease
            print("Warming Skin Model...")
            skin_model = predict_skin_disease # Function reference
        except Exception as e:
            print(f"Failed to load Skin Logic: {e}")
            
@celery_app.task(bind=True)
def predict_task(self, image_data_b64, mode):
    load_models()
    
    # Decode Image
    try:
        if "," in image_data_b64:
            image_data_b64 = image_data_b64.split(",")[1]
        
        nparr = np.frombuffer(base64.b64decode(image_data_b64), np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if frame is None:
            return {"status": "error", "error": "Invalid Image"}
            
    except Exception as e:
        return {"status": "error", "error": str(e)}

    # Logic from webcam_app.py (Simplified for API)
    result = {"status": "success", "mode": mode}
    
    h, w = frame.shape[:2]
    
    # 1. Segmentation (Needed for Jaundice)
    if mode in ["JAUNDICE_BODY", "JAUNDICE_EYE", "SKIN_DISEASE"]:
        # Optimization: Downscale for SegFormer
        INFERENCE_WIDTH = 480
        scale = INFERENCE_WIDTH / w
        if scale < 1.0:
            small_frame = cv2.resize(frame, (0,0), fx=scale, fy=scale)
        else:
            small_frame = frame
            
        mask_small = seg_model.predict(small_frame)
        mask = cv2.resize(mask_small, (w, h), interpolation=cv2.INTER_NEAREST)
        
        # Skin Mask
        skin_mask = seg_model.get_skin_mask(mask)
        
        # --- ENCODE MASK FOR FRONTEND ---
        # We can return the mask as base64 to overlay in frontend
        # Or just return bbox coordinates. Let's return coords + prediction.
        
        if mode == "JAUNDICE_BODY":
             # Detect Jaundice on Body Skin
             masked_roi = cv2.bitwise_and(frame, frame, mask=skin_mask)
             if cv2.countNonZero(skin_mask) > 100:
                 # Crop bounding box of skin
                 y, x = np.where(skin_mask > 0)
                 y0, y1, x0, x1 = y.min(), y.max(), x.min(), x.max()
                 crop = masked_roi[y0:y1, x0:x1]
                 
                 label, conf = jaundice_model(crop)
                 result.update({"label": label, "confidence": conf, "bbox": [int(x0), int(y0), int(x1), int(y1)]})
             else:
                 result.update({"label": "No Skin", "confidence": 0.0})

        elif mode == "JAUNDICE_EYE":
            eyes = seg_model.get_eye_rois(mask, frame)
            found_eyes = []
            for crop, name, (x1, y1, x2, y2) in eyes:
                from inference_sclera import predict_sclera_jaundice
                # Need skin crop too
                label, conf = predict_sclera_jaundice(frame, crop) # frame acts as skin fallback if needed
                found_eyes.append({
                    "name": name, 
                    "label": label, 
                    "confidence": conf,
                    "bbox": [x1, y1, x2, y2]
                })
            result["eyes"] = found_eyes
            
        elif mode == "SKIN_DISEASE":
             # Detect on Skin
             if cv2.countNonZero(skin_mask) > 100:
                 y, x = np.where(skin_mask > 0)
                 y0, y1, x0, x1 = y.min(), y.max(), x.min(), x.max()
                 masked_roi = cv2.bitwise_and(frame, frame, mask=skin_mask)
                 crop = masked_roi[y0:y1, x0:x1]
                 
                 label, conf = skin_model(crop)
                 result.update({"label": label, "confidence": float(conf), "bbox": [int(x0), int(y0), int(x1), int(y1)]})
             else:
                 result.update({"label": "No Skin", "confidence": 0.0})

    return result
