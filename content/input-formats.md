# Input data formats

Prepare one molecular measurement table per split and one target table keyed by observation ID. A row can represent a cell, a nucleus or a bulk sample. Feature names identify the same molecular measurements across splits.

## Measurement tables

Use wide Parquet tables. The first column is a unique string ID named `obs_names`. Every other column is a numeric molecular feature. The initial table contains the measurements used to construct the guidance graph. Validation and test tables must contain every retained training feature. DeepTAN selects and orders these columns by name.

| File in the quick start | Rows | Example columns |
| --- | --- | --- |
| `work/demo/trn.parquet` | Training observations | `obs_names`, followed by the feature columns |
| `work/demo/val.parquet` | Validation observations | The same feature names as the training matrix |
| `work/demo/tst.parquet` | Test observations | The same feature names as the training matrix |
| `work/demo/labels.parquet` | One target row per labelled observation | `bc`, followed by one-hot class columns or a continuous phenotype |

Give each assay-feature combination a stable name. For a bulk sample with two measurements for the same gene, names such as `RNA_AT1G01010` and `MET_AT1G01010` preserve the distinction. Join assays by sample ID before writing the table. Keep feature names consistent with any pretrained vocabulary you intend to reuse.

Use finite measurements on a documented scale. The standard LitData preparation applies `log1p` to both training and held-out molecular values. Counts and nonnegative normalized measurements are straightforward inputs. Check the effect of the transform for mixed assay scales. If your matrix is already log-transformed, retrieve a suitable upstream layer or use the Python data module with `if_log1p=False` in a custom preparation pipeline. The stock optimizer uses the default transform.

## Single-cell and single-nucleus data

From the repository root, inspect the matrix and available annotations before choosing a class or batch field. The public seedling dataset contains 9,013 observations and 18,380 features. Its `CellType` column has four populations (Epidermal, Guard, Mesophyll and Stele). Tissue and batch are separate observation fields. Open the file in backed mode to inspect its structure.

```python
import anndata as ad

path = "data/tissue_finetune/seedling/seedling_finetune.h5ad"
adata = ad.read_h5ad(path, backed="r")
print(adata.shape)                   # observations, features
print(adata.obs.columns.tolist())    # available annotations
print(list(adata.layers.keys()))     # alternative measurement layers
print(adata.obs_names[:3].tolist(), adata.var_names[:3].tolist())
adata.file.close()
```

For a sparse AnnData object whose `.X` contains the desired measurements, the package exports a named Parquet table directly. The seedling example has a float64 CSR matrix with fractional measurements and no additional layers. Its conversion allocates about 1.23 GiB for the dense array alone, plus memory for the original sparse matrix and output table. The output path below includes a parent directory, as required by the helper.

```python
from deeptan.utils.data import h5ad_to_parquet

h5ad_to_parquet(
    "data/tissue_finetune/seedling/seedling_finetune.h5ad",
    "work/seedling/measurements.parquet",
    uniq_names=True,
)
```

For dense `.X` or a specific layer, build the table from that array and supply `adata.var_names` as column names. Check ID uniqueness before generating labels. If duplicate cell barcodes occur across libraries, include the library ID in both tables before conversion. The helper's `uniq_names=True` appends suffixes to duplicates within the exported matrix.

## Classification and regression targets

| Task | Target columns after `bc` | Example row |
| --- | --- | --- |
| Cell-population classification | One numeric column for each class, in a fixed order | `cell_A`, `1`, `0`, `0` |
| Quantitative phenotype prediction | One numeric column for the trait | `sample_A`, `4.01638` |

Use `bc` as the ID column, including for bulk samples. The graph loader also accepts `obs_names` in a target file, but the classification class-weight helper specifically excludes the column named `bc`. For supervised fitting, supply exactly one matching row and a complete target for every observation. Keep descriptive metadata, such as donor ID, in a separate table.

For a cell-annotation CSV with two columns (barcode and cell type) and a header, `read_csv_celltypes2onehot("annotations.csv")` from `deeptan.utils.data` writes `annotations_celltypes_onehot.parquet`. For the seedling AnnData file above, `read_h5ad_celltypes2onehot(path, celltype_key="CellType")` from the same module writes a sibling `.celltypes_onehot.parquet` file. Both helpers append a final all-zero `ct_unknown` column. Use the same class vocabulary for every split. During classification, the weight calculation replaces the last column's count with the mean count. A missing label row leaves the graph without a target.

The two public bulk files each contain 5,948 distinct IDs and a single target, `FT16`. Use your own accession-matched molecular matrix alongside them. The second file already contains `log1p(FT16)`. Keep that transformation in your evaluation metadata so flowering-time errors can be reported on the intended scale.

```python
from pathlib import Path
import polars as pl

raw = pl.read_parquet("data/bulk/exp_meth.parquet")
logged = pl.read_parquet("data/bulk/exp_meth_FT16_log1p.parquet")
print(raw.schema, logged.schema)
output = Path("work/bulk/labels.parquet")
output.parent.mkdir(parents=True, exist_ok=True)
logged.select(pl.col("obs_names").alias("bc"), "FT16").write_parquet(output)
```

## Split before building the graph

Choose the unit of independent evaluation for the scientific question. A cell-level holdout assesses new cells under the sampled conditions. To assess generalization to new donors, accessions or batches, assign whole groups to splits. Keep the test set for final evaluation. Fit any data-dependent preprocessing and run `mi2graph` on the training split of each fold.

For a random observation-level split, `split_parquet("work/seedling/measurements.parquet", "work/seedling/splits", [0.8, 0.1, 0.1], [42])` from `deeptan.utils.data` produces `split_42_0.parquet`, `split_42_1.parquet` and `split_42_2.parquet`. The repository notebook also shows joint stratification on cell population and batch. Stratification preserves their proportions and can place cells from the same batch in different splits.

Run these checks on the quick-start files or adapt the paths to your study. They detect overlapping observations, missing targets, mixed identifier types and feature-name mismatches before graph construction.

```python
from pathlib import Path
import polars as pl

base = Path("work/demo")
frames = [pl.read_parquet(base / f"{s}.parquet") for s in ("trn", "val", "tst")]
labels = pl.read_parquet(base / "labels.parquet")
assert labels.columns[0] == "bc" and labels.schema["bc"] == pl.String
assert labels["bc"].null_count() == 0 and labels["bc"].n_unique() == labels.height
assert all(n == 0 for n in labels.null_count().row(0))
seen = set()
features = set(frames[0].columns[1:])
for df in frames:
    assert df.columns[0] == "obs_names" and df.schema["obs_names"] == pl.String
    assert df.height > 0 and df["obs_names"].null_count() == 0
    ids = set(df["obs_names"].to_list())
    assert len(ids) == df.height and ids.isdisjoint(seen)
    assert ids <= set(labels["bc"].to_list())
    assert features <= set(df.columns[1:])
    assert all(df.schema[f].is_numeric() for f in df.columns[1:])
    assert all(n == 0 for n in df.null_count().row(0))
    assert df.select(pl.all_horizontal(pl.exclude("obs_names").is_finite()).all()).item()
    seen.update(ids)
```

Continue to [Build a guidance graph](guidance-graph.html). The full conversion and splitting implementations are in the [data utilities](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/utils/data.py), with a [stratification example](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/examples/run_02_h5_to_parq_split.ipynb) and [public data files](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data).
