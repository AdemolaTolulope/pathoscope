import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, BookOpen, ExternalLink, GitBranch, LoaderCircle, RefreshCw, Search, ShieldCheck, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiGet, type Pathway, type PathwaySearchResult } from '../../data/api'
import { PubMedRecords } from './PubMedRecords'

// Reactome's search endpoint returns `species` as a single label string, while
// other payloads may carry an array. Normalise both so a label can never throw
// inside render (a thrown component blanks the whole route).
function speciesLabel(species: string | string[] | null | undefined): string {
  const list = Array.isArray(species) ? species : species ? [species] : []
  return list.filter(Boolean).join(', ') || 'Species not returned'
}

export function PathwayExplorer() {
  const [query, setQuery] = useState('PINK1 PRKN mitophagy')
  const [searchResults, setSearchResults] = useState<PathwaySearchResult['pathways']>([])
  const [record, setRecord] = useState<Pathway | null>(null)
  const [loadingSearch, setLoadingSearch] = useState(true)
  const [loadingRecord, setLoadingRecord] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('R-HSA-5205685')
  const [attempt, setAttempt] = useState(0)
  const [searchAttempt, setSearchAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController(); let active = true
    apiGet<PathwaySearchResult>(`/api/pathways?query=${encodeURIComponent(query)}`, controller.signal).then(data => { if (active) setSearchResults(data.pathways) }).catch(e => { if (active && !controller.signal.aborted) setError(e instanceof Error ? e.message : 'Reactome search failed.') }).finally(() => { if (active) setLoadingSearch(false) })
    return () => { active = false; controller.abort() }
  }, [query, searchAttempt])
  useEffect(() => {
    const controller = new AbortController(); let active = true
    setLoadingRecord(true)
    apiGet<Pathway>(`/api/pathways/${encodeURIComponent(selected)}`, controller.signal).then(data => { if (active) { setRecord(data); setError('') } }).catch(e => { if (active && !controller.signal.aborted) setError(e instanceof Error ? e.message : 'Reactome pathway retrieval failed.') }).finally(() => { if (active) setLoadingRecord(false) })
    return () => { active = false; controller.abort() }
  }, [selected, attempt])
  const symbols = useMemo(() => {
    if (!record) return []
    const matches = new Map<string, { accession: string; context: string }>()
    for (const participant of record.participants) for (const p of participant.protein_references) {
      const symbol = p.accession === 'Q9BXM7' ? 'PINK1' : p.accession === 'O60260' ? 'PRKN' : null
      if (symbol) matches.set(symbol, { accession: p.accession, context: participant.name })
    }
    return [...matches.entries()].map(([symbol, x]) => ({ symbol, ...x }))
  }, [record])

  return <section className="pathway-workspace">
    <div className="pathway-discovery"><div className="pathway-search-head"><span className="pathway-mark"><GitBranch size={16}/></span><div><span className="eyebrow">REACTOME CONTENT SERVICE · LIVE</span><h2>Pathway retrieval</h2></div><span className="connection-chip"><i/>Source connected</span></div><form className="pathway-search" onSubmit={e => { e.preventDefault(); setLoadingSearch(true); setSearchAttempt(v => v + 1) }}><Search size={14}/><input value={query} onChange={e => setQuery(e.target.value)} aria-label="Search Reactome pathways"/><button>Search pathways</button></form>
      {loadingSearch && <p className="inline-source-state"><LoaderCircle size={14} className="spin"/>Searching Reactome…</p>}
      {!loadingSearch && error && !searchResults.length && <p className="inline-source-error"><TriangleAlert size={13}/>{error}<button onClick={() => { setLoadingSearch(true); setSearchAttempt(v => v + 1) }}>Retry</button></p>}
      {!loadingSearch && !error && searchResults.length === 0 && <p className="inline-source-state">Reactome returned no pathway records for this query. No pathway is inferred.</p>}
      <div className="pathway-result-list">{searchResults.slice(0,8).map(p => <button key={p.identifier} onClick={() => setSelected(p.identifier)} className={`pathway-result ${selected === p.identifier ? 'selected' : ''}`}><span className="pathway-result-id">{p.identifier}</span><strong>{p.name}</strong><small>{speciesLabel(p.species)}</small><ArrowRight size={13}/></button>)}</div>
    </div>
    <div className="pathway-detail-area">
      {loadingRecord && <div className="source-loading"><LoaderCircle size={17} className="spin"/>Retrieving pathway, event hierarchy, participants, and citations…</div>}
      {!loadingRecord && error && !record && <div className="source-error"><TriangleAlert size={15}/><div><strong>Pathway detail unavailable</strong><p>{error}</p><button className="text-action" onClick={() => { setLoadingRecord(true); setAttempt(v => v + 1) }}><RefreshCw size={12}/>Retry</button></div></div>}
      {!loadingRecord && record && <>
        <header className="pathway-detail-heading"><div><span className="eyebrow">RETRIEVED HUMAN PATHWAY · {record.version ?? 'VERSION NOT PROVIDED'}</span><h2>{record.name}</h2><p>{record.identifier} · {speciesLabel(record.species)} · {record.review_status?.displayName ?? 'Review status not returned'}</p></div><a href={record.source.url} target="_blank" rel="noreferrer" className="source-out">Reactome record <ExternalLink size={13}/></a></header>
        <div className="pathway-detail-meta"><span>Release {record.release_date ?? 'not provided'}</span><span>Updated {record.last_updated ?? 'not provided'}</span><span>Retrieved {record.source.retrieved_at ? new Date(record.source.retrieved_at).toLocaleString() : 'not reported'}</span></div>
        <article className="pathway-description"><span className="evidence-class"><ShieldCheck size={12}/>Reactome-curated summary</span><p>{record.description || 'The source did not return a summary for this pathway.'}</p></article>
        <div className="pathway-two-col"><section className="pathway-participants"><h3><GitBranch size={14}/> Seed protein participation</h3>{symbols.length === 0 ? <p className="source-empty">Neither seed accession was present in this pathway’s returned participants.</p> : symbols.map(x => <div className="participant-row" key={x.symbol}><span className="protein-mark">{x.symbol.slice(0,1)}</span><div><strong>{x.symbol}</strong><small>{x.accession} · {x.context}</small></div><Link to={`/molecular?accession=${x.accession}`}>Inspect <ArrowRight size={11}/></Link></div>)}<p className="participant-method">Participant links are direct matches between Reactome refEntity UniProt accessions and returned pathway participants; no interaction is inferred from co-membership.</p></section><section className="pathway-events"><h3>Contained events <span>{record.events.length}</span></h3><div>{record.events.slice(0,10).map(event => <a key={event.identifier} href={`https://reactome.org/content/detail/${event.identifier}`} target="_blank" rel="noreferrer"><span>{event.class}</span><b>{event.name}</b><small>{event.identifier}</small></a>)}</div></section></div>
        <section className="pathway-pubmed"><div className="pathway-pubmed-heading"><span><BookOpen size={14}/> Pathway references & related PubMed retrieval</span><small>Reactome-linked citation list plus a separate live PubMed search</small></div>{record.references.length > 0 && <div className="reactome-citations">{record.references.map(ref => <a href={ref.url} target="_blank" rel="noreferrer" key={ref.pmid}><b>{ref.title}</b><small>PMID {ref.pmid} · {ref.journal} · {ref.year}</small><ExternalLink size={12}/></a>)}</div>}<PubMedRecords query="PINK1 PRKN mitophagy"/></section>
      </>}
    </div>
  </section>
}
