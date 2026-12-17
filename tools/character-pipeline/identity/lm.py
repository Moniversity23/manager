# Face landmarks (MediaPipe Face Landmarker, 478 points) for one image -> JSON (pixel x, y, rel z).
import os, sys, json
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions
img_path, out = sys.argv[1], sys.argv[2]
opts = vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path=os.environ.get('FACE_LANDMARKER', 'face_landmarker.task')), num_faces=1,
                                    output_facial_transformation_matrixes=True, min_face_detection_confidence=0.2, min_face_presence_confidence=0.2)
det = vision.FaceLandmarker.create_from_options(opts)
im = mp.Image.create_from_file(img_path)
r = det.detect(im)
if not r.face_landmarks:
    print('NO FACE'); sys.exit(1)
W, H = im.width, im.height
pts = [[p.x * W, p.y * H, p.z * W] for p in r.face_landmarks[0]]
json.dump({'w': W, 'h': H, 'pts': pts, 'mat': [list(map(float, row)) for row in r.facial_transformation_matrixes[0]] if r.facial_transformation_matrixes else None}, open(out, 'w'))
print('ok', len(pts))
