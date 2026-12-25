import { useEffect, useState } from 'react'
import { AlertCircle, ArrowRight, Check, ExternalLink, LoaderCircle, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiGet, type ProteinRecord } from '../../data/api'

type ResponseData = { records: ProteinRecord[]; unavailable?: { accession: string; error: string }[]; retrieved_at?: string; empty?: boolean; note?: string }

export function ProteinRecords({ compact = false, gene }: { compact?: boolean; gene?: string }) {
  const [records, setRecords] = useState<ProteinRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retrievedAt, setRetrievedAt] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const endpoint = gene ? `/api/proteins/search?gene=${encodeURIComponent(gene)}` : '/api/proteins?accessions=Q9BXM7,O60260'
    apiGet<ResponseData>(endpoint, controller.signal).then(data => {
      if (!active) return
      setRecords(data.records)
      setError(data.unavailable?.length ? data.unavailable.map(x => `${x.accession}: ${x.error}`).join('; ') : '')
      setRetrievedAt(data.retrieved_at ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(data.retrieved_at)) : 'live source results')
    }).catch(err => { if (active && !controller.signal.aborted) setError(err instanceof Error ? err.message : 'UniProt lookup failed.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false; controller.abort() }
  }, [attempt, gene])

  return <section className="source-panel">
    <header className="source-panel-head"><div><span className="eyebrow">LIVE SOURCE LOOKUP</span><h3>{gene ? `Protein records · ${gene}` : 'Human protein records'}</h3><p>{gene ? 'UniProt REST · exact human gene-symbol matches' : 'UniProt REST · source-resolved human records'}</p></div><span className="source-brand">UniProt <span className="source-live"><i/> API</span></span></header>
    {loading && <div className="source-loading"><LoaderCircle size={17} className="spin"/> {gene ? `Searching UniProt records for ${gene}…` : 'Retrieving PINK1 and PRKN from UniProt…'}</div>}
    {!loading && error && records.length === 0 && <div className="source-error"><AlertCircle size={16}/><div><strong>Source unavailable</strong><p>{error}</p><button className="text-action" onClick={() => { setLoading(true); setError(''); setAttempt(v => v + 1) }}><RefreshCw size={12}/> Retry lookup</button></div></div>}
    {!loading && records.length > 0 && <>
      {error && <div className="partial-source-error"><AlertCircle size={13}/>{error}</div>}
      <div className={compact ? 'protein-list compact' : 'protein-list'}>{records.map(record => <article key={record.accession} className="protein-row"><div className="protein-mark">{record.gene.slice(0, 1)}</div><div className="protein-main"><div className="protein-title"><strong>{record.gene}</strong><span className="accession">{record.accession}</span><span className="verified"><Check size={11}/>{record.entry_type.includes('reviewed') ? 'Reviewed' : 'Source record'}</span></div><p>{record.protein_name}</p>{!compact && <small>{record.organism}{record.protein_existence ? ` · ${record.protein_existence}` : ''}</small>}</div><div className="protein-row-actions"><Link className="protein-structure-link" to={`/structural?accession=${encodeURIComponent(record.accession)}`}>Structure <ArrowRight size={11}/></Link><a className="icon-link" href={record.source.url} target="_blank" rel="noreferrer" aria-label={`Open ${record.gene} record on UniProt`}><ExternalLink size={14}/></a></div></article>)}</div>
      <footer className="source-panel-foot"><span>Retrieved {retrievedAt} (local time)</span><span>UniProtKB REST · identifiers retained per record</span></footer>
    </>}
    {!loading && !error && records.length === 0 && <p className="source-empty">No records returned. No fallback biological data is displayed.</p>}
  </section>
}
