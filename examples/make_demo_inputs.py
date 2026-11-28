"""Generate the simulated molecular measurements and labels for the DeepTAN quick start.

All sample IDs, features and signals are created locally from a fixed seed. The
split sizes and signal settings reproduce this download for a software check.
"""

import argparse
import random
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq


def make_demo_inputs(out: Path) -> None:
    rng = random.Random(4107)
    feature_names = [f"feature_{i:02d}" for i in range(1, 33)]
    classes = ["class_A", "class_B", "class_C"]
    splits = {"trn": 16, "val": 4, "tst": 4}  # Samples per class
    out.mkdir(parents=True, exist_ok=True)
    for stem in (*splits, "labels"):
        if (out / f"{stem}.parquet").exists():
            raise FileExistsError(f"Choose a fresh output directory: {out}")

    all_labels = []
    for split, samples_per_class in splits.items():
        rows = []
        for index in range(samples_per_class):
            for group, class_name in enumerate(classes):
                sample = f"{split}_{index:02d}_{group}"
                row = {"obs_names": sample}
                shared = [rng.uniform(0.8, 2.5) for _ in classes]
                absent = set(rng.sample(feature_names, 4))
                for i, gene in enumerate(feature_names):
                    module = i % len(classes)
                    signal = shared[module] + 2.5 * (module == group)
                    row[gene] = 0.0 if gene in absent else round(signal + rng.uniform(0, 0.7), 3)
                rows.append(row)
                all_labels.append({"bc": sample, **{name: int(name == class_name) for name in classes}})
        rng.shuffle(rows)
        pq.write_table(pa.Table.from_pylist(rows), out / f"{split}.parquet")
        print(f"{split}: {len(rows)} observations, {len(feature_names)} molecular features")
    pq.write_table(pa.Table.from_pylist(all_labels), out / "labels.parquet")
    print(f"labels: {len(all_labels)} observations, {len(classes)} target columns")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("work/demo"))
    make_demo_inputs(parser.parse_args().out)
