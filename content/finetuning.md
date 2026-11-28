# Fine-tune for a biological context

Adapt a pretrained single-cell model to a tissue, a cell population or a bulk cohort. Each workflow pairs a LitData builder with its own Lightning training script and a compatible network extractor.

## Choose a workflow

| Context | Observations supplied to the builder | Training readout |
| --- | --- | --- |
| Tissue | Cells or nuclei from the selected tissue, with cell-type annotations for classification | Molecular reconstruction and cell-class prediction |
| Cell type | Observations already restricted to the population of interest | Reconstruction with `recon_only: true` in the supplied configuration |
| Bulk cohort | Samples with molecular measurements and a paired quantitative phenotype | Molecular reconstruction and sample-level trait regression |

Run the commands from the root of the pinned source checkout in a Bash shell. Run01 prepares each context from its split matrices and a compatible base graph. Run02 needs the checkpoint trained with that graph and its feature index. The molecular features, target, split unit and optimization settings for a study should reflect its assay and biological question. [Installation](installation.html) · [Input formats](input-formats.html) · [Public application cases](case-studies.html)

## Prepare the synthetic practice inputs

Continue from a completed synthetic quick-start fit in a workspace with fresh `work/tissue`, `work/cell` and `work/bulk` directories. The tissue example reuses the simulated classes, the cell example selects one simulated class, and the bulk example treats each synthetic row as a sample with an artificial quantitative target. These exercises demonstrate how the three software interfaces differ. [Quick start](quickstart.html)

```python
from pathlib import Path
from shutil import copy2
import polars as pl

demo = Path("work/demo")
checkpoints = list((demo / "runs").glob("DeepTAN_*/best_model.ckpt"))
if len(checkpoints) != 1:
    raise ValueError("Select the exact checkpoint from one successful synthetic fit.")
base = checkpoints[0]
tissue, cell, bulk = [Path("work") / key for key in ("tissue", "cell", "bulk")]
if any(folder.exists() for folder in (tissue, cell, bulk)):
    raise FileExistsError("Use fresh practice directories for these examples.")
for folder in (tissue, cell, bulk):
    folder.mkdir()

# Stage a short, stable path for the base checkpoint used by all three YAML files.
copy2(base, tissue / "base.ckpt")
hparams = base.parent / "version_0" / "hparams.yaml"
if hparams.is_file():
    (tissue / "version_0").mkdir()
    copy2(hparams, tissue / "version_0" / "hparams.yaml")

labels = pl.read_parquet(demo / "labels.parquet")
class_ids = labels.filter(pl.col("class_A") == 1).select(pl.col("bc").alias("obs_names"))
targets = []
for split in ("trn", "val", "tst"):
    values = pl.read_parquet(demo / f"{split}.parquet")
    values.join(class_ids, on="obs_names", how="semi").write_parquet(cell / f"{split}.parquet")
    targets.append(values.select(
        "obs_names", ((pl.col("feature_01") + pl.col("feature_02")) / 2).alias("trait")
    ))
    if split == "trn":
        train_ids = values.select(pl.col("obs_names").alias("bc"))
        labels.join(train_ids, on="bc", how="semi").write_parquet(tissue / "weight_labels.parquet")
pl.concat(targets).write_parquet(bulk / "phenotypes.parquet")
```

In a biological analysis, point all three inputs to the same pretraining run's actual checkpoint, training NPZ with its companion Parquet, and `others2save.pkl`. Replace the practice matrices with context-specific measurements and keep each biological replicate or accession within its assigned split. The tissue and cell training loader drops incomplete batches. The small batch and single worker below allow every synthetic training split to yield complete batches. For CPU-only tissue or cell training, set `accelerator: cpu` and use the training guide's CPU launcher for Run02. [CPU training](training.html#train-with-the-cpu-build)

## Adapt to a tissue

Prepare disjoint `trn.parquet`, `val.parquet` and `tst.parquet` files containing the selected tissue's observations. `--tissue_name` names the run. Tissue selection and split assignment take place before running the builder. The one-hot label table below contains `bc` and class columns in the training order. The builder also accepts `--celltype_col` for inline annotations or `--celltype_csv` for a separate cell-to-type mapping.

```bash
TISSUE=DeepTAN_finetune/Tissue_DeepTAN_finetune
python "$TISSUE/src/Run01_build_Tissue_Type_LitData.py" \
  --pretrained_trn_npz work/demo/guide.npz \
  --pretrained_pkl work/demo/litdata/others2save.pkl \
  --trn_parquet work/demo/trn.parquet \
  --val_parquet work/demo/val.parquet \
  --tst_parquet work/demo/tst.parquet \
  --labels_parquet work/demo/labels.parquet \
  --tissue_name demo_tissue --output_dir work/tissue/litdata --n_workers 2
```

The tissue and cell builders preserve pretrained vocabulary indices. They fill missing pretrained genes with zeros, discard context-only genes and stop if a split covers less than 80% of the pretrained vocabulary. The variability weights are computed from the context's training split. Check the alignment report against the assay and annotation used for pretraining. For Run02, save the following settings as `work/tissue/train.yaml`. The script supplies defaults for omitted settings. The training-only weight table keeps held-out class counts out of the loss weights. Run02 reinitializes the final classification layer when the class count changes. If the number of classes is the same, the pretrained head is retained, so check that its class identities and column order match the new table.

```yaml
pretrained_ckpt: work/tissue/base.ckpt
output_dir: work/tissue/runs
tissues:
  demo_tissue:
    litdata: work/tissue/litdata
    class_weights_parquet: work/tissue/weight_labels.parquet
tissue_order: [demo_tissue]
accelerator: auto
devices: 1
batch_size: 4
n_workers: 1
```

```bash
python "$TISSUE/src/Run02_Tissue_Type_finetune.py" \
  --config work/tissue/train.yaml --tissue demo_tissue
```

The tissue trainer freezes the shared feature embedding table, adapts the graph model at layer-specific learning rates and anchors trainable weights to the pretrained model. It combines reconstruction and classification for the annotated context. A single run writes to `work/tissue/runs/demo_tissue/finetune_<timestamp>_<suffix>/`. Its checkpoint names include the epoch and validation loss. Use the **Best ckpt** path printed by Run02 when proceeding to network extraction. [Tissue configuration](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Tissue_DeepTAN_finetune/configs/Run02_Tissue_Type_finetune.yaml)

## Adapt to a cell population

For one preselected cell type, the shipped Run02 configuration sets `recon_only: true` and freezes the label head. This is useful when there is a single cell class and the scientific readout is its molecular organization. The builder uses `--tissue_name` even when the name identifies a cell population.

```bash
CELL=DeepTAN_finetune/Cell_DeepTAN_finetune
python "$CELL/src/Run01_build_Cell_Type_LitData.py" \
  --pretrained_trn_npz work/demo/guide.npz \
  --pretrained_pkl work/demo/litdata/others2save.pkl \
  --trn_parquet work/cell/trn.parquet \
  --val_parquet work/cell/val.parquet \
  --tst_parquet work/cell/tst.parquet \
  --tissue_name demo_cell --output_dir work/cell/litdata --n_workers 2
```

Save these settings as `work/cell/train.yaml`. The `tissues` key and `--tissue` option are also used for cell groups. Set `recon_only` explicitly because its Python fallback is `false`.

```yaml
pretrained_ckpt: work/tissue/base.ckpt
output_dir: work/cell/runs
tissues:
  demo_cell:
    litdata: work/cell/litdata
tissue_order: [demo_cell]
accelerator: auto
devices: 1
batch_size: 4
n_workers: 1
recon_only: true
```

```bash
python "$CELL/src/Run02_Cell_Type_finetune.py" \
  --config work/cell/train.yaml --tissue demo_cell
```

Keep the selected checkpoint, the Run01 output directory and the base checkpoint for the cell network extractor. [Cell-type configuration](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Cell_DeepTAN_finetune/configs/Run02_Cell_Type_finetune.yaml)

## Adapt to a bulk trait

Prepare molecular matrices with observation IDs, a separate phenotype table keyed by those IDs, and an NMIC graph calculated from **bulk training observations only**. For practice, the same synthetic training matrix supplies the molecular features and its graph. In an actual bulk study, build a separate graph from that cohort's training matrix. `--bulk_nmic_parquet` must describe the samples and feature ordering used to make `--bulk_trn_npz`. The phenotype belongs in the target table. For multiple molecular layers, retain distinct, stable feature identifiers so each measurement maps to the intended node. [Input formats](input-formats.html)

Use the Polars 1.x environment from the installation guide for bulk Run01. Its phenotype matcher calls `DataFrame.with_row_count`, which Polars 2.0 removed. [Installation](installation.html)

Run01 normally extracts the segment after the last underscore as an ecotype key and averages phenotype records with the same key. These synthetic IDs identify individual observations, so save the following `work/bulk/build.yaml` to match complete IDs. For real replicates, choose a key that identifies the intended biological unit, check the mapping and keep all its measurements in the same split.

```yaml
data:
  ecotype_regex: '^(.+)$'
```

```bash
BULK=DeepTAN_finetune/Bulk_DeepTAN_finetune
python "$BULK/src/Run01_build_Bulk_DeepTAN_LitData.py" \
  --config work/bulk/build.yaml \
  --pretrained_trn_npz work/demo/guide.npz \
  --pretrained_pkl work/demo/litdata/others2save.pkl \
  --bulk_trn_npz work/demo/guide.npz \
  --bulk_nmic_parquet work/demo/guide.parquet \
  --trn_parquet work/demo/trn.parquet \
  --val_parquet work/demo/val.parquet \
  --tst_parquet work/demo/tst.parquet \
  --phenotype_parquet work/bulk/phenotypes.parquet --phenotype_col trait \
  --obs_col obs_names --output_dir work/bulk/litdata
```

The bulk builder appends new features to the original vocabulary and writes `expanded_metadata.pkl` alongside `trn/`, `val/` and `tst/`. The default expression transform is `log1p` on nonnegative values. Use `--x_transform none` for molecular matrices already on the intended model scale. This option affects molecular features. The phenotype scale is determined separately by the supplied target table.

Save this minimal configuration as `work/bulk/train.yaml`. The flags below supply the single-run paths. Run02 trains the trait head with a reconstruction objective and anchoring terms. When the vocabulary expands, the new feature embeddings can adapt as well. For a biological analysis, select the loss weights, learning schedule and batch size using training and validation data. [Bulk configuration](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Bulk_DeepTAN_finetune/configs/Run02_Bulk_Type_finetune.yaml)

```yaml
local_deeptan_src: src
pretrained_ckpt: work/tissue/base.ckpt
accelerator: auto
devices: 1
precision: 32-true
batch_size: 4
n_workers: 1
```

```bash
python "$BULK/src/Run02_Bulk_Type_finetune.py" \
  --config work/bulk/train.yaml --dataset_root work/bulk/litdata \
  --output_dir work/bulk/runs --data_id demo_trait
```

## Find the bulk outputs

The bulk trainer chooses checkpoints by the lowest `val/loss`, then predicts on `tst`. `finetune_metadata.pkl` records the selected path as `best_ckpt`. The following files appear directly under the configured output directory.

| File | What it contains |
| --- | --- |
| `test_label_regression_predictions.csv` | Held-out `obs_name`, observed target `FT16_true` and estimate `FT16_pred`. These FT16 column names are fixed in the script, including when a different `--phenotype_col` is used. |
| `test_label_regression_metrics.json` | Sample-level phenotype errors and correlation on the supplied target scale |
| `test_recon_metrics.json` | Molecular reconstruction metrics on observed node values, when reconstruction values are available |
| `test_metrics.json` | Separate phenotype and molecular reconstruction metric groups |
| `summary_metrics.csv` | One row for the run, with separate metric name prefixes |

Bulk phenotype predictions undo the trainer's internal target standardization. If the input target was already log-transformed, the output is still expressed on that supplied log scale. The resulting checkpoint and `expanded_metadata.pkl` are also the inputs for the bulk network workflow. [Network extraction](networks.html) · [Bulk trainer](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Bulk_DeepTAN_finetune/src/Run02_Bulk_Type_finetune.py)
