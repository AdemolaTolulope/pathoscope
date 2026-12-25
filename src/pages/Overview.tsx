import { useNavigate } from 'react-router-dom'
import { Activity, ArrowRight, BookOpen, Check, Database, ExternalLink, FlaskConical, GitBranch, Microscope, Network, ShieldCheck, TriangleAlert } from 'lucide-react'
import { InvestigationMap } from '../components/viz/InvestigationMap'
import { ProteinRecords } from '../components/science/ProteinRecords'
import { DGIReview } from '../components/science/DGIReview'
import { CASE_STUDY, SOURCE_URLS } from '../data/science'
import { DiseaseWorkbench } from '../components/science/DiseaseWorkbench'
import { useInvestigation } from '../context/InvestigationContext'

const sourceItems = [
  { name: 'UniProtKB', desc: 'Protein records · REST', icon: Database, status: 'Integrated', tone: 'live' },
  { name: 'Reactome', desc: 'Pathways · participants', icon: GitBranch, status: 'Integrated', tone: 'live' },
  { name: 'STRING', desc: 'Physical network', icon: Network, status: 'Integrated', tone: 'live' },
  { name: 'RCSB PDB', desc: 'Experimental structures', icon: Microscope, status: 'Integrated', tone: 'live' },
  { name: 'AlphaFold DB', desc: 'Predicted structures', icon: Database, status: 'Integrated', tone: 'live' },
  { name: 'NCBI Gene', desc: 'Gene records', icon: Database, status: 'Integrated', tone: 'live' },
  { name: 'PubMed', desc: 'Citation search', icon: BookOpen, status: 'Integrated', tone: 'live' },
  { name: 'PubChem', desc: 'Chemical identity · properties', icon: FlaskConical, status: 'Integrated', tone: 'live' },
  { name: 'ChEMBL', desc: 'Molecules · reported assays', icon: FlaskConical, status: 'Integrated', tone: 'live' },
  { name: 'MONDO · EBI OLS', desc: 'Disease ontology concepts', icon: Database, status: 'Integrated', tone: 'live' },
]

export function Overview() {
  const navigate = useNavigate()
  const { activeDisease, savedInvestigations, setActiveDisease } = useInvestigation()
  return <div className="command-page">
    <div className="page-heading"><div><div className="eyebrow-row"><span>BIOMEDICAL & ENVIRONMENTAL RESEARCH</span><i/><span>DISEASE-INDEPENDENT WORKSPACE</span></div><h1>Discovery Command Centre</h1><p>Begin with a disease concept, then follow source-linked evidence across genes, proteins, structures, pathways and literature.</p></div><div className="heading-status"><i className="status-dot"/> <span>10 integrated scientific sources · live provenance on every record</span></div></div>

    <section className="investigation-hero multi-disease-hero">
      <div className="hero-copy"><span className="case-pill"><span>{activeDisease ? activeDisease.identifier : '01'}</span> {activeDisease ? 'ACTIVE DISEASE INVESTIGATION' : 'RESEARCH ENTRY POINT'}</span><h2>{activeDisease ? activeDisease.label : 'Explore disease biology'} <span>×</span><br/>{activeDisease ? 'evidence-connected mechanisms' : 'across scientific domains'}</h2><p>{activeDisease ? activeDisease.description : 'Search across a disease ontology by name, identifier or synonym. Select a concept to retrieve disease-field gene records and begin a traceable investigation.'}</p><div className="hero-tags">{activeDisease ? <a href={activeDisease.source.url} target="_blank" rel="noreferrer">{activeDisease.identifier}<ExternalLink size={11}/></a> : <><span className="starter-domain-tag">Neurodegeneration</span><span className="starter-domain-tag">Cancer</span><span className="starter-domain-tag">Metabolic</span><span className="starter-domain-tag">Infectious</span><span className="starter-domain-tag">Immune & cardiovascular</span></>}</div></div>
      <div className="hero-query"><DiseaseWorkbench compact/></div>
    </section>
    {savedInvestigations.length > 0 && <section className="saved-studies-strip"><div><span className="eyebrow">REPRODUCIBLE WORKSPACE STATE</span><h2>Saved investigations</h2><p>Stored locally in this browser; source records are refreshed when reopened.</p></div><div className="saved-study-items">{savedInvestigations.slice(0,4).map(item=><button key={item.id} onClick={()=>{setActiveDisease(item.disease);navigate('/disease')}}><span>{item.disease.identifier}</span><b>{item.disease.label}</b><ArrowRight size={13}/></button>)}</div></section>}

    <section className="workbench-section"><div className="section-heading"><div><span className="eyebrow">INITIAL DEMONSTRATION CASE · HUMAN</span><h2>Parkinson’s · PINK1–PRKN mechanism map</h2><p>A source-connected exemplar workflow, not a limit on supported research. STRING associations and Reactome participation remain distinct evidence types.</p></div><button className="subtle-button" onClick={() => navigate('/interactions')}>Open interaction workspace <ArrowRight size={13}/></button></div>
      <div className="command-workbench-layout"><div className="map-shell command-map-shell"><div className="map-titlebar"><span className="map-title-icon"><Network size={15}/></span><div><strong>PINK1–PRKN mitochondrial quality control</strong><small>Live STRING network · Reactome participant matches · no exposure causality inferred</small></div><span className="map-record-id">HUMAN · SOURCE-ATTRIBUTED</span></div><InvestigationMap/></div>
        <aside className="command-inspector">
          <section className="active-study-panel"><div className="rail-heading"><div><span className="eyebrow">ACTIVE INVESTIGATION</span><h3>{activeDisease?.label ?? 'No disease selected'}</h3></div><Activity size={15} className="muted-icon"/></div>{activeDisease ? <><p>{activeDisease.identifier} · source-matched MONDO concept. Disease-field gene matches are loaded in Disease Intelligence.</p><a href={activeDisease.source.url} target="_blank" rel="noreferrer">MONDO record <ExternalLink size={11}/></a><button onClick={()=>navigate('/disease')}>Open investigation <ArrowRight size={12}/></button></> : <><p>Choose a disease concept above to establish the investigation context. The network beside this panel remains the PINK1–PRKN initial example.</p><button onClick={()=>navigate('/disease')}>Select a disease <ArrowRight size={12}/></button></>}</section>
          <DGIReview compact/>
          <section className="source-rail"><div className="rail-heading"><div><span className="eyebrow">PROVENANCE ROUTES</span><h3>Source connections</h3></div><span className="source-count">10 / 10</span></div><div className="source-list">{sourceItems.map(item => <div className="source-item" key={item.name}><span className={`source-icon ${item.tone}`}><item.icon size={15}/></span><span className="source-info"><b>{item.name}</b><small>{item.desc}</small></span><span className={`source-state ${item.tone}`}>{item.tone === 'live' ? <><i/>Integrated</> : item.status}</span></div>)}</div><p className="source-rail-note">Integration does not guarantee upstream availability. Retrieval times and per-record provenance appear in each workspace.</p><button className="rail-action" onClick={() => navigate('/evidence')}>Open evidence workspace <ArrowRight size={13}/></button></section>
        </aside>
      </div>
    </section>

    <section className="dashboard-lower command-lower"><div className="lower-primary"><ProteinRecords compact/></div><aside className="lower-secondary"><section className="research-brief"><div className="rail-heading"><div><span className="eyebrow">SCIENTIFIC INTERPRETATION</span><h3>What this case view supports</h3></div><ShieldCheck size={16} className="muted-icon"/></div><ul><li><Check size={13}/>Live UniProt protein metadata.</li><li><Check size={13}/>Source-backed Reactome mitophagy context.</li><li className="uncertain"><TriangleAlert size={13}/>No chemical-exposure relationship claimed.</li><li className="uncertain"><TriangleAlert size={13}/>No disease causality inferred from these links.</li></ul><a href={SOURCE_URLS.reactomeMitophagy} target="_blank" rel="noreferrer" className="brief-link">{CASE_STUDY.pathway} <ExternalLink size={12}/></a></section></aside></section>
    <div className="workspace-footer"><span>PATHOSCOPE · Research interface preview</span><span><i className="status-dot"/> Source access is limited to listed endpoints; no exposure quantification, docking or causal inference is performed.</span></div>
  </div>
}
