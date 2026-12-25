import { useEffect, useState } from 'react'
import { AlertCircle, BookOpen, ExternalLink, LoaderCircle, RefreshCw } from 'lucide-react'
import { apiGet, type Publication } from '../../data/api'
interface ResponseData { publications: Publication[]; empty: boolean; source: { retrieved_at: string } }
export function PubMedRecords({ query }: { query: string }) {
  const [records, setRecords] = useState<Publication[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController(); let active = true
    apiGet<ResponseData>(`/api/publications?query=${encodeURIComponent(query)}&limit=5`, controller.signal).then(data => { if (active) setRecords(data.publications) }).catch(e => { if (active && !controller.signal.aborted) setError(e instanceof Error ? e.message : 'PubMed retrieval failed.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false; controller.abort() }
  }, [query, attempt])
  return <div className="pubmed-records"><div className="pubmed-title"><span><BookOpen size={12}/>PubMed query: <code>{query}</code></span><button onClick={() => { setLoading(true); setError(''); setAttempt(v => v + 1) }} aria-label="Retry PubMed lookup"><RefreshCw size={12}/></button></div>
    {loading && <p className="inline-source-state"><LoaderCircle size={13} className="spin"/>Retrieving indexed citations…</p>}
    {!loading && error && <p className="inline-source-error"><AlertCircle size={13}/>{error}</p>}
    {!loading && !error && records.length === 0 && <p className="inline-source-state">PubMed returned no records for this query; no publication is substituted.</p>}
    {!loading && !error && records.map(p => <article className="publication-row" key={p.pmid}><span className="pubmed-bullet"/><div><a href={p.url} target="_blank" rel="noreferrer">{p.title}<ExternalLink size={11}/></a><small>PMID {p.pmid} · {p.journal ?? 'Journal not returned'} · {p.year || 'Year unavailable'}{p.doi ? ` · DOI ${p.doi}` : ''}</small></div></article>)}
  </div>
}
