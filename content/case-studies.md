# Application cases

Start with the public Arabidopsis seedling file to explore gene co-detection. The next two cases show how the context-specific workflows address a cell population and a quantitative trait. Each case identifies the inputs it needs and the result it produces. [Research article and citation](citation.html#research-article)

## Seedling co-detection graph

Which genes tend to be detected in the same nuclei? The public seedling H5AD contains a sparse expression matrix and cell-population annotations. In the figure, each point is a gene. Color identifies the population in which the gene was selected. A line joins two genes whose detection patterns are positively correlated across nuclei. Larger points have more displayed neighbors. [Public seedling data](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data/tissue_finetune/seedling)

<figure class="data-figure"><img src="assets/seedling-network.svg" width="550" height="308" loading="lazy" alt="Arabidopsis seedling gene co-detection network. Teal, blue, copper and plum mark genes selected in epidermal, guard, mesophyll and stele nuclei, respectively."><figcaption>Measured expression in public seedling nuclei. The edges summarize observed co-detection. For a context-specific DeepTAN network, compare gene embeddings from the baseline and adapted model as shown below.</figcaption></figure>

Download the plotting script into the root of the pinned source checkout. It reads the public sparse matrix directly with h5py and NumPy. [Download the plotting script](examples/seedling_graph.py)

```bash
python -m pip install h5py numpy
python seedling_graph.py data/tissue_finetune/seedling/seedling_finetune.h5ad seedling-network.svg
```

The script counts positive measurements as detections. In each population it ranks genes by the difference between their detection frequency there and in the other nuclei. It selects distinct genes, computes correlations of binary detection profiles, and draws the union of their strongest positive connections. The defaults reproduce this illustration. Use `--genes-per-group`, `--min-detection` and `--neighbors` to explore how gene selection and edge density affect the view. These are settings for the descriptive plot.

## A cell-specific network for seedling stele

How does a pretrained model’s view of gene association change after adaptation to stele nuclei? Select the annotated population from the public H5AD, then use an evaluation split that matches the biological question. This example treats a recorded batch as the holdout unit. If several batches come from the same biological replicate, assign them to the same split when evaluating generalization to a new replicate.

From the checkout root, create a local batch manifest. The template contains one row per batch represented in this population. Fill the `split` column with `trn`, `val` or `tst` according to your study design. Running the first block again preserves existing assignments.

```python
from pathlib import Path
import anndata as ad
import pandas as pd

root = Path("work/cell")
root.mkdir(parents=True, exist_ok=True)
source = "data/tissue_finetune/seedling/seedling_finetune.h5ad"
seedling = ad.read_h5ad(source)
stele = seedling[seedling.obs["CellType"] == "seedling_Stele"]
assert stele.n_obs > 0 and stele.obs_names.is_unique and stele.var_names.is_unique
batch = stele.obs["batch"]
assert batch.notna().all()

path = root / "batch_splits.csv"
if not path.exists():
    template = pd.DataFrame({"batch": sorted(batch.astype(str).unique())})
    template.assign(split="").to_csv(path, index=False)
```

After filling the manifest, continue in the same Python session. This checks every batch assignment and writes one molecular table per split.

```python
plan = pd.read_csv(path, dtype=str)
assert plan.columns.tolist() == ["batch", "split"] and plan.notna().all().all()
assert plan["batch"].is_unique and set(plan["batch"]) == set(batch.astype(str))
assert set(plan["split"]) == {"trn", "val", "tst"}
assigned = batch.astype(str).map(plan.set_index("batch")["split"])

for name in ("trn", "val", "tst"):
    subset = stele[(assigned == name).to_numpy()]
    frame = subset.to_df().rename_axis("obs_names").reset_index()
    frame.to_parquet(root / f"{name}.parquet", index=False)
```

Conversion materializes one split at a time as a dense table. The cell Run01 builder also needs the matching pretraining graph and metadata. Run02 needs the corresponding baseline checkpoint. Use the same population name and cache for both commands. The supplied cell configuration uses `recon_only: true`, which fits molecular reconstruction within the selected population. [Cell preparation and fitting](finetuning.html) · [Additional public population data](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data/celltype_finetune)

Run03 compares the baseline and adapted models on the context graphs. With single-run output enabled and `work/cell/networks` as the output root, rank the changes by magnitude.

```python
import polars as pl

edges = pl.read_parquet("work/cell/networks/csn/csn_edge_table.parquet")
ranked = edges.with_columns(pl.col("delta_w").abs().alias("change_size")).sort(
    "change_size", descending=True
)
assert {"gene_i_name", "gene_j_name", "w_pre", "w_ft", "delta_w"} <= set(ranked.columns)
```

`w_pre` and `w_ft` are signed cosine similarities of the genes’ mean embeddings. Their difference, `delta_w`, measures how the learned association changes with adaptation. The cell extractor pools the supplied training, validation and test graphs for this descriptive network. Record which graphs contributed when comparing populations. [Network extraction and interpretation](networks.html) · [Cell-specific extractor](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Cell_DeepTAN_finetune/src/Run03_extract_network.py)

## Flowering time from bulk molecular measurements

Can a molecular profile predict flowering time for a held-out accession? The repository supplies paired versions of the public `FT16` phenotype. Each table contains an observation key and a target. A complete predictive analysis additionally needs a compatible molecular assay for the same observations. [Public phenotype tables](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data/bulk)

Run this check directly on the two released files to establish the target scale before fitting. It compares values by ID and reports no individual records.

```python
import numpy as np
import polars as pl

raw = pl.read_parquet("data/bulk/exp_meth.parquet")
logged = pl.read_parquet("data/bulk/exp_meth_FT16_log1p.parquet")
for table in (raw, logged):
    assert table.columns == ["obs_names", "FT16"]
    assert table["obs_names"].null_count() == 0
    assert table["obs_names"].n_unique() == table.height
paired = raw.join(logged, on="obs_names", suffix="_logged", validate="1:1")
assert paired.height == raw.height == logged.height
np.testing.assert_allclose(np.log1p(paired["FT16"].to_numpy()), paired["FT16_logged"].to_numpy())
```

For a model-based study, choose a public molecular matrix with confirmed accession-level matches, give every assay-feature combination a unique name, and store the phenotype separately. Assemble `trn.parquet`, `val.parquet` and `tst.parquet` using a split manifest. Keep repeated measurements of an accession together when predicting new accessions. The packaged [simulated classification example](quickstart.html) illustrates the same molecular table layout.

Check the observation-key rule before preparing labels. By default the bulk builder groups IDs by their final underscore-separated segment and averages phenotype rows with the same key. For exact sample-ID matching, set `data.ecotype_regex` to `'^(.+)$'` in the YAML passed via `--config`. If the intended key is an accession, verify its mapping and keep each accession in one split.

Build the bulk guidance graph from the training matrix. Pass the molecular splits, pretraining artifacts and selected target table to the bulk Run01 builder with `--obs_col obs_names --phenotype_col FT16`. Set the configuration paths for Run02, then fit and inspect `test_label_regression_predictions.csv` in its output directory. [Guidance graph](guidance-graph.html) · [Bulk workflow and required files](finetuning.html)

```python
import numpy as np
import polars as pl

p = pl.read_csv("work/bulk/runs/test_label_regression_predictions.csv")
actual = p["FT16_true"].to_numpy()
estimate = p["FT16_pred"].to_numpy()
mae = np.mean(np.abs(estimate - actual))
```

MAE uses the scale of the selected target file. If you trained on `log1p(FT16)` and want errors in the original units, apply `np.expm1` to each prediction and observation before computing MAE. Compute reconstruction errors on molecular features separately. For candidate prioritization, record the splits used for network extraction and examine module membership and hub rank alongside independent evidence. [Trait networks and candidate prioritization](networks.html)
