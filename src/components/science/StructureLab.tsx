import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { GLViewer } from '3dmol'
import { AlertCircle, ArrowRight, Download, ExternalLink, LoaderCircle, Minus, Move3D, Plus, RotateCcw, RotateCw, ShieldCheck } from 'lucide-react'
import { apiGet, type StructuresResponse } from '../../data/api'

export function StructureLab({ initialAccession: requestedAccession }: { initialAccession?: string } = {}) {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const initialAccession = requestedAccession ?? params.get('accession') ?? 'Q9BXM7'
  const [accession, setAccession] = useState(initialAccession)
  const [data, setData] = useState<StructuresResponse | null>(null)
  const [selectedId, setSelectedId] = useState(params.get('structure') ?? '')
  const [loadingList, setLoadingList] = useState(true)
  const [loadingModel, setLoadingModel] = useState(false)
  const [listError, setListError] = useState('')
  const [modelError, setModelError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [representation, setRepresentation] = useState<'cartoon'|'surface'|'stick'|'sphere'>('cartoon')
  const [availableChains, setAvailableChains] = useState<string[]>([])
  const [activeChain, setActiveChain] = useState('all')
  const hostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<GLViewer | null>(null)
  const selected = useMemo(() => data?.structures.find(item => item.identifier === selectedId) ?? data?.structures[0] ?? null, [data, selectedId])

  useEffect(() => {
    const nextAccession = requestedAccession ?? new URLSearchParams(location.search).get('accession')
    if (nextAccession && /^[A-Z0-9]{6,10}$/.test(nextAccession)) { setAccession(nextAccession); setActiveChain('all') }
    const nextStructure = new URLSearchParams(location.search).get('structure')
    if (nextStructure) setSelectedId(nextStructure)
  }, [location.search, requestedAccession])

  useEffect(() => {
    const controller = new AbortController(); let active = true
    setLoadingList(true); setListError(''); setData(null); setSelectedId('')
    apiGet<StructuresResponse>(`/api/structures?accession=${encodeURIComponent(accession)}`, controller.signal).then(result => { if (active) { setData(result); const preferred = result.structures.find(s => s.structure_status === 'Experimental') ?? result.structures[0]; setSelectedId(preferred?.identifier ?? '') } }).catch(e => { if (active && !controller.signal.aborted) setListError(e instanceof Error ? e.message : 'Structure metadata request failed.') }).finally(() => { if (active) setLoadingList(false) })
    return () => { active = false; controller.abort() }
  }, [accession, attempt])

  useEffect(() => {
    const host = hostRef.current
    if (!host || !selected) return
    let active = true
    setLoadingModel(true); setModelError('')
    host.innerHTML = ''
    let viewer: GLViewer | null = null
    const controller = new AbortController()
    void (async () => {
      try {
        const mol = await import('3dmol')
        if (!active) return
        viewer = mol.createViewer(host, { backgroundColor: '#0a1114', antialias: true })
        viewerRef.current = viewer
        const response = await fetch(selected.file_route, { signal: controller.signal, headers: { Accept: 'chemical/x-mmcif, text/plain' } })
        if (!response.ok) { let message = `${response.status} ${response.statusText}`; try { const payload = await response.json() as {detail?:string}; if (payload.detail) message = payload.detail } catch { /* non-JSON error */ }; throw new Error(message) }
        const text = await response.text()
        if (!active) return
        if (!text.trim()) throw new Error('The structure source returned an empty coordinate file.')
        viewer.addModel(text, selected.file_format)
        const chains = [...new Set(viewer.selectedAtoms({}).map(atom => atom.chain).filter((chain): chain is string => !!chain))].sort()
        setAvailableChains(chains)
        const selection = activeChain === 'all' ? {} : { chain: activeChain }
        if (representation === 'cartoon') viewer.setStyle(selection, { cartoon: { color: 'spectrum' } })
        else if (representation === 'surface') { viewer.setStyle(selection, { cartoon: { color: 'spectrum' } }); void viewer.addSurface(mol.SurfaceType.VDW, { opacity: 0.72, color: '#27cce1' }, selection) }
        else if (representation === 'stick') viewer.setStyle(selection, { stick: { radius: 0.18, colorscheme: 'Jmol' } })
        else viewer.setStyle(selection, { sphere: { scale: 0.28, colorscheme: 'Jmol' } })
        viewer.zoomTo(); viewer.render()
      } catch (e) { if (active && !controller.signal.aborted) setModelError(e instanceof Error ? e.message : 'Unable to load source coordinates.') }
      finally { if (active) setLoadingModel(false) }
    })()
    return () => { active = false; controller.abort(); viewer?.clear(); if (viewerRef.current === viewer) viewerRef.current = null }
  }, [selected?.file_route, representation, activeChain])

  const applyStyle = (value: string) => setRepresentation(value as 'cartoon'|'surface'|'stick'|'sphere')
  const proteinName = selected?.protein_name || (accession === 'O60260' ? 'E3 ubiquitin-protein ligase parkin' : 'Serine/threonine-protein kinase PINK1, mitochondrial')

  return <section className="structure-workspace">
    <header className="structure-heading"><div><span className="eyebrow">RCSB PDB · ALPHAFOLD DB · LIVE METADATA</span><h2>3D structure viewer</h2><p>Source coordinates are retrieved on selection and rendered locally with 3Dmol.js. Model type is explicit.</p></div><label className="structure-accession">UNIProt ACCESSION<select value={accession} onChange={e => setAccession(e.target.value)}>{!['Q9BXM7','O60260'].includes(accession)&&<option value={accession}>{accession}</option>}<option value="Q9BXM7">PINK1 · Q9BXM7</option><option value="O60260">PRKN · O60260</option></select></label></header>
    {loadingList && <div className="source-loading"><LoaderCircle size={17} className="spin"/>Querying RCSB PDB and AlphaFold DB for {accession}…</div>}
    {!loadingList && listError && <div className="source-error"><AlertCircle size={16}/><div><strong>Structure sources unavailable</strong><p>{listError}</p><button className="text-action" onClick={() => { setLoadingList(true); setAttempt(v => v + 1) }}>Retry metadata retrieval</button></div></div>}
    {!loadingList && data?.empty && <div className="structure-empty"><Move3D size={25}/><h3>No structure records found</h3><p>Neither RCSB PDB nor AlphaFold DB returned a source-matched structure for {accession}. No placeholder structure is loaded.</p></div>}
    {!loadingList && data && !data.empty && <div className="structure-body">
      <div className="structure-select-row"><div><span className="eyebrow">STRUCTURE RECORD</span><select value={selected?.identifier ?? ''} onChange={e => setSelectedId(e.target.value)}>{data.structures.map(s => <option value={s.identifier} key={s.identifier}>{s.structure_status} · {s.identifier} · {s.title.slice(0,70)}</option>)}</select></div><span className="structure-counts"><b>{data.experimental_count}</b> experimental <i/> <b>{data.predicted_count}</b> predicted</span></div>
      {data.errors.length > 0 && <div className="partial-source-error"><AlertCircle size={13}/>{data.errors.map(e => `${e.source}: ${e.message}`).join(' · ')}</div>}
      <div className="viewer-layout"><div className="viewer-outer"><div className="viewer-toolbar"><div className="viewer-status"><span className="viewer-status-dot"/><span>{selected?.structure_status === 'Predicted' ? 'PREDICTED MODEL' : 'EXPERIMENTAL STRUCTURE'}</span><span className="viewer-sep"/>{selected?.identifier}</div><div className="viewer-buttons"><select aria-label="Protein chain" value={activeChain} onChange={e=>setActiveChain(e.target.value)}><option value="all">All chains</option>{availableChains.map(chain=><option key={chain} value={chain}>Chain {chain}</option>)}</select><select aria-label="Molecular representation" value={representation} onChange={e => applyStyle(e.target.value)}><option value="cartoon">Cartoon</option><option value="surface">Surface</option><option value="stick">Stick</option><option value="sphere">Spheres</option></select><button title="Zoom out" aria-label="Zoom out" onClick={() => viewerRef.current?.zoom(0.8,250)}><Minus size={13}/></button><button title="Zoom in" aria-label="Zoom in" onClick={() => viewerRef.current?.zoom(1.25,250)}><Plus size={13}/></button><button title="Rotate left" aria-label="Rotate left" onClick={() => viewerRef.current?.rotate(-25,'y',200).render()}><RotateCcw size={13}/></button><button title="Rotate right" aria-label="Rotate right" onClick={() => viewerRef.current?.rotate(25,'y',200).render()}><RotateCw size={13}/></button><button title="Reset view" aria-label="Reset view" onClick={() => viewerRef.current?.zoomTo().render()}><Move3D size={13}/></button></div></div><div className="protein-viewer" ref={hostRef} role="img" aria-label={`Interactive 3D structure of ${proteinName}, ${selected?.identifier ?? ''}`}/>{loadingModel && <div className="viewer-loading"><LoaderCircle className="spin" size={18}/>Retrieving source coordinates…</div>}{modelError && <div className="viewer-error"><AlertCircle size={16}/><div><b>Structure could not be rendered</b><p>{modelError}</p><a href={selected?.source.url} target="_blank" rel="noreferrer">Open source record <ExternalLink size={12}/></a></div></div>}<footer className="viewer-footer"><span>Drag to rotate · scroll to zoom · no coordinates are synthesized</span><a href={selected?.file_route} download={`${selected?.identifier}.${selected?.file_format}`}>Download {selected?.file_format.toUpperCase()} <Download size={12}/></a></footer></div>
        <aside className="structure-info"><span className="eyebrow">SOURCE METADATA</span><h3>{proteinName}</h3><div className="structure-badges"><span className={selected?.structure_status === 'Experimental' ? 'status-badge experimental' : 'status-badge predicted'}><ShieldCheck size={11}/>{selected?.structure_status}</span><a href={selected?.source.url} target="_blank" rel="noreferrer">{selected?.source.database}<ExternalLink size={11}/></a></div><dl><dt>Protein accession</dt><dd>{selected?.protein_accession}</dd><dt>Structure identifier</dt><dd>{selected?.identifier}{selected?.entity_id ? ` · entity ${selected.entity_id}` : ''}</dd><dt>Method</dt><dd>{selected?.experimental_method}</dd>{selected?.resolution_angstrom != null && <><dt>Resolution</dt><dd>{selected.resolution_angstrom} Å</dd></>}{selected?.release_date && <><dt>Archive release</dt><dd>{selected.release_date.slice(0,10)}</dd></>}{selected?.model_created_date && <><dt>Model date / version</dt><dd>{selected.model_created_date.slice(0,10)} · v{selected.version}</dd></>}{selected?.plddt_global != null && <><dt>Global pLDDT (source)</dt><dd>{selected.plddt_global}</dd></>}{selected?.citation?.doi && <><dt>Primary citation DOI</dt><dd><a href={`https://doi.org/${selected.citation.doi}`} target="_blank" rel="noreferrer">{selected.citation.doi}<ExternalLink size={10}/></a></dd></>}</dl><p className="structure-title">{selected?.title}</p><p className="structure-disclaimer">{selected?.structure_status === 'Predicted' ? 'AlphaFold prediction, not an experimental structure. pLDDT is a local model-confidence measure reported by the source, not a probability that the biological interpretation is correct.' : 'Experimentally determined archive record. Experimental resolution and construct coverage do not guarantee full-length native biological context.'}</p><Link to={`/molecular?accession=${selected?.protein_accession}`} className="structure-related-link">Open protein record <ArrowRight size={12}/></Link></aside></div>
      <div className="structure-source-foot">Metadata retrieved {data.retrieved_at ? new Date(data.retrieved_at).toLocaleString() : 'from source'} · PDB files are fetched through the local source gateway, which validates accession–structure mapping.</div>
    </div>}
  </section>
}
