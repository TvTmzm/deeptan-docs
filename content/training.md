# Train a DeepTAN model

Fit an encoder that represents each observation as a graph embedding. A decoder reconstructs its molecular features, and a prediction head uses the embedding to estimate a cell class or a quantitative phenotype.

## Choose the supervision

| Intended readout | What the label table contains | Fit option |
| --- | --- | --- |
| Cell or sample classification | One `bc` identifier and one numeric one-hot column per class | Default |
| Quantitative phenotype prediction | One `bc` or `obs_names` identifier and a floating-point target for each observation | `--ir` |
| Feature reconstruction in a labelled dataset | The same table used to build the graphs | `--focus recon` |

`deeptan-fit` reads the labels already attached to the graphs. Changing the task or the class order requires building LitData for the new targets. Use the same identifier format, feature vocabulary, label order and measurement scale across splits. For classification, keep `bc` as the identifier in `label_onehot.parquet`. The class-weight helper excludes this column by name and reads all rows in the file. The LitData guide shows how to prepare a training-only weight table while retaining the labels attached to held-out graphs. [Input formats](input-formats.html) · [Build LitData](litdata.html)

## Fit from scratch

After the quickstart data build, the input directory contains `trn/`, `val/`, `tst/` and `others2save.pkl`. It also needs the labelled run's `label_onehot.parquet` for the prediction export. Pass this **parent directory** to training. The batch sizes and device settings below are for the synthetic quick start. For your own study, choose a batch size that fits the observation graphs in memory, then select optimization settings on validation data. The command writes its own run directory beneath `--logdir`. [Quickstart](quickstart.html)

```bash
deeptan-fit --data work/demo/litdata --logdir work/demo/runs \
  --bs 4 --agb 1 --ac gpu --dev '[0]'
```

This command uses one visible CUDA device. The CPU-only commands below use the same model and optimized data. `--bs` counts observation graphs per device and per forward pass. `--agb` sets the number of batches accumulated per optimizer update. Start with a smaller batch when individual observations contain many genes. Default precision is 32-bit.

## Try a continuous target

Reuse the synthetic quick-start splits and their training graph. The following code constructs an artificial trait from two simulated features. Its units are arbitrary. For real phenotype prediction, supply independently measured targets matched by observation ID, and record their units and any transformation.

```python
from pathlib import Path
import polars as pl

source = Path("work/demo")
target = Path("work/trait")
target.mkdir(parents=True, exist_ok=True)
labels = pl.concat([
    pl.read_parquet(source / f"{split}.parquet").select(
        pl.col("obs_names").alias("bc"),
        ((pl.col("feature_01") + pl.col("feature_02")) / 2).alias("trait"),
    )
    for split in ("trn", "val", "tst")
])
labels.write_parquet(target / "labels.parquet")
```

```bash
deeptan-litdata --trn_npz work/demo/guide.npz \
  --val_parquet work/demo/val.parquet --tst_parquet work/demo/tst.parquet \
  --labels work/trait/labels.parquet --output_dir work/trait/litdata --n_workers 1
```

Use the quantitative-target cache for a fresh regression fit.

```bash
deeptan-fit --data work/trait/litdata --logdir work/trait/runs \
  --ir --bs 4 --agb 1 --ac gpu --dev '[0]'
```

## Train with the CPU build

Release 0.1.1 requests pinned memory in the streaming training loader. PyTorch 2.7 keeps pinning enabled when the loader passes an explicit `pin_memory_device`. On a CPU-only installation this can stop the first batch. Save the following launcher as `work/deeptan_cpu.py`. It disables pinning on the training loader for this process and calls the released fit command or the specified context trainer. [DeepTAN data loader](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/utils/data.py) · [PyTorch 2.7 data loader](https://github.com/pytorch/pytorch/blob/v2.7.0/torch/utils/data/dataloader.py)

```python
import runpy
import sys
from pathlib import Path
from unittest.mock import patch

from deeptan.utils.data import DeepTANDataModuleLit

get_loader = DeepTANDataModuleLit.train_dataloader

def cpu_train_loader(module):
    loader = get_loader(module)
    loader.pin_memory = False
    loader.pin_memory_device = ""
    return loader

if __name__ == "__main__":
    command, *arguments = sys.argv[1:]
    sys.argv = [command, *arguments]
    with patch.object(DeepTANDataModuleLit, "train_dataloader", cpu_train_loader):
        if command == "deeptan-fit":
            from deeptan.cli.deeptan_fit import deeptan_fit_tune
            deeptan_fit_tune()
        else:
            sys.path.insert(0, str(Path(command).resolve().parent))
            runpy.run_path(command, run_name="__main__")
```

Choose the command for the synthetic target you prepared.

```bash
# Classification
python work/deeptan_cpu.py deeptan-fit --data work/demo/litdata \
  --logdir work/demo/runs --bs 4 --agb 1 --ac cpu --dev auto

# Regression
python work/deeptan_cpu.py deeptan-fit --data work/trait/litdata \
  --logdir work/trait/runs --ir --bs 4 --agb 1 --ac cpu --dev auto
```

The tissue and cell Run02 trainers use this same streaming data module. To fit either on CPU, set `accelerator: cpu` in its YAML and run `python work/deeptan_cpu.py` followed by the corresponding Run02 script and its normal arguments. The bulk Run02 trainer and the prediction API construct their own loaders. [Context trainers](finetuning.html) · [Prediction](prediction.html)

## Read the training curves

The encoder uses the supplied graph edges for message passing and graph pooling. The decoder predicts feature values for the full feature vocabulary. Reconstruction loss compares observed features with their input values and also penalizes predicted signal on absent nodes. The default classification objective uses focal loss. The regression objective uses mean squared error on the supplied phenotype scale.

In the default joint run, the first epochs emphasize reconstruction. Training then cycles through reconstruction, dynamically scaled label loss and a combined objective. `val/loss_unweighted` tracks the arithmetic mean of the reconstruction and label losses. The lowest validation value selects the checkpoint, and training stops after five validation checks without improvement, subject to the default epoch range of 3–50. The runner evaluates its selected checkpoint on `tst` at the end. Use the validation score to select models and report task metrics on a held-out split.

```bash
tensorboard --logdir work/demo/runs
```

The terminal prints **Best model path**. A standard run writes `DeepTAN_<timestamp>_<suffix>/best_model.ckpt` and `version_0/` under the log directory. Keep the checkpoint, its `version_0/hparams.yaml`, the LitData metadata and your split assignments together. They identify the architecture and the indices used for features and classes.

If a dense input yields a non-finite reconstruction loss, check whether every graph in a batch contains the entire vocabulary. In 0.1.1 the base model takes the mean squared error over absent nodes even when that set is empty. For a bulk cohort, the dedicated trainer exposes the absent-node penalty as an explicit loss setting. [Bulk fine-tuning](finetuning.html)

## Focus an objective or tune hyperparameters

| Option | Effect on training |
| --- | --- |
| Omit `--focus` | Use the joint loss schedule |
| `--focus recon` or `--focus label` | Optimize just the named loss |
| `--focus recon_and_freeze` | Optimize reconstruction and freeze the label head |
| `--focus label_and_freeze` | Train the prediction head with encoder and decoder frozen |
| `--em PATH` | Initialize the encoder and decoder from a base checkpoint and construct a fresh label head |

For a transfer run using `--em`, preserve the checkpoint's neighbouring `version_0/hparams.yaml` and the original mapping between molecular feature names and indices. For transfer with an expanded bulk feature vocabulary, use the dedicated bulk workflow. [Context-specific fine-tuning](finetuning.html)

Optuna evaluates configurations on `val/loss_unweighted` and writes a SQLite study and separate `trial_<number>` directories. The command below runs a short search on the synthetic exercise. Set the trial budget for your own study according to the search space and available compute. Apply `--ir` as well if the prepared target is continuous. Each trial invokes the runner's test pass, so use validation results for all selection decisions.

```bash
deeptan-fit --data work/demo/litdata --logdir work/demo/search \
  --atune --nt 3 --nj 1 --ac gpu --dev '[0]'
```

Predict from the selected checkpoint to inspect sample embeddings, reconstructed measurements and phenotype estimates. [Prediction and embeddings](prediction.html) · [Training implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/model.py)
