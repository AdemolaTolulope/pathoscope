import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowRight, ExternalLink, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'
import { apiGet, type GeneRecord, type InteractionResult, type Pathway, type ProteinRecord } from '../../data/api'

const COLORS: Record<string, string> = { PINK1: '#69d8e8', PRKN: '#59d2c2', neighbor: '#9dc8b4', pathway: '#77d5aa', disease: '#b8a8f4' }

export function InvestigationMap({ onSelectSeed }: { onSelectSeed?: (gene: string) => void } = {}) {
  const [query, setQuery] = useState('')
  const [channel, setChannel] = useState('all')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({x:0,y:0})
  const [tableTab, setTableTab] = useState<'nodes'|'edges'|'network'>('nodes')
  const [seedQuery, setSeedQuery] = useState('PINK1,PRKN')
  const [activeSeeds, setActiveSeeds] = useState('PINK1,PRKN')
  const [data, setData] = useState<InteractionResult | null>(null)
  const [pathway, setPathway] = useState<Pathway | null>(null)
  const [proteins, setProteins] = useState<ProteinRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState('PINK1')
  const [selectedEdge, setSelectedEdge] = useState<InteractionResult['interactions'][number] | null>(null)
  const [geneDetail, setGeneDetail] = useState<GeneRecord | null>(null)
  const [geneLoading, setGeneLoading] = useState(false)

  useEffect(() => {
    const controller = new AbortController(); let active = true
    Promise.allSettled([
      apiGet<InteractionResult>(`/api/interactions?genes=${encodeURIComponent(activeSeeds)}&network_type=physical&required_score=400&add_nodes=10`, controller.signal),
      apiGet<Pathway>('/api/pathways/R-HSA-5205685', controller.signal),
      apiGet<{ records: ProteinRecord[]; unavailable: unknown[] }>('/api/proteins?accessions=Q9BXM7%2CO60260', controller.signal),
    ]).then(results => {
      if (!active) return
      const [net, reactome, prot] = results
      const failures: string[] = []
      if (net.status === 'fulfilled') setData(net.value); else failures.push(`STRING: ${net.reason instanceof Error ? net.reason.message : 'unavailable'}`)
      if (reactome.status === 'fulfilled') setPathway(reactome.value); else failures.push(`Reactome: ${reactome.reason instanceof Error ? reactome.reason.message : 'unavailable'}`)
      if (prot.status === 'fulfilled') setProteins(prot.value.records); else failures.push(`UniProt: ${prot.reason instanceof Error ? prot.reason.message : 'unavailable'}`)
      if (failures.length) setError(failures.join(' · '))
    }).catch(err => { if (active) setError(err instanceof Error ? err.message : 'Source request failed.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false; controller.abort() }
  }, [attempt, activeSeeds])

  const coords = useMemo(() => {
    const nodes = data?.nodes ?? []
    const seeds = ['PINK1', 'PRKN']
    const others = nodes.map(n => n.gene).filter(g => !seeds.includes(g))
    const out: Record<string, { x: number; y: number }> = { PINK1: { x: 245, y: 130 }, PRKN: { x: 505, y: 130 } }
    others.forEach((gene, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(others.length, 1)
      out[gene] = { x: 380 + 185 * Math.cos(angle), y: 245 + 112 * Math.sin(angle) }
    })
    out.PATHWAY = { x: 380, y: 390 }
    out.DISEASE = { x: 640, y: 365 }
    return out
  }, [data])

  useEffect(() => {
    if (!selected || selected === 'PINK1' || selected === 'PRKN' || selected === 'PATHWAY' || selected === 'DISEASE') { setGeneDetail(null); return }
    const controller = new AbortController(); setGeneLoading(true); setGeneDetail(null)
    apiGet<{ records: GeneRecord[] }>(`/api/genes/${encodeURIComponent(selected)}`, controller.signal).then(res => setGeneDetail(res.records[0] ?? null)).catch(() => setGeneDetail(null)).finally(() => setGeneLoading(false))
    return () => controller.abort()
  }, [selected])

  const pAcc = (gene: string) => gene === 'PINK1' ? 'Q9BXM7' : gene === 'PRKN' ? 'O60260' : undefined
  const entityIds = new Set(pathway?.participants.flatMap(p => p.protein_references.map(x => x.accession)) ?? [])
  const hasPink1 = entityIds.has('Q9BXM7'), hasPrkn = entityIds.has('O60260')
  const diseaseAnnotated = proteins.some(p => p.disease_annotations.length > 0)
  const selectedInteraction = data?.interactions.filter(edge => edge.a.gene === selected || edge.b.gene === selected) ?? []
  const nodeList = data?.nodes ?? []
  const visibleGenes = new Set(nodeList.map(n=>n.gene).filter(g=>!query || g.toLowerCase().includes(query.toLowerCase())))
  const seedSet = new Set(activeSeeds.split(','))
  const seedContext = seedSet.has('PINK1') || seedSet.has('PRKN')

  return <div className="investigation-map">
    <div className="map-toolbar map-toolbar-rich"><div className="map-legend"><span><i className="legend-dot dot-protein"/>Seed proteins</span><span><i className="legend-dot dot-pathway"/>STRING neighbors</span><span><i className="legend-dot dot-open"/>Reactome participation</span></div><div className="map-tools"><input aria-label="Search network proteins" placeholder="Find node…" value={query} onChange={e=>setQuery(e.target.value)}/><form className="network-seed-form" onSubmit={e=>{e.preventDefault();const normalized=seedQuery.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean).join(',');if(normalized){setLoading(true);setError('');setActiveSeeds(normalized);setSelected(normalized.split(',')[0]);setSelectedEdge(null);onSelectSeed?.(normalized.split(',')[0]);setAttempt(v=>v+1)}}}><input aria-label="Interaction network gene seeds" value={seedQuery} onChange={e=>setSeedQuery(e.target.value)} placeholder="Gene seeds, e.g. BRCA2"/><button type="submit">Query</button></form><select aria-label="Filter evidence channel" value={channel} onChange={e=>setChannel(e.target.value)}><option value="all">All channels</option>{[...new Set((data?.interactions??[]).flatMap(e=>e.channels.map(c=>c.name)))].map(c=><option key={c}>{c}</option>)}</select><button onClick={()=>setZoom(z=>Math.min(2.4,z+.2))} aria-label="Zoom network in">+</button><button onClick={()=>setZoom(z=>Math.max(.65,z-.2))} aria-label="Zoom network out">−</button><button onClick={()=>{setZoom(1);setPan({x:0,y:0})}} aria-label="Fit network">Fit</button><button onClick={() => { setLoading(true); setError(''); setAttempt(v => v + 1) }} aria-label="Refresh interaction data"><RefreshCw size={13}/></button></div></div>
    <div className="map-canvas"><svg viewBox="0 0 760 450" role="group" aria-label="Live source-derived PINK1 and PRKN molecular interaction network" style={{transform:`translate(${pan.x}px,${pan.y}px) scale(${zoom})`,transformOrigin:'center',transition:'transform .18s ease'}} onPointerDown={e=>{if(e.target===e.currentTarget)e.currentTarget.dataset.panning='true'}} onPointerUp={e=>{delete e.currentTarget.dataset.panning}} onPointerMove={e=>{if(e.buttons===1&&e.currentTarget.dataset.panning==='true'){setPan(p=>({x:p.x+e.movementX,y:p.y+e.movementY}))}}}>
      <defs><pattern id="map-grid-live" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(150,190,200,.055)" strokeWidth="1"/></pattern><marker id="net-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#66817a"/></marker></defs>
      <rect width="760" height="450" fill="url(#map-grid-live)" pointerEvents="none"/>
      {data?.interactions.filter(edge=>(channel==='all'||edge.channels.some(c=>c.name===channel))&&visibleGenes.has(edge.a.gene)&&visibleGenes.has(edge.b.gene)).map((edge, i) => { const a = coords[edge.a.gene], b = coords[edge.b.gene]; if (!a || !b) return null; const active = selectedEdge === edge || selected === edge.a.gene || selected === edge.b.gene; return <g key={`${edge.a.string_id}-${edge.b.string_id}`} role="button" tabIndex={0} aria-label={`Inspect STRING evidence for ${edge.a.gene} and ${edge.b.gene}`} onClick={() => { setSelectedEdge(edge); onSelectSeed?.(edge.a.gene) }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { setSelectedEdge(edge); onSelectSeed?.(edge.a.gene) } }} style={{cursor:'pointer'}}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14}/><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={active ? '#64d2c2' : '#45615e'} strokeWidth={active ? 1.7 : 1} opacity={active ? .9 : .48}/><text x={(a.x+b.x)/2} y={(a.y+b.y)/2-5+(i%2)*10} className="edge-label">STRING {edge.combined_score?.toFixed(3) ?? 'score n/a'}</text></g>})}
      {pathway && seedContext && <>{hasPink1 && <line x1={coords.PINK1.x} y1={coords.PINK1.y+17} x2={coords.PATHWAY.x-53} y2={coords.PATHWAY.y-4} stroke="#7bd6a9" strokeDasharray="3 4" opacity=".66"/>}{hasPrkn && <line x1={coords.PRKN.x} y1={coords.PRKN.y+17} x2={coords.PATHWAY.x+53} y2={coords.PATHWAY.y-4} stroke="#7bd6a9" strokeDasharray="3 4" opacity=".66"/>}</>}
      {diseaseAnnotated && seedContext && <>{['PINK1','PRKN'].map(g => <line key={g} x1={coords[g].x} y1={coords[g].y+17} x2={coords.DISEASE.x-43} y2={coords.DISEASE.y-11} stroke="#b8a8f4" strokeDasharray="2 5" opacity=".58"/>)}</>}
      {nodeList.filter(node=>visibleGenes.has(node.gene)).map(node => { const p = coords[node.gene]; if (!p) return null; const seed = seedSet.has(node.gene); const colorSet=['#29d8ec','#20d6b4','#9b8df3','#47a8ee','#e878c8','#8bcf79']; const hash=[...node.gene].reduce((n,c)=>n+c.charCodeAt(0),0); const tone = COLORS[node.gene] ?? (seed?'#4be0c4':colorSet[hash%colorSet.length]); return <g key={node.string_id} className="graph-node" role="button" tabIndex={0} aria-label={`Select ${node.gene} interaction node`} onClick={() => { setSelectedEdge(null); setSelected(node.gene); onSelectSeed?.(node.gene) }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { setSelectedEdge(null); setSelected(node.gene); onSelectSeed?.(node.gene) } }}><circle cx={p.x} cy={p.y} r={selected === node.gene ? 28 : 24} fill={selected === node.gene ? `${tone}22` : '#10191d'} stroke={tone} strokeWidth={selected === node.gene ? 2 : 1.1}/><text x={p.x} y={p.y+3} textAnchor="middle" className="node-label">{node.gene}</text><text x={p.x} y={p.y+36} textAnchor="middle" className="node-type">{seed ? node.string_id : 'STRING NODE'}</text></g>})}
      {pathway && seedContext && <g className="graph-node" role="button" tabIndex={0} onClick={() => setSelected('PATHWAY')} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setSelected('PATHWAY') }}><rect x={coords.PATHWAY.x-90} y={coords.PATHWAY.y-18} width="180" height="38" rx="5" fill="#14241f" stroke="#77d5aa" strokeWidth={selected === 'PATHWAY' ? 2 : 1}/><text x={coords.PATHWAY.x} y={coords.PATHWAY.y+1} textAnchor="middle" className="node-label">Reactome · PINK1–PRKN Mitophagy</text><text x={coords.PATHWAY.x} y={coords.PATHWAY.y+32} textAnchor="middle" className="node-type">{pathway.identifier} · PARTICIPANT MATCH</text></g>}
      {diseaseAnnotated && seedContext && <g className="graph-node" role="button" tabIndex={0} onClick={() => setSelected('DISEASE')} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setSelected('DISEASE') }}><rect x={coords.DISEASE.x-60} y={coords.DISEASE.y-15} width="120" height="32" rx="5" fill="#1a1826" stroke="#b8a8f4" strokeWidth={selected === 'DISEASE' ? 2 : 1}/><text x={coords.DISEASE.x} y={coords.DISEASE.y+4} textAnchor="middle" className="node-label">UniProt disease notes</text></g>}
    </svg>{loading && <div className="graph-loading"><LoaderCircle className="spin" size={18}/>Loading live source-derived network…</div>}{!loading && error && <div className="graph-error"><AlertCircle size={15}/>{error}</div>}{!loading && !error && data?.empty && <div className="graph-empty">STRING returned no interactions for the selected query and threshold. No edges are inferred.</div>}</div>
    <div className="map-inspector"><div className="inspector-selected"><span className="inspector-kicker">SELECTED NODE</span><strong>{selected === 'PATHWAY' ? pathway?.name : selected === 'DISEASE' ? 'UniProt disease annotations' : selected}</strong><small>{selected === 'PATHWAY' ? pathway?.identifier : pAcc(selected) ? `UniProt ${pAcc(selected)}` : nodeList.find(n=>n.gene===selected)?.string_id ?? (geneLoading ? 'Resolving NCBI Gene…' : geneDetail ? `NCBI Gene ${geneDetail.gene_id}` : 'STRING network participant')}</small></div><div className="inspector-relationship"><span className="inspector-kicker">SOURCE EVIDENCE</span>{selectedEdge ? <><p>{selectedEdge.a.gene} ↔ {selectedEdge.b.gene} · {selectedEdge.relationship}. STRING combined score {selectedEdge.combined_score?.toFixed(3) ?? 'not reported'}; this is an integrated source score, not a probability or binding affinity. Evidence channels returned: {selectedEdge.channels.map(c=>`${c.name} (${c.score.toFixed(3)})`).join(', ') || 'none reported'}.</p><small>Undirected STRING association; no direction or causality is inferred. Selected STRING protein identifiers: {selectedEdge.a.string_id} and {selectedEdge.b.string_id}.</small><a href={selectedEdge.source.url} target="_blank" rel="noreferrer">Open STRING record/source <ExternalLink size={11}/></a><button className="text-action" onClick={()=>setSelectedEdge(null)}>Clear edge selection</button></> : selected === 'PATHWAY' ? <><p>{pathway?.description?.slice(0,220) || 'Reactome pathway participants and events retrieved from the Content Service.'}</p>{pathway && <a href={pathway.source.url} target="_blank" rel="noreferrer">Reactome {pathway.identifier}<ExternalLink size={11}/></a>}</> : selected === 'DISEASE' ? <><p>Displayed because UniProt returned disease annotation text for one or more seed proteins. Inspect the live source record for variant-specific details; this is not a general disease-causation edge.</p><a href="https://www.uniprot.org/uniprotkb/Q9BXM7/entry" target="_blank" rel="noreferrer">UniProt entries <ExternalLink size={11}/></a></> : selectedInteraction.length ? <><p>{selectedInteraction.slice(0,2).map(e=>`${e.a.gene} ↔ ${e.b.gene} · STRING combined score ${e.combined_score?.toFixed(3)} · ${e.channels.map(c=>c.name).join(', ') || 'no component channels returned'}`).join(' | ')}</p><small>Undirected STRING physical-network association; not causal, directional or an affinity measurement.</small><a href={selectedInteraction[0].source.url} target="_blank" rel="noreferrer">STRING source <ExternalLink size={11}/></a></> : <><p>{geneDetail ? `${geneDetail.description} · ${geneDetail.map_location ?? 'map location not returned'}` : geneLoading ? 'Loading NCBI Gene summary…' : 'Select a node to inspect available source metadata.'}</p>{geneDetail && <a href={geneDetail.source.url} target="_blank" rel="noreferrer">NCBI Gene {geneDetail.gene_id}<ExternalLink size={11}/></a>}</>}</div><div className="inspector-class"><span className="inspector-kicker">NAVIGATE</span>{pAcc(selected) ? <Link to={`/structural?accession=${pAcc(selected)}`} className="badge-curated">Structure <ArrowRight size={11}/></Link> : selected === 'PATHWAY' ? <Link to="/pathways" className="badge-curated">Pathway <ArrowRight size={11}/></Link> : <Link to="/molecular" className="badge-curated">Molecular <ArrowRight size={11}/></Link>}</div></div>
    <div className="map-footnote"><span><ShieldCheck size={12}/> {data?.score_note ?? 'Interaction lines are rendered only from source responses.'}</span><span>{data?.source?.retrieved_at ? `Retrieved ${new Date(data.source.retrieved_at).toLocaleTimeString()}` : 'Waiting on source'}</span></div>
    <section className="interaction-data-table"><div className="table-toolbar"><div className="table-tools"><span className="table-grid-icon">▦</span><span aria-hidden="true" className="table-view-icon">▤</span><span className="table-divider"/><strong>Source records</strong><small>STRING · Reactome · live response</small></div><nav aria-label="Interaction data tables">{(['nodes','edges','network'] as const).map(tab=><button key={tab} className={tableTab===tab?'active':''} onClick={()=>setTableTab(tab)}>{tab==='nodes'?'Node Table':tab==='edges'?'Edge Table':'Network Table'}</button>)}</nav></div><div className="table-scroll"><table><thead>{tableTab==='nodes'?<tr><th>Gene symbol</th><th>STRING protein ID</th><th>Record source</th></tr>:tableTab==='edges'?<tr><th>Protein A</th><th>Relationship</th><th>Protein B</th><th>Combined score†</th><th>Evidence channels</th><th>Source</th></tr>:<tr><th>Network type</th><th>Species</th><th>Nodes returned</th><th>Edges returned</th><th>Source</th></tr>}</thead><tbody>{tableTab==='nodes'?nodeList.map(n=><tr key={n.string_id}><td>{n.gene}</td><td>{n.string_id}</td><td><a href={`https://string-db.org/network/${n.string_id}`} target="_blank" rel="noreferrer">STRING <ExternalLink size={10}/></a></td></tr>):tableTab==='edges'?(data?.interactions??[]).map((edge,i)=><tr key={`${edge.a.string_id}-${edge.b.string_id}-${i}`} onClick={()=>{setSelectedEdge(edge);setSelected(edge.a.gene);onSelectSeed?.(edge.a.gene)}}><td>{edge.a.gene}</td><td>undirected association</td><td>{edge.b.gene}</td><td>{edge.combined_score?.toFixed(3)??'not reported'}</td><td>{edge.channels.map(c=>c.name).join(', ')||'not reported'}</td><td><a href={edge.source.url} target="_blank" rel="noreferrer" onClick={e=>e.stopPropagation()}>STRING <ExternalLink size={10}/></a></td></tr>):data&&<tr><td>{data.network_type}</td><td>{data.species}</td><td>{data.nodes.length}</td><td>{data.interactions.length}</td><td><a href={data.source.url} target="_blank" rel="noreferrer">STRING query <ExternalLink size={10}/></a></td></tr>}</tbody></table></div><p className="table-footnote">† STRING combined score is an evidence-integration score; it is not binding affinity or a probability of physical interaction.</p></section>
  </div>
}
