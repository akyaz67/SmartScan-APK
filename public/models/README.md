# SmartScan local scan models

Run `OPENBLAS_NUM_THREADS=1 python tests/train_scan_onnx.py` from the repository root to retrain with NumPy, scikit-learn 1.8.0, ONNX 1.17 and protobuf 5. No user files or pretrained weights are used. Each network uses 40,000 synthetic patches (including validation) and 2,000 separate test patches. The training run was capped at 60 epochs.

- paper-v1 estimates paper brightness from a 7 × 7 neighbourhood of tile highlights. The synthetic test mean absolute error was 0.0266 on a 0–1 scale.
- stroke-v1 predicts a brightness correction from a 3 × 3 patch of blurred and noisy synthetic strokes. The synthetic test mean absolute error was 0.0211 on a 0–1 scale.

The app bounds brightness changes and preserves the source during editing. The filter targets printed pages. Photographs, stamps, faint handwriting and coloured paper may change. Check the source before exporting. Synthetic error rates do not measure real-world OCR accuracy.

The locally hosted runtime files come from the onnxruntime-web 1.20.1 npm distribution. See ../vendor/ort-1.20.1/LICENSE.txt.
