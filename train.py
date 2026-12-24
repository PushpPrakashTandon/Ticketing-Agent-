"""
train.py - Training script for the Incident Response Agent.

Steps:
1. Load and inspect the real IT ticket CSV dataset.
2. Drop missing values, drop duplicates, and clean text.
3. Split into stratified 80% train and 20% test sets (random_state=42).
4. Compare Logistic Regression, Linear SVM, and Naive Bayes using
   5-fold cross-validation on the training set only (scored by macro F1).
5. Run light hyperparameter tuning on the best model.
6. Calibrate probabilities so the model gives reliable confidence scores.
7. Evaluate once on the test set and save confusion_matrix.png.
8. Save the final calibrated model as model.joblib.
"""

import os
import re
import sys

# Ensure matplotlib can write its cache file even in restricted environments.
os.environ.setdefault("MPLCONFIGDIR", "/tmp/matplotlib")

import joblib
import matplotlib
matplotlib.use("Agg")  # Use non-interactive backend to save PNG without a GUI.
import matplotlib.pyplot as plt
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    ConfusionMatrixDisplay,
    accuracy_score,
    classification_report,
    f1_score,
)
from sklearn.model_selection import GridSearchCV, StratifiedKFold, cross_val_score
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

# File paths
DATA_PATH = os.path.join("data", "all_tickets_processed_improved_v3.csv")
MODEL_PATH = "model.joblib"
CONFUSION_MATRIX_PATH = "confusion_matrix.png"
RANDOM_STATE = 42


def clean_text(text: str) -> str:
    """Keep text preprocessing consistent with the dataset and agent.py."""
    text = str(text).lower()
    # Keep only lowercase letters and spaces (dataset has no digits/punctuation).
    text = re.sub(r"[^a-z\s]", " ", text)
    # Collapse multiple spaces into one.
    text = re.sub(r"\s+", " ", text).strip()
    return text


def load_and_clean_data(path: str) -> pd.DataFrame:
    """Load the CSV, inspect it, remove nulls/duplicates, and clean text."""
    if not os.path.exists(path):
        print(f"ERROR: Dataset file not found at '{path}'.")
        print("Please download 'all_tickets_processed_improved_v3.csv' and place it in data/.")
        sys.exit(1)

    df = pd.read_csv(path)
    print("=== Dataset Inspection ===")
    print(f"Original shape: {df.shape}")
    print(f"Columns: {list(df.columns)}")
    print(f"Missing values:\n{df.isnull().sum().to_string()}")

    # Check required columns exist.
    required_cols = {"Document", "Topic_group"}
    if not required_cols.issubset(df.columns):
        print(f"ERROR: Expected columns {required_cols}, found {set(df.columns)}.")
        sys.exit(1)

    # Drop rows with missing text or label.
    df = df.dropna(subset=["Document", "Topic_group"]).copy()

    # Clean text consistently (the CSV is mostly cleaned already).
    df["Document"] = df["Document"].apply(clean_text)
    df["Topic_group"] = df["Topic_group"].astype(str).str.strip()

    # Remove empty rows after cleaning.
    df = df[df["Document"] != ""]

    # Drop duplicate rows and duplicate ticket texts.
    before_dedup = len(df)
    df = df.drop_duplicates().drop_duplicates(subset=["Document"]).reset_index(drop=True)
    print(f"Duplicates removed: {before_dedup - len(df)}")
    print(f"Final shape: {df.shape}")

    print("\n=== Class Distribution (Imbalanced) ===")
    counts = df["Topic_group"].value_counts()
    for label, count in counts.items():
        pct = 100 * count / len(df)
        print(f"  {label:<24s}: {count:5d} ({pct:5.2f}%)")

    return df


def build_pipeline(classifier) -> Pipeline:
    """Create a TF-IDF (unigrams + bigrams) + classifier pipeline."""
    return Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    min_df=2,
                    max_features=50000,
                    sublinear_tf=True,
                ),
            ),
            ("clf", classifier),
        ]
    )


def save_confusion_matrix(y_test, y_pred, labels, output_path: str) -> None:
    """Plot and save a readable confusion matrix image."""
    fig, ax = plt.subplots(figsize=(10, 8))
    disp = ConfusionMatrixDisplay.from_predictions(
        y_test,
        y_pred,
        labels=labels,
        xticks_rotation=45,
        cmap="Blues",
        colorbar=True,
        ax=ax,
    )
    ax.set_title("Incident Response Agent - Test Set Confusion Matrix", fontsize=13)
    plt.setp(ax.get_xticklabels(), ha="right")
    plt.tight_layout()
    fig.savefig(output_path, dpi=150)
    plt.close(fig)
    print(f"Saved confusion matrix to: {output_path}")


def main() -> None:
    # 1. Load and clean data
    df = load_and_clean_data(DATA_PATH)
    X = df["Document"]
    y = df["Topic_group"]

    # 2. Stratified 80/20 split (keeps class proportions the same in both sets)
    from sklearn.model_selection import train_test_split

    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=RANDOM_STATE,
        stratify=y,
    )
    print(f"\n=== Train/Test Split ===")
    print(f"Training samples: {len(X_train)}")
    print(f"Testing samples : {len(X_test)}")

    # 3. Compare three classic text classifiers on the training set only
    models = {
        "Logistic Regression": LogisticRegression(
            max_iter=1000,
            class_weight="balanced",
            random_state=RANDOM_STATE,
        ),
        "Linear SVM": LinearSVC(
            class_weight="balanced",
            random_state=RANDOM_STATE,
        ),
        # MultinomialNB does not support class_weight.
        "Naive Bayes": MultinomialNB(),
    }

    param_grids = {
        "Logistic Regression": {
            "tfidf__min_df": [2, 3],
            "clf__C": [0.5, 1.0, 2.0, 4.0],
        },
        "Linear SVM": {
            "tfidf__min_df": [2, 3],
            "clf__C": [0.1, 0.25, 0.5, 1.0],
        },
        "Naive Bayes": {
            "tfidf__min_df": [2, 3],
            "clf__alpha": [0.1, 0.3, 0.5, 1.0],
        },
    }

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)

    print("\n=== 5-Fold Cross-Validation on Training Set (Macro F1) ===")
    cv_results = {}
    for name, clf in models.items():
        pipe = build_pipeline(clf)
        scores = cross_val_score(
            pipe, X_train, y_train, cv=cv, scoring="f1_macro", n_jobs=-1
        )
        cv_results[name] = (scores.mean(), scores.std())
        print(f"  {name:<20s}: mean={scores.mean():.4f}, std={scores.std():.4f}")

    best_name = max(cv_results, key=lambda name: cv_results[name][0])
    print(f"\nBest model from CV: {best_name} (macro F1 = {cv_results[best_name][0]:.4f})")

    # 4. Light hyperparameter tuning on the best model (training set only)
    print(f"\n=== Light Hyperparameter Tuning: {best_name} ===")
    best_base_pipeline = build_pipeline(models[best_name])
    grid = GridSearchCV(
        best_base_pipeline,
        param_grid=param_grids[best_name],
        cv=3,
        scoring="f1_macro",
        n_jobs=-1,
    )
    grid.fit(X_train, y_train)
    print(f"Best params  : {grid.best_params_}")
    print(f"Best CV score: {grid.best_score_:.4f} (3-fold macro F1)")

    # 5. Calibrate probabilities so predict_proba() returns reliable confidence scores.
    #    (LinearSVC does not have predict_proba natively, so calibration also enables it.)
    print("\n=== Calibrating Probabilities (Sigmoid / Platt Scaling, 5-Fold) ===")
    calibrated_model = CalibratedClassifierCV(
        estimator=grid.best_estimator_,
        method="sigmoid",
        cv=5,
    )
    calibrated_model.fit(X_train, y_train)

    # 6. Final evaluation ONCE on the held-out test set
    print("\n=== Final Test Set Evaluation (Run Once) ===")
    y_pred = calibrated_model.predict(X_test)
    acc = accuracy_score(y_test, y_pred)
    macro_f1 = f1_score(y_test, y_pred, average="macro")

    print(f"Test Accuracy : {acc:.4f} ({acc * 100:.2f}%)")
    print(f"Test Macro F1 : {macro_f1:.4f}")
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, digits=4))

    labels = sorted(y.unique())
    save_confusion_matrix(y_test, y_pred, labels, CONFUSION_MATRIX_PATH)

    # 7. Save the trained calibrated model
    joblib.dump(calibrated_model, MODEL_PATH)
    print(f"Saved calibrated model to: {MODEL_PATH}")


if __name__ == "__main__":
    main()
