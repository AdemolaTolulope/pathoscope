import { useEffect, useState } from 'react'
import { AlertCircle, ArrowRight, Check, ExternalLink, FlaskConical, LoaderCircle, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react'
import { apiGet, type DgiResult } from '../../data/api'

export function DGIReview({ compact = false }: { compact?: boolean }) {
  const [data, setData] = useState<DgiResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController(); let active = true
    apiGet<DgiResult>('/api/dgi', controller.signal).then(result => { if (active) setData(result) }).catch(e => { if (active && !controller.signal.aborted) setError(e instanceof Error ? e.message : 'DGI source check failed.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false; controller.abort() }
  }, [attempt])
  return <section className="dgi-panel dgi-live"><div className="dgi-heading"><span className="dgi-icon"><Sparkles size={16}/></span><div><span className="eyebrow">DISCOVERY GAP INTELLIGENCE · EVIDENCE COVERAGE</span><h3>Evidence-led follow-up review</h3></div><span className="dgi-state"><i/>{data?.gap_claim ? 'GAP CLAIM' : 'NO GAP CLAIM'}</span></div>
    {loading && <div className="source-loading"><LoaderCircle size={15} className="spin"/>Checking current STRING and Reactome source responses…</div>}
    {!loading && error && <div className="dgi-error"><AlertCircle size={15}/><span>{error}</span><button onClick={() => { setLoading(true); setError(''); setAttempt(v => v + 1) }}><RefreshCw size={12}/>Retry</button></div>}
    {!loading && data && <>
      {data.question ? <><div className="dgi-question"><span className="eyebrow">RESEARCH QUESTION · {data.status.replaceAll('_',' ').toUpperCase()}</span><strong>{data.question}</strong></div>{data.working_hypothesis && <div className="dgi-hypothesis"><span><FlaskConical size={13}/> WORKING HYPOTHESIS · UNVALIDATED</span><p>{data.working_hypothesis}</p></div>}<p className="dgi-copy"><b>Why surfaced:</b> {data.why_identified}</p></> : <div className="dgi-question"><strong>Not enough returned source evidence to formulate a bounded follow-up question.</strong><p>{data.why_identified}</p></div>}
      {!compact && <div className="dgi-evidence-list"><span className="eyebrow">SUPPORTING SOURCE RESPONSES · {data.supporting_evidence.length}</span>{data.supporting_evidence.map((item,i) => <article key={`${item.source.identifier}-${i}`}><Check size={12}/><div><p>{item.statement}{item.combined_score != null && <> <b>STRING combined score {item.combined_score.toFixed(3)}</b></>}</p><small>{item.relationship}{item.channels?.length ? ` · ${item.channels.map(c=>`${c.name} ${c.score.toFixed(3)}`).join(', ')}` : ''}</small><a href={item.source.url} target="_blank" rel="noreferrer">{item.source.database} · {item.source.identifier}<ExternalLink size={10}/></a></div></article>)}</div>}
      <div className="dgi-limitations"><span className="eyebrow">WHAT THIS REVIEW CANNOT CONCLUDE</span>{data.missing_or_conflicting_evidence.map((item,i)=><p key={i}><TriangleAlert size={12}/>{item}</p>)}{data.limitations.map((item,i)=><p key={`l${i}`}><TriangleAlert size={12}/>{item}</p>)}</div>
      {!compact && <div className="dgi-next"><span><FlaskConical size={14}/><span><b>Suggested next steps</b><small>{data.follow_up.join(' ')}</small></span></span><span className="dgi-engine-tag">{data.engine} · {new Date(data.generated_at).toLocaleTimeString()}</span></div>}
      {compact && <a href="/agent" className="dgi-open">Open full evidence review <ArrowRight size={12}/></a>}
    </>}
  </section>
}
