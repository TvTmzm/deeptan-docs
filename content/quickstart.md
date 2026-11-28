# Quick start

Build a guidance graph, train a joint reconstruction and classification model, and read its held-out predictions. The downloadable example has 72 synthetic observations, 32 molecular features and three balanced classes. It illustrates the file formats and the software workflow. For biological datasets and published endpoints, see the [application cases](case-studies.html).

## Get the example inputs

Complete the installation checks and open a shell at the pinned `deeptan` checkout root. Download the ZIP into that directory and extract it into a fresh `work/demo` folder. This folder will hold the inputs, graph, optimized datasets, checkpoint and prediction file. [Installation](installation.html) · [Download the four Parquet inputs](examples/deeptan-demo-inputs.zip)

```bash
mkdir -p work/demo
python -m zipfile -e deeptan-demo-inputs.zip work/demo
export NUM_THREADS=2
```

| File in `work/demo/` | Contents |
| --- | --- |
| `trn.parquet` | 48 training observations, with `obs_names` and 32 molecular feature columns |
| `val.parquet` | 12 validation observations with the same ordered features |
| `tst.parquet` | 12 held-out observations with the same ordered features |
| `labels.parquet` | All 72 observation IDs in `bc`, with one-hot columns `class_A`, `class_B` and `class_C` |

Each observation belongs to one split. Feature values are nonnegative and include zeros, so each sample has both observed and absent nodes. To regenerate the same data from a fixed seed, download the generator into the checkout root and run `python make_demo_inputs.py --out work/demo` in a fresh output directory. [Download the generator](examples/make_demo_inputs.py) · [Prepare your own data](input-formats.html)

## Build the training guidance graph

Use the training matrix to rank features and estimate pairwise NMIC scores. Validation and test measurements will use this same feature vocabulary and graph. Give `--output` a new prefix with no file extension. [Guidance graph options](guidance-graph.html)

```bash
mi2graph \
  --input work/demo/trn.parquet \
  --output work/demo/guide \
  --nfeat 32 --thremi 0.05 --threads 2
```

Look for `guide.npz` and `guide.parquet`. DeepTAN reads both, so keep the files under the same basename. When repeating the graph build, choose a fresh prefix and pass its actual NPZ filename to the next command.

## Convert each split into observation graphs

The converter attaches the labels, applies the training graph to the held-out observations, and writes an indexed LitData dataset for each split. The loader applies `log1p` to molecular values as it constructs sample graphs. [LitData conversion](litdata.html)

```bash
deeptan-litdata \
  --trn_npz work/demo/guide.npz \
  --val_parquet work/demo/val.parquet \
  --tst_parquet work/demo/tst.parquet \
  --labels work/demo/labels.parquet \
  --output_dir work/demo/litdata --n_workers 1
```

In `work/demo/litdata/`, each of `trn/`, `val/` and `tst/` should contain an `index.json` and data chunks. The parent directory holds `others2save.json`, `others2save.pkl` and `label_onehot.parquet`. Training and prediction need these files together.

## Fit the model

This command fits both objectives on one visible GPU. The batch size of six divides the training split into eight batches. Lightning monitors validation loss, saves the best checkpoint and evaluates it on the test split. The default training window is 3 to 50 epochs, with early stopping after five validation checks without improvement. [Training options and CPU configuration](training.html)

```bash
deeptan-fit \
  --litdata work/demo/litdata --log_dir work/demo/runs \
  --bs 6 --acc_grad_batch 1 --accelerator gpu --devices '[0]'
```

The final log prints **Best model path**. Keep `best_model.ckpt` in its run directory alongside `version_0/`. The next command assumes one completed run in `work/demo/runs/`.

With the CPU installation, use `--accelerator cpu --devices auto` in the fit command. The prediction code below loads the checkpoint onto CPU memory and lets Lightning select the available runtime device.

## Predict on the held-out observations

Use the published `predict` Python function with the `tst` split. In release 0.1.1 the command-line prediction wrapper passes incompatible arguments. The function below writes the checkpoint's held-out predictions to `work/demo/results/test.h5`. Choose a fresh filename if you want to preserve an earlier prediction export. [Prediction interface](prediction.html) · [Export implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/recon.py)

```bash
python - <<'PY'
from pathlib import Path
from deeptan.graph.recon import predict

checkpoints = list(Path("work/demo/runs").glob("DeepTAN_*/best_model.ckpt"))
if len(checkpoints) != 1:
    raise RuntimeError("Use the exact Best model path printed by the run you selected.")
predict(
    model_ckpt_path=str(checkpoints[0]),
    litdata_dir="work/demo/litdata/tst",
    output_path="work/demo/results/test.h5",
    map_location="cpu",
    batch_size=6,
)
PY
```

## Inspect the outputs

The HDF5 file stores observations in numbered batches. Read each batch's `g_embedding` for sample representation, `node_recon_all` for reconstructed measurements and `labels` for class logits. The class order comes from the one-hot table. The following check verifies that all 12 held-out IDs appear exactly once and that the feature and class axes agree with the saved metadata.

```bash
python - <<'PY'
import h5py
import pyarrow.parquet as pq

observed = []
held_out = pq.read_table("work/demo/tst.parquet", columns=["obs_names"])
with h5py.File("work/demo/results/test.h5", "r") as f:
    meta = f["metadata"]
    classes = [name for name in meta["label_names"].asstr()[:] if name != "bc"]
    n_features = len(meta["dict_node_names"])
    for name in sorted(k for k in f if k.startswith("batch_")):
        batch = f[name]
        ids = batch["obs_name"].asstr()[:]
        observed.extend(ids)
        assert batch["g_embedding"].shape[0] == len(ids)
        assert batch["node_recon_all"].shape == (len(ids), n_features, 1)
        assert batch["labels"].shape == (len(ids), len(classes))
    assert sorted(observed) == sorted(held_out["obs_names"].to_pylist())
    print(f"{len(observed)} held-out observations and {len(classes)} classes")
PY
```

The example should report 12 held-out observations and three classes. For a quantitative phenotype, supply numeric targets and use regression mode when fitting the model. For clustering, class calls and per-feature reconstruction, continue with the HDF5 readout examples. [Train for a quantitative target](training.html) · [Work with model outputs](prediction.html)
