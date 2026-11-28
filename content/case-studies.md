# Application cases

Explore measured expression in Arabidopsis seedlings, prepare a cell population for network inference and pair a flowering-time phenotype with bulk molecular data. The first example runs directly on a public file. The model-based analyses identify the additional inputs and the outputs to interpret.

## Seedling co-detection graph

Which genes tend to be detected in the same nuclei? The public seedling matrix contains 9,013 nuclei and 18,380 genes. Its `CellType` annotations identify 5,138 epidermal, 265 guard, 2,172 mesophyll and 1,438 stele nuclei. The figure summarizes the measured expression across all four populations. [Public seedling data](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data/tissue_finetune/seedling)

<figure class="data-figure"><img src="assets/seedling-network.svg" width="550" height="308" alt="A network of 48 seedling genes with positive co-detection edges across 9,013 nuclei. Colors distinguish the four cell populations used for gene selection."><figcaption>Observed expression in seedling nuclei. Each point is a gene, and each edge represents positively correlated detection. Larger points have more displayed neighbors. This descriptive view of the input data uses no fitted DeepTAN model.</figcaption></figure>

Download the plotting script into the root of the pinned source checkout. It reads the sparse H5AD directly and needs only h5py and NumPy. [Download the seedling graph script](examples/seedling_graph.py)

```bash
python -m pip install h5py numpy
python seedling_graph.py data/tissue_finetune/seedling/seedling_finetune.h5ad seedling-network.svg
```

The script prints `9013 observations, 48 genes, 149 edges` and writes the figure to `seedling-network.svg`. It counts a gene as detected when its expression is positive. Within each population, it ranks genes by the difference between their detection frequency there and among all remaining nuclei. It selects 12 distinct genes per population, requiring detection in at least 5% of that population. For each selected gene, the script keeps up to four neighbors with the strongest positive correlations between binary detection profiles. Their undirected union gives the displayed edges.

For a model-based analysis of this tissue, use `obs["CellType"]` to build the class targets, reserve independent observations or batches for evaluation, and prepare the expression splits. A tissue fit can return both molecular reconstructions and cell-class predictions. DeepTAN's adapted network weights come from the pretrained and fine-tuned gene embeddings. [Input formats](input-formats.html) · [Tissue fine-tuning](finetuning.html) · [Interpret network weights](networks.html)

## A cell-specific network for seedling stele

How do learned gene associations change when the model is adapted to a single cell population? Restrict the tissue matrix to stele nuclei before fitting the cell workflow. The example uses all 22 recorded batches. It reserves two batches for validation and two others for testing, which keeps nuclei from the same recorded batch in one split. The remaining 18 batches supply the training set.

```python
from pathlib import Path
import anndata as ad

source = "data/tissue_finetune/seedling/seedling_finetune.h5ad"
out = Path("work/cell")
out.mkdir(parents=True, exist_ok=True)
seedling = ad.read_h5ad(source)
stele = seedling[seedling.obs["CellType"] == "seedling_Stele"]
assert stele.shape == (1438, 18380)
assert stele.obs_names.is_unique and stele.var_names.is_unique

batch = stele.obs["batch"]
valid = batch.isin(["seedling-1", "seedling-2"])
test = batch.isin(["seedling-3", "seedling-4"])
for name, keep in {"trn": ~(valid | test), "val": valid, "tst": test}.items():
    part = stele[keep].to_df().rename_axis("obs_names").reset_index()
    part.to_parquet(out / f"{name}.parquet", index=False)
    print(name, len(part))
```

The split files contain **1,103 training, 181 validation and 154 test nuclei**. Each has the original molecular feature names. The conversion materializes one split as a dense table at a time. The public checkout also supplies separate H5ADs under `data/celltype_finetune/` for other population analyses. [Cell-type datasets](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data/celltype_finetune)

With a matching pretrained checkpoint, its guidance graph and its LitData metadata, run the cell-type Run01 builder on the three Parquets. Set the run name to `seedling_Stele` in Run01 and Run02. The supplied Run02 configuration uses `recon_only: true` since the class is constant within this subset. In Run03, select this fit and its corresponding cache. With single-run output enabled and `work/cell/networks` as the output root, inspect the strongest changes as follows. [Cell fine-tuning commands](finetuning.html) · [Network extraction commands](networks.html)

```python
import polars as pl

edges = pl.read_parquet("work/cell/networks/csn/csn_edge_table.parquet")
changes = edges.with_columns(pl.col("delta_w").abs().alias("change_size"))
print(changes.sort("change_size", descending=True).select(
    "gene_i_name", "gene_j_name", "w_pre", "w_ft", "delta_w"
).head(10))
```

`w_pre` and `w_ft` are signed cosine similarities of the genes' mean embeddings. Their difference, `delta_w`, measures how their learned association shifts after adaptation. The cell extractor pools the supplied training, validation and test graphs for this descriptive network. For a cross-population comparison, keep the base checkpoint, feature naming and sample-inclusion policy consistent. [Cell-specific extractor](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Cell_DeepTAN_finetune/src/Run03_extract_network.py)

## Flowering time from bulk molecular measurements

Can molecular measurements predict the quantitative trait `FT16` for held-out accessions? Both public bulk Parquets have 5,948 distinct observation IDs and two columns, `obs_names` and `FT16`. In `exp_meth.parquet` the observed phenotype ranges from 32 to 145. In `exp_meth_FT16_log1p.parquet` the value is its natural-log transform `log(1 + FT16)`. For example, `s_0_10000` has values 54.5 and 4.016383, respectively. Molecular predictors must come from a separate, accession-matched assay matrix. [Public phenotype tables](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data/bulk)

Prepare two study-specific inputs. In `work/bulk/omics.parquet`, use `obs_names` followed by numeric molecular features, such as transcript abundance and methylation measurements with distinct identifiers. In `work/bulk/sample_splits.parquet`, supply `obs_names`, the documented biological `accession`, and a `split` chosen from `trn`, `val`, `tst`. Assign all measurements of an accession together. The manifest defines the cohort you intend to analyze.

```python
from pathlib import Path
import polars as pl

root = Path("work/bulk")
omics = pl.read_parquet(root / "omics.parquet")
manifest = pl.read_parquet(root / "sample_splits.parquet")
trait = pl.read_parquet("data/bulk/exp_meth_FT16_log1p.parquet")
assert omics.columns[0] == "obs_names" and omics.width > 1
assert "FT16" not in omics.columns and all(t.is_numeric() for t in omics.dtypes[1:])
for frame in (omics, manifest, trait):
    ids = frame["obs_names"]
    assert ids.null_count() == 0 and ids.n_unique() == frame.height
assert manifest["accession"].null_count() == 0
assert set(manifest["split"]) == {"trn", "val", "tst"}
assert manifest.group_by("accession").agg(pl.col("split").n_unique())["split"].max() == 1
assert set(manifest["obs_names"]) <= set(omics["obs_names"]) & set(trait["obs_names"])

for split in ("trn", "val", "tst"):
    members = manifest.filter(pl.col("split") == split).select("obs_names")
    omics.join(members, on="obs_names", how="semi").write_parquet(root / f"{split}.parquet")
trait.join(manifest.select("obs_names"), on="obs_names", how="semi").write_parquet(
    root / "phenotypes.parquet"
)
```

Build a fresh bulk guidance graph from `work/bulk/trn.parquet`. With compatible pretraining artifacts, pass the three molecular splits and `work/bulk/phenotypes.parquet` to the bulk Run01 builder, using `--obs_col obs_names --phenotype_col FT16`. Run02 fits the trait head and exports held-out predictions. Molecular reconstruction errors and phenotype prediction errors are reported separately. [Build the guidance graph](guidance-graph.html) · [Bulk workflow and outputs](finetuning.html)

```python
import numpy as np
import polars as pl

p = pl.read_csv("work/bulk/runs/test_label_regression_predictions.csv")
actual = p["FT16_true"].to_numpy()
estimate = p["FT16_pred"].to_numpy()
print("Evaluated observations", len(p))
print("MAE on supplied log scale", np.mean(np.abs(estimate - actual)))
print("MAE on original FT16 scale", np.mean(np.abs(np.expm1(estimate) - np.expm1(actual))))
```

The last line applies to a fit using the log-transformed target. A fit using the raw public target already reports predictions on the original FT16 scale. To prioritize candidate genes from the same study, extract the trait-associated edge table, record which splits contributed, and inspect within-module hub ranks alongside independent biological evidence. [Trait network and candidate prioritization](networks.html)
