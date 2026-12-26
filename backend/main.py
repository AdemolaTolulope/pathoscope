from __future__ import annotations

import asyncio
import time
import os
import re
from urllib.parse import quote
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from .science import (
    ALPHAFOLD, EUTILS, RCSB_DATA, RCSB_FILES, RCSB_SEARCH, REACTOME, STRING, UNIPROT,
    ACCESSION_RE, GENE_RE, PDB_RE, TAXON_HUMAN,
    TTLCache, cache_key, human_protein, normalize_gene_summary,
    normalize_pubmed_summary, normalize_reactome_pathway, normalize_reactome_search,
    normalize_string_interactions, normalize_mondo_search, evaluate_dgi_evidence, utc_now,
)

USER_AGENT = "PATHOSCOPE/0.3 (biomedical research prototype; public-source retrieval)"

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.http = httpx.AsyncClient(timeout=httpx.Timeout(25.0, connect=8.0), follow_redirects=True, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    app.state.cache = TTLCache(ttl=900)
    app.state.file_cache = TTLCache(ttl=21600)
    yield
    await app.state.http.aclose()

app = FastAPI(title="PATHOSCOPE Scientific Source Gateway", version="0.3.0", lifespan=lifespan)

# Upstream sources (NCBI E-utilities especially) return 429/5xx under bursty
# load. Retrying briefly turns a transient blip into a successful retrieval
# instead of a failed panel that a reader could mistake for "nothing found".
RETRYABLE_STATUS = {429, 500, 502, 503, 504}
RETRY_ATTEMPTS = 3
RETRY_BACKOFF_SECONDS = 0.5
# Hard ceiling for one upstream source call (all attempts included). A source that
# cannot answer inside this budget is reported as failed, never as an empty result.
SOURCE_BUDGET_SECONDS = 25.0


async def get_json(request: Request, url: str, *, params: dict[str, Any] | None = None, body: Any = None, ttl: int | None = None) -> Any:
    key = cache_key(url, params, body)
    cached = await request.app.state.cache.get(key)
    if cached is not None:
        return cached
    call_params = params
    # NCBI allows 3 req/s anonymously, 10/s with a key. Supplying one is optional.
    api_key = os.environ.get("NCBI_API_KEY")
    if api_key and "ncbi.nlm.nih.gov" in url:
        call_params = {**(params or {}), "api_key": api_key}
    client: httpx.AsyncClient = request.app.state.http
    host = url.split("/")[2] if "//" in url else url
    deadline = time.monotonic() + SOURCE_BUDGET_SECONDS
    last_status: int | None = None
    for attempt in range(RETRY_ATTEMPTS):
        remaining = deadline - time.monotonic()
        if remaining <= 0.5:
            break
        try:
            if body is not None:
                call = client.post(url, params=call_params, json=body)
            else:
                call = client.get(url, params=call_params)
            response = await asyncio.wait_for(call, timeout=remaining)
            last_status = response.status_code
            if response.status_code in RETRYABLE_STATUS and attempt < RETRY_ATTEMPTS - 1:
                await asyncio.sleep(RETRY_BACKOFF_SECONDS * (2 ** attempt))
                continue
            response.raise_for_status()
            data = response.json()
            await request.app.state.cache.set(key, data, ttl)
            return data
        except (asyncio.TimeoutError, TimeoutError) as exc:
            # Retrying a source that is already out of time only makes the page hang longer.
            raise HTTPException(status_code=502, detail=f"Source {host} did not respond within {SOURCE_BUDGET_SECONDS:g} s") from exc
        except httpx.HTTPStatusError as exc:
            raise HTTPException(status_code=502, detail=f"Upstream source returned HTTP {exc.response.status_code}: {host}") from exc
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout, httpx.RemoteProtocolError) as exc:
            if attempt < RETRY_ATTEMPTS - 1:
                await asyncio.sleep(RETRY_BACKOFF_SECONDS * (2 ** attempt))
                continue
            raise HTTPException(status_code=503, detail=f"Could not reach source {host}: {type(exc).__name__}") from exc
        except (httpx.RequestError, ValueError) as exc:
            raise HTTPException(status_code=503, detail=f"Source request failed: {type(exc).__name__}") from exc
    if last_status is not None:
        raise HTTPException(status_code=502, detail=f"Upstream source returned HTTP {last_status}: {host}")
    raise HTTPException(status_code=504, detail=f"Source {host} exceeded the {SOURCE_BUDGET_SECONDS:g} s retrieval budget")


async def get_bytes(request: Request, url: str) -> bytes:
    cached = await request.app.state.file_cache.get(url)
    if cached is not None:
        return cached
    try:
        response = await request.app.state.http.get(url, headers={"Accept": "chemical/x-mmcif, chemical/x-pdb, text/plain, */*"})
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(status_code=502, detail=f"Structure source returned HTTP {exc.response.status_code}") from exc
    except httpx.RequestError as exc:
        raise HTTPException(status_code=503, detail="Structure file could not be retrieved from its source") from exc
    if len(response.content) > 40_000_000:
        raise HTTPException(status_code=413, detail="Structure file exceeds the 40 MB viewer limit")
    await request.app.state.file_cache.set(url, response.content, 21600)
    return response.content

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "pathoscope-source-gateway", "commit": (os.environ.get("RENDER_GIT_COMMIT") or "local")[:7], "time": utc_now(), "sources": ["UniProtKB", "Reactome Content Service", "STRING", "RCSB PDB", "AlphaFold DB", "NCBI Gene", "PubMed E-utilities", "PubChem PUG REST", "ChEMBL API"]}

@app.get("/api/diseases/search")
async def disease_search(request: Request, q: str = Query(..., min_length=2, max_length=100), limit: int = Query(10, ge=1, le=20)):
    """Search the MONDO disease ontology through EBI OLS; results are concepts, not diagnoses."""
    query = q.strip()
    payload = await get_json(request, "https://www.ebi.ac.uk/ols4/api/search", params={"q": query, "ontology": "mondo", "rows": limit, "type": "class"}, ttl=3600)
    records = normalize_mondo_search(payload)
    return {"query": query, "diseases": records, "empty": not records, "source": {"database": "MONDO via EBI Ontology Lookup Service", "url": "https://www.ebi.ac.uk/ols4/", "retrieved_at": utc_now()}}

@app.get("/api/diseases/genes")
async def disease_gene_search(request: Request, disease: str = Query(..., min_length=2, max_length=100), limit: int = Query(12, ge=1, le=30)):
    """Retrieve human NCBI Gene records matching its disease field; not an exhaustive association set."""
    name = disease.strip()
    if any(ch in name for ch in "[]{}\r\n"): 
        raise HTTPException(422, "Disease search contains unsupported query syntax")
    search = await get_json(request, f"{EUTILS}/esearch.fcgi", params={"db": "gene", "term": f'"{name}"[dis] AND Homo sapiens[orgn]', "retmode": "json", "retmax": limit, "tool": "pathoscope"}, ttl=1800)
    ids = ((search.get("esearchresult") or {}).get("idlist") or [])[:limit]
    if not ids:
        return {"disease": name, "genes": [], "empty": True, "note": "No matching NCBI Gene disease-field records returned; this is not evidence of no known genetic relationship.", "source": {"database": "NCBI Gene / E-utilities", "retrieved_at": utc_now()}}
    summary = await get_json(request, f"{EUTILS}/esummary.fcgi", params={"db": "gene", "id": ",".join(ids), "retmode": "json", "tool": "pathoscope"}, ttl=1800)
    result = summary.get("result", {})
    genes = []
    for uid in result.get("uids", []):
        item = result.get(str(uid), {})
        organism = item.get("organism") or {}
        if organism.get("taxid") != TAXON_HUMAN:
            continue
        genes.append({"gene_id": str(uid), "symbol": item.get("name", ""), "description": item.get("description", ""), "summary": item.get("summary", ""), "chromosome": item.get("chromosome", ""), "map_location": item.get("maplocation", ""), "official_name": item.get("nomenclaturesymbol", ""), "source": {"database": "NCBI Gene", "identifier": str(uid), "url": f"https://www.ncbi.nlm.nih.gov/gene/{uid}", "retrieved_at": utc_now()}})
    return {"disease": name, "genes": genes, "empty": not genes, "note": "NCBI Gene disease-field matches only; ordering follows the source search and is not a risk ranking or exhaustive disease-gene association set.", "source": {"database": "NCBI Gene / E-utilities", "url": "https://www.ncbi.nlm.nih.gov/gene/", "retrieved_at": utc_now()}}

@app.get("/api/proteins/search")
async def protein_search(request: Request, gene: str = Query(..., min_length=1, max_length=24), limit: int = Query(5, ge=1, le=10)):
    symbol = gene.upper()
    if not GENE_RE.fullmatch(symbol):
        raise HTTPException(422, "Invalid gene symbol")
    payload = await get_json(request, f"{UNIPROT}/uniprotkb/search", params={"query": f"gene_exact:{symbol} AND organism_id:{TAXON_HUMAN}", "fields": "accession,gene_primary,protein_name,organism_name,reviewed", "format": "json", "size": limit}, ttl=3600)
    rows = payload.get("results", []) if isinstance(payload, dict) else []
    records = []
    for row in rows:
        row_genes = [g.get("geneName", {}).get("value", "").upper() for g in row.get("genes", [])]
        if row.get("organism", {}).get("taxonId") == TAXON_HUMAN and symbol in row_genes:
            try: records.append(human_protein(row))
            except ValueError: continue
    return {"gene": symbol, "records": records, "empty": not records, "source": {"database": "UniProtKB REST", "url": "https://rest.uniprot.org/", "retrieved_at": utc_now()}, "note": "Exact gene-symbol search in Homo sapiens; multiple isoforms or protein records may be returned. This is not a disease-specific protein effect claim."}

@app.get("/api/proteins/{accession}")
async def protein(accession: str, request: Request):
    accession = accession.upper()
    if not ACCESSION_RE.fullmatch(accession):
        raise HTTPException(422, "Invalid UniProt accession format")
    data = await get_json(request, f"{UNIPROT}/uniprotkb/{accession}.json", ttl=3600)
    try:
        return human_protein(data)
    except ValueError as exc:
        raise HTTPException(502, str(exc)) from exc

@app.get("/api/proteins")
async def proteins(request: Request, accessions: str = Query("Q9BXM7,O60260", max_length=160)):
    items = [x.strip().upper() for x in accessions.split(",") if x.strip()]
    if not items or len(items) > 8 or any(not ACCESSION_RE.fullmatch(x) for x in items):
        raise HTTPException(422, "Provide one to eight valid UniProt accessions")
    responses = await asyncio.gather(*(protein(item, request) for item in items), return_exceptions=True)
    return {"records": [x for x in responses if isinstance(x, dict)], "unavailable": [{"accession": items[i], "error": str(x.detail if isinstance(x, HTTPException) else x)} for i, x in enumerate(responses) if not isinstance(x, dict)], "retrieved_at": utc_now()}

@app.get("/api/pathways")
async def pathway_search(request: Request, query: str = Query("PINK1 PRKN mitophagy", min_length=2, max_length=120)):
    payload = await get_json(request, f"{REACTOME}/search/query", params={"query": query, "species": "Homo sapiens", "types": "Pathway", "cluster": "true"}, ttl=3600)
    pathways = normalize_reactome_search(payload)
    return {"pathways": pathways, "query": query, "species": "Homo sapiens", "source": {"database": "Reactome Content Service", "url": "https://reactome.org/ContentService/", "retrieved_at": utc_now()}, "empty": len(pathways) == 0}

@app.get("/api/pathways/{stable_id}")
async def pathway_detail(stable_id: str, request: Request):
    if not re.fullmatch(r"R-HSA-\d+", stable_id):
        raise HTTPException(422, "Expected a human Reactome stable identifier (R-HSA-…)")
    base = f"{REACTOME}/data"
    raw, participants, events = await asyncio.gather(
        get_json(request, f"{base}/query/{stable_id}", ttl=3600),
        get_json(request, f"{base}/participants/{stable_id}", ttl=3600),
        get_json(request, f"{base}/pathway/{stable_id}/containedEvents", ttl=3600),
    )
    # Reactome's containedEvents endpoint may return bare internal dbIds for most
    # children. Resolve those IDs through the source query endpoint; do not invent
    # event names from numeric IDs.
    if isinstance(events, list):
        event_rows = [x for x in events if isinstance(x, dict)]
        unresolved_ids = [x for x in events if isinstance(x, int)]
        resolved = await asyncio.gather(*(get_json(request, f"{base}/query/{event_id}", ttl=3600) for event_id in unresolved_ids), return_exceptions=True)
        events = event_rows + [item for item in resolved if isinstance(item, dict)]
    try:
        record = normalize_reactome_pathway(raw, participants if isinstance(participants, list) else [], events if isinstance(events, list) else [])
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc
    if record.get("species") != "Homo sapiens":
        raise HTTPException(404, "Pathway record is not annotated for Homo sapiens")
    return record

@app.get("/api/interactions")
async def interactions(request: Request, genes: str = Query("PINK1,PRKN", max_length=160), network_type: str = Query("physical", pattern="^(physical|functional)$"), required_score: int = Query(400, ge=0, le=1000), add_nodes: int = Query(6, ge=0, le=10)):
    symbols = [x.strip().upper() for x in genes.split(",") if x.strip()]
    if not symbols or len(symbols) > 8 or any(not GENE_RE.fullmatch(s) for s in symbols):
        raise HTTPException(422, "Provide one to eight valid gene symbols")
    data = await get_json(request, f"{STRING}/json/network", params={"identifiers": "\r".join(symbols), "species": TAXON_HUMAN, "required_score": required_score, "network_type": network_type, "add_nodes": add_nodes, "caller_identity": "PATHOSCOPE biomedical research prototype"}, ttl=1800)
    if not isinstance(data, list):
        raise HTTPException(502, "STRING returned an unexpected response shape")
    records = normalize_string_interactions(data)
    nodes: dict[str, dict[str, Any]] = {}
    for edge in records:
        for side in ("a", "b"):
            item = edge[side]
            nodes[item["gene"]] = {"gene": item["gene"], "string_id": item["string_id"], "source": "STRING"}
    return {"network_type": network_type, "species": "Homo sapiens", "taxon_id": TAXON_HUMAN, "required_score": required_score, "seed_symbols": symbols, "nodes": list(nodes.values()), "interactions": records, "empty": len(records) == 0, "source": {"database": "STRING", "url": "https://string-db.org/", "retrieved_at": utc_now()}, "score_note": "Score is the upstream STRING combined score on its documented 0–1 scale; it is not a PATHOSCOPE-calculated probability or binding affinity."}

@app.get("/api/genes/{symbol}")
async def gene(symbol: str, request: Request):
    symbol = symbol.upper()
    if not GENE_RE.fullmatch(symbol):
        raise HTTPException(422, "Invalid gene symbol")
    search = await get_json(request, f"{EUTILS}/esearch.fcgi", params={"db": "gene", "term": f'{symbol}[Gene Name] AND Homo sapiens[Organism]', "retmode": "json", "retmax": 5, "tool": "pathoscope"}, ttl=3600)
    ids = (search.get("esearchresult") or {}).get("idlist", [])
    if not ids:
        return {"gene": symbol, "records": [], "empty": True, "source": {"database": "NCBI Gene", "retrieved_at": utc_now()}}
    summaries = await get_json(request, f"{EUTILS}/esummary.fcgi", params={"db": "gene", "id": ",".join(ids[:5]), "retmode": "json", "tool": "pathoscope"}, ttl=3600)
    result = summaries.get("result", {})
    candidates = []
    for uid in result.get("uids", []):
        item = result.get(str(uid), {})
        if item.get("name", "").upper() == symbol and (item.get("organism") or {}).get("taxid") == TAXON_HUMAN:
            candidates.append((str(uid), item))
    official = [pair for pair in candidates if (pair[1].get("nomenclaturesymbol") or "").upper() == symbol]
    normalized = [normalize_gene_summary(uid, item) for uid, item in (official or candidates)]
    return {"gene": symbol, "records": normalized, "empty": len(normalized) == 0, "source": {"database": "NCBI Gene / E-utilities", "retrieved_at": utc_now()}}

@app.get("/api/compounds/search")
async def compound_search(request: Request, q: str = Query(..., min_length=2, max_length=100), limit: int = Query(6, ge=1, le=12)):
    """Resolve chemical identifiers/properties from PubChem and ChEMBL; this does not infer exposure or efficacy."""
    query = q.strip()
    encoded = quote(query, safe="")
    pubchem_result, chembl_result = await asyncio.gather(
        get_json(request, f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{encoded}/cids/JSON", ttl=3600),
        get_json(request, "https://www.ebi.ac.uk/chembl/api/data/molecule/search.json", params={"q": query, "limit": limit}, ttl=3600),
        return_exceptions=True,
    )
    pubchem_records = []
    if isinstance(pubchem_result, dict):
        cids = (pubchem_result.get("IdentifierList") or {}).get("CID", [])[:limit]
        if cids:
            props = await get_json(request, f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{','.join(map(str,cids))}/property/Title,IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,IsomericSMILES,XLogP,TPSA/JSON", ttl=86400)
            for item in (props.get("PropertyTable") or {}).get("Properties", []):
                cid = str(item.get("CID", ""))
                pubchem_records.append({"cid": cid, "name": item.get("Title") or item.get("IUPACName") or query, "iupac_name": item.get("IUPACName"), "formula": item.get("MolecularFormula"), "molecular_weight": item.get("MolecularWeight"), "canonical_smiles": item.get("ConnectivitySMILES") or item.get("CanonicalSMILES"), "isomeric_smiles": item.get("SMILES") or item.get("IsomericSMILES"), "xlogp": item.get("XLogP"), "tpsa": item.get("TPSA"), "source": {"database":"PubChem PUG REST", "identifier":cid, "url":f"https://pubchem.ncbi.nlm.nih.gov/compound/{cid}", "retrieved_at":utc_now()}})
    chembl_records = []
    if isinstance(chembl_result, dict):
        for item in (chembl_result.get("molecules") or [])[:limit]:
            mid = item.get("molecule_chembl_id")
            if not mid: continue
            chembl_records.append({"chembl_id":mid, "name":item.get("pref_name") or next((syn.get("molecule_synonym") for syn in item.get("molecule_synonyms", []) if syn.get("molecule_synonym")), query), "max_phase":item.get("max_phase"), "molecule_type":item.get("molecule_type"), "properties":item.get("molecule_properties") or {}, "source":{"database":"ChEMBL", "identifier":mid, "url":f"https://www.ebi.ac.uk/chembl/compound_report_card/{mid}/", "retrieved_at":utc_now()}})
    errors=[]
    if isinstance(pubchem_result, Exception): errors.append({"source":"PubChem", "message":str(pubchem_result)[:240]})
    if isinstance(chembl_result, Exception): errors.append({"source":"ChEMBL", "message":str(chembl_result)[:240]})
    return {"query":query, "pubchem":pubchem_records, "chembl":chembl_records, "empty":not pubchem_records and not chembl_records, "errors":errors, "notes":["Chemical identity and computed properties are source records, not evidence of biological effect.","Clinical phase (when supplied) is not proof of efficacy for a particular indication."], "retrieved_at":utc_now()}

@app.get("/api/compounds/{chembl_id}/activities")
async def compound_activities(chembl_id: str, request: Request, limit: int = Query(25, ge=1, le=100)):
    if not re.fullmatch(r"CHEMBL\d+", chembl_id.upper()): raise HTTPException(422, "Invalid ChEMBL compound identifier")
    mid=chembl_id.upper()
    payload=await get_json(request, "https://www.ebi.ac.uk/chembl/api/data/activity.json", params={"molecule_chembl_id":mid,"limit":limit,"order_by":"-pchembl_value"}, ttl=3600)
    records=[]
    for a in payload.get("activities",[]):
        tid=a.get("target_chembl_id")
        records.append({"activity_id":a.get("activity_id"),"target_id":tid,"target_name":a.get("target_pref_name"),"target_organism":a.get("target_organism"),"target_type":a.get("target_type"),"assay_id":a.get("assay_chembl_id"),"assay_description":a.get("assay_description"),"standard_type":a.get("standard_type"),"standard_relation":a.get("standard_relation"),"standard_value":a.get("standard_value"),"standard_units":a.get("standard_units"),"pchembl_value":a.get("pchembl_value"),"confidence_score":a.get("confidence_score"),"source":{"database":"ChEMBL", "identifier":str(a.get("activity_id","")), "url":f"https://www.ebi.ac.uk/chembl/activity/{a.get('activity_id')}/", "retrieved_at":utc_now()}})
    return {"chembl_id":mid,"activities":records,"empty":not records,"source":{"database":"ChEMBL Activity API","url":f"https://www.ebi.ac.uk/chembl/compound_report_card/{mid}/","retrieved_at":utc_now()},"note":"Reported assay activities are assay-specific observations; they are not automatically binding affinities, clinical effects, or exposure measurements."}

@app.get("/api/environment/search")
async def environment_search(request: Request, q: str = Query(..., min_length=2, max_length=100), limit: int = Query(8, ge=1, le=20)):
    """Search PubMed for environmental-health literature and resolve the chemical identity separately via PubChem."""
    query=q.strip()
    terms=f'("{query}"[Title/Abstract]) AND (exposure OR environmental OR toxicology OR biomonitoring OR NHANES)'
    compound, literature = await asyncio.gather(
        compound_search(request, query, min(limit,6)),
        publications(request, terms, limit),
        return_exceptions=True,
    )
    compound_data=compound if isinstance(compound,dict) else {"pubchem":[],"chembl":[],"errors":[{"source":"compound identity","message":str(compound)[:240]}]}
    lit_data=literature if isinstance(literature,dict) else {"publications":[],"error":str(literature)[:240]}
    return {"query":query,"chemical_records":compound_data.get("pubchem",[]),"bioactivity_records":compound_data.get("chembl",[]),"literature":lit_data.get("publications",[]),"errors":compound_data.get("errors",[]),"source_notes":["PubMed query matches are literature records, not quantified human exposure measurements.","PubChem/ChEMBL identity and assay records do not establish exposure, toxicity in humans, or disease causality.","No concentration, population estimate, or chemical-to-disease causal edge is inferred."],"sources":[{"database":"PubChem","url":"https://pubchem.ncbi.nlm.nih.gov/"},{"database":"PubMed","url":"https://pubmed.ncbi.nlm.nih.gov/"},{"database":"ChEMBL","url":"https://www.ebi.ac.uk/chembl/"}],"retrieved_at":utc_now()}

@app.get("/api/publications")
async def publications(request: Request, query: str = Query("PINK1 PRKN mitophagy", min_length=2, max_length=140), limit: int = Query(8, ge=1, le=20)):
    safe_query = query.strip()
    search = await get_json(request, f"{EUTILS}/esearch.fcgi", params={"db": "pubmed", "term": safe_query, "retmode": "json", "retmax": limit, "sort": "relevance", "tool": "pathoscope"}, ttl=1800)
    ids = (search.get("esearchresult") or {}).get("idlist", [])
    if not ids:
        return {"query": safe_query, "publications": [], "empty": True, "source": {"database": "PubMed / E-utilities", "retrieved_at": utc_now()}}
    summary = await get_json(request, f"{EUTILS}/esummary.fcgi", params={"db": "pubmed", "id": ",".join(ids), "retmode": "json", "tool": "pathoscope"}, ttl=1800)
    result = summary.get("result", {})
    from .science import normalize_pubmed_summary
    records = [normalize_pubmed_summary(str(uid), result[str(uid)]) for uid in result.get("uids", []) if str(uid) in result]
    return {"query": safe_query, "publications": records, "count": len(records), "empty": len(records) == 0, "source": {"database": "PubMed / NCBI E-utilities", "url": "https://pubmed.ncbi.nlm.nih.gov/", "retrieved_at": utc_now()}}

async def rcsb_structures(request: Request, accession: str) -> list[dict[str, Any]]:
    query_body = {"query": {"type": "terminal", "service": "text", "parameters": {"attribute": "rcsb_polymer_entity_container_identifiers.reference_sequence_identifiers.database_accession", "operator": "exact_match", "value": accession}}, "return_type": "polymer_entity", "request_options": {"paginate": {"start": 0, "rows": 12}, "results_content_type": ["experimental"]}}
    found = await get_json(request, RCSB_SEARCH, body=query_body, ttl=3600)
    entity_ids = [item.get("identifier", "") for item in found.get("result_set", []) if item.get("identifier")]
    async def record_for(entity_id: str):
        try:
            entry_id, entity_no = entity_id.split("_", 1)
        except ValueError:
            return None
        entry, entity = await asyncio.gather(
            get_json(request, f"{RCSB_DATA}/entry/{entry_id.upper()}", ttl=86400),
            get_json(request, f"{RCSB_DATA}/polymer_entity/{entry_id.upper()}/{entity_no}", ttl=86400),
            return_exceptions=True,
        )
        if isinstance(entry, Exception) or isinstance(entity, Exception):
            return None
        identifiers = (entity.get("rcsb_polymer_entity_container_identifiers") or {}).get("uniprot_ids", [])
        if accession not in identifiers:
            return None
        methods = [x.get("method") for x in entry.get("exptl", []) if x.get("method")]
        resolution = (entry.get("rcsb_entry_info") or {}).get("resolution_combined") or []
        citation = entry.get("rcsb_primary_citation") or {}
        try: published_year = str(citation.get("year", ""))
        except Exception: published_year = ""
        return {"identifier": entry_id.upper(), "entity_id": entity_no, "entity_identifier": entity_id, "protein_accession": accession, "protein_name": (entity.get("rcsb_polymer_entity") or {}).get("pdbx_description", ""), "title": (entry.get("struct") or {}).get("title", ""), "experimental_method": methods[0] if methods else "Not specified", "resolution_angstrom": resolution[0] if resolution else None, "release_date": (entry.get("rcsb_accession_info") or {}).get("initial_release_date"), "citation": {"title": citation.get("title", ""), "journal": citation.get("journal_abbrev") or citation.get("rcsb_journal_abbrev"), "pubmed_id": citation.get("pdbx_database_id_PubMed"), "doi": citation.get("pdbx_database_id_DOI"), "year": published_year}, "source": {"database": "RCSB Protein Data Bank", "identifier": entity_id, "url": f"https://www.rcsb.org/structure/{entry_id.upper()}", "retrieved_at": utc_now()}, "file_format": "mmcif", "file_route": f"/api/structures/file?source=rcsb&accession={accession}&structure_id={entry_id.upper()}"}
    rows = await asyncio.gather(*(record_for(eid) for eid in entity_ids[:12]))
    records = [row for row in rows if row]
    records.sort(key=lambda x: (x.get("citation", {}).get("doi") is not None, x.get("release_date") or ""), reverse=True)
    return records

async def alphafold_structures(request: Request, accession: str) -> list[dict[str, Any]]:
    try:
        payload = await get_json(request, f"{ALPHAFOLD}/prediction/{accession}", ttl=21600)
    except HTTPException as exc:
        if exc.status_code == 502 and "404" in str(exc.detail):
            return []
        raise
    if not isinstance(payload, list):
        raise HTTPException(502, "AlphaFold DB returned an unexpected response shape")
    results = []
    for item in payload:
        if item.get("uniprotAccession") != accession:
            continue
        model_id = item.get("modelEntityId")
        if not isinstance(model_id, str) or not re.fullmatch(r"AF-[A-Z0-9]{6,10}-F\d+", model_id):
            continue
        results.append({"identifier": model_id, "protein_accession": accession, "protein_name": item.get("uniprotDescription", ""), "title": f"AlphaFold prediction for {item.get('uniprotId', accession)}", "experimental_method": "AlphaFold prediction", "predicted": True, "model_created_date": item.get("modelCreatedDate"), "version": item.get("latestVersion"), "plddt_global": item.get("globalMetricValue"), "fraction_plddt_high": item.get("fractionPlddtVeryHigh"), "source": {"database": "AlphaFold Protein Structure Database", "identifier": model_id, "url": f"https://alphafold.ebi.ac.uk/entry/{model_id}", "retrieved_at": utc_now()}, "file_format": "cif", "file_route": f"/api/structures/file?source=alphafold&accession={accession}&structure_id={model_id}"})
    return results

@app.get("/api/structures")
async def structures(request: Request, accession: str = Query(..., min_length=6, max_length=12)):
    accession = accession.upper()
    if not ACCESSION_RE.fullmatch(accession):
        raise HTTPException(422, "Invalid UniProt accession")
    experimental, predicted = await asyncio.gather(rcsb_structures(request, accession), alphafold_structures(request, accession), return_exceptions=True)
    errors = []
    if isinstance(experimental, Exception): errors.append({"source": "RCSB PDB", "message": str(experimental.detail if isinstance(experimental, HTTPException) else experimental)})
    if isinstance(predicted, Exception): errors.append({"source": "AlphaFold DB", "message": str(predicted.detail if isinstance(predicted, HTTPException) else predicted)})
    exp_rows = experimental if isinstance(experimental, list) else []
    pred_rows = predicted if isinstance(predicted, list) else []
    records = [{**item, "structure_status": "Experimental"} for item in exp_rows] + [{**item, "structure_status": "Predicted"} for item in pred_rows]
    return {"accession": accession, "structures": records, "experimental_count": len(exp_rows), "predicted_count": len(pred_rows), "empty": len(records) == 0, "errors": errors, "retrieved_at": utc_now()}

@app.get("/api/structures/file")
async def structure_file(request: Request, source: str, accession: str, structure_id: str):
    accession = accession.upper()
    if not ACCESSION_RE.fullmatch(accession):
        raise HTTPException(422, "Invalid UniProt accession")
    if source == "rcsb":
        if not PDB_RE.fullmatch(structure_id):
            raise HTTPException(422, "Invalid RCSB PDB identifier")
        # Confirm the selected experimental polymer entity is cross-referenced to this UniProt accession.
        entity_search = await get_json(request, RCSB_SEARCH, body={"query": {"type": "terminal", "service": "text", "parameters": {"attribute": "rcsb_polymer_entity_container_identifiers.reference_sequence_identifiers.database_accession", "operator": "exact_match", "value": accession}}, "return_type": "polymer_entity", "request_options": {"paginate": {"start": 0, "rows": 100}, "results_content_type": ["experimental"]}}, ttl=3600)
        if not any(str(row.get("identifier", "")).upper().startswith(structure_id.upper() + "_") for row in entity_search.get("result_set", [])):
            raise HTTPException(404, "Structure is not source-linked to this protein accession")
        url = f"{RCSB_FILES}/{structure_id.upper()}.cif"
    elif source == "alphafold":
        predictions = await get_json(request, f"{ALPHAFOLD}/prediction/{accession}", ttl=21600)
        match = next((x for x in predictions if x.get("modelEntityId") == structure_id and x.get("uniprotAccession") == accession), None) if isinstance(predictions, list) else None
        if not match or not isinstance(match.get("cifUrl"), str) or not match["cifUrl"].startswith("https://alphafold.ebi.ac.uk/files/"):
            raise HTTPException(404, "Predicted structure not found for accession")
        url = match["cifUrl"]
    else:
        raise HTTPException(422, "Source must be rcsb or alphafold")
    data = await get_bytes(request, url)
    return Response(content=data, media_type="chemical/x-mmcif", headers={"Cache-Control": "public, max-age=21600", "X-Structure-Source": source, "X-Protein-Accession": accession})

@app.get("/api/dgi")
async def dgi(request: Request):
    """Evidence-led question generation, not a novelty or research-gap detector."""
    source_outcomes = await asyncio.gather(
        interactions(request, genes="PINK1,PRKN", network_type="physical", required_score=400, add_nodes=6),
        pathway_detail("R-HSA-5205685", request),
        return_exceptions=True,
    )
    network, pathway = source_outcomes
    available = not isinstance(network, Exception)
    pathway_available = not isinstance(pathway, Exception)
    network_rows = network.get("interactions", []) if available else []
    return evaluate_dgi_evidence(network_rows, pathway if pathway_available else None, network_available=available, pathway_available=pathway_available)

# --- Production frontend ------------------------------------------------------
# `npm run build` emits ./dist. When it exists (container/production) this same
# process serves the SPA, so the UI and the /api routes share one origin and no
# CORS or reverse-proxy configuration is required. In development ./dist is
# usually absent and Vite serves the UI on :5173 with its own /api proxy.
DIST_DIR = Path(__file__).resolve().parent.parent / "dist"

if DIST_DIR.is_dir():
    if (DIST_DIR / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")

    @app.get("/{spa_path:path}", include_in_schema=False)
    async def serve_spa(spa_path: str):
        if spa_path.startswith("api/"):
            raise HTTPException(404, "Unknown API route")
        candidate = (DIST_DIR / spa_path).resolve()
        if spa_path and candidate.is_file() and DIST_DIR.resolve() in candidate.parents:
            return FileResponse(candidate)
        # A missing asset (favicon.ico, og-image.jpg, old hashed bundles…) must
        # 404 rather than be answered with the HTML shell — otherwise browsers
        # receive HTML where they expect an image and show a broken icon.
        if Path(spa_path).suffix:
            raise HTTPException(404, "Static asset not found")
        # The shell must be revalidated on every load: it names the hashed bundle,
        # so a cached shell silently pins a browser to an outdated UI.
        return FileResponse(DIST_DIR / "index.html", headers={"Cache-Control": "no-cache, must-revalidate"})
