# Build a guidance graph

`mi2graph` converts a training measurement matrix into a weighted list of feature pairs. DeepTAN uses these pairs when assembling a graph for each observation. The learned gene associations are inferred later, after model fitting.

## From training measurements to feature pairs

1. The Rust executable ranks molecular features by their maximum coefficient of variation across the full training vector and sliding windows of sorted values.
2. For each retained pair, it estimates mutual information from binned measurements over the complete observations and windows, and keeps the largest normalized score (NMIC).
3. It ranks pairs by score, filters weak associations, and exports the surviving pairs and their measurements. Each pair is stored once. The indices identify feature endpoints and carry no regulatory direction.

Build the graph independently for each training fold. All samples in the input Parquet table contribute to feature selection and pair scoring. Validation and test observations later reuse the training vocabulary and guidance graph.

## Run the builder

Use the `mi2graph` executable from the repository version documented here. To install its command from a pinned repository checkout, run `cargo install --locked --path mi2graph` in the repository root, with a current Rust toolchain and Cargo's binary directory on your path.

Run the command below with the [quick-start](quickstart.html) measurement files.

```bash
mi2graph \
  --input work/demo/trn.parquet \
  --output work/demo/guide \
  --nfeat 32 \
  --thremi 0.05 \
  --threads 2
```

Supply an extensionless output prefix. A first run writes `work/demo/guide.npz` and `work/demo/guide.parquet`. Keep them together. The Python loader derives the companion filename from the NPZ path to recover the observation IDs and feature names. Use a fresh prefix for a new run. On a name collision the writer timestamps the two files independently.

## Choose graph parameters

| Parameter | Default | Effect |
| --- | --- | --- |
| `--input`, `-i` | Required | Training Parquet with `obs_names` followed by numeric molecular features. |
| `--output`, `-o` | Required | Output path prefix. |
| `--nfeat`, `-n` | 5000 | Retain up to this many highest-CV features before pair scoring. Set to 0 to use the CV threshold instead. |
| `--threcv` | 0.1 | With `--nfeat 0`, keep features whose maximum CV is at least this value. |
| `--chksim`, `-s` | Off | Enable an additional redundancy-removal pass before NMIC scoring. |
| `--threpcc` | 0.95 | With `--chksim`, compare maximum absolute Pearson correlation to this threshold. Strong anticorrelation also counts as similarity. |
| `--thremi` | 0.05 | Threshold used to select scored feature pairs for export. Raising it can reduce both edge count and the number of features represented. |
| `--minwin`, `--maxwin` | 0.33, 0.98 | Minimum and maximum window lengths as fractions of the training sample count. |
| `--stepwin`, `--stepsli` | 0.07, 0.07 | Window-size increment and sliding increment as fractions of the sample count. |
| `--threads`, `-t` | 0 | Auto-detect available parallelism and reserve one thread on hosts with more than two. A positive value caps the allocation. |

The builder requires more than 10 training observations. Choose `0 < minwin < maxwin < 1`. After multiplication by the observation count and rounding, the minimum window must include at least two observations and each step must be at least one. For a small pilot, the default ratios are a better starting point than the 0.01 window in the repository's large-data shell example.

The example leaves `--chksim` disabled. In this revision, remapping removed feature pairs can fail when their indices are absent from the retained feature map. If the optional pass exits with an `Option::unwrap()` error, rebuild under a new prefix with the flag omitted. For an analysis that requires redundancy filtering, apply a documented selection to training data upstream and carry that feature set into validation and test.

Pair scoring evaluates `F × (F − 1) / 2` pairs after feature filtering. At 5,000 features this is 12,497,500 pairs, before accounting for sliding windows. Use a modest feature cap to estimate wall time and memory, then choose the final setting with training and validation data. NMIC describes statistical dependence. Assigning biological direction or mechanism requires additional evidence.

## Inspect the exported graph

| Artifact | Content |
| --- | --- |
| `guide.npz: mi_values` | One NMIC score for each exported pair, sorted in descending order. |
| `guide.npz: feat_pairs` | Integer array of shape `(edges, 2)`, with zero-based feature indices in the original molecular-feature list. The ID column is excluded from that list. |
| `guide.npz: processed_mat` | Retained features × training observations. Features with no exported pair disappear from this matrix. |
| `guide.npz: mat_feat_indices` | For each row of the processed matrix, its index in the original feature list. |
| `guide.parquet` | Training observations × retained features, preceded by `obs_names`. Supplies the identities of the matrix rows and columns. |

Use the saved arrays to count edges. In this source revision the threshold code locates the last qualifying pair and takes a slice ending before that index. The printed count can exceed the saved count by one. This matters when filtering would leave only one or two pairs. The NPZ also records CV, PCC and MI thresholds and sliding-window ratios; record the command with the run to retain its other settings.

```python
import numpy as np
import polars as pl

train_schema = pl.read_parquet_schema("work/demo/trn.parquet")
features = list(train_schema)[1:]
held = pl.read_parquet_schema("work/demo/val.parquet")
names = list(pl.read_parquet_schema("work/demo/guide.parquet"))
with np.load("work/demo/guide.npz") as g:
    pairs, scores = g["feat_pairs"], g["mi_values"]
    feature_ids = g["mat_feat_indices"]
    assert pairs.shape == (len(scores), 2)
    assert len(scores) > 0, "No edges were exported. Revisit input variation and --thremi."
    assert g["processed_mat"].shape[0] == len(feature_ids)
    assert names[1:] == [features[i] for i in feature_ids]
    assert set(names[1:]) <= set(held)
    assert np.isin(pairs, feature_ids).all()
    left, right = pairs[0]
    print(len(feature_ids), "features;", len(scores), "pairs")
    print(features[left], features[right], float(scores[0]))
```

Next, [optimize the splits with LitData](litdata.html). For implementation details see the [CLI definitions](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/mi2graph/src/main.rs), [pair scoring](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/mi2graph/src/mutualinfo.rs) and [file writer](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/mi2graph/src/lib.rs).
