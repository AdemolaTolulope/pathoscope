"""Guards for two regressions that were invisible to the runtime tests.

1. Each workspace must render one page title. The page title and description come
   from ModulePage; a workbench that also renders its own heading duplicates them.
2. Every class a workbench uses must exist in the stylesheet, otherwise its
   controls and result cards fall back to unstyled browser defaults.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCIENCE = ROOT / "src" / "components" / "science"
MODULE_PAGE = ROOT / "src" / "pages" / "ModulePage.tsx"

WORKBENCHES = (
    "CompoundWorkbench",
    "EnvironmentalWorkbench",
    "ResearchAgentWorkbench",
    "EvidenceReportBuilder",
)

# route -> the single page title ModulePage is responsible for
PAGE_TITLES = {
    "/compounds": "Compound Intelligence",
    "/environment": "Environmental Intelligence",
    "/agent": "Research Agent",
    "/evidence": "Evidence & Reports",
}


def _stylesheet() -> str:
    return (ROOT / "src" / "index.css").read_text() + (ROOT / "src" / "styles" / "workbenches.css").read_text()


def test_each_workspace_renders_a_single_page_heading():
    page = MODULE_PAGE.read_text()
    for route, title in PAGE_TITLES.items():
        assert route in page, f"{route} is not routed in ModulePage"
        assert f"title: '{title}'" in page, f"{route} is missing its page title"

    for name in WORKBENCHES:
        source = (SCIENCE / f"{name}.tsx").read_text()
        assert "<h1" not in source, f"{name} renders an <h1>; the page title belongs to ModulePage"
        assert "<h2" not in source, f"{name} renders its own <h2> title, duplicating the page heading"
        for title in PAGE_TITLES.values():
            # panels may use <h3>/<h4>, but not repeat the page title itself
            assert f">{title}<" not in source, f"{name} repeats the page title '{title}'"


def test_workbench_classes_are_defined_in_the_stylesheet():
    defined = set(re.findall(r"\.([a-zA-Z][\w-]*)", _stylesheet()))
    missing: dict[str, list[str]] = {}
    for name in WORKBENCHES:
        source = (SCIENCE / f"{name}.tsx").read_text()
        used = set()
        for match in re.finditer(r'className="([^"]+)"', source):
            used.update(token for token in match.group(1).split() if token)
        undefined = sorted(token for token in used if token not in defined)
        if undefined:
            missing[name] = undefined
    assert not missing, f"unstyled workbench classes: {missing}"


def test_pathway_species_is_normalised_for_text_and_array_responses():
    explorer = (SCIENCE / "PathwayExplorer.tsx").read_text()
    api = (ROOT / "src" / "data" / "api.ts").read_text()
    # Reactome returns a label string on search hits and an array on some records.
    assert "string | string[]" in api
    assert "speciesLabel(" in explorer
    assert "{record.species}" not in explorer
