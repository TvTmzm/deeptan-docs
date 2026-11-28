# Predict, reconstruct and embed

One inference pass from a base checkpoint returns a sample embedding, reconstructed molecular features and predictions from the supervised head. Use the observation IDs in the export to connect each result to its input.

## Export a held-out split

The following Python code continues the quickstart after one successful fit. If several runs exist, set `checkpoint` to the exact **Best model path** from the run you selected on validation. Pass one LitData split, such as `tst`, to the inference function. Its parent must contain `others2save.pkl` and `label_onehot.parquet`. The function creates the output directory and writes a new HDF5 file at `output_path`, replacing an existing file with that name. [Quickstart](quickstart.html) · [Model training](training.html)

```python
from pathlib import Path
from deeptan.graph.recon import predict

run_root = Path("work/demo/runs")
checkpoints = list(run_root.glob("DeepTAN_*/best_model.ckpt"))
if len(checkpoints) != 1:
    raise ValueError("Choose the checkpoint printed by your selected training run.")
checkpoint = checkpoints[0]

predict(
    model_ckpt_path=str(checkpoint),
    litdata_dir=str(Path("work/demo/litdata/tst")),
    output_path="work/demo/results/test.h5",
    map_location="cpu",
    batch_size=4,
)
```

`map_location` controls checkpoint loading. The prediction trainer uses one device chosen by Lightning. For a CPU-only run on a CUDA host, set `CUDA_VISIBLE_DEVICES=""` before starting Python. A smaller batch reduces per-step memory use. The current implementation collects the split's predictions in memory before writing the batch groups, so the size of the split and feature vocabulary also determine memory use.

In release 0.1.1, the `deeptan-predict` command reads a missing `map_location` argument and passes the unsupported keyword `save_h5`. The pinned repository's `examples/run_06_predict.py` also uses outdated export keywords. The call above uses the published Python signature. For tissue, cell and bulk fine-tuning checkpoints, use the export or extraction script paired with the corresponding fine-tuning class. [Prediction implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/recon.py) · [Fine-tuning](finetuning.html)

## Read the HDF5 file

Each `batch_*` group covers one batch in the prediction pass. Here `B` is its observation count, `N` the feature vocabulary size, `G` the graph embedding width, `H` the decoder's hidden width, and `C` the number of supervised outputs.

| Dataset in each batch | Shape | Meaning |
| --- | --- | --- |
| `obs_name` | `B` | Original observation identifiers |
| `g_embedding` | `B × G` | Graph-level representations for samples or cells |
| `node_recon_all` | `B × N × 1` for scalar inputs | Reconstructed molecular measurements on the model input scale |
| `node_recon` | `B × N × H` | Decoder's latent representation of each feature |
| `labels` | `B × C` | Predicted class logits or continuous estimates |

`metadata/dict_node_names` maps feature names to their integer indices. `metadata/output_g_label_dim` gives the prediction width. `metadata/label_names` records the columns of the label Parquet, including its identifier column. The following example loads only the graph embeddings and label predictions. Sorting batches by their numeric suffix preserves output order beyond batch nine.

```python
import h5py
import numpy as np
import pandas as pd

with h5py.File("work/demo/results/test.h5", "r") as handle:
    batches = sorted(
        (key for key in handle if key.startswith("batch_")),
        key=lambda key: int(key.removeprefix("batch_")),
    )
    obs_ids = np.concatenate([handle[key]["obs_name"].asstr()[:] for key in batches])
    embedding = np.concatenate([handle[key]["g_embedding"][:] for key in batches])
    scores = np.concatenate([handle[key]["labels"][:] for key in batches])
    label_columns = list(handle["metadata/label_names"].asstr()[:])

assert embedding.shape[0] == scores.shape[0] == len(obs_ids)
print(embedding.shape, scores.shape)
```

## Interpret a class or phenotype prediction

For classification, the class with the largest logit is the predicted class. Column order follows the one-hot training table. This example exports a class prediction and its model probability for each observation in the quickstart.

```python
from scipy.special import softmax

classes = [name for name in label_columns if name != "bc"]
assert scores.shape[1] == len(classes)
prob = softmax(scores, axis=1)
predictions = pd.DataFrame({
    "obs_name": obs_ids,
    "predicted_class": np.asarray(classes)[prob.argmax(axis=1)],
    "max_probability": prob.max(axis=1),
})
predictions.to_csv("work/demo/results/classes.csv", index=False)
```

For a single-target regression run, use `scores[:, 0]` directly. Join estimates to measured phenotypes by observation ID and evaluate the matched held-out observations together. MAE and RMSE have the same units as the target. MSE has squared target units. Pearson correlation describes linear association and requires nonconstant estimates and targets. The bulk fine-tuning runner produces its own CSV with `obs_name`, `FT16_true` and `FT16_pred`. For a transformed phenotype, these values are on the scale supplied to the bulk workflow. [Application cases](case-studies.html)

## Inspect one reconstructed feature

Use the feature's stored index to select a column of `node_recon_all`. The example reads one feature directly from disk and pairs its values with observation IDs, without loading the full molecular or latent tensor. The code selects one named feature from the synthetic graph. In your own analysis, select the identifier for the target you want to examine.

```python
with h5py.File("work/demo/results/test.h5", "r") as handle:
    feature_ids = handle["metadata/dict_node_names"]
    gene = sorted(feature_ids)[0]
    index = int(feature_ids[gene][()])
    values = np.concatenate([
        handle[key]["node_recon_all"][:, index, 0] for key in batches
    ])
reconstructed = pd.DataFrame({"obs_name": obs_ids, gene: values})
reconstructed.to_csv("work/demo/results/reconstructed_feature.csv", index=False)
```

Compare against measurements using the same preprocessing and graph membership as the evaluation question. For example, use observed held-out gene values to assess reconstruction on measured entries. Distinguish measured zeros and features omitted during graph construction from genuinely unmeasured features when defining an imputation benchmark.

## Cluster sample representations

The rows of `g_embedding` can be analysed with standard tools. This optional example clusters the embeddings with scikit-learn. The number of clusters is an analysis choice. The demonstration chooses three clusters for the synthetic exercise. For your own data, choose the number of clusters independently of held-out labels and check that the split contains enough distinct embeddings. Cluster indices are arbitrary identifiers. Compare their distribution against known annotations after fitting.

```python
from sklearn.cluster import KMeans

n_clusters = 3  # Synthetic quick start
if np.unique(embedding, axis=0).shape[0] < n_clusters:
    raise ValueError("Choose fewer clusters or inspect repeated sample embeddings.")
cluster = KMeans(n_clusters=n_clusters, n_init=10, random_state=42).fit_predict(embedding)
pd.DataFrame({"obs_name": obs_ids, "cluster": cluster}).to_csv(
    "work/demo/results/clusters.csv", index=False
)
```

Gene network extraction uses node representations from matched pretrained and fine-tuned models and a different output contract. In 0.1.1 the experimental perturbation export references an undefined `process_results` helper and fails during result assembly. [Network extraction](networks.html) · [API reference](api-reference.html)
