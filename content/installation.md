# Install DeepTAN

Set up the Python package for model training and the Rust program used to construct guidance graphs. This guide uses the published DeepTAN 0.1.1 wheel and the matching interfaces from a fixed repository revision.

## Choose an environment

Use a Linux x86-64 machine with Git, a C/C++ build toolchain and a stable Rust toolchain with Cargo. For GPU training, the NVIDIA driver must support the CUDA 12.8 PyTorch build. CPU builds can run the data checks and small examples. For CPU-only model training, use the data-loader instructions in the [training guide](training.html#train-with-the-cpu-build). Python 3.11 is used throughout this guide. DeepTAN declares Python 3.10 through 3.13 and pins PyTorch to 2.7.0. The Python version, PyTorch build and compiled PyTorch Geometric extensions must agree. [Package metadata](https://pypi.org/project/deeptan-network/0.1.1/) · [PyTorch builds](https://pytorch.org/get-started/previous-versions/) · [Install Rust](https://rustup.rs/)

Run the following in a shell where Conda is initialized. With an existing Python 3.11 installation, you can also create a virtual environment with `python3.11 -m venv .venv` and activate it with `source .venv/bin/activate`.

```bash
conda create -n deeptan python=3.11 pip -y
conda activate deeptan
python -m pip install --upgrade pip
```

## Install the Python packages

Set `DEEPTAN_TORCH_BUILD` to `cu128` for an NVIDIA GPU or `cpu` for a CPU installation. The commands use that choice for both PyTorch and its compiled graph extensions. The binary-only option makes a missing extension wheel visible during installation. [CUDA wheel index](https://data.pyg.org/whl/torch-2.7.0+cu128.html) · [CPU wheel index](https://data.pyg.org/whl/torch-2.7.0+cpu.html)

```bash
export DEEPTAN_TORCH_BUILD=cu128
python -m pip install torch==2.7.0 torchvision==0.22.0 torchaudio==2.7.0 \
  --index-url "https://download.pytorch.org/whl/$DEEPTAN_TORCH_BUILD"

python -m pip install 'torch-geometric==2.6.1'
python -m pip install --only-binary=:all: \
  --find-links "https://data.pyg.org/whl/torch-2.7.0+$DEEPTAN_TORCH_BUILD.html" \
  pyg_lib torch_scatter torch_sparse torch_cluster torch_spline_conv

python -m pip install 'deeptan-network==0.1.1' 'polars>=1.30,<2'
python -m pip check
```

`deeptan-network` is the distribution name on PyPI. Python code imports `deeptan`. Read the installed distribution version with `importlib.metadata`. The package's internal `__version__` still reports 0.1.0 in the 0.1.1 wheel.

For this release, keep Polars in the 1.x series when running the bulk workflow. Its target loader calls `with_row_count`, an API removed in Polars 2. The install command above selects a compatible version. [Bulk target loader](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/DeepTAN_finetune/Bulk_DeepTAN_finetune/src/Run01_build_Bulk_DeepTAN_LitData.py#L949-L992)

## Get the source and build mi2graph

The checkout supplies `mi2graph`, data preparation examples and the context-specific fine-tuning scripts. All shell examples in these guides start at the root of this checkout. The checkout declares Python package version 0.1.0. Keep the PyPI installation above active to follow the 0.1.1 examples. [Pinned source tree](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e) · [Rust source and lockfile](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/mi2graph)

```bash
git clone https://github.com/wangying608/deeptan.git
cd deeptan
git checkout --detach 3d1c56039aa602e19d929b433c7a701e09d4ab9e
cargo install --locked --path ./mi2graph
mi2graph --help
```

With the default Rust installation, Cargo places the executable in `$HOME/.cargo/bin`. If the build succeeds but the shell cannot find `mi2graph`, run `source "$HOME/.cargo/env"` and repeat the help command.

## Verify the installation

The check below imports each compiled graph extension and performs a small scatter operation on the selected device. The GPU build should print release `0.1.1`, PyTorch `2.7.0+cu128`, CUDA `12.8` and a result of `5.0`. With the CPU build, the CUDA runtime reads `None` and the sum is also `5.0`.

```bash
python - <<'PY'
from importlib.metadata import version

import torch
import pyg_lib
import torch_cluster
import torch_sparse
import torch_spline_conv
from torch_scatter import scatter_add

assert version("deeptan-network") == "0.1.1"
assert torch.__version__.split("+")[0] == "2.7.0"
print("DeepTAN", version("deeptan-network"), "PyTorch", torch.__version__)
print("CUDA runtime", torch.version.cuda, "GPU available", torch.cuda.is_available())
device = "cuda" if torch.version.cuda else "cpu"
if device == "cuda":
    assert torch.cuda.is_available(), "Check the driver and GPU visibility"
values = torch.tensor([2.0, 3.0], device=device)
groups = torch.tensor([0, 0], device=device)
result = scatter_add(values, groups, dim=0).item()
assert result == 5.0
print("Scatter sum", result)
PY
deeptan-litdata --help
deeptan-fit --help
```

An `undefined symbol` error when importing an extension usually indicates incompatible binary builds. Compare `torch.__version__` and `torch.version.cuda` with the PyG wheel index before reinstalling the extension in the active environment. If the GPU availability check fails, run `nvidia-smi` on the machine running Python and check which GPU devices the job can see.

Once the command-line tools and device check succeed, use the small downloadable dataset to build a graph, fit a model and inspect held-out predictions. [Quick start](quickstart.html)
