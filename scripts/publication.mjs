import {release, softwareDoi} from './catalog.mjs';

export const publication = {
  title: 'DeepTAN: A graph-based deep learning architecture for trait-aware gene network inference and functional gene prioritization',
  authors: [
    ['Ying', 'Wang'],
    ['Zeming', 'Meng'],
    ['Xiaona', 'Hu'],
    ['Chenhua', 'Wu'],
    ['Jiabao', 'Feng'],
    ['Zenglin', 'Li'],
    ['Zhenyan', 'Miao']
  ],
  journal: 'Molecular Plant',
  year: 2027,
  doi: '10.1016/j.molp.2026.11.016'
};

const {title, authors, journal, year, doi} = publication;
export const publicationUrl = 'https://doi.org/' + doi;
const citationAuthors = new Intl.ListFormat('en-US').format(
  authors.map(([given, family]) => `${family} ${given[0]}.`)
);

export const publicationBibtex = `@article{Wang${year}DeepTAN,
  author = {${authors.map(([given, family]) => `${family}, ${given}`).join(' and ')}},
  title = {${title.replace('DeepTAN', '{DeepTAN}')}},
  journal = {${journal}},
  year = {${year}},
  doi = {${doi}},
  url = {${publicationUrl}}
}
`;

export const citationMarkdown = `# Citation

Cite the *${journal}* article when using DeepTAN in your research. The Zenodo archive identifies the software release used in an analysis.

## Research article

> ${citationAuthors} (${year}). ${title}. *${journal}*. [${doi}](${publicationUrl})

## BibTeX

<a href="deeptan.bib" download>Download the article citation (.bib)</a>

~~~bibtex
${publicationBibtex.trimEnd()}
~~~

## Software archive

DeepTAN v${release} is archived on Zenodo. Reference the versioned software DOI to identify this release. [${softwareDoi}](https://doi.org/${softwareDoi})
`;
