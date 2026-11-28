# Fine-tune for a biological context

Adapt a pretrained single-cell model to a tissue, a cell population or a bulk cohort. Each workflow pairs a LitData builder with its own Lightning training script and a compatible network extractor.

## Choose a workflow

| Context | Observations supplied to the builder | Training readout |
| --- | --- | --- |
| Tissue | Cells or nuclei from the selected tissue, with cell-type annotations for classification | Molecular reconstruction and cell-class prediction |
| Cell type | Observations already restricted to the population of interest | Reconstruction with `recon_only: true` in the supplied configuration |
| Bulk cohort | Samples with molecular measurements and a paired quantitative phenotype | Molecular reconstruction and sample-level trait regression |

Run the following examples from the root of the pinned source checkout in a Bash shell. The `DeepTAN_finetune` scripts are distributed in the repository. In the examples, `work/pretrain/guide/trn.npz`, its identically named `.parquet` companion, `work/pretrain/litdata/others2save.pkl` and `work/pretrain/best_model.ckpt` denote **your matching pretraining artifacts**. Preserve the checkpoint's adjacent `version_0/hparams.yaml` if present. Replace the example paths with your own inputs. The public dataset inventory describes which files are available for each case. [Installation](installation.html) · [Input formats](input-formats.html) · [Application cases](case-studies.html)

## Adapt to a tissue

Prepare disjoint `trn.parquet`, `val.parquet` and `tst.parquet` files containing the selected tissue's observations. `--tissue_name` names the run. Tissue selection and split assignment take place before running the builder. The one-hot label table below contains `bc` and class columns in the training order. The builder also accepts `--celltype_col` for inline annotations or `--celltype_csv` for a separate cell-to-type mapping.

```bash
TISSUE=DeepTAN_finetune/Tissue_DeepTAN_finetune
python "$TISSUE/src/Run01_build_Tissue_Type_LitData.py" \
  --pretrained_trn_npz work/pretrain/guide/trn.npz \
  --pretrained_pkl work/pretrain/litdata/others2save.pkl \
  --trn_parquet work/tissue/trn.parquet \
  --val_parquet work/tissue/val.parquet \
  --tst_parquet work/tissue/tst.parquet \
  --labels_parquet work/tissue/labels.parquet \
  --tissue_name rosette --output_dir work/tissue/litdata --n_workers 2
```

The builder reuses the pretrained graph on overlapping genes, preserves pretrained vocabulary indices and calculates gene variability weights from the context's training split. For Run02, save the following settings as `work/tissue/train.yaml`. The script supplies defaults for omitted settings. It reinitializes the final classification layer when the class count changes. If the number of classes is the same, the pretrained head is retained, so check that its class identities and column order match the new table.

```yaml
pretrained_ckpt: work/pretrain/best_model.ckpt
output_dir: work/tissue/runs
tissues:
  rosette:
    litdata: work/tissue/litdata
tissue_order: [rosette]
accelerator: auto
devices: 1
```

```bash
python "$TISSUE/src/Run02_Tissue_Type_finetune.py" \
  --config work/tissue/train.yaml --tissue rosette
```

The tissue trainer freezes the shared feature embedding table, adapts the graph model at layer-specific learning rates and anchors trainable weights to the pretrained model. It combines reconstruction and classification for the annotated context. A single run writes to `work/tissue/runs/rosette/finetune_<timestamp>_<suffix>/`. Its checkpoint names include the epoch and validation loss. Use the **Best ckpt** path printed by Run02 when proceeding to network extraction. [Tissue configuration](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Tissue_DeepTAN_finetune/configs/Run02_Tissue_Type_finetune.yaml)

## Adapt to a cell population

For one preselected cell type, the shipped Run02 configuration sets `recon_only: true` and freezes the label head. This is useful when there is a single cell class and the scientific readout is its molecular organization. The builder uses `--tissue_name` even when the name identifies a cell population.

```bash
CELL=DeepTAN_finetune/Cell_DeepTAN_finetune
python "$CELL/src/Run01_build_Cell_Type_LitData.py" \
  --pretrained_trn_npz work/pretrain/guide/trn.npz \
  --pretrained_pkl work/pretrain/litdata/others2save.pkl \
  --trn_parquet work/cell/trn.parquet \
  --val_parquet work/cell/val.parquet \
  --tst_parquet work/cell/tst.parquet \
  --tissue_name epidermal --output_dir work/cell/litdata --n_workers 2
```

Copy `configs/Run02_Cell_Type_finetune.yaml` from the cell workflow into `work/cell/train.yaml`. Set `pretrained_ckpt` to the base checkpoint and `output_dir` to `work/cell/runs`. Under `tissues`, replace the example entry with `epidermal: {litdata: work/cell/litdata}` and set `tissue_order: [epidermal]`. Use `accelerator: auto` and `devices: 1` for one automatically chosen device. The `tissues` key and `--tissue` option are the names used by this script for cell groups.

```bash
python "$CELL/src/Run02_Cell_Type_finetune.py" \
  --config work/cell/train.yaml --tissue epidermal
```

Keep the selected checkpoint, the Run01 output directory and the base checkpoint for the cell network extractor. [Cell-type configuration](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Cell_DeepTAN_finetune/configs/Run02_Cell_Type_finetune.yaml)

## Adapt to a bulk trait

Prepare molecular matrices with observation IDs, a separate phenotype table keyed by those IDs, and an NMIC graph calculated from **bulk training observations only**. `--bulk_nmic_parquet` must describe the samples and feature ordering used to make `--bulk_trn_npz`. The phenotype belongs in the target table. For multiple molecular layers, retain distinct, stable feature identifiers so each measurement maps to the intended node. [Input formats](input-formats.html)

```bash
BULK=DeepTAN_finetune/Bulk_DeepTAN_finetune
python "$BULK/src/Run01_build_Bulk_DeepTAN_LitData.py" \
  --pretrained_trn_npz work/pretrain/guide/trn.npz \
  --pretrained_pkl work/pretrain/litdata/others2save.pkl \
  --bulk_trn_npz work/bulk/guide/trn.npz \
  --bulk_nmic_parquet work/bulk/guide/trn.parquet \
  --trn_parquet work/bulk/trn.parquet \
  --val_parquet work/bulk/val.parquet \
  --tst_parquet work/bulk/tst.parquet \
  --phenotype_parquet work/bulk/phenotypes.parquet --phenotype_col FT16 \
  --obs_col obs_names --output_dir work/bulk/litdata
```

The bulk builder appends new features to the original vocabulary and writes `expanded_metadata.pkl` alongside `trn/`, `val/` and `tst/`. The default expression transform is `log1p` on nonnegative values. Use `--x_transform none` for molecular matrices already on the intended model scale. This option affects molecular features. The phenotype scale is determined separately by the supplied target table.

Copy `configs/Run02_Bulk_Type_finetune.yaml` from the bulk workflow to `work/bulk/train.yaml`. Set `pretrained_ckpt` to `work/pretrain/best_model.ckpt` and choose `accelerator` and `devices` for your machine. The following flags fill in the single-run paths. Both the new feature embeddings and the trait head can adapt while the training objective retains reconstruction and anchoring terms. [Bulk configuration](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Bulk_DeepTAN_finetune/configs/Run02_Bulk_Type_finetune.yaml)

```bash
python "$BULK/src/Run02_Bulk_Type_finetune.py" \
  --config work/bulk/train.yaml --dataset_root work/bulk/litdata \
  --output_dir work/bulk/runs --data_id flowering_time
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
