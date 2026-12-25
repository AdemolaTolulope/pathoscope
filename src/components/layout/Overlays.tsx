import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, ExternalLink, LoaderCircle, Search, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { SOURCE_URLS } from '../../data/science'
import { apiGet, type DiseaseConcept, type DiseaseSearchResponse } from '../../data/api'
import { useInvestigation } from '../../context/InvestigationContext'

const records = [
  { type: 'GENE · HUMAN', title: 'PINK1', detail: 'UniProt Q9BXM7 · mitochondrial kinase', path: '/molecular', source: SOURCE_URLS.pink1 },
  { type: 'GENE · HUMAN', title: 'PRKN', detail: 'UniProt O60260 · E3 ubiquitin-protein ligase', path: '/molecular', source: SOURCE_URLS.prkn },
  { type: 'PATHWAY · HUMAN', title: 'PINK1–PRKN mediated mitophagy', detail: 'Reactome R-HSA-5205685', path: '/pathways', source: SOURCE_URLS.reactomeMitophagy },
  { type: 'DISEASE CONTEXT', title: 'Parkinson disease', detail: 'Initial case-study scope · causality not inferred', path: '/disease', source: SOURCE_URLS.pink1 },
  { type: 'RESEARCH AREA', title: 'Environmental exposures', detail: 'PubMed literature · PubChem / ChEMBL identity', path: '/environment', source: SOURCE_URLS.pubchem },
]

export function NotificationDrawer() {
  const { notifOpen, setNotifOpen, unreadCount, markAllRead } = useApp()
  if (!notifOpen) return null
  return <div className="overlay-root" role="dialog" aria-label="Notifications"><button className="overlay-scrim" aria-label="Close notifications" onClick={() => setNotifOpen(false)}/><aside className="drawer"><header className="drawer-head"><div><span className="eyebrow">WORKSPACE FEED</span><h2>Notifications</h2></div><button className="icon-button" onClick={() => setNotifOpen(false)} aria-label="Close"><X size={17}/></button></header><div className="drawer-body"><div className="empty-integration"><span className="empty-icon"><Bell size={18}/></span><strong>No live alerts connected</strong><p>Notifications will appear here when source monitoring or research-task services are configured. There are no simulated alerts in this workspace.</p></div></div><footer className="drawer-foot"><span>System notifications {unreadCount ? `· ${unreadCount} unread` : '· none'}</span>{unreadCount > 0 && <button onClick={markAllRead}>Mark read</button>}</footer></aside></div>
}

export function GlobalSearch() {
  const { searchOpen, setSearchOpen } = useApp()
  const { setActiveDisease } = useInvestigation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [diseaseResults, setDiseaseResults] = useState<DiseaseConcept[]>([])
  const [diseaseBusy, setDiseaseBusy] = useState(false)
  const [diseaseError, setDiseaseError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (searchOpen) requestAnimationFrame(() => inputRef.current?.focus()) }, [searchOpen])
  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) return
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      setDiseaseBusy(true); setDiseaseError('')
      apiGet<DiseaseSearchResponse>(`/api/diseases/search?q=${encodeURIComponent(term)}&limit=5`, controller.signal)
        .then(data => setDiseaseResults(data.diseases))
        .catch(e => { if (!controller.signal.aborted) setDiseaseError(e instanceof Error ? e.message : 'MONDO search unavailable.') })
        .finally(() => { if (!controller.signal.aborted) setDiseaseBusy(false) })
    }, 280)
    return () => { window.clearTimeout(timeout); controller.abort() }
  }, [query])
  const results = useMemo(() => query.trim() ? records.filter(r => `${r.title} ${r.detail} ${r.type}`.toLowerCase().includes(query.toLowerCase())) : records, [query])
  if (!searchOpen) return null
  const go = (path: string) => { setSearchOpen(false); setQuery(''); navigate(path) }
  const openDisease = (disease: DiseaseConcept) => { setActiveDisease(disease); setSearchOpen(false); setQuery(''); navigate('/disease') }
  return <div className="search-overlay" role="dialog" aria-label="Scientific search"><button className="overlay-scrim" aria-label="Close search" onClick={() => setSearchOpen(false)}/><section className="search-modal"><div className="search-modal-input"><Search size={17}/><input ref={inputRef} value={query} onChange={e => { const value = e.target.value; setQuery(value); setDiseaseResults([]); setDiseaseError(''); setDiseaseBusy(false) }} onKeyDown={e => { if (e.key === 'Escape') setSearchOpen(false); if (e.key === 'Enter') { if (diseaseResults[0]) openDisease(diseaseResults[0]); else if (results[0]) go(results[0].path) } }} placeholder="Search identifiers and pathways…"/><kbd>ESC</kbd><button className="icon-button" aria-label="Close search" onClick={() => setSearchOpen(false)}><X size={16}/></button></div><div className="search-results"><p className="eyebrow">{query ? 'LIVE MONDO CONCEPTS + STARTER CASE INDEX' : 'STARTER CASE INDEX · SEARCH MONDO LIVE'}</p>{diseaseBusy && <p className="inline-source-state"><LoaderCircle size={13} className="spin"/>Searching MONDO disease concepts…</p>}{diseaseError && <p className="inline-source-error">MONDO unavailable: {diseaseError}</p>}{diseaseResults.map(disease => <div className="search-result" key={disease.identifier}><button className="search-result-main" onClick={() => openDisease(disease)}><span className="result-type">MONDO DISEASE · {disease.identifier}</span><strong>{disease.label}</strong><small>{disease.synonyms.slice(0,3).join(' · ') || disease.description}</small></button><a href={disease.source.url} target="_blank" rel="noreferrer" aria-label="Open MONDO source"><ExternalLink size={13}/></a></div>)}{results.map(row => <div className="search-result" key={row.title}><button className="search-result-main" onClick={() => go(row.path)}><span className="result-type">{row.type}</span><strong>{row.title}</strong><small>{row.detail}</small></button><a href={row.source} target="_blank" rel="noreferrer" aria-label="Open source"><ExternalLink size={13}/></a></div>)}{query.trim().length>=2&&!diseaseBusy&&!diseaseError&&!diseaseResults.length&&!results.length&&<div className="no-search-results">No matching MONDO concept or starter entity returned. This is not evidence that no disease concept exists.</div>}</div><footer className="search-modal-foot">MONDO ontology search + starter molecular records · <kbd>↵</kbd> open selected result</footer></section></div>
}
