# Extract networks and prioritize genes

Compare gene representations before and after adaptation to learn which feature pairs are similar in a biological context, which associations change, and which genes occupy central positions within inferred modules.

## What an edge measures

Run03 applies the pretrained and fine-tuned node encoders to the same context-specific observation graphs. For each gene, it averages the post-message-passing embedding across observations in which that gene was represented. It then calculates cosine similarity between two genes' mean embeddings for pairs present as graph edges in both extractions. Self-loops are excluded and each undirected pair has one row. In bulk, the baseline uses the expanded vocabulary so that original and newly added features can be compared on the same graph.

| Edge field | Interpretation |
| --- | --- |
| `gene_i_name`, `gene_j_name` | The two molecular features |
| `w_pre` | Signed cosine similarity before context adaptation |
| `w_ft` | Signed cosine similarity after adaptation |
| `delta_w` | `w_ft - w_pre`. A positive value means the signed cosine increased. |
| `abs_delta_w` | Magnitude of change, available directly in the bulk edge table. For tissue or cell data use `abs(delta_w)`. |

Use `abs(w_ft)` to find strong associations in the adapted network and `abs(delta_w)` to find associations most changed by adaptation. A negative cosine that moves toward zero has a higher signed score and a weaker absolute association. The weight describes a learned, undirected association. Establishing a physical interaction, regulatory direction or causal role requires independent evidence. [Tissue extractor](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Tissue_DeepTAN_finetune/src/Run03_extract_network.py) · [Bulk extractor](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Bulk_DeepTAN_finetune/src/Run03_extract_trait_network.py)

## Extract a tissue or cell-type network

Start in the repository root with a completed context-specific Run02 fit. Use the same base model, fine-tuned checkpoint and Run01 LitData that went into that fit. The example prepares the tissue extractor's YAML from its repository template and selects the checkpoint recorded by Run02. Paths match the synthetic tissue exercise. For a biological dataset, substitute the metadata and cache of the selected fit. [Context-specific fine-tuning](finetuning.html)

```python
from pathlib import Path
import pickle
import yaml

workflow = Path("DeepTAN_finetune/Tissue_DeepTAN_finetune")
metadata_files = list(Path("work/tissue/runs/demo_tissue").glob(
    "finetune_*/finetune_metadata.pkl"
))
if len(metadata_files) != 1:
    raise ValueError("Set metadata_files to the metadata from the selected Run02 fit.")
metadata = pickle.loads(metadata_files[0].read_bytes())
config = yaml.safe_load((workflow / "configs/Run03_extract_network.yaml").read_text())
config.update(
    pretrained_ckpt="work/tissue/base.ckpt",
    finetuned_ckpt=metadata["best_ckpt"],
    litdata_dir="work/tissue/litdata",
    output_dir="work/tissue/networks",
    tissue_name="demo_tissue",
    finetune_module_dir=str((workflow / "src").resolve()),
    finetune_module_name="Run02_Tissue_Type_finetune",
    finetune_class_name="DeepTANFineTune",
    accelerator="auto",
    n_workers=1,
    simple_output=True,
)
Path("work/tissue/network.yaml").write_text(yaml.safe_dump(config))
```

```bash
python DeepTAN_finetune/Tissue_DeepTAN_finetune/src/Run03_extract_network.py \
  --config work/tissue/network.yaml
```

The extractor writes `work/tissue/networks/detsn/detsn_edge_table.parquet`, two mean-embedding arrays and `gene_id_map.csv`. For a cell group, use `DeepTAN_finetune/Cell_DeepTAN_finetune/configs/Run03_extract_network.yaml` and its workflow's `src/Run03_extract_network.py`. Point `litdata_dir`, `pretrained_ckpt`, `finetuned_ckpt` and `output_dir` at the cell run. Set `cell_group_name` to the selected population, `finetune_module_dir` to the cell workflow's `src`, `finetune_module_name` to `Run02_Cell_Type_finetune` and `finetune_class_name` to `DeepTANFineTune`. Its single-run edge table is `csn/csn_edge_table.parquet`. These module names match the Run02 filenames in the pinned checkout. [Cell extractor](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Cell_DeepTAN_finetune/src/Run03_extract_network.py)

The tissue and cell scripts combine `trn`, `val` and `tst` for a descriptive network of the supplied context. The `--split` option identifies a legacy run or split directory. It does not select an individual LitData subset for this calculation. Record the included observations before using an inferred network in another evaluation.

## Extract a bulk trait network

Save the settings below as `work/bulk/network.yaml`. The extractor reads the selected checkpoint from the single Run02 fit in `finetune_output_dir`. If several runs share the directory, set `finetuned_ckpt` to the specific checkpoint you selected. This configuration uses training observations only. For a descriptive network of the full cohort, use `extract_splits: [trn, val, tst]` and a separate `output_dir`. Setting the split list and run identifier in YAML keeps the saved metadata consistent with the calculation. This bulk extractor uses CPU in the example. To use an available CUDA device, set `accelerator: gpu`. The batch and worker settings shown suit the synthetic exercise. Adjust them to your graph sizes and hardware.

```yaml
local_deeptan_src: src
finetune_module_dir: DeepTAN_finetune/Bulk_DeepTAN_finetune/src
finetune_module_name: Run02_Bulk_Type_finetune
finetune_class_name: TraitBulkDeepTAN
pretrained_ckpt: work/tissue/base.ckpt
finetune_output_dir: work/bulk/runs
litdata_dir: work/bulk/litdata
output_dir: work/bulk/networks
run_id: demo_trait
extract_splits: [trn]
accelerator: cpu
batch_size: 4
n_workers: 1
```

```bash
python DeepTAN_finetune/Bulk_DeepTAN_finetune/src/Run03_extract_trait_network.py \
  --config work/bulk/network.yaml
```

In single-run mode, the output root contains `trait_network/bulk_trait_edge_table.parquet`, `trait_network/gene_node_summary.csv` and mean-embedding arrays for the expanded pretrained and fine-tuned models. The bulk edge table adds indicators for old and newly added features, occurrence counts for each endpoint and support counts for the pair. Those counts help distinguish changes seen across many observation graphs from sparse evidence.

Bulk Run03 also saves per-sample averages of node embeddings, by default, with their row IDs in `bulk_obs_names.npy`. For the base model's learned pooled graph representation, use `g_embedding` in the prediction HDF5 file. [Prediction and embeddings](prediction.html)

```python
import polars as pl

edge_path = "work/bulk/networks/trait_network/bulk_trait_edge_table.parquet"
edges = pl.read_parquet(edge_path)
ranked = edges.sort("abs_delta_w", descending=True).select(
    "gene_i_name", "gene_j_name", "w_pre", "w_ft", "delta_w", "edge_seen_min"
)
print("Ranked feature pairs", ranked.height)
```

## Detect modules and rank candidate hubs

Run04 is a repository postprocessing script for the bulk edge table. It takes the absolute value of the selected signed weight for community detection and within-module hub ranking. With the defaults, weighted Leiden uses all nonzero `w_ft` edges. The resolution controls community granularity and the minimum core size determines which initial communities can anchor a final module. Smaller communities are reassigned with a core-constrained maximum spanning forest. Small disconnected components without a qualifying core can remain unassigned. Ensure the environment includes `igraph` and `leidenalg` for the default community method. The example below sets a small core size specifically for the synthetic vocabulary. For your network choose the resolution, minimum core size and hub fraction according to its size, module stability and the intended interpretation. Check stability across seeds before interpreting the rankings.

```bash
python DeepTAN_finetune/Bulk_DeepTAN_finetune/src/Run04_downstream.py \
  --edge_table work/bulk/networks/trait_network/bulk_trait_edge_table.parquet \
  --out_dir work/bulk/modules --weight_col w_ft \
  --min_module_size 3
```

Each assigned node is ranked inside its final module by the sum of the absolute weights of its intramodule edges. `--hub_top_frac` sets the fraction selected in each module, subject to the minimum and maximum hub counts. Changing `--weight_col` to `delta_w` changes the question to modules and hubs defined by the magnitude of network change. Record the chosen weight and parameters with the result. [Module and hub implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Bulk_DeepTAN_finetune/src/Run04_downstream.py)

| Output under `work/bulk/modules/` | What to use it for |
| --- | --- |
| `tables/module_assignment.csv`, `tables/module_summary.csv` | Map genes to communities and inspect module size and connectivity |
| `tables/module_edges.parquet` | Recover the edges selected for the module analysis |
| `tables/unassigned_disconnected_genes.csv` | Check which nodes were excluded by the minimum-size policy |
| `tables/hub_gene_summary.csv` | Inspect `module_id`, `hub_rank`, `gene_name` and `within_abs_weighted_degree` when hubs were found |
| `gene_sets/module_genes/`, `gene_sets/module_hubs/` | Take the module and hub lists into annotation or enrichment tools |

Module membership and hub ranking are computed by Run04. In a multi-omics network, a top-ranked node can represent a molecular feature such as a methylation measurement. Record the feature-to-gene mapping before gene-level interpretation. Biological function can then be examined by testing a module's genes against a species-appropriate annotation set with the assayed gene universe as background. A hub rank prioritizes candidates for review or independent validation. [Application cases](case-studies.html)
