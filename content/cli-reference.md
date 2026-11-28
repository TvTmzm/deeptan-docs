# Command-line reference

The 0.1.1 wheel installs seven Python console commands. The Rust graph builder is installed from source. Fine-tuning and context network extraction use scripts and YAML configurations in the repository. [Package entry points](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/pyproject.toml) · [Wheel release](https://pypi.org/project/deeptan-network/0.1.1/)

## Software and data checks

| Command | Arguments | Use |
| --- | --- | --- |
| `hello_deeptan` | None | Print the package greeting to check that the console entry point resolves. |
| `print_sc_h5` | `-p`, `--path` | Print an AnnData summary and observation/feature annotations from an `.h5ad`, or read a 10x-formatted `.h5`. Supply a path. |
| `deeptan-pkl2h5` | `-i` / `--input`, optional `-o` / `--output` and `-f` / `--force` | Convert a trusted result dictionary saved as a pickle to HDF5. Accepts one file or traverses a directory for `.pkl` files. Existing outputs are skipped unless forced. |

```bash
hello_deeptan
print_sc_h5 --path data/tissue_finetune/seedling/seedling_finetune.h5ad
deeptan-fit --help
```

The example uses the public seedling H5AD. The inspection command prints observation and feature annotations and can request a UMAP plot when `Orig.ident` exists. For a dimension-only summary of your own H5AD, open it with `anndata.read_h5ad(path, backed="r")`, read its `shape` and close its file handle. For pickle conversion, a single file defaults to a sibling `.h5`. In directory mode with an explicit destination, prepare that directory and ensure input basenames are unique. New predictions already use HDF5. [Inspection command](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/cli/print_sc_h5.py)

## mi2graph

Build with `cargo install --path mi2graph` from the pinned repository. `mi2graph --help` lists the compiled interface. The required options are `--input` and `--output`. Graph size and sparsity depend on feature selection, optional redundancy filtering, the pair-score threshold and window settings. The detailed guide lists all flags, defaults and file fields. [Rust command and parameter table](guidance-graph.html) · [Installation](installation.html)

## deeptan-litdata

Convert graph observations into streamable chunks. Prepare a fresh output directory for each dataset configuration. [Conversion guide](litdata.html) · [Released command](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/cli/deeptan_litdata.py)

| Option | Default | Meaning |
| --- | --- | --- |
| `--trn_npz` | Required | Training graph archive. Keep its same-stem Parquet alongside it. |
| `--val_parquet`, `--tst_parquet` | Both required | Held-out measurement files with IDs and compatible features. |
| `--labels` | Empty | Label Parquet. Supply it for the documented supervised fit and prediction workflow. |
| `--output_dir` | `.tmp_data_optimized` | Parent for the split directories and metadata. |
| `--thre_mi` | 0.01 | Edge-score threshold applied by the Python data reader to the stored graph. |
| `--in_feat` | Empty | Optional feature-name CSV with a header. The loader reads the first column. |
| `--in_obs` | Empty | Optional training-observation Parquet with a column named `obs_names`. Filters observations selected for serialization. |
| `--bs` | 8 | Batch size passed to the data module. The conversion serializes individual observations. |
| `--n_workers` | `NUM_THREADS` or 90% of CPU count, rounded up | Number of LitData conversion workers, capped at the package thread default. |
| `--onlytest` | Off | Write the test split only. Setup still reads the training and validation inputs and writes metadata. |

## deeptan-fit

Run a baseline fit or an Optuna search. The complete command and checkpoint discovery example use the [quick-start files](quickstart.html). The [training guide](training.html) describes objectives, log files, trial output and device selection. [Released fit command](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/cli/deeptan_fit.py)

| Option and alias | Default | Meaning |
| --- | --- | --- |
| `--litdata` / `--data` | Unset | Parent of `trn`, `val`, `tst` and metadata. Supply for a fit. |
| `--em` | Empty | Existing compatible model checkpoint. An empty value initializes a model. |
| `--focus` | `None` | Training objective for a newly initialized or checkpoint-based fit. Accepted strings include `recon`, `label`, `recon_and_freeze` and `label_and_freeze`. |
| `--is_regression` / `--ir` | Off | Select a numeric phenotype task. Classification uses target columns for the classes. |
| `--log_dir` / `--logdir` | `.tmp_logs_tune` | Root for training artifacts. |
| `--bs` | 8 | Observation graphs per batch. |
| `--lr` | 0.0002 | Learning rate. |
| `--acc_grad_batch` / `--agb` | 4 | Batches accumulated before an optimizer update. |
| `--chunk_size` / `--ck` | 256 | Model chunk size for balancing memory and throughput. |
| `--input_node_emb_dim` / `--indim` | 1 | Number of measurement channels per node. Use 1 with the standard input pipeline. |
| `--accelerator` / `--ac` | `auto` | Lightning accelerator, for example `cpu` or `gpu` with a compatible environment. |
| `--devices` / `--dev` | `auto` | Device selection. A quoted list such as `'[0]'` is parsed as device indices. |
| `--auto_tune` / `--atune` | Off | Run Optuna tuning. |
| `--ntrials` / `--nt` | 30 | Number of optimization trials when tuning is enabled. |
| `--njobs` / `--nj` | 1 | Concurrent Optuna jobs. Set with available device and memory capacity in mind. |
| `--no_guide_gat` / `--nog` | Off | Sets the stored guide-attention flag. The released encoder call uses the graph topology and omits numeric edge attributes. |

## Prediction and perturbation commands

| Command | Released parser | Execution in 0.1.1 |
| --- | --- | --- |
| `deeptan-predict` | Required `--em`, `--litdata` / `--data`, `--output` / `--out`. Optional `--bs` / `--batch_size` (8), `--maplocation` / `--maploc` and `--overwrite`. | The wrapper reads a different device attribute and supplies an unsupported `save_h5` argument. Call `deeptan.graph.recon.predict` directly to write an HDF5 file. |
| `deeptan-perturb` | Same required checkpoint, split and output arguments. Optional `--maplocation` / `--maploc` and `--overwrite`. | The wrapper requests five perturbations. The underlying implementation references an undefined `process_results` during result aggregation. This release has no complete documented perturbation run. |

For working phenotype and feature predictions, follow the [direct Python recipe](prediction.html). For network-based candidate ranking, use [gene network inference](networks.html). [Prediction wrapper](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/cli/deeptan_predict.py) · [Perturbation implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/recon.py)

## Repository workflow scripts

The three context folders each contain `src` and `configs`. Their Run01 programs prepare context data, Run02 adapts a checkpoint and Run03 extracts networks. Use the task-specific file names, vocabulary and configuration illustrated in the [fine-tuning](finetuning.html) and [network extraction](networks.html) guides. The post-network analysis differs by context. [Repository workflows](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune)
