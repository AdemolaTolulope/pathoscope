from backend.science import (
    common_neighbors,
    human_protein,
    normalize_gene_summary,
    evaluate_dgi_evidence,
    normalize_pubmed_summary,
    normalize_reactome_pathway,
    normalize_reactome_search,
    normalize_string_interactions,
)


def test_uniprot_transform_preserves_source_and_annotations():
    raw = {
        "primaryAccession": "Q9BXM7", "entryType": "UniProtKB reviewed (Swiss-Prot)",
        "organism": {"scientificName": "Homo sapiens", "taxonId": 9606},
        "genes": [{"geneName": {"value": "PINK1"}}],
        "proteinDescription": {"recommendedName": {"fullName": {"value": "PINK1 kinase"}}},
        "comments": [{"commentType": "FUNCTION", "texts": [{"value": "Function from source"}]}, {"commentType": "DISEASE", "texts": [{"value": "Variant-specific disease annotation"}]}],
        "entryAudit": {"lastAnnotationUpdateDate": "2026-11-04"},
    }
    out = human_protein(raw, "2026-12-17T00:00:00Z")
    assert out["gene"] == "PINK1"
    assert out["organism"] == "Homo sapiens"
    assert out["disease_annotations"][0]["text"] == "Variant-specific disease annotation"
    assert out["source"]["identifier"] == "Q9BXM7"
    assert out["source"]["retrieved_at"] == "2026-12-17T00:00:00Z"


def test_reactome_search_strips_markup_and_deduplicates():
    payload = {"results": [{"entries": [
        {"stId": "R-HSA-5205685", "type": "Pathway", "name": "<b>PINK1</b> Mitophagy", "species": ["Homo sapiens"]},
        {"stId": "R-HSA-5205685", "type": "Pathway", "name": "duplicate"},
        {"stId": "R-HSA-1", "type": "Reaction", "name": "not a pathway"},
    ]}]}
    out = normalize_reactome_search(payload)
    assert len(out) == 1
    assert out[0]["name"] == "PINK1 Mitophagy"


def test_reactome_pathway_maps_events_participants_and_pmids():
    record = {"stId": "R-HSA-5205685", "stIdVersion": "R-HSA-5205685.9", "schemaClass": "Pathway", "displayName": "Mitophagy", "speciesName": "Homo sapiens", "summation": [{"text": "<span>Selective</span> removal"}], "literatureReference": [{"pubMedIdentifier": 21179058, "title": "Mechanisms"}]}
    out = normalize_reactome_pathway(record, [{"displayName": "PINK1", "schemaClass": "EntityWithAccessionedSequence", "refEntities": [{"identifier": "Q9BXM7"}]}], [{"stId": "R-HSA-1", "displayName": "Recruitment", "schemaClass": "Reaction"}], "T")
    assert out["description"] == "Selective removal"
    assert out["participants"][0]["protein_references"][0]["accession"] == "Q9BXM7"
    assert out["references"][0]["pmid"] == "21179058"
    assert out["events"][0]["identifier"] == "R-HSA-1"


def test_string_rows_retain_upstream_score_channels_without_relabeling_as_affinity():
    rows = [{"stringId_A": "9606.A", "stringId_B": "9606.B", "preferredName_A": "PINK1", "preferredName_B": "RHOT1", "score": 0.802, "escore": 0.802, "dscore": 0, "tscore": 0}]
    out = normalize_string_interactions(rows)
    assert out[0]["combined_score"] == 0.802
    assert out[0]["channels"] == [{"name": "experimental", "score": 0.802}]
    assert "not a binding affinity" in out[0]["interpretation_limit"]
    assert common_neighbors(out + [{"a": {"gene": "PRKN"}, "b": {"gene": "RHOT1"}}]) == ["RHOT1"]


def test_ncbi_and_pubmed_summaries_keep_identifiers():
    gene = normalize_gene_summary("65018", {"uid": "65018", "name": "PINK1", "description": "PTEN induced kinase 1", "chromosome": "1", "maplocation": "1p36.12"}, "T")
    assert gene["source"]["url"].endswith("/65018")
    article = normalize_pubmed_summary("24660806", {"uid": "24660806", "title": "Parkin activation", "pubdate": "2014 May 15", "authors": [{"name": "Author A"}], "articleids": [{"idtype": "doi", "value": "10.123/example"}]}, "T")
    assert article["pmid"] == "24660806"
    assert article["year"] == "2014"
    assert article["doi"] == "10.123/example"


def test_reactome_search_species_is_a_displayable_label_not_a_join_target():
    """Regression: Reactome search returns species as a single label string.

    The UI previously called .join() on it and crashed the Pathway Explorer.
    The normaliser must keep emitting a string (or empty), never a non-iterable
    that a consumer might assume is an array of labels without checking.
    """
    raw = {"results": [{"entries": [
        {"stId": "R-HSA-5205685", "name": "PINK1-PRKN mediated mitophagy", "type": "Pathway", "species": ["Homo sapiens"]},
        {"stId": "R-HSA-1111", "name": "No species returned", "type": "Pathway"},
        {"stId": "R-HSA-2222", "name": "Duplicate", "type": "Pathway", "species": ["Homo sapiens"]},
        {"stId": "R-HSA-2222", "name": "Duplicate", "type": "Pathway", "species": ["Homo sapiens"]},
    ]}]}
    rows = normalize_reactome_search(raw)
    assert [r["st_id"] for r in rows] == ["R-HSA-5205685", "R-HSA-1111", "R-HSA-2222"]
    assert rows[0]["species"] == "Homo sapiens"
    assert isinstance(rows[0]["species"], str)
    assert not rows[1]["species"]
