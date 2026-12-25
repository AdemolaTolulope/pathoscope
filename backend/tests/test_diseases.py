from backend.science import normalize_mondo_search


def test_mondo_normalization_keeps_ids_definitions_synonyms_and_source_provenance():
    payload = {
        "response": {"docs": [
            {"type": "class", "obo_id": "MONDO:0005180", "iri": "http://purl.obolibrary.org/obo/MONDO_0005180", "label": "Parkinson disease", "description": ["Ontology description."], "exact_synonyms": ["PD", "Parkinson disease"], "related_synonyms": ["paralysis agitans"]},
            {"type": "class", "obo_id": "MONDO:0005180", "label": "duplicate"},
            {"type": "property", "obo_id": "MONDO:9999999", "label": "not a disease class"},
        ]}
    }
    result = normalize_mondo_search(payload, "T")
    assert len(result) == 1
    assert result[0]["identifier"] == "MONDO:0005180"
    assert result[0]["label"] == "Parkinson disease"
    assert result[0]["synonyms"] == ["PD", "Parkinson disease", "paralysis agitans"]
    assert result[0]["source"]["identifier"] == "MONDO:0005180"
    assert result[0]["source"]["retrieved_at"] == "T"


def test_mondo_empty_shape_stays_empty():
    assert normalize_mondo_search({"response": {"docs": []}}, "T") == []
