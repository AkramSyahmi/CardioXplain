"""Check the saved model against the saved results. It never trains and changes no file.

Run from the backend folder:  venv\\Scripts\\python ml\\check_model.py   (needs ml/data/cardio_train.csv, see README)
"""
import json
import tempfile
from pathlib import Path

import pandas as pd
from sklearn.metrics import brier_score_loss
from sklearn.model_selection import train_test_split
from xgboost import XGBClassifier

from features import FEATURES, TARGET
from train_model import OUTPUT_DIR, RANDOM_STATE, evaluate, load_and_clean

df, _ = load_and_clean()
_, X_test, _, y_test = train_test_split(df[FEATURES], df[TARGET], test_size=0.2, stratify=df[TARGET], random_state=RANDOM_STATE)
model = XGBClassifier()
model.load_model(OUTPUT_DIR / "model.json")
with tempfile.TemporaryDirectory() as figures:
    metrics = evaluate(model, X_test, y_test, Path(figures))
print("Same as metrics.json:", metrics == json.loads((OUTPUT_DIR / "metrics.json").read_text()))
print(f"Accuracy {metrics['accuracy']}, AUC {metrics['auc']}, {metrics['test_rows']} unseen people")

# Calibration: of the people with an estimate of about 45%, did about 45% have the disease?
scores = pd.Series(model.predict_proba(X_test)[:, 1])
groups = pd.DataFrame({"estimate": scores, "actual": y_test.to_numpy()}).groupby((scores * 10).astype(int).clip(0, 9) * 10)
print("\n" + groups.agg(people=("estimate", "size"), estimate=("estimate", "mean"), actual=("actual", "mean")).round(3).to_string())
print(f"\nBrier score {brier_score_loss(y_test, scores):.4f} (0 is perfect, 0.25 is a coin flip)")
