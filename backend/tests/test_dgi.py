from backend.science import evaluate_dgi_evidence


def edge(a, b, score=0.8):
    return {
        "a": {"gene": a, "string_id": f"9606.{a}"},
        "b": {"gene": b, "string_id": f"9606.{b}"},
        "relationship": "STRING physical-network association (undirected)",
        "combined_score": score,
        "channels": [{"name": "experimental", "score": score}],
        "source": {"database": "STRING", "identifier": f"{a}-{b}", "url": "https://string-db.org/"},
    }


def test_dgi_emits_bounded_hypothesis_from_common_live_network_neighbors():
    interactions = [edge("PINK1", "RHOT1"), edge("PRKN", "RHOT1")]
    pathway = {
        "participants": [
            {"protein_references": [{"accession": "Q9BXM7"}, {"accession": "O60260"}]}
        ],
        "source": {"database": "Reactome", "identifier": "R-HSA-5205685", "url": "https://reactome.org/"},
    }
    result = evaluate_dgi_evidence(interactions, pathway)
    assert result["status"] == "candidate_follow_up_question"
    assert result["gap_claim"] is False
    assert "RHOT1" in result["question"]
    assert "Working hypothesis to test" in result["working_hypothesis"]
    assert len(result["supporting_evidence"]) == 4
    assert any("not evidence of novelty" in result["why_identified"] for _ in [0])
    assert any("not evidence that the literature lacks" in item for item in result["missing_or_conflicting_evidence"])


def test_dgi_does_not_infer_gap_from_empty_sources():
    result = evaluate_dgi_evidence([], None, network_available=True, pathway_available=False)
    assert result["status"] == "insufficient_source_evidence"
    assert result["gap_claim"] is False
    assert result["question"] is None
    assert result["working_hypothesis"] is None
    assert result["sources_checked"]["Reactome"] == "unavailable"
