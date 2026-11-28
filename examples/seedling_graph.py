"""Render a descriptive co-detection graph from the public seedling H5AD.

Usage: python seedling_graph.py seedling_finetune.h5ad seedling-network.svg
Dependencies: h5py, numpy. This plot uses observed expression, not model weights.
"""
import argparse
from pathlib import Path
from xml.etree import ElementTree as ET

import h5py
import numpy as np


def select_features(h5):
    x = h5["X"]
    labels = h5["obs/CellType"]
    codes = labels["codes"][:]
    classes = labels["categories"].asstr()[:]
    genes = h5["var/_index"].asstr()[:]
    if x.attrs["encoding-type"] != "csr_matrix" or np.any(codes < 0):
        raise ValueError("This example expects CSR expression and complete CellType labels.")
    indptr, indices, values = x["indptr"][:], x["indices"][:], x["data"][:]
    rows = [indices[a:b][values[a:b] > 0] for a, b in zip(indptr[:-1], indptr[1:])]
    counts = np.zeros((len(classes), len(genes)), dtype=int)
    for label, row in zip(codes, rows):
        np.add.at(counts[label], np.unique(row), 1)
    group_n = np.bincount(codes)[:, None]
    detection = counts / group_n
    enrichment = detection - (counts.sum(axis=0) - counts) / (len(rows) - group_n)
    selected, groups = [], []
    for k in range(len(classes)):
        for index in np.argsort(-enrichment[k], kind="stable"):
            if index not in selected and detection[k, index] >= 0.05:
                selected.append(index)
                groups.append(k)
                if groups.count(k) == 12:
                    break
    lookup = np.full(len(genes), -1, dtype=int)
    lookup[selected] = np.arange(len(selected))
    detected = np.zeros((len(rows), len(selected)), dtype=bool)
    for r, row in enumerate(rows):
        matches = lookup[row]
        detected[r, matches[matches >= 0]] = True
    return genes[selected], np.array(groups), classes, detected


def network(detected, groups):
    corr = np.corrcoef(detected.T)
    np.fill_diagonal(corr, -np.inf)
    edges = set()
    for i in range(len(groups)):
        for j in np.argsort(-corr[i], kind="stable")[:4]:
            if corr[i, j] > 0:
                edges.add(tuple(sorted((i, int(j)))))
    # Anchor the four cell populations lightly. Within each population, connected
    # genes attract and all displayed genes repel. Coordinates are layout units.
    anchor = np.array([[142., 104.], [364., 73.], [269., 216.], [456., 195.]])
    rng = np.random.default_rng(47)
    pos = anchor[groups] + rng.normal(0, 32, (len(groups), 2))
    for t in range(360):
        dx = pos[:, None, :] - pos[None, :, :]
        d2 = np.square(dx).sum(axis=2) + 1.1
        force = (dx * (1250 / d2 ** 1.5)[:, :, None]).sum(axis=1)
        force += (anchor[groups] - pos) * 0.024
        for i, j in sorted(edges):
            dist = np.sqrt(d2[i, j])
            f = (pos[j] - pos[i]) * (dist - 32) / dist * 0.040
            force[i] += f
            force[j] -= f
        pos += np.clip(force, -3, 3) * (1 - 0.45 * t / 360)
    pos = (pos - pos.min(axis=0)) / np.ptp(pos, axis=0) * [402, 213] + [72, 46]
    return edges, pos


def draw(path, genes, groups, classes, detected, edges, pos):
    svg = ET.Element("svg", {"xmlns": "http://www.w3.org/2000/svg", "viewBox": "0 0 550 308",
                              "width": "550", "height": "308", "role": "img", "aria-labelledby": "title desc"})
    ET.SubElement(svg, "title", id="title").text = "An Arabidopsis seedling co-detection graph"
    ET.SubElement(svg, "desc", id="desc").text = "Illustration derived from positive correlations of gene detection across seedling nuclei. Colours distinguish the populations used to select features. This is a descriptive input-data view."
    palette = ["#A9DAD0", "#BAD999", "#F0B891", "#8FBFCB"]
    def tag(parent, name, **attrs):
        return ET.SubElement(parent, name, {k.replace("_", "-"): str(v) for k, v in attrs.items()})
    marks = tag(svg, "g", id="coordinate-marks", stroke="#76A99E", stroke_width="0.7", opacity=".48")
    for x, y in [(24, 22), (526, 22), (24, 285), (526, 285)]:
        tag(marks, "path", d=f"M{x-4} {y}h8 M{x} {y-4}v8")
    lines = tag(svg, "g", id="positive-co-detection-edges")
    for i, j in sorted(edges):
        tag(lines, "line", id=f"edge-{i}-{j}", x1=f"{pos[i,0]:.2f}", y1=f"{pos[i,1]:.2f}",
            x2=f"{pos[j,0]:.2f}", y2=f"{pos[j,1]:.2f}", stroke=palette[groups[i]],
            opacity=".55" if groups[i] == groups[j] else ".29", stroke_width="1.0")
    nodes = tag(svg, "g", id="genes")
    degree = np.bincount(np.array(sorted(edges)).ravel(), minlength=len(genes))
    for i, gene in enumerate(genes):
        color = palette[groups[i]]
        r = 2.0 + 0.52 * degree[i]
        if degree[i] >= 7:
            tag(nodes, "circle", cx=f"{pos[i,0]:.2f}", cy=f"{pos[i,1]:.2f}", r=f"{r+4:.2f}", fill="none", stroke=color, opacity=".4", stroke_width=".7")
        dot = tag(nodes, "circle", id=f"gene-{gene}", cx=f"{pos[i,0]:.2f}", cy=f"{pos[i,1]:.2f}", r=f"{r:.2f}", fill=color, stroke="#173F3C", stroke_width=".95")
        ET.SubElement(dot, "title").text = f"{gene} · {classes[groups[i]]} · detected in {detected[:, i].sum()} nuclei"
    ET.indent(svg)
    ET.ElementTree(svg).write(path, encoding="utf-8", xml_declaration=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("h5ad", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with h5py.File(args.h5ad) as handle:
        genes, groups, classes, detected = select_features(handle)
    edges, positions = network(detected, groups)
    draw(args.output, genes, groups, classes, detected, edges, positions)
    print(f"{len(detected)} observations, {len(genes)} genes, {len(edges)} edges")

