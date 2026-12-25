import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, ArrowRight, BookmarkPlus, ExternalLink, LoaderCircle, Search, ShieldAlert, X } from 'lucide-react'
import { apiGet, type DiseaseGeneResponse, type DiseaseSearchResponse } from '../../data/api'
import { useInvestigation } from '../../context/InvestigationContext'

const STARTERS = ['Parkinson disease', 'Alzheimer disease', 'breast cancer', 'type 2 diabetes mellitus', 'tuberculosis']

export function DiseaseWorkbench({ compact = false }: { compact?: boolean }) {
  const { activeDisease, setActiveDisease, savedInvestigations, saveActiveInvestigation } = useInvestigation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [searchResult, setSearchResult] = useState<DiseaseSearchResponse | null>(null)
  const [genes, setGenes] = useState<DiseaseGeneResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [geneBusy, setGeneBusy] = useState(false)
  const [error, setError] = useState('')
  const [geneError, setGeneError] = useState('')
  const [attempt, setAttempt] = useState(0)

  const search = async (term: string) => {
    setBusy(true); setError(''); setSearchResult(null)
    try { setSearchResult(await apiGet<DiseaseSearchResponse>(`/api/diseases/search?q=${encodeURIComponent(term.trim())}&limit=8`)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Disease ontology search failed.') }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!activeDisease) return
    const controller = new AbortController(); let live = true
    setGeneBusy(true); setGeneError(''); setGenes(null)
    apiGet<DiseaseGeneResponse>(`/api/diseases/genes?disease=${encodeURIComponent(activeDisease.label)}&limit=12`, controller.signal)
      .then(result => { if (live) setGenes(result) })
      .catch(e => { if (live && !controller.signal.aborted) setGeneError(e instanceof Error ? e.message : 'NCBI Gene search failed.') })
      .finally(() => { if (live) setGeneBusy(false) })
    return () => { live = false; controller.abort() }
  }, [activeDisease, attempt])

  const submit = (event: FormEvent) => { event.preventDefault(); if (query.trim().length >= 2) void search(query) }
  const choose = (disease: DiseaseSearchResponse['diseases'][number]) => {
    setActiveDisease(disease); setSearchResult(null); setQuery(disease.label)
    if (compact) navigate('/disease')
  }
  const saved = activeDisease && savedInvestigations.some(item => item.disease.identifier === activeDisease.identifier)

  return <section className={`disease-workbench ${compact ? 'compact' : ''}`}>
    <div className="disease-search-top"><div className="disease-search-icon"><Activity size={17}/></div><div className="disease-search-title"><span className="eyebrow">MONDO DISEASE ONTOLOGY · LIVE LOOKUP</span><h2>{compact ? 'Start from a disease' : 'Disease investigation'}</h2></div><span className="source-live"><i/> EBI OLS</span></div>
    <form className="disease-search-form" onSubmit={submit}><Search size={16}/><input aria-label="Search diseases by name or synonym" value={query} onChange={e => setQuery(e.target.value)} placeholder="Disease name, identifier, or synonym…"/><button type="submit" disabled={busy || query.trim().length < 2}>{busy ? <LoaderCircle size={14} className="spin"/> : <span>Search MONDO</span>}</button></form>
    {!activeDisease && <div className="starter-investigations"><span>STARTER INVESTIGATIONS</span>{STARTERS.map(item => <button key={item} onClick={() => { setQuery(item); void search(item) }}>{item}</button>)}</div>}
    {error && <div className="disease-state error"><ShieldAlert size={15}/><span>{error}</span><button onClick={() => { setAttempt(v => v + 1); void search(query) }}>Retry</button></div>}
    {searchResult && <div className="disease-results" aria-live="polite"><div className="disease-results-head"><span>{searchResult.diseases.length} ontology concepts returned for “{searchResult.query}”</span><button aria-label="Clear results" onClick={() => setSearchResult(null)}><X size={13}/></button></div>{searchResult.empty ? <p className="disease-state">No matching MONDO concepts were returned. This does not establish absence of a disease concept.</p> : searchResult.diseases.map(item => <button key={item.identifier} className="disease-result" onClick={() => choose(item)}><span><b>{item.label}</b><small>{item.identifier}{item.synonyms.length ? ` · ${item.synonyms.slice(0,3).join(' · ')}` : ''}</small><small>{item.description || 'No definition returned in this search result.'}</small></span><ArrowRight size={14}/></button>)}<a className="disease-source-link" href={searchResult.source.url} target="_blank" rel="noreferrer">Search source · {searchResult.source.database}<ExternalLink size={11}/></a></div>}
    {activeDisease && <div className="active-disease-record"><div className="active-disease-head"><div><span className="eyebrow">ACTIVE INVESTIGATION · {activeDisease.identifier}</span><h3>{activeDisease.label}</h3><p>{activeDisease.description || 'The ontology search returned no definition for this concept.'}</p></div><div className="active-disease-actions"><button className="save-investigation" disabled={Boolean(saved)} onClick={saveActiveInvestigation}><BookmarkPlus size={13}/>{saved ? 'Saved' : 'Save investigation'}</button><button aria-label="Clear active disease" onClick={() => { setActiveDisease(null); setGenes(null); setQuery('') }}><X size={14}/></button></div></div>
      <div className="active-disease-source"><a href={activeDisease.source.url} target="_blank" rel="noreferrer">{activeDisease.source.database} · {activeDisease.identifier}<ExternalLink size={11}/></a><span>{activeDisease.synonyms.length ? `Synonyms: ${activeDisease.synonyms.slice(0,5).join(', ')}` : 'No synonyms returned by this query'}</span></div>
      <div className="disease-gene-heading"><span className="eyebrow">NCBI GENE · DISEASE-FIELD MATCHES</span><button onClick={() => setAttempt(v => v + 1)} aria-label="Retry associated gene retrieval">Retry</button></div>
      {geneBusy && <div className="disease-state"><LoaderCircle size={14} className="spin"/>Retrieving human gene records matching this disease term…</div>}
      {geneError && <div className="disease-state error"><ShieldAlert size={14}/><span>{geneError}</span><button onClick={() => setAttempt(v => v + 1)}>Retry</button></div>}
      {!geneBusy && genes?.empty && <p className="disease-state">No matching NCBI Gene disease-field records returned. This is not evidence that no genetic association exists.</p>}
      {!geneBusy && genes && genes.genes.length > 0 && <><div className="disease-gene-list">{genes.genes.map(gene => <article className="disease-gene-row" key={gene.gene_id}><span className="gene-symbol">{gene.symbol}</span><span className="gene-definition"><b>{gene.description}</b><small>NCBI Gene {gene.gene_id}{gene.map_location ? ` · ${gene.map_location}` : ''}</small></span><div className="disease-gene-actions"><a href={gene.source.url} target="_blank" rel="noreferrer" aria-label={`Open NCBI Gene ${gene.gene_id}`}><ExternalLink size={13}/></a><button onClick={() => navigate(`/molecular?gene=${encodeURIComponent(gene.symbol)}`)} title={`Search UniProt for ${gene.symbol}`}>Protein <ArrowRight size={11}/></button></div></article>)}</div><p className="disease-gene-caveat">{genes.note}</p></>}
      <div className="disease-next-links"><button onClick={() => navigate('/molecular')}>Molecular records <ArrowRight size={12}/></button><button onClick={() => navigate('/pathways')}>Pathways <ArrowRight size={12}/></button><button onClick={() => navigate('/evidence')}>Publications & evidence <ArrowRight size={12}/></button></div>
    </div>}
    {!compact && savedInvestigations.length > 0 && <div className="saved-investigations"><span className="eyebrow">SAVED INVESTIGATIONS · THIS BROWSER</span><span>{savedInvestigations.length} saved</span></div>}
  </section>
}
