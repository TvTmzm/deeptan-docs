# Python API

Import DeepTAN from `deeptan` after installing the `deeptan-network` distribution. This reference follows the 0.1.1 wheel and the pinned source revision. It covers the functions and classes used in the guides, including the contents of model outputs and which argument expects a split directory. [Published package](https://pypi.org/project/deeptan-network/0.1.1/)

## Read and prepare input data

| Import from `deeptan.utils.data` | Arguments | Result |
| --- | --- | --- |
| `h5ad_to_parquet` | `h5ad_file, output_parquet, uniq_names=True` | Reads AnnData and writes a wide measurement Parquet. Returns `None`. Use an output path with a directory component. |
| `read_nmic_npz` | `npz_path` | Returns six items: edge scores, edge indices, measurement matrix, retained feature indices, observation names and node names. |
| `DeepTANDataModule` | `files, labels, batch_size=1, edge_attr_threshold=0.0, specify_features=None, if_log1p=True, min_features=10` | Builds graph datasets in memory. Call `setup()` before accessing `train`, `val`, `test`, `dict_node_names` or `label_dim`. |
| `DeepTANDataModuleLit` | `litdata_dir, batch_size, n_workers=1` | Creates streaming Lightning loaders from the **parent** directory. Call `setup()` before requesting loaders. |

`h5ad_to_parquet` takes values from `adata.X`. Its writer calls `toarray()`, so use the sparse AnnData representation it expects and budget for densification. The helper can make observation and feature names unique. Preserve the same observation IDs when preparing labels. The Parquet reader for `read_nmic_npz` requires the training companion file at the same stem. [Data module source](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/utils/data.py) · [Input formats](input-formats.html)

With the quick-start graph files in place, inspect the **training** artifacts directly:

```python
from deeptan.utils.data import read_nmic_npz

scores, edges, matrix, kept, obs_ids, features = read_nmic_npz("work/demo/guide.npz")
assert edges.shape[0] == 2 and edges.shape[1] == len(scores)
assert matrix.shape[0] == len(obs_ids)
print("measurement shape", matrix.shape, "edge-index shape", edges.shape)
```

For `DeepTANDataModule`, `files` must have exactly `trn`, `val` and `tst` keys. Training takes an NPZ path, while validation and test take measurement Parquets. `specify_features` accepts a list of names or a header-bearing CSV. The direct constructor’s threshold default differs from the conversion CLI’s 0.01. [LitData guide](litdata.html)

## Train or adapt a model

| Callable in `deeptan.graph.model` | Purpose and arguments | Return or artifact |
| --- | --- | --- |
| `DeepTAN.forward(batch)` | A PyTorch Geometric data object with node feature values `x`, feature-name strings in `node_names` that the encoder maps to vocabulary indices, `edge_index` and observation names. Batched graphs also have a `batch` vector. | Dictionary of embeddings, reconstructions, predicted labels, loss selections and observation names. |
| `train_model(model, datamodule, es_patience, max_epochs, min_epochs, log_dir, accumulate_grad_batches=4, accelerator="auto", devices="auto", fast_dev_run=False)` | Fit a configured Lightning module, monitor validation loss and test the selected checkpoint. | Best validation score when available, and artifacts in `log_dir`. |
| `DeepTANTune(args, existing_model_path=None, focus=None)` | The configuration dictionary supplies the LitData and model/trainer settings. The fit CLI constructs a compatible dictionary. | Tuning controller. Its `optimize(n_trials=100, n_jobs=1)` method runs an Optuna search. The CLI passes its own trial default of 30. |

A baseline `DeepTAN` checkpoint retains its hyperparameters. `DeepTAN.load_from_checkpoint(path)` restores that model class. Use the appropriate tissue, cell or bulk model class for a fine-tuned checkpoint, especially when a head or vocabulary has changed. [Model implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/model.py) · [Baseline training](training.html) · [Fine-tuning recipes](finetuning.html)

## Predict a prepared split

```python
from deeptan.graph.recon import predict
```

`predict(model_ckpt_path, litdata_dir, output_path, map_location=None, batch_size=8)` returns `None` after writing the predictions to HDF5.

| Parameter | Expected value |
| --- | --- |
| `model_ckpt_path` | Compatible baseline Lightning `.ckpt` file. |
| `litdata_dir` | Path to a single prepared split, such as `work/demo/litdata/tst`. Omit the trailing slash. Its parent must contain `others2save.pkl` and `label_onehot.parquet`. |
| `output_path` | A filename including its parent directory. A run initializes the output in write mode. Use a new filename to retain previous predictions. |
| `map_location` | Optional device used when loading the checkpoint, for example `"cpu"`. The prediction trainer selects the runtime accelerator separately. |
| `batch_size` | Number of observation graphs per prediction batch. Reduce it when intermediate tensors exceed memory. |

| HDF5 dataset in `/batch_N` | Key in the model return | How to interpret it |
| --- | --- | --- |
| `g_embedding` | `embedding` | Sample-level representation. One row per observation. |
| `node_recon` | `node_recon` | Intermediate reconstructed node embeddings. |
| `node_recon_all` | `node_recon_for_loss_all` | Reconstructed molecular values in the model vocabulary. |
| `labels` | `label_pred` | Class logits or numeric trait predictions. Join the observed targets separately. |
| `obs_name` | `obs_name` | IDs for looking up ground truth or joining embeddings with sample annotations. |

The file’s `/metadata` group contains the node-name mapping, target dimension and names copied from the label table. Match the score columns to the target columns after removing the ID field. [Runnable checkpoint and readback example](quickstart.html) · [Prediction implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/recon.py)

## Evaluate aligned predictions

`RegressionMetricsCalculator(true_array, pred_array)` in `deeptan.utils.metrics` expects two arrays of identical shape, with observations in rows and features in columns. `calculate_sample_metrics()` aggregates along features for each observation. `calculate_feature_metrics()` aggregates across observations for each feature. `calculate_all_metrics()` returns a dictionary that also includes an `averaged` Polars summary. For a single quantitative trait, keep the arrays two-dimensional (observations × one target) and use `calculate_feature_metrics()` to evaluate **across** held-out observations. The per-row Pearson calculation in `calculate_sample_metrics()` and `calculate_all_metrics()` requires at least two values per row. Correlations also require variability in both series.

`MulticlassMetricsCalculator(true_labels, pred_probs, label_names)` takes a two-dimensional one-hot target array and a probability matrix with matching columns. The implementation applies `argmax(axis=1)` to the supplied targets. Convert model logits to probabilities across columns before calling `calculate_metrics()`, which returns a metrics dictionary and confusion matrix. Include every evaluation class needed for a requested multiclass metric. [Metric implementations](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/utils/metrics.py) · [Interpreting predictions](prediction.html)

## Perturbation and network analysis

`deeptan.graph.recon.predict_perturbation(model_ckpt_path, litdata_dir, output_path, n_perturbations=5, map_location=None, overwrite_files=False)` is present in 0.1.1. Its result aggregation invokes an undefined helper. For the published workflows for network extraction and hub prioritization, use the context-specific scripts in the repository. They operate on representations from the pretrained and adapted models. [Network guide](networks.html) · [Source implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/recon.py)
