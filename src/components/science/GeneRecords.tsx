import { useEffect, useState } from 'react'
import { AlertCircle, ExternalLink, LoaderCircle, RefreshCw } from 'lucide-react'
import { apiGet, type GeneRecord } from '../../data/api'

export function GeneRecords() {
  const [records, setRecords] = useState<GeneRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController(); let active = true
    Promise.all(['PINK1', 'PRKN'].map(symbol => apiGet<{ records: GeneRecord[] }>(`/api/genes/${symbol}`, controller.signal))).then(data => { if (active) setRecords(data.flatMap(x => x.records)) }).catch(e => { if (active && !controller.signal.aborted) setError(e instanceof Error ? e.message : 'NCBI Gene request failed.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false; controller.abort() }
  }, [attempt])
  return <section className="source-panel"><header className="source-panel-head"><div><span className="eyebrow">LIVE GENE RECORDS</span><h3>NCBI Gene · Homo sapiens</h3><p>Gene symbol search followed by ESummary retrieval</p></div><span className="source-brand">NCBI <span className="source-live"><i/> E-utilities</span></span></header>
    {loading && <div className="source-loading"><LoaderCircle className="spin" size={16}/>Searching PINK1 and PRKN gene records…</div>}
    {!loading && error && <div className="source-error"><AlertCircle size={15}/><div><strong>NCBI Gene unavailable</strong><p>{error}</p><button className="text-action" onClick={() => { setLoading(true); setError(''); setAttempt(v => v + 1) }}><RefreshCw size={12}/> Retry</button></div></div>}
    {!loading && !error && records.length === 0 && <div className="source-empty">No gene records returned. No placeholder identifiers are shown.</div>}
    {!loading && records.map(g => <article className="gene-record-row" key={g.gene_id}><span className="gene-mark">{g.symbol.slice(0,1)}</span><div className="gene-record-main"><div><strong>{g.symbol}</strong><span>NCBI Gene {g.gene_id}</span></div><p>{g.description}</p><small>{g.official_name ?? 'Official name not returned'}{g.chromosome ? ` · chr ${g.chromosome}` : ''}{g.map_location ? ` · ${g.map_location}` : ''}</small></div><a className="icon-link" href={g.source.url} target="_blank" rel="noreferrer" aria-label={`Open NCBI Gene ${g.gene_id}`}><ExternalLink size={14}/></a></article>)}
    {!loading && records.length > 0 && <footer className="source-panel-foot"><span>Dynamic search result; identifiers not embedded in UI data</span><span>Source: NCBI Gene</span></footer>}
  </section>
}
