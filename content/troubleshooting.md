# Troubleshooting and FAQ

Match the symptom to the stage that produced it. DeepTAN uses a Rust executable for graph construction, a Python package for base models, and repository scripts for context-specific fine-tuning. Each expects a different set of input files.

## Which version am I running?

Record the installed distribution, the source revision and the selected executable from the shell in which you run DeepTAN.

```bash
python -m pip show deeptan-network
python -m pip check
git rev-parse HEAD
command -v mi2graph
mi2graph --version
```

The PyPI distribution in these guides is `deeptan-network==0.1.1`. Its import name is `deeptan`, and the wheel's internal `deeptan.__version__` still reads `0.1.0`. At the documented source revision, the Rust manifest declares `0.3.0` while the compiled CLI prints `0.2.0`. Use the distribution metadata and Git commit when reporting a reproducibility issue. [Installation](installation.html) · [Rust manifest](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/mi2graph/Cargo.toml) · [CLI version string](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/mi2graph/src/main.rs)

## Why does installation fail at pyg-lib or torch-scatter?

An unavailable wheel or an `undefined symbol` error on import usually points to the active Python, PyTorch and compiled graph extensions. Check the actual interpreter and PyTorch build in the affected shell.

```bash
python -c "import sys, torch; print(sys.executable, sys.version); print(torch.__version__, torch.version.cuda, torch.cuda.is_available())"
```

Install the PyG extension wheels for that exact PyTorch and CUDA build. The installation guide provides a Linux x86-64, Python 3.11 and PyTorch 2.7.0 CUDA 12.8 sequence, including a GPU scatter test. If only `mi2graph` is missing, build it with Cargo from the checkout and check that Cargo's binary directory is on your shell path. [Installation and environment checks](installation.html)

## Where are the pretrained model and the bulk predictors?

The public checkout supplies tissue H5ADs, cell-population H5ADs and two bulk FT16 tables. For the pretraining inputs, the repository directs readers to the raw-data accessions in Supplemental Table 1. The prepared pretraining H5AD and model checkpoint are absent from the pinned tree. For context adaptation, provide your own compatible base checkpoint, its training guidance graph and its LitData feature metadata. To run an end-to-end example using the public software alone, the quick start trains a small base model from scratch. The two public bulk Parquets each contain `obs_names` and `FT16`. For trait prediction, supply accession-matched molecular predictors separately. [Data inventory](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data) · [Quick start](quickstart.html) · [Flowering-time case](case-studies.html)

## Why is the guidance graph empty or unexpectedly large?

Inspect the saved array lengths. The cutoff logic in this Rust revision can print one more qualifying pair than it actually saves.

```python
import numpy as np

with np.load("work/demo/guide.npz") as graph:
    print("Retained features", len(graph["mat_feat_indices"]))
    print("Saved pairs", len(graph["mi_values"]))
```

For an empty or failed build, confirm that the training matrix has more than 10 observations, multiple varying molecular features and finite values. The smallest window must round to at least two observations and both increments to at least one. Check the rounded window and step sizes against the number of **training** observations before choosing ratios for a small cohort. A high `--thremi` can eliminate nearly all feature pairs. If increasing `--threcv` leaves the feature count unchanged, specify `--nfeat 0` to activate the CV threshold. With a positive `--nfeat`, the program instead selects the highest-ranked features up to that cap. If the optional `--chksim` pass fails at an `Option::unwrap()`, rerun under a fresh prefix without the redundancy pass. [Graph settings and size checks](guidance-graph.html)

## Why is LitData looking for a missing Parquet or feature?

The graph loader recovers names from a companion Parquet. For `work/demo/guide.npz` it opens `work/demo/guide.parquet`. Produce both in the same graph build using a **fresh, extensionless output prefix**. If an existing output name was reused, the writer may add different timestamps to the two files. Pairing files from different runs can assign scores to the wrong genes.

Validation and test matrices must include every feature retained by the training graph, with exactly matching names. To diagnose a `ColumnNotFoundError`, compare Parquet schemas locally. This check reports the number of missing columns per split.

```python
import polars as pl

required = set(pl.read_parquet_schema("work/demo/guide.parquet"))
for split in ("val", "tst"):
    received = set(pl.read_parquet_schema(f"work/demo/{split}.parquet"))
    print(split, "missing columns", len(required - received))
```

Resolve differing gene or assay identifiers in the measurement tables and regenerate the affected artifacts. A truly unmeasured feature and a measured zero have distinct biological interpretations. Choose how to represent missing assays before training. [Input formats](input-formats.html) · [Build LitData](litdata.html)

## Why do labels fail to match or class weights look wrong?

Use a unique string `obs_names` in each molecular table. Use matching IDs under `bc` for base classification targets, followed by one numeric one-hot column per class. Preserve class order. Check barcode suffixes, missing rows and duplicate IDs before optimization. With public seedling data, the annotation is named `CellType` and the stored values include the `seedling_` prefix.

During classification the weight helper explicitly excludes `bc` and replaces the last column's count with the mean count. The package's annotation helpers add a final `ct_unknown` column. Another class with zero training support can produce unusable weights. The fit-time class weights also use all rows in the cached label table. For training-only frequency estimates, serialize the full labels onto the graphs and restrict the cached weighting table to training IDs as shown in the LitData guide. For a continuous target, supply a numeric column and select regression with `deeptan-fit --ir`. [Target validation](input-formats.html) · [Class-weight preparation](litdata.html)

## Why do several bulk samples receive the same target?

If the matcher stops with `AttributeRemovedError` for `with_row_count`, install the documented Polars 1.x range in the active environment. [Installation](installation.html)

Run01 matches the molecular and phenotype tables on a parsed accession key. The default uses the final underscore-delimited segment and averages multiple phenotype records per key. If your key is the entire observation ID, set `data.ecotype_regex` to `'^(.+)$'` in the Run01 YAML and pass it with `--config`. For repeated measurements, verify the intended biological mapping and group splits by that key. [Bulk input and configuration example](finetuning.html) · [Matching implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Bulk_DeepTAN_finetune/src/Run01_build_Bulk_DeepTAN_LitData.py)

## Which LitData path should I pass?

| Operation | Expected path in the quick start | What to check |
| --- | --- | --- |
| `deeptan-fit --data` | `work/demo/litdata` | The parent contains `trn/`, `val/`, `tst/` and `others2save.pkl`. |
| `predict(..., litdata_dir=...)` | `work/demo/litdata/tst` | The selected split has its chunk index. Its parent supplies `others2save.pkl` and `label_onehot.parquet`. |
| Context-specific network extraction | The selected Run01 context cache | Match its feature vocabulary, base checkpoint and Run02 checkpoint to the chosen context. |

If the cache has only a test split, check whether it was built with `--onlytest`. For training, run the full optimizer in a fresh directory. If an expected observation is missing, inspect its ID and check that it retained usable molecular features after graph filtering. [Verify optimized splits](litdata.html) · [Fine-tuning](finetuning.html)

## Why does CPU training stop in the pin-memory thread?

The 0.1.1 base, tissue and cell training loaders request pinned memory explicitly. If PyTorch raises a device or pinned-memory allocator error at the first CPU batch, use the CPU launcher in the training guide. It switches off pinning on the training loader during that run. For tiny datasets also choose a batch size that yields at least one full training batch. [CPU training commands](training.html#train-with-the-cpu-build)

## Why does deeptan-predict fail with map_location or save_h5?

In the 0.1.1 wrapper, argparse registers `maplocation` and the call reads `map_location`. It also supplies a `save_h5` keyword absent from the Python function. For a base checkpoint, call `deeptan.graph.recon.predict` directly with `model_ckpt_path`, `litdata_dir`, `output_path`, `map_location` and `batch_size`. Give the output a parent directory and a fresh filename, for example `work/demo/results/test.h5`. Tissue, cell and bulk fine-tuning checkpoints use their context-specific scripts. [Working prediction example](prediction.html) · [Published wrapper source](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/cli/deeptan_predict.py)

## Which output is the biological quantity I want?

For scalar molecular measurements, use `batch_*/node_recon_all` in a base-model HDF5 export and look up the feature index in `metadata/dict_node_names`. The `node_recon` dataset holds latent node vectors. For a phenotype or class, use `batch_*/labels` and match `obs_name` to measured outcomes. The exporter writes logits for classification. For a bulk fine-tuned model, `test_label_regression_predictions.csv` contains the observed and estimated continuous trait on the input target scale. If the response was `log1p(FT16)`, apply `expm1` to both columns before calculating errors on the original FT16 scale. [Reading prediction files](prediction.html) · [Bulk application](case-studies.html)

For gene associations, the Rust graph reports dependence in training measurements. The context-specific edge tables instead report signed similarities of learned gene embeddings before and after adaptation. Trace an association back to its source table when reporting a biological result. [Guidance graph](guidance-graph.html) · [Network readouts](networks.html)
