import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, ExternalLink, Network, ShieldCheck, TriangleAlert } from 'lucide-react'
import { InvestigationMap } from '../components/viz/InvestigationMap'
import { ProteinRecords } from '../components/science/ProteinRecords'
import { GeneRecords } from '../components/science/GeneRecords'
import { StructureLab } from '../components/science/StructureLab'
import { PathwayExplorer } from '../components/science/PathwayExplorer'
import { DGIReview } from '../components/science/DGIReview'
import { DiseaseWorkbench } from '../components/science/DiseaseWorkbench'
import { PubMedRecords } from '../components/science/PubMedRecords'
import { CompoundWorkbench } from '../components/science/CompoundWorkbench'
import { EnvironmentalWorkbench } from '../components/science/EnvironmentalWorkbench'
import { EvidenceReportBuilder } from '../components/science/EvidenceReportBuilder'
import { ResearchAgentWorkbench } from '../components/science/ResearchAgentWorkbench'
import { apiGet, type ProteinRecord } from '../data/api'
import { useInvestigation } from '../context/InvestigationContext'

const content: Record<string, { title: string; overline: string; description: string }> = {
  '/disease': { title: 'Disease Intelligence', overline: 'RESEARCH CONTEXT', description: 'Inspect live gene and protein disease annotations while preserving their source-specific limitations.' },
  '/molecular': { title: 'Molecular Intelligence', overline: 'GENES · PROTEINS · ANNOTATIONS', description: 'Resolve human gene and protein records by stable identifier and follow them into interactions and structures.' },
  '/structural': { title: 'Structural Lab', overline: '3D STRUCTURE WORKSPACE', description: 'Retrieve experimental coordinates from RCSB PDB or predicted models from AlphaFold DB.' },
  '/interactions': { title: 'Interaction Intelligence', overline: 'RELATIONSHIPS · EVIDENCE', description: 'Explore source-returned STRING physical-network associations and distinguish them from pathway participation.' },
  '/environment': { title: 'Environmental Intelligence', overline: 'CHEMICAL IDENTIFIERS · LITERATURE · EXPOSURE CONTEXT', description: 'Retrieve chemical records and environmental-health literature while distinguishing hazard, measured exposure, biological mechanism and causality. This is not a biomonitoring database.' },
  '/compounds': { title: 'Compound Intelligence', overline: 'PUBCHEM · CHEMBL · ASSAY RECORDS', description: 'Resolve compound identifiers and inspect assay-level target records with source provenance and measurement context. Chemical identity, assay activity, exposure and clinical effect remain distinct.' },
  '/pathways': { title: 'Pathway Explorer', overline: 'CURATED BIOLOGICAL PROCESS', description: 'Retrieve the Reactome pathway record, participants, event hierarchy, and linked publications.' },
  '/agent': { title: 'Research Agent', overline: 'EVIDENCE-GROUNDED TOOL ORCHESTRATION', description: 'Run live MONDO, NCBI Gene and PubMed lookups from a research question and inspect the cited source records. Deterministic source orchestration, not a generative model; no uncited claims are produced.' },
  '/evidence': { title: 'Evidence & Reports', overline: 'PROVENANCE · CITATIONS · EXPORT', description: 'Build a dated evidence bundle with linked source records and export it as Markdown or JSON. A retrieval snapshot, not a systematic review or causal assessment.' },
}

function DiseaseAnnotations() {
  const [records, setRecords] = useState<ProteinRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController(); let active = true
    apiGet<{records:ProteinRecord[]}>('/api/proteins?accessions=Q9BXM7%2CO60260',controller.signal).then(r=>{if(active)setRecords(r.records)}).catch(e=>{if(active&&!controller.signal.aborted)setError(e instanceof Error?e.message:'UniProt unavailable')}).finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false;controller.abort()}
  },[attempt])
  return <section className="disease-annotation-panel"><div className="eyebrow">LIVE UNIPROTKB DISEASE COMMENTS</div><h3>Variant-associated disease context</h3>{loading&&<p className="inline-source-state">Retrieving disease annotations…</p>}{error&&<p className="inline-source-error">{error}<button onClick={()=>{setLoading(true);setAttempt(v=>v+1)}}>Retry</button></p>}{!loading&&!error&&records.map(p=><article key={p.accession}><div><strong>{p.gene}</strong><span>{p.accession}</span></div>{p.disease_annotations.length?p.disease_annotations.map((d,i)=><p key={i}>{d.text.slice(0,680)}{d.text.length>680?'…':''}</p>):<p>No disease comment returned in this UniProt record.</p>}<a href={p.source.url} target="_blank" rel="noreferrer">UniProt source · retrieved {new Date(p.source.retrieved_at??Date.now()).toLocaleString()}<ExternalLink size={11}/></a></article>)}</section>
}

export function ModulePage() {
  const { pathname, search } = useLocation()
  const geneQuery = new URLSearchParams(search).get('gene')?.toUpperCase() ?? ''
  const { activeDisease } = useInvestigation()
  const [interactionAccession, setInteractionAccession] = useState('Q9BXM7')
  const [interactionProtein, setInteractionProtein] = useState('PINK1')
  const [proteinLookupError, setProteinLookupError] = useState('')
  const selectInteractionProtein = async (gene: string) => { setInteractionProtein(gene); setProteinLookupError(''); try { const r = await apiGet<{records:{accession:string}[];empty:boolean}>(`/api/proteins/search?gene=${encodeURIComponent(gene)}`); if (r.records[0]?.accession) setInteractionAccession(r.records[0].accession); else setProteinLookupError(`UniProt returned no exact human protein accession for ${gene}.`) } catch(e) { setProteinLookupError(e instanceof Error?e.message:'UniProt lookup failed.') } }
  const page = content[pathname] ?? content['/disease']
  const is = (route: string) => pathname === route
  return <div className="module-page">
    <div className="page-heading"><div><div className="eyebrow-row"><span>{page.overline}</span><i/><Link to="/">{activeDisease ? `${activeDisease.label} · ${activeDisease.identifier}` : 'SEARCH OR SELECT AN ACTIVE DISEASE'}</Link></div><h1>{page.title}</h1><p>{page.description}</p></div><span className="module-scope"><ShieldCheck size={13}/> Provenance visible</span></div>

    {is('/disease') && <><DiseaseWorkbench/>{activeDisease?.identifier === 'MONDO:0005180' && <DiseaseAnnotations/>}{activeDisease && <div className="module-supplement"><PubMedRecords query={activeDisease.label}/></div>}</>}

    {is('/molecular') && (
      <div className="module-grid">
        <div className="module-source-stack">
          <ProteinRecords gene={geneQuery || undefined}/>
          {!geneQuery && <GeneRecords/>}
        </div>
        <section className="info-panel">
          <span className="eyebrow">FOLLOW THE ENTITY</span>
          <h3>{geneQuery ? `UniProt search · ${geneQuery}` : 'From gene to protein structure'}</h3>
          <p>{geneQuery ? 'Results are exact human gene-symbol matches retrieved from UniProt. Select a returned record to inspect its validated accession and open corresponding source coordinates.' : 'Search for a protein in the active disease investigation, or open the initial PINK1–PRKN demonstration records.'}</p>
          {!geneQuery && <>
            <Link to="/structural?accession=Q9BXM7">PINK1 · Q9BXM7 structures <ArrowRight size={12}/></Link>
            <Link to="/structural?accession=O60260">PRKN · O60260 structures <ArrowRight size={12}/></Link>
          </>}
          <Link to="/interactions">Open interaction network <ArrowRight size={12}/></Link>
        </section>
      </div>
    )}

    {is('/structural') && <StructureLab/>}

    {is('/interactions') && <div className="interaction-page"><header className="interaction-masthead"><div><span className="eyebrow">PATHOSCOPE · MOLECULAR SYSTEMS</span><h1>Interaction Intelligence</h1><p>Live protein-network evidence linked to source-resolved molecular structures · Homo sapiens</p></div><div className="interaction-masthead-sources"><span><i/> STRING NETWORK</span><span><i/> RCSB PDB</span><span><i/> ALPHAFOLD DB</span></div></header><div className="interaction-workspace-grid"><section className="interaction-network-region"><div className="map-shell"><div className="map-titlebar"><span className="map-title-icon"><Network size={15}/></span><div><strong>Human protein interaction network</strong><small>STRING physical-network associations · select nodes or edges to inspect provenance</small></div><span className="map-record-id">UNDIRECTED · HUMAN</span></div><InvestigationMap onSelectSeed={selectInteractionProtein}/></div></section><section className="interaction-structure-context"><header className="interaction-structure-head"><div><span className="eyebrow">SELECTED PROTEIN · {interactionProtein}</span><h2>Source structure · {interactionAccession}</h2><p>Individual protein structure only; this is not a modeled complex or interaction interface.</p></div><div className="structure-seed-tabs"><button className={interactionProtein === 'PINK1' ? 'active' : ''} onClick={() => void selectInteractionProtein('PINK1')}>PINK1</button><button className={interactionProtein === 'PRKN' ? 'active' : ''} onClick={() => void selectInteractionProtein('PRKN')}>PRKN</button></div></header>{proteinLookupError&&<p className="inline-source-error">{proteinLookupError}</p>}<StructureLab initialAccession={interactionAccession}/></section></div><div className="caution-box"><TriangleAlert size={15}/><p><b>Interpretation:</b> STRING edges represent source-integrated physical-network associations. Scores are not probabilities or affinities; edges do not establish direction, direct binding, tissue context, or causality. Reactome participation is a separate curated pathway relationship, not proof of interaction.</p></div></div>}

    {is('/pathways') && <PathwayExplorer/>}

    {is('/environment') && <EnvironmentalWorkbench/>}

    {is('/compounds') && <CompoundWorkbench/>}

    {is('/agent') && <div className="agent-workspace"><ResearchAgentWorkbench/><details className="evidence-pathway-details"><summary>Run the reproducible PINK1–PRKN evidence-coverage review <ArrowRight size={12}/></summary><DGIReview/></details></div>}

    {is('/evidence') && <><EvidenceReportBuilder/><details className="evidence-pathway-details"><summary>Inspect the live PINK1–PRKN pathway record and linked references <ArrowRight size={12}/></summary><PathwayExplorer/></details><div className="caution-box"><TriangleAlert size={16}/><p>Reports preserve source links and search dates; they are reproducible retrieval snapshots, not systematic reviews or causal assessments.</p></div></>}

    <div className="module-footer"><span>PATHOSCOPE · live-source research prototype</span><Link to="/">Return to command centre <ArrowRight size={12}/></Link><span>Unvalidated hypotheses remain labelled as hypotheses.</span><span className="build-stamp">build {__BUILD_COMMIT__.slice(0, 7)} · {__BUILD_TIME__.slice(0, 16).replace('T', ' ')} UTC</span></div>
  </div>
}
