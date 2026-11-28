"""Draw gene co-detection from the public Arabidopsis seedling H5AD.

Dependencies: h5py and NumPy. The figure summarizes observed expression.
"""
import argparse
from pathlib import Path
from xml.etree import ElementTree as ET

import h5py
import numpy as np


POPULATIONS = ("Epidermal", "Guard", "Mesophyll", "Stele")
COLORS = ("#14695f", "#456e93", "#a45d37", "#785d79")


def select_features(h5, genes_per_group, min_detection):
    x = h5["X"]
    labels = h5["obs/CellType"]
    categories = list(labels["categories"].asstr()[:])
    codes = labels["codes"][:]
    if x.attrs["encoding-type"] != "csr_matrix" or np.any(codes < 0):
        raise ValueError("The seedling example expects CSR expression and complete CellType labels.")
    expected = [f"seedling_{name}" for name in POPULATIONS]
    if set(categories) != set(expected):
        raise ValueError("Use the released seedling H5AD with its four annotated populations.")
    class_index = np.array([expected.index(name) for name in categories])
    groups = class_index[codes]
    indptr, indices, values = x["indptr"][:], x["indices"][:], x["data"][:]
    rows = [indices[a:b][values[a:b] > 0] for a, b in zip(indptr[:-1], indptr[1:])]
    genes = h5["var/_index"].asstr()[:]
    counts = np.zeros((len(POPULATIONS), len(genes)), dtype=int)
    for group, row in zip(groups, rows):
        np.add.at(counts[group], np.unique(row), 1)
    group_n = np.bincount(groups, minlength=len(POPULATIONS))[:, None]
    if np.any(group_n == 0):
        raise ValueError("Each annotated population needs at least one observation.")
    totals = counts.sum(axis=0)
    variable = (totals > 0) & (totals < len(rows))
    detection = counts / group_n
    enrichment = detection - (totals - counts) / (len(rows) - group_n)

    selected, selected_groups = [], []
    used = set()
    for group in range(len(POPULATIONS)):
        eligible = variable & (detection[group] >= min_detection)
        ranked = np.argsort(-enrichment[group], kind="stable")
        chosen = [i for i in ranked if eligible[i] and i not in used][:genes_per_group]
        selected.extend(chosen)
        used.update(chosen)
        selected_groups.extend([group] * len(chosen))
    if len(selected) < 2:
        raise ValueError("Fewer than two variable genes passed the detection threshold.")
    lookup = np.full(len(genes), -1, dtype=int)
    lookup[selected] = np.arange(len(selected))
    detected = np.zeros((len(rows), len(selected)), dtype=bool)
    for index, row in enumerate(rows):
        matches = lookup[row]
        detected[index, matches[matches >= 0]] = True
    return np.array(selected_groups), detected


def network(detected, groups, neighbors):
    corr = np.corrcoef(detected.T)
    np.fill_diagonal(corr, -np.inf)
    edges = set()
    for i, scores in enumerate(corr):
        for j in np.argsort(-scores, kind="stable")[:neighbors]:
            if scores[j] > 0:
                edges.add(tuple(sorted((i, int(j)))))
    ordered_edges = sorted(edges)
    anchors = np.array([[142., 104.], [364., 73.], [269., 216.], [456., 195.]])
    rng = np.random.default_rng(47)
    pos = anchors[groups] + rng.normal(0, 32, (len(groups), 2))
    for step in range(360):
        dx = pos[:, None, :] - pos[None, :, :]
        d2 = np.square(dx).sum(axis=2) + 1.1
        force = (dx * (1250 / d2 ** 1.5)[:, :, None]).sum(axis=1)
        force += (anchors[groups] - pos) * 0.024
        for i, j in ordered_edges:
            dist = np.sqrt(d2[i, j])
            spring = (pos[j] - pos[i]) * (dist - 32) / dist * 0.040
            force[i] += spring
            force[j] -= spring
        pos += np.clip(force, -3, 3) * (1 - 0.45 * step / 360)
    pos = (pos - pos.min(axis=0)) / np.maximum(np.ptp(pos, axis=0), 1e-9)
    return ordered_edges, pos * [434, 210] + [58, 26]


def tag(parent, name, **attrs):
    return ET.SubElement(parent, name, {k.replace("_", "-"): str(v) for k, v in attrs.items()})


def draw(path, groups, edges, pos):
    svg = ET.Element("svg", {"xmlns": "http://www.w3.org/2000/svg", "viewBox": "0 0 550 308",
                              "width": "550", "height": "308", "role": "img", "aria-labelledby": "title desc"})
    tag(svg, "title", id="title").text = "Gene co-detection in public Arabidopsis seedling nuclei"
    tag(svg, "desc", id="desc").text = (
        "Edges show positive correlations of observed gene detection. Node size indicates "
        "displayed degree. The legend identifies the population used to select each gene."
    )
    tag(svg, "rect", id="background", x="0", y="0", width="550", height="308", fill="#f9f8f3")
    lines = tag(svg, "g", id="positive-co-detection-edges", stroke_width="1.15", stroke_linecap="round")
    degree = np.zeros(len(groups), dtype=int)
    for i, j in edges:
        degree[[i, j]] += 1
        same = groups[i] == groups[j]
        tag(lines, "line", id=f"edge-{i}-{j}", x1=f"{pos[i, 0]:.2f}", y1=f"{pos[i, 1]:.2f}",
            x2=f"{pos[j, 0]:.2f}", y2=f"{pos[j, 1]:.2f}", stroke=COLORS[groups[i]] if same else "#62726f",
            opacity=".50" if same else ".35")
    nodes = tag(svg, "g", id="genes", stroke="#273c39", stroke_width=".7")
    for i, group in enumerate(groups):
        dot = tag(nodes, "circle", id=f"gene-{i}", cx=f"{pos[i, 0]:.2f}", cy=f"{pos[i, 1]:.2f}",
                  r=f"{2.5 + 0.52 * degree[i]:.2f}", fill=COLORS[group])
        tag(dot, "title").text = f"Gene selected in {POPULATIONS[group].lower()} nuclei"
    legend = tag(svg, "g", id="cell-populations", font_family="Arial, Helvetica, sans-serif", font_size="14",
                 fill="#273c39")
    for x, name, color in zip((62, 188, 286, 422), POPULATIONS, COLORS):
        tag(legend, "circle", cx=x, cy=277, r=5, fill=color, stroke="#273c39", stroke_width=".7")
        tag(legend, "text", x=x + 11, y=282).text = name
    ET.indent(svg)
    path.write_bytes(ET.tostring(svg, encoding="utf-8", xml_declaration=True) + b"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.ArgumentDefaultsHelpFormatter)
    parser.add_argument("h5ad", type=Path, help="Public seedling_finetune.h5ad input")
    parser.add_argument("output", type=Path, help="Output SVG path")
    parser.add_argument("--genes-per-group", type=int, default=12, help="Maximum unique genes per population")
    parser.add_argument("--min-detection", type=float, default=0.05, help="Minimum within-population detection fraction")
    parser.add_argument("--neighbors", type=int, default=4, help="Maximum outgoing choices per gene before undirected union")
    args = parser.parse_args()
    if args.genes_per_group < 1 or args.neighbors < 1 or not 0 <= args.min_detection <= 1:
        parser.error("Use positive gene/neighbor limits and a detection fraction between zero and one.")
    with h5py.File(args.h5ad, "r") as handle:
        groups, detected = select_features(handle, args.genes_per_group, args.min_detection)
    edges, positions = network(detected, groups, args.neighbors)
    draw(args.output, groups, edges, positions)
    print(f"Saved {args.output} with {len(groups)} genes and {len(edges)} undirected edges.")
