# Optimize splits with LitData

The optimizer turns each observation into a graph and writes compressed chunks that DeepTAN can stream across epochs. Training, validation and test share a feature dictionary and guidance graph while retaining their separate observation sets.

## Create a training cache

Start with a matched `guide.npz` and `guide.parquet` pair from the [guidance graph](guidance-graph.html) step, the two held-out measurement tables and a target table. Run the installed command from the same working directory used for the quick start.

```bash
deeptan-litdata \
  --trn_npz work/demo/guide.npz \
  --val_parquet work/demo/val.parquet \
  --tst_parquet work/demo/tst.parquet \
  --labels work/demo/labels.parquet \
  --output_dir work/demo/litdata \
  --n_workers 2
```

The worker count above is a choice for the small simulated dataset. Adapt it to available memory, cores and input size. The repository's `python examples/run_04_litdata.py` accepts the same flags. Point each distinct combination of split, graph, targets and filters at a fresh output directory. Reuse that cache for training runs that change only model settings.

## What one sample contains

The training loader reads the feature indices, sorts names and remaps the edges. It applies `log1p` to molecular measurements by default, then selects sample-specific nodes using nonzero abundance and graph connections. Training statistics also supply high-CV features. Validation and test loaders reuse that training feature selection and read their own measurement rows.

| PyG field | Meaning for one observation |
| --- | --- |
| `x` | Float tensor of shape `(sample_nodes, 1)`. Each node carries its quantitative measurement. |
| `edge_index` | Local endpoint indices of shape `(2, sample_edges)`. |
| `edge_attr` | NMIC values aligned with the edge columns. |
| `node_names` | Feature names in the same order as `x`. |
| `obs_name` | Original cell, nucleus or sample ID. |
| `y` | Optional numeric target of shape `(1, target_columns)` when a matching row is present. |

An observation with no usable nonzero features can return no graph. Inspect the optimizer logs and compare the serialized split counts with the expected observation counts, especially for sparse measurements or narrowly filtered gene sets.

## Select observations and features

| Option | Default | Behavior |
| --- | --- | --- |
| `--trn_npz`, `--val_parquet`, `--tst_parquet` | Required | Training graph plus both held-out matrices. Keep the training graph's companion Parquet beside it. |
| `--labels` | Omitted | A Parquet target table keyed by `bc` or `obs_names`. Use `bc` for the complete classification workflow. For supervised fitting, pass a matching target table. |
| `--output_dir` | `.tmp_data_optimized` | Root where the optimizer writes split directories and metadata. |
| `--thre_mi` | 0.01 | Applied after the Rust builder’s `--thremi` export filter. In each observation, edges above this threshold between available features help select nodes. The final induced subgraph includes original edges joining the selected nodes, so some edge weights may be below this value. |
| `--in_feat` | All retained graph features | Feature-name list in the first column of a headered CSV. Intersects that list with the training graph vocabulary. |
| `--in_obs` | All training observations | Parquet with an `obs_names` column. Exports the intersection with the training graph's observations. |
| `--onlytest` | Off | Write test chunks and metadata only. The parser still requires all three input paths, and setup opens all three datasets. |
| `--bs` | 8 | Raw data module batch size. The optimizer calls the sample getter individually. Set fit and prediction batch sizes in their respective commands. |
| `--n_workers` | `NUM_THREADS` or 90% of CPU count rounded up | Number of conversion workers, capped at the configured thread count. Reduce workers if per-process memory usage exceeds the machine’s capacity. |

Use `--in_obs` for a subset within an already valid training fold. Its filter is applied **after** reading the guidance graph and computing training feature statistics. For a new holdout, first rebuild the graph using only that fold's training data.

To create a feature list, write one ID per row under a single header. Require at least some of the IDs to appear in the graph's companion Parquet schema. A feature removed during `mi2graph` selection cannot be restored by this list.

## Verify the cache

The command writes the following files. The label copy keeps the same filename for classification and regression, even when it contains a continuous target.

```text
work/demo/litdata/
├── trn/                   # training chunks and index.json
├── val/                   # validation chunks and index.json
├── tst/                   # test chunks and index.json
├── others2save.json       # human-readable feature dictionary and target width
├── others2save.pkl        # metadata consumed by the fitting code
└── label_onehot.parquet   # present when --labels was supplied
```

Chunk writing uses a 256 MB target size and Zstandard compression. Keep both metadata files with the chunks. Inspect one serialized graph from each split before training.

```python
import json
from pathlib import Path
from litdata import StreamingDataset

root = Path("work/demo/litdata")
meta = json.loads((root / "others2save.json").read_text())
print("Global feature count:", len(meta["dict_node_names"]))
print("Target columns:", meta["output_g_label_dim"])
for name in ("trn", "val", "tst"):
    ds = StreamingDataset(str(root / name))
    assert len(ds) > 0, f"Empty split: {name}"
    sample = ds[0]
    assert sample.x.shape[0] == len(sample.node_names)
    assert sample.edge_index.shape[0] == 2
    assert sample.edge_index.shape[1] == sample.edge_attr.numel()
    print(name, len(ds), tuple(sample.x.shape))
```

Pass the **cache root** to fitting so the trainer can open all splits and its metadata. For prediction with `deeptan.graph.recon.predict`, pass the **individual split directory**, such as `work/demo/litdata/tst`.

## Classification weights in held-out evaluations

The fitting code calculates classification weights from the cached `label_onehot.parquet`. The optimizer initially copies the entire supplied target table, including rows for validation and test. For held-out evaluation, keep the full target table when serializing graphs, then write a training-only table for class-weight estimation. The example uses the IDs actually serialized in `trn/`, so it also works with `--in_obs` or samples omitted during conversion.

```python
from pathlib import Path
import polars as pl
from litdata import StreamingDataset

root = Path("work/demo/litdata")
labels = pl.read_parquet("work/demo/labels.parquet")
training = StreamingDataset(str(root / "trn"))
train_ids = pl.DataFrame({"bc": [sample.obs_name for sample in training]})
assert train_ids.height and train_ids["bc"].n_unique() == train_ids.height
weights_input = labels.join(train_ids, on="bc", how="semi")
assert weights_input.height == train_ids.height
weights_input.select(labels.columns).write_parquet(root / "label_onehot.parquet")
```

This changes the rows used for class-frequency estimation. Each held-out graph already carries the original matching target for scoring. Check that all scored classes have training examples. The upstream one-hot helpers reserve a final `ct_unknown` column. The weighting routine replaces the final count with the mean of the counts before inversion. An integer count array truncates a fractional mean. Check for zero effective counts when studying very rare classes. Regression fitting skips the class-weight step.

See the [optimizer entry point](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/cli/deeptan_litdata.py), [sample graph constructors](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/utils/data.py) and [fit-time class weighting](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/model.py).
