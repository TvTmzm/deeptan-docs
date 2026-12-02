# The DeepTAN workflow

DeepTAN models trait-associated networks (TANs) by treating each sample’s measured molecular features as a graph. A shared encoder supports both molecular feature reconstruction and prediction of a sample label or quantitative phenotype. An additional analysis of learned gene representations yields a context-specific association network. [Research article and citation](citation.html#research-article) · [Framework and software](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e)

## From a biological question to a model

For cell identity or tissue classification, give each observation a molecular profile and a categorical target. For a quantitative trait such as flowering time, give each sample a molecular profile and the corresponding numeric target. In both cases, the experimental unit determines the split. If several observations belong to the same plant, donor or experiment, choose a split consistent with the generalization question. Construct the graph and fit preprocessing on the training split. Use validation data for model selection. Keep test measurements out of graph construction, hyperparameter selection and context adaptation when estimating predictive performance.

<figure class="architecture-figure"><a href="assets/framework.png" data-view-figure aria-label="Open the full-resolution DeepTAN algorithm framework"><img src="assets/framework-preview.webp" width="720" height="505" loading="lazy" alt="DeepTAN architecture from the public repository: feature filtering and guidance-graph construction feed graph attention, multi-scale pooling, feature reconstruction, phenotype prediction and gene association inference."></a><figcaption>DeepTAN framework from the authors’ <a href="https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/assets/deeptan_framework.png">public repository</a>. Open the image to inspect it at its original resolution.</figcaption></figure>

## Follow the data through the software

| Stage | Supply | What you can use next |
| --- | --- | --- |
| [Format inputs](input-formats.html) | Single-cell or single-nucleus expression, or a sample-level bulk molecular matrix, plus aligned targets | Train, validation and test measurement Parquets and a label Parquet |
| [Build a guidance graph](guidance-graph.html) | Training measurements only, with an extensionless output prefix | Paired `.npz` and `.parquet` files defining the retained features and candidate edges |
| [Prepare LitData](litdata.html) | The paired training files, validation/test measurements and labels | Streamable `trn`, `val`, `tst` directories plus the feature vocabulary and label metadata |
| [Fit a baseline](training.html) | The LitData parent, task type, batch and device settings | Selected Lightning checkpoint and training logs |
| [Adapt to a context](finetuning.html) | A compatible baseline, context data, target definition and context configuration | A context checkpoint and metadata that record the fit |
| [Predict](prediction.html) | The matching checkpoint and one prepared split | HDF5 with sample embeddings, reconstructed features and phenotype scores |
| [Extract a network](networks.html) | Baseline and adapted checkpoints, matched context graphs and a feature map | Gene-pair similarities, changes with adaptation, and inputs for module or hub analysis |

Baseline prediction can follow baseline training directly. Context-specific extraction uses checkpoints on either side of adaptation. These are two routes through the software. [End-to-end baseline example](quickstart.html) · [Context workflows](case-studies.html)

## Inside the model

**Which features can communicate?** `mi2graph` selects variable features in the training set, scores pairs using normalized maximal information coefficient (NMIC), and retains a sparse topology. The Python dataset uses this topology to construct observation graphs. Nonzero measurements and training-derived feature selections determine which nodes enter a sample graph. The feature vocabulary preserves a gene’s identity across samples. [Graph construction](guidance-graph.html) · [Dataset implementation](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/utils/data.py)

**How is a sample represented?** The encoder combines a learned feature-identity embedding with the measured value. GATv2 message passing updates node representations, and the adaptive multi-scale graph pooling module aggregates them into a sample embedding. In the released forward pass, the encoder receives feature measurements, feature identities and connectivity (`edge_index`). NMIC influences the topology through edge filtering, and the attention layers learn how to combine neighboring representations. [Model](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/model.py) · [Encoder and decoder modules](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/src/deeptan/graph/modules.py)

**What is learned from supervision?** A decoder uses the sample embedding and feature identities to estimate molecular values. A second head predicts the sample-level target. Evaluate reconstruction against aligned molecular measurements and phenotype prediction against held-out sample targets. Sample embeddings are also available for clustering. [Prediction outputs](prediction.html)

## Choose the result that matches the question

| Research question | Read from the software | Interpretation |
| --- | --- | --- |
| Do cells or samples group by biological state? | `g_embedding` per observation | Cluster or visualize the embeddings, then compare with independent annotations and batches. |
| How well are molecular states represented? | `node_recon_all` per observation | Compare estimates with the aligned molecular matrix in the model’s feature order and scale. |
| Can a held-out phenotype be predicted? | `labels` in each prediction batch | For classification, convert logits to probabilities or class indices. For regression, compare scores with the target on its training scale. |
| Which associations change with context? | `w_pre`, `w_ft` and `delta_w` per gene pair | Compare learned cosine similarities on the same context graphs. |
| Which modules or genes merit follow-up? | A filtered edge table, module membership and hub rankings | Examine connected gene programs and prioritize candidates for external annotation or experimental study. |

For a first run, use the [downloadable quick start](quickstart.html). For tissue classification, cell populations and quantitative flowering time, see the [biological case studies](case-studies.html).
