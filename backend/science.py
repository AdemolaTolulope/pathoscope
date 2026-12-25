from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

UNIPROT = "https://rest.uniprot.org"
ALPHAFOLD = "https://alphafold.ebi.ac.uk/api"
EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
RCSB_DATA = "https://data.rcsb.org/rest/v1/core"
RCSB_FILES = "https://files.rcsb.org/download"
RCSB_SEARCH = "https://search.rcsb.org/rcsbsearch/v2/query"
REACTOME = "https://reactome.org/ContentService"
STRING = "https://string-db.org/api"
TAXON_HUMAN = 9606
ACCESSION_RE = __import__('re').compile(r"^[A-Z0-9]{6,10}$")
GENE_RE = __import__('re').compile(r"^[A-Z0-9-]{1,24}$")
PDB_RE = __import__('re').compile(r"^[0-9][A-Z0-9]{3}$")


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def cache_key(url: str, params: Any = None, body: Any = None) -> str:
    import hashlib, json
    return hashlib.sha256((url + json.dumps(params, sort_keys=True, default=str) + json.dumps(body, sort_keys=True, default=str)).encode()).hexdigest()


class TTLCache:
    def __init__(self, ttl: int = 900):
        self.ttl = ttl
        self.values: dict[str, tuple[float, Any]] = {}

    async def get(self, key: str) -> Any:
        import time
        item = self.values.get(key)
        if item is None:
            return None
        if item[0] < time.monotonic():
            self.values.pop(key, None)
            return None
        return item[1]

    async def set(self, key: str, value: Any, ttl: int | None = None) -> None:
        import time
        self.values[key] = (time.monotonic() + (ttl or self.ttl), value)


def _gene_name(raw: dict[str, Any]) -> str:
    return str(raw.get("preferredName") or raw.get("name") or raw.get("geneName") or raw.get("gene") or "")


def common_neighbors(interactions: list[dict[str, Any]]) -> list[str]:
    adjacency: dict[str, set[str]] = {}
    for item in interactions:
        a, b = item.get("a", {}), item.get("b", {})
        ga, gb = _gene_name(a), _gene_name(b)
        if ga and gb:
            adjacency.setdefault(ga, set()).add(gb)
            adjacency.setdefault(gb, set()).add(ga)
    return sorted(adjacency.get("PINK1", set()) & adjacency.get("PRKN", set()))


def human_protein(raw: dict[str, Any], retrieved_at: str | None = None) -> dict[str, Any]:
    accession = raw.get("primaryAccession")
    genes = raw.get("genes", [])
    gene = next((g.get("geneName", {}).get("value") for g in genes if g.get("geneName", {}).get("value")), "")
    names = raw.get("proteinDescription", {}).get("recommendedName", {}).get("fullName", {}).get("value", "")
    organism = raw.get("organism", {})
    comments = raw.get("comments", [])
    disease = [{"text": t.get("value", "")} for c in comments if c.get("commentType") == "DISEASE" for t in c.get("texts", []) if t.get("value")]
    function = [t.get("value", "") for c in comments if c.get("commentType") == "FUNCTION" for t in c.get("texts", []) if t.get("value")]
    if not accession:
        raise ValueError("UniProt response did not contain a primary accession")
    return {"accession": accession, "gene": gene, "protein_name": names, "organism": organism.get("scientificName", ""), "taxon_id": organism.get("taxonId"), "entry_type": raw.get("entryType", ""), "protein_existence": raw.get("proteinExistence", ""), "disease_annotations": disease, "function_annotations": function, "source": {"database": "UniProtKB", "url": f"https://www.uniprot.org/uniprotkb/{accession}", "identifier": accession, "retrieved_at": retrieved_at or utc_now()}}


def normalize_gene_summary(uid: str, raw: dict[str, Any], retrieved_at: str | None = None) -> dict[str, Any]:
    return {"gene_id": uid, "symbol": raw.get("name", ""), "description": raw.get("description", ""), "aliases": raw.get("otheraliases", ""), "summary": raw.get("summary", ""), "chromosome": raw.get("chromosome", ""), "map_location": raw.get("maplocation", ""), "source": {"database": "NCBI Gene", "identifier": uid, "retrieved_at": retrieved_at or utc_now(), "url": f"https://www.ncbi.nlm.nih.gov/gene/{uid}"}}


def normalize_pubmed_summary(uid: str, raw: dict[str, Any], retrieved_at: str | None = None) -> dict[str, Any]:
    doi = next((x.get("value") for x in raw.get("articleids", []) if x.get("idtype") == "doi"), None)
    date = str(raw.get("pubdate", ""))
    return {"pmid": uid, "title": raw.get("title", ""), "pubdate": date, "year": date[:4], "doi": doi, "source_name": raw.get("source", ""), "authors": raw.get("authors", []), "source": {"database": "PubMed / NCBI E-utilities", "identifier": uid, "retrieved_at": retrieved_at or utc_now(), "url": f"https://pubmed.ncbi.nlm.nih.gov/{uid}/"}, "url": f"https://pubmed.ncbi.nlm.nih.gov/{uid}/"}


def _clean(value: Any) -> str:
    import re
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", str(value or ""))).strip()


def normalize_reactome_search(raw: Any) -> list[dict[str, Any]]:
    entries = []
    for result in (raw.get("results", []) if isinstance(raw, dict) else []):
        entries.extend(result.get("entries", []) if isinstance(result, dict) else [])
    seen, out = set(), []
    for item in entries:
        sid = item.get("stId", "")
        if not sid or sid in seen or item.get("type") != "Pathway": continue
        seen.add(sid)
        species = item.get("species") or []
        out.append({"st_id": sid, "name": _clean(item.get("name")), "species": species[0] if isinstance(species, list) and species else species, "type": item.get("type"), "url": f"https://reactome.org/content/detail/{sid}"})
    return out


def normalize_reactome_pathway(raw: dict[str, Any], participants: list[dict[str, Any]] | None = None, events: list[dict[str, Any]] | None = None, retrieved_at: str | None = None) -> dict[str, Any]:
    sid = raw.get("stId", "")
    if not sid: raise ValueError("Reactome response has no stable identifier")
    part_out = []
    for item in participants or []:
        if not isinstance(item, dict):
            continue
        refs = item.get("refEntities") or []
        refs = [{"accession": r.get("identifier", ""), "database": r.get("databaseName", "UniProt")} for r in refs if isinstance(r, dict) and r.get("identifier")]
        part_out.append({"name": _clean(item.get("displayName")), "schema_class": item.get("schemaClass"), "protein_references": refs})
    refs = [{"pmid": str(x.get("pubMedIdentifier")), "title": x.get("title", "")} for x in raw.get("literatureReference", []) if isinstance(x, dict) and x.get("pubMedIdentifier")]
    summary = raw.get("summation", [])
    description = next((_clean(x.get("text")) for x in summary if isinstance(x, dict) and x.get("text")), "") if isinstance(summary, list) else ""
    return {"identifier": sid, "version": raw.get("stIdVersion"), "name": raw.get("displayName", ""), "species": raw.get("speciesName", ""), "description": description, "participants": part_out, "events": [{"identifier": x.get("stId", ""), "name": x.get("displayName", ""), "type": x.get("schemaClass", "")} for x in (events or []) if isinstance(x, dict)], "references": refs, "source": {"database": "Reactome Content Service", "identifier": sid, "retrieved_at": retrieved_at or utc_now(), "url": f"https://reactome.org/content/detail/{sid}"}}


def normalize_string_interactions(raw: list[dict[str, Any]], source: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    out = []
    for row in raw:
        a = {"gene": row.get("preferredName_A", ""), "string_id": row.get("stringId_A", "")}
        b = {"gene": row.get("preferredName_B", ""), "string_id": row.get("stringId_B", "")}
        channels = [{"name": label, "score": row[key]} for key, label in (("nscore", "neighborhood"), ("fscore", "fusion"), ("pscore", "cooccurrence"), ("ascore", "coexpression"), ("escore", "experimental"), ("dscore", "database"), ("tscore", "textmining")) if isinstance(row.get(key), (int,float)) and row[key] > 0]
        out.append({"a": a, "b": b, "relationship": "STRING physical network association", "combined_score": row.get("score"), "channels": channels, "evidence_classification": "STRING integrated association; channel scores are source evidence", "experimental_channel_reported": any(x["name"] == "experimental" for x in channels), "source": source or {"database": "STRING", "identifier": f"{a['string_id']}–{b['string_id']}", "url": f"https://string-db.org/cgi/network?identifiers={__import__('urllib.parse', fromlist=['quote']).quote(a['string_id'] + chr(10) + b['string_id'])}&species=9606"}, "interpretation_limit": "STRING network score is not a binding affinity or probability."})
    return out


def normalize_mondo_search(payload: dict[str, Any], retrieved_at: str | None = None) -> list[dict[str, Any]]:
    docs = ((payload.get("response") or {}).get("docs") or [])
    records: list[dict[str, Any]] = []
    seen: set[str] = set()
    stamp = retrieved_at or utc_now()
    for doc in docs:
        mondo_id = doc.get("obo_id") or doc.get("short_form", "").replace("_", ":")
        if not mondo_id.startswith("MONDO:") or mondo_id in seen or doc.get("type") != "class":
            continue
        seen.add(mondo_id)
        synonyms = list(dict.fromkeys((doc.get("exact_synonyms") or []) + (doc.get("related_synonyms") or [])))
        iri = doc.get("iri", "")
        records.append({"label": doc.get("label", ""), "identifier": mondo_id, "iri": iri, "description": (doc.get("description") or [""])[0], "synonyms": synonyms[:12], "source": {"database": "MONDO via EBI OLS", "identifier": mondo_id, "url": iri or "https://www.ebi.ac.uk/ols4/ontologies/mondo", "retrieved_at": stamp}})
    return records


def evaluate_dgi_evidence(interactions: list[dict[str, Any]], pathway: dict[str, Any] | None, *, network_available: bool = True, pathway_available: bool = True) -> dict[str, Any]:
    """Generate a bounded follow-up hypothesis from source-returned evidence, never a novelty claim."""
    shared = common_neighbors(interactions) if network_available else []
    participant_accessions = {p["accession"] for item in (pathway or {}).get("participants", []) for p in item.get("protein_references", [])}
    evidence: list[dict[str, Any]] = []
    if shared:
        for edge in interactions:
            genes = {_gene_name(edge.get("a", {})), _gene_name(edge.get("b", {}))}
            if genes & set(shared) and genes & {"PINK1", "PRKN"}:
                evidence.append({"statement": f"STRING physical network associates {_gene_name(edge.get('a', {}))} and {_gene_name(edge.get('b', {}))}.", "relationship": edge.get("relationship", "STRING network association"), "combined_score": edge.get("combined_score"), "channels": edge.get("channels", []), "source": edge.get("source", {})})
    if pathway_available and pathway:
        for symbol, accession in (("PINK1", "Q9BXM7"), ("PRKN", "O60260")):
            if accession in participant_accessions:
                evidence.append({"statement": f"{symbol} is represented among participants in the retrieved Reactome pathway.", "relationship": "Pathway participation (curated Reactome record)", "source": pathway.get("source", {})})
    proteins = ", ".join(shared)
    question = f"How do {proteins} relate to PINK1–PRKN mitochondrial quality control across retrieved pathway and interaction records?" if shared else None
    hypothesis = (f"Working hypothesis to test: {proteins} may influence PINK1/PRKN-associated mitochondrial quality-control responses. STRING network association does not establish an ordered pathway or causal effect." if shared else None)
    return {"engine": "evidence-coverage-v0.1", "status": "candidate_follow_up_question" if question else "insufficient_source_evidence", "gap_claim": False, "question": question, "working_hypothesis": hypothesis, "why_identified": (f"STRING returned {len(shared)} shared neighbor(s) ({proteins}); this is a cross-source follow-up question, not evidence of novelty or a confirmed gap." if shared else "No shared source-returned network neighbors were available to generate a bounded follow-up question."), "supporting_evidence": evidence, "missing_or_conflicting_evidence": ["No systematic publication-level contradiction review is performed.", "An empty API result is not evidence that the literature lacks a relationship."], "limitations": ["STRING edges do not establish direct binding, direction, causality, tissue context or exposure effects.", "Scores are upstream integrated scores, not PATHOSCOPE-calculated probabilities.", "No novelty search or literature saturation analysis has been run."], "follow_up": ["Retrieve and assess primary publications and assay context for each interaction.", "Compare source-specific experimental and curated evidence channels.", "Seek expert review before designing a follow-up experiment."], "sources_checked": {"STRING": "available" if network_available else "unavailable", "Reactome": "available" if pathway_available else "unavailable", "Reactome_PINK1_participant": "Q9BXM7" in participant_accessions if pathway_available else False, "Reactome_PRKN_participant": "O60260" in participant_accessions if pathway_available else False}, "generated_at": utc_now()}
