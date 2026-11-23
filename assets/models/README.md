# Local FaceMesh models

TensorFlow.js graph models used by ml5.js FaceMesh 1.2.1 (`runtime: tfjs`, `refineLandmarks: false`).

- `face-detector`: MediaPipe face detection, short range, version 1. https://www.kaggle.com/models/mediapipe/face-detection/tfJs/short/1
- `face-mesh`: MediaPipe face landmarks detection, face mesh, version 1. https://www.kaggle.com/models/mediapipe/face-landmarks-detection/tfJs/face-mesh/1

Keep each model.json with its referenced group1-shard1of1.bin. The files are served by the same origin; camera frames stay in the browser. Apache 2.0 license: see LICENSE.
