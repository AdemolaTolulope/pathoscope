# PATHOSCOPE

**Connecting environmental exposures, molecular mechanisms and human disease.**

PATHOSCOPE is a source-aware biomedical and environmental research interface. The current milestone redesign centers the Parkinson disease / PINK1–PRKN mitochondrial-quality-control case study. It deliberately separates curated biological context from unresolved exposure questions.

## What is implemented

- Responsive research workstation with collapsible desktop navigation and mobile drawer.
- Ten distinct routed workspaces: Discovery Command Centre, Disease Intelligence, Molecular Intelligence, Structural Lab, Interaction Intelligence, Environmental Intelligence, Compound Intelligence, Pathway Explorer, AI Research Agent, and Evidence & Reports.
- Interactive, source-attributed SVG pathway investigation map; selected nodes expose interpretation and source link. The environmental-exposure node is explicitly unresolved; no causal edge is claimed.
- **Live UniProt REST lookups** for the human PINK1 (Q9BXM7) and PRKN (O60260) records. API loading, failure, retry, record identifiers, review status, retrieval time, and direct source links are surfaced. No biological fallback/mock record is shown on API failure.
- Source-linked Reactome pathway reference R-HSA-5205685. In this phase it is a cited source link, not a live Reactome API integration.
- DGI state is explicitly “not evaluated”; missing local integration is not misrepresented as an evidence gap.
- Working global case-study search (`Ctrl/⌘ + K`), notification empty state, persistent dark/light theme, and responsive layout.

## Scientific integrity and scope

- UniProt record details are retrieved from `https://rest.uniprot.org/uniprotkb/{accession}.json` at runtime.
- Reactome R-HSA-5205685 is linked as the source for pathway context. The pathway page is not API-fetched in this milestone.
- PubMed, PubChem, ChEMBL, NCBI Gene, Open Targets, STRING, RCSB PDB, AlphaFold DB, and exposure datasets are **not connected**.
- No protein structure is fabricated or loaded. Mol* is not yet installed.
- No AI model, coordinator, research agents, paper retrieval, evidence conflict analysis, DGI scoring, chemical exposure retrieval, docking, binding score, causal inference, or report export is implemented.
- Statements in the curated case-study frame link to source records and should be reviewed in their source context before scientific use. Environmental associations are not causal claims.

## Run locally

```bash
cd pathoscope
npm install
npm run dev
```

Vite is configured for host `0.0.0.0` and port `5173` for preview environments. Build and checks:

```bash
npm run build
npm run lint
npm run preview
```

## Architecture

```text
src/
  components/layout/      app shell, navigation, search, notification drawer
  components/science/     live UniProt source lookup with loading/error states
  components/viz/         interactive, annotated SVG investigation map
  components/ui/          reusable avatar and icon-button primitives
  context/                theme, navigation and overlay state
  data/science.ts         source identifiers, case-study statements, UniProt client
  pages/                  command centre and routed research workspaces
  types/                  shared application types
  index.css               visual tokens, component styles, responsive states
```

React, TypeScript, Vite, Tailwind CSS, and Lucide are retained. The map is purpose-built SVG rather than a fabricated network-data chart. Recharts remains in the dependency set for future sourced quantitative views; it is not used for decorative metrics in this redesign.
