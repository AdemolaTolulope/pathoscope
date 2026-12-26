export interface SourceRef { database: string; identifier?: string; url?: string; retrieved_at?: string }
export interface DiseaseConcept { label: string; identifier: string; iri: string; description: string; synonyms: string[]; source: SourceRef }
export interface DiseaseSearchResponse { query: string; diseases: DiseaseConcept[]; empty: boolean; source: SourceRef }
export interface DiseaseGeneRecord { gene_id: string; symbol: string; description: string; summary: string; chromosome?: string; map_location?: string; official_name?: string; source: SourceRef }
export interface DiseaseGeneResponse { disease: string; genes: DiseaseGeneRecord[]; empty: boolean; note: string; source: SourceRef }
export interface ProteinRecord {
  accession: string; gene: string; protein_name: string; organism: string; taxon_id?: number; entry_type: string; protein_existence?: string;
  function_annotations?: string[]; disease_annotations: { text: string; references?: unknown }[]; source: SourceRef
}
export interface Interaction {
  a: { gene: string; string_id: string }; b: { gene: string; string_id: string }; relationship: string; evidence_classification?: string; experimental_channel_reported?: boolean;
  combined_score: number | null; channels: { name: string; score: number }[]; source: SourceRef; interpretation_limit: string
}
export interface InteractionResult { network_type: string; species: string; nodes: { gene: string; string_id: string; source: string }[]; interactions: Interaction[]; empty: boolean; score_note: string; source: SourceRef }
export interface Participant { name: string; entity_class: string; protein_references: { accession: string; url: string }[] }
export interface Pathway { identifier: string; version?: string; name: string; species: string | string[]; description: string; review_status?: { displayName?: string }; release_date?: string; last_updated?: string; participants: Participant[]; events: { identifier: string; name: string; class: string }[]; references: { pmid: string; title: string; year?: number; journal?: string; url: string }[]; source: SourceRef }
export interface PathwaySearchResult { pathways: { identifier: string; name: string; species: string | string[]; summary: string; source: SourceRef }[]; empty: boolean; source: SourceRef }
export interface StructureRecord { identifier: string; entity_id?: string; protein_accession: string; protein_name: string; title: string; experimental_method: string; resolution_angstrom?: number | null; release_date?: string; citation?: { title?: string; journal?: string; pubmed_id?: string | number; doi?: string; year?: string }; structure_status: 'Experimental' | 'Predicted'; model_created_date?: string; version?: number; plddt_global?: number; fraction_plddt_high?: number; source: SourceRef; file_format: string; file_route: string }
export interface StructuresResponse { accession: string; structures: StructureRecord[]; experimental_count: number; predicted_count: number; empty: boolean; errors: { source: string; message: string }[]; retrieved_at: string }
export interface GeneRecord { gene_id: string; symbol: string; description: string; official_name?: string; chromosome?: string; map_location?: string; aliases: string[]; source: SourceRef }
export interface Publication { pmid: string; title: string; journal?: string; year: string; authors: string[]; doi?: string; url: string; source: SourceRef }
export interface DgiResult { engine: string; status: string; gap_claim: boolean; question: string | null; working_hypothesis: string | null; why_identified: string; supporting_evidence: { statement: string; relationship: string; combined_score?: number; channels?: {name:string;score:number}[]; source: SourceRef }[]; missing_or_conflicting_evidence: string[]; limitations: string[]; follow_up: string[]; sources_checked: Record<string, string | boolean>; generated_at: string }

// A gateway call must always end: either with data or with a stated failure.
// Without this deadline a slow upstream leaves the interface spinning forever,
// which reads to the user as a broken page rather than a failed source.
export const REQUEST_DEADLINE_MS = 60000

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, REQUEST_DEADLINE_MS)
  const relayAbort = () => controller.abort()
  signal?.addEventListener('abort', relayAbort)
  try {
    const response = await fetch(path, { headers: { Accept: 'application/json' }, signal: controller.signal })
    if (!response.ok) {
      let detail = `${response.status} ${response.statusText}`
      try { const body = await response.json() as { detail?: string }; if (body.detail) detail = body.detail } catch { /* plain error response */ }
      throw new Error(detail)
    }
    return await response.json() as T
  } catch (error) {
    if (timedOut) {
      throw new Error(`Source did not answer within ${REQUEST_DEADLINE_MS / 1000} s. The gateway reports this as a failed retrieval, not as an empty result — retry once.`)
    }
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', relayAbort)
  }
}
