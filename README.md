# DeepTAN documentation

[Read the documentation](https://tvtmzm.github.io/deeptan-docs/) for [DeepTAN](https://github.com/wangying608/deeptan), a deep learning toolkit for trait-associated gene networks. The guides cover [deeptan-network 0.1.1](https://pypi.org/project/deeptan-network/0.1.1/) and [source revision 3d1c560](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e). The [versioned Zenodo record](https://doi.org/10.5281/zenodo.24622144) archives the software.

## Citation

Wang Y., Meng Z., Hu X., Wu C., Feng J., Li Z., and Miao Z. (2027). DeepTAN: A graph-based deep learning architecture for trait-aware gene network inference and functional gene prioritization. *Molecular Plant*. [10.1016/j.molp.2026.11.016](https://doi.org/10.1016/j.molp.2026.11.016)

The [documentation citation page](https://tvtmzm.github.io/deeptan-docs/citation.html) provides BibTeX and the software archive DOI.

## Build and preview

Use Node.js 22 or newer with npm. From this directory, run

```sh
npm ci
npm run build
python -m http.server 8000 --directory dist
```

Open `http://localhost:8000/`. The build generates static pages, a local search index and a self-contained asset directory. Fonts, figures and scripts are served by the documentation site. Building the site requires neither DeepTAN nor a biological dataset.

## Edit and publish

- Edit the Markdown chapters in `content/`. Their IDs, ordering and reference software version are in `scripts/catalog.mjs`. Heading text determines section URLs.
- Edit the article record in `scripts/publication.mjs` to update the website's paper link, citation page and downloadable BibTeX. Update this README if the recommended citation changes.
- The homepage and shared layouts are in `scripts/ui.mjs`. Site-wide styles are in `assets/styles.css` with reading layouts in `assets/documentation.css`. The network illustrations are in `scripts/network-figure.mjs`. The shared motion controller and styles are in `assets/`.
- For a new public download or figure, record the source and how it was generated, then add its filename to `publicFiles` in `scripts/build.mjs`. Keep working data outside the website repository. The downloadable practice dataset can be regenerated with `examples/make_demo_inputs.py`.
- Preview changes and merge to `main` in [the documentation repository](https://github.com/TvTmzm/deeptan-docs). The [Publish documentation workflow](https://github.com/TvTmzm/deeptan-docs/actions/workflows/pages.yml) builds and publishes `dist/` at the existing Pages address. In **Settings → Pages**, the deployment source is **GitHub Actions**.

## Scientific content and data provenance

The homepage uses a simulated undirected graph with a fixed topology. Positions drift and nearby edges carry particles in response to the pointer. A decorative particle field spans the viewport independent of the example graph. Both effects start automatically and respect the system preference for reduced motion. Select an example node with the pointer or keyboard. Escape clears the selection and restores the original layout while the graph has focus. The seedling case study uses a separate, reproducible figure derived from the [authors’ public seedling data](https://github.com/wangying608/deeptan/tree/3d1c56039aa602e19d929b433c7a701e09d4ab9e/data). The case page identifies the source and selection rule and links the [figure generator](examples/seedling_graph.py). It describes co-detection separately from learned DeepTAN associations.

All four Parquet tables in `examples/deeptan-demo-inputs.zip` are simulated. The table checks, readback examples and illustrative command settings teach the file contracts. Dataset splits, identifiers, hardware settings and biological analysis thresholds for a new project depend on that project’s data and research question. The bulk case demonstrates the target transformation on the released phenotype tables without displaying individual records.

When documenting a new software release, check the wheel’s entry points and signatures, repository scripts, configuration paths and distributed checkpoints. Checkpoint-backed training, prediction and transfer require a compatible scientific runtime and model artifacts.

## Asset credits

- The [original framework figure](https://github.com/wangying608/deeptan/blob/3d1c56039aa602e19d929b433c7a701e09d4ab9e/assets/deeptan_framework.png) is from the DeepTAN authors. The site uses a smaller WebP preview and provides the original PNG. Its source license is in `assets/DeepTAN-LICENSE.txt`.
- [STIX Two Text](https://github.com/stipub/stixfonts) and [Inter](https://github.com/rsms/inter) are self-hosted under the SIL Open Font License. See `assets/STIX-OFL.txt` and `assets/Inter-OFL.txt`.
- The GitHub mark is from [Primer Octicons](https://github.com/primer/octicons/blob/main/icons/mark-github-24.svg). The PyPI mark is from [PyPI Warehouse](https://github.com/pypi/warehouse/blob/main/warehouse/static/images/logo-small.svg). Their source licenses are included in `assets/Octicons-LICENSE.txt` and `assets/Warehouse-LICENSE.txt`.
