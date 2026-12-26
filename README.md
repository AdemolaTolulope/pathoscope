<div align="center">

<img src="docs/banner.jpg" alt="PATHOSCOPE — thin glowing network of nodes, proteins and a leaf lattice converging on a central hub" width="100%">

# PATHOSCOPE

### Follow the evidence from exposure to disease.

**A source-aware biomedical research workstation.**
Ten connected workspaces trace the path from **environmental exposure → molecular mechanism → human disease** — and every node, edge, score and sentence carries the identifier, retrieval timestamp and source link of the record it came from.

[![CI](https://github.com/AdemolaTolulope/pathoscope/actions/workflows/ci.yml/badge.svg)](https://github.com/AdemolaTolulope/pathoscope/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-1f6f6f.svg)](LICENSE)
[![Sources](https://img.shields.io/badge/live%20sources-10%20public%20APIs-2f9e8f.svg)](#-live-sources)
[![No mock data](https://img.shields.io/badge/mock%20data-none-b8860b.svg)](#-scientific-integrity-rules)
[![React 19](https://img.shields.io/badge/React-19-149eca.svg?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646cff.svg?logo=vite&logoColor=white)](https://vite.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)

[Why](#-why-this-exists) · [Quickstart](#-quickstart) · [Workspaces](#-the-ten-workspaces) · [Sources](#-live-sources) · [API](#-api-surface) · [Integrity](#-scientific-integrity-rules) · [Roadmap](#-roadmap)

</div>

---

## Why this exists

Biomedical tools fail in two opposite ways: they **hide their sources**, or they **invent them**.

PATHOSCOPE is built around a single hard rule:

> **Nothing in this interface is asserted without a record behind it.** If a source is unavailable, the interface says so — it does not fill the gap with a plausible-looking protein, a fabricated structure, or a confident-sounding claim.

So when the network is down, you get an error state, not a mock. When a pathway question is real but the evidence is thin, the Research Agent returns **"insufficient source evidence"** instead of a hypothesis. When the exposure link is unresolved, the map draws a node and **refuses to draw a causal edge**.

That constraint is the product. Everything below is downstream of it.

The reference case study is **Parkinson's disease — the PINK1 / PRKN mitochondrial quality-control axis**, chosen because it is a genuinely unresolved exposure question: genetics are well annotated, environmental contributions are not.

---

## ⚡ Quickstart

**Requirements:** Node 20+ · Python 3.11+ · ~2 minutes.

```bash
git clone https://github.com/AdemolaTolulope/pathoscope.git
cd pathoscope
```

**1 — Backend gateway** (terminal A)

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8000
```

**2 — Frontend** (terminal B)

```bash
npm install
npm run dev
```

Open **http://localhost:5173** — Vite proxies `/api/*` to the gateway on port 8000, so there are no CORS settings or `.env` files to configure.

<details>
<summary><b>Other commands</b></summary>

```bash
npm run build      # typecheck (tsc -b) + production bundle → dist/
npm run preview    # serve the production build on :4173
npm run lint       # oxlint, 0 errors expected
pytest             # 9 unit tests, no network required
```

</details>

---

## 🚀 Deploy live on Render

One container serves everything: the `Dockerfile` builds the Vite bundle and FastAPI serves it alongside `/api/*` on a single origin — no separate static site, no CORS, no proxy config.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/AdemolaTolulope/pathoscope)

**Option A — dashboard (fastest, ~4 min)**

1. [render.com](https://dashboard.render.com) → **New + → Web Service** → connect the `pathoscope` repo.
2. **Language:** `Docker` · **Branch:** `main` · **Region:** closest to you (e.g. Frankfurt).
3. **Instance type:** `Free` · **Health check path:** `/api/health`.
4. Create — Render builds the image and deploys on every push to `main`.

**Option B — Blueprint (reproducible, uses the committed [`render.yaml`](render.yaml))**

**New + → Blueprint** → select the repo → **Apply**. The service, plan, region and health check are all declared in the file.

<details>
<summary><b>What the deployment does, and free-tier caveats</b></summary>

- Build: `node:22-alpine` runs `npm ci && npm run build` → static bundle.
- Runtime: `python:3.12-slim` installs `requirements.txt` and runs `uvicorn backend.main:app --host 0.0.0.0 --port $PORT` (Render injects `PORT`).
- Health check: `GET /api/health` returns the service status and the upstream source roster.
- SPA routing works on deep links (`/disease`, `/structural`, …) because FastAPI falls back to `index.html` for non-`/api` paths.
- **Free plan:** the instance sleeps after ~15 min idle, so the first request afterwards takes ~50 s to wake. Upgrade to a paid instance to keep it always-on.
- No database, secrets or API keys are required — every source is a public API called at request time.
- Local equivalent:

```bash
docker build -t pathoscope .
docker run -p 8000:8000 -e PORT=8000 pathoscope
```
</details>

---

## 🧭 The ten workspaces

Each route is a different question, not a different dashboard skin.

| Workspace | Route | The question it answers | Live sources |
|---|---|---|---|
| **Discovery Command Centre** | `/` | What is known, what is being looked at, and what is still open? | all |
| **Disease Intelligence** | `/disease` | Which disease concept is this, and which human genes does the source associate with it? | MONDO · NCBI Gene |
| **Molecular Intelligence** | `/molecular` | Which protein record, isoforms and disease annotations belong to this gene? | UniProtKB · NCBI Gene |
| **Structural Lab** | `/structural` | Is there experimental structure, predicted structure, or neither? | RCSB PDB · AlphaFold DB |
| **Interaction Intelligence** | `/interactions` | Which physical/functional partners does the source network report, with which channels and scores? | STRING |
| **Environmental Intelligence** | `/environment` | What does the literature say about this exposure, and what is its chemical identity? | PubMed · PubChem · ChEMBL |
| **Compound Intelligence** | `/compounds` | Identity, properties and measured assay activity — without inferring efficacy. | PubChem · ChEMBL |
| **Pathway Explorer** | `/pathways` | Which curated pathway participants and events connect these proteins? | Reactome |
| **AI Research Agent** | `/agent` | Given the evidence retrieved, what bounded follow-up question is answerable — and what is still missing? | STRING · Reactome |
| **Evidence & Reports** | `/evidence` | Can I assemble and review the retrieved evidence in one place? | all |

**Interface craft:** collapsible desktop nav with a mobile drawer, persistent dark/light theme, `Ctrl/⌘ + K` global case-study search, notification empty states, and an interactive SVG investigation map where every node exposes its interpretation and source link.

---

## 🔌 Live sources

Ten public APIs, called at runtime through a caching source gateway. No scrapers, no vendored data, no mocks.

| Source | Records used | Endpoint |
|---|---|---|
| **MONDO** via EBI OLS4 | Disease concepts, synonyms, IRIs | `ebi.ac.uk/ols4` |
| **NCBI Gene** (E-utilities) | Human gene records, disease field, summaries | `eutils.ncbi.nlm.nih.gov` |
| **UniProtKB REST** | Reviewed protein entries, function & disease annotations | `rest.uniprot.org` |
| **Reactome Content Service** | Pathway search, participants, events, references | `reactome.org/ContentService` |
| **STRING** | Physical / functional interaction networks, channel scores | `string-db.org/api` |
| **PubMed** (E-utilities) | Literature matches, abstracts metadata | `eutils.ncbi.nlm.nih.gov` |
| **PubChem** PUG REST | Chemical identity, formula, SMILES, XLogP, TPSA | `pubchem.ncbi.nlm.nih.gov` |
| **ChEMBL** API | Molecule records, max phase, reported assay activities | `ebi.ac.uk/chembl` |
| **RCSB PDB** | Experimental structures, method, resolution, citations | `data.rcsb.org` · `files.rcsb.org` |
| **AlphaFold DB** | Predicted models, pLDDT, model version | `alphafold.ebi.ac.uk` |

Responses are cached in-process (15 min for records, 6 h for coordinate files) and every payload returns a `source` block with `database`, `identifier`, `url`, and `retrieved_at`.

---

## 🏗 Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["React 19 + TypeScript<br/>10 routed workspaces<br/>3Dmol.js structure viewer"]
    end

    subgraph Gateway["FastAPI source gateway  :8000"]
        R["17 read-only /api routes<br/>input validation · regex guards"]
        C["TTL cache<br/>records 15 min · files 6 h"]
        N["Normalisers<br/>source → typed records"]
        E["DGI evidence engine<br/>bounded question generation"]
    end

    subgraph Upstream["Public scientific APIs"]
        U["UniProtKB · Reactome · STRING<br/>NCBI Gene · PubMed · PubChem · ChEMBL<br/>RCSB PDB · AlphaFold DB · MONDO/OLS4"]
    end

    UI -- "relative /api calls<br/>(Vite proxy)" --> R
    R --> C --> N
    R --> E
    C --> Upstream
```

**Why a gateway instead of calling APIs from the browser?** One place for rate limits, caching, timeouts, response normalisation, input validation, and a consistent provenance envelope — plus the browser never needs third-party keys or permissive CORS.

```
.
├── docs/banner.jpg            # README artwork
├── index.html                 # Vite entry
├── src/
│   ├── App.tsx                # routed shell
│   ├── components/
│   │   ├── layout/            # Sidebar · Topbar · Overlays (search, notifications)
│   │   ├── science/           # 10 workbenches (disease, protein, structure, DGI, reports…)
│   │   ├── viz/               # InvestigationMap — interactive source-attributed SVG
│   │   ├── interaction/       # interaction.css
│   │   └── ui/                # primitives
│   ├── context/               # AppContext · InvestigationContext
│   ├── data/                  # api.ts (typed client) · science.ts
│   ├── pages/                 # Overview · ModulePage
│   └── index.css              # design system
├── backend/
│   ├── main.py                # FastAPI gateway: routes, validation, caching
│   ├── science.py             # source constants, normalisers, DGI engine
│   └── tests/                 # 9 pytest unit tests
├── requirements.txt
└── package.json
```

---

## 🧪 API surface

`GET` only. Interactive docs at **http://localhost:8000/docs**.

| Endpoint | Purpose | Key params |
|---|---|---|
| `/api/health` | Service + source roster | — |
| `/api/diseases/search` | MONDO concept search | `q`, `limit` |
| `/api/diseases/genes` | Human genes matching a disease field | `disease`, `limit` |
| `/api/proteins` | Batch protein records | `accessions` (1–8) |
| `/api/proteins/{accession}` | Single UniProtKB record | `accession` |
| `/api/proteins/search` | Protein by gene symbol | `gene`, `limit` |
| `/api/genes/{symbol}` | NCBI Gene record | `symbol` |
| `/api/pathways` | Reactome pathway search | `query` |
| `/api/pathways/{stable_id}` | Pathway participants, events, references | `stable_id` |
| `/api/interactions` | STRING network + channel scores | `genes`, `network_type`, `required_score`, `add_nodes` |
| `/api/structures` | Experimental + predicted structures | `accession` |
| `/api/structures/file` | Coordinate file, entity-verified | `source`, `accession`, `structure_id` |
| `/api/compounds/search` | Chemical identity & properties | `q`, `limit` |
| `/api/compounds/{chembl_id}/activities` | Reported assay activities | `limit` |
| `/api/environment/search` | Literature + chemical identity for an exposure | `q`, `limit` |
| `/api/publications` | PubMed matches | `query`, `limit` |
| `/api/dgi` | Bounded follow-up question from retrieved evidence | — |

Every request is validated before it leaves the gateway (gene-symbol, UniProt accession, PDB ID and ChEMBL ID regexes; length caps; entity cross-checks before serving a coordinate file).

---

## ⚖️ Scientific integrity rules

These are enforced in code, not just in copy:

- **No fabricated fallback.** API failure surfaces as a failure — never as a stand-in record.
- **Empty ≠ absent.** An empty result is labelled "no matching source record returned", never "no relationship exists".
- **Scores stay upstream.** STRING combined scores are shown on their documented 0–1 scale and explicitly are *not* recalculated probabilities, binding affinities or causal weights.
- **Assay ≠ effect.** ChEMBL activity rows are assay-specific observations; clinical phase is not efficacy.
- **Exposure is unresolved by default.** The investigation map draws no chemical→disease causal edge. No concentration, population estimate or exposure quantification is inferred.
- **Literature ≠ measurement.** PubMed matches are publications, not biomonitoring data.
- **The agent asks, it does not claim.** `evidence-coverage-v0.1` returns a bounded question or `insufficient_source_evidence`; `gap_claim` is always `false`. No novelty or literature-saturation analysis is performed.
- **Structure provenance.** Experimental (RCSB) and predicted (AlphaFold) models are labelled separately, with method, resolution, pLDDT and entity-level accession verification before any coordinate file is served.

**What this prototype deliberately does not do:** docking, binding-affinity prediction, exposure quantification, causal inference, systematic contradiction review, or automated report export.

> **Research prototype.** Not a medical device, diagnostic tool or clinical decision support system. Do not use it for patient care. Statements link to source records and must be reviewed in their original context.

---

## 🗺 Roadmap

- [ ] Deeper evidence assembly in **Evidence & Reports** — structured, exportable review packets with source citations
- [ ] Multi-disease workspaces (the case-study frame is already parameterised)
- [ ] Systematic contradiction review across publications for a candidate claim
- [ ] Replace the STRING-only agent with a multi-source evidence-coverage engine
- [ ] Optional persistent cache layer (Redis) for multi-user deployments
- [ ] Playwright end-to-end suite alongside the current unit tests

---

## 👤 Author

**Ademola Emmanuel Tolulope** — [@AdemolaTolulope](https://github.com/AdemolaTolulope)

Designed and built this research workstation: the ten workspaces, the FastAPI source gateway, and the provenance rules that keep every claim traceable to a record.

---

## 🤝 Contributing

1. Fork, branch from `main`, and keep changes scoped to one workspace or one endpoint.
2. **Scientific-claim changes need a source.** A new claim in the UI must carry a live record or be labelled as unresolved.
3. Before opening a PR: `npm run build && npm run lint && pytest`.
4. Describe *what evidence* your change surfaces, and what it still cannot say.

Bug reports are most useful with the endpoint, the query, and the `retrieved_at` timestamp from the failing payload.

---

## 📄 License

[MIT](LICENSE) — use it, fork it, ship it. Attribution appreciated.

## 🙏 Acknowledgements

Built on public science infrastructure: [UniProt](https://www.uniprot.org/), [Reactome](https://reactome.org/), [STRING](https://string-db.org/), [NCBI](https://www.ncbi.nlm.nih.gov/) (Gene, PubMed, PubChem), [ChEMBL](https://www.ebi.ac.uk/chembl/), [RCSB PDB](https://www.rcsb.org/), [AlphaFold DB](https://alphafold.ebi.ac.uk/), [MONDO](https://www.ebi.ac.uk/ols4/ontologies/mondo) and the [EBI Ontology Lookup Service](https://www.ebi.ac.uk/ols4/). Interface built with [React](https://react.dev), [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com), [Recharts](https://recharts.org), [3Dmol.js](https://3dmol.org) and [FastAPI](https://fastapi.tiangolo.com).

<div align="center">
<sub><b>PATHOSCOPE</b> · exposure · mechanism · disease · every claim sourced<br/>Built by <a href="https://github.com/AdemolaTolulope">Ademola Emmanuel Tolulope</a></sub>
</div>
