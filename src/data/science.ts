export interface ProteinRecord {
  accession: string
  gene: string
  name: string
  organism: string
  reviewed: string
  proteinEvidence: string
  functionText: string
  sourceUrl: string
  retrievedAt: string
}

export const SOURCE_URLS = {
  pink1: 'https://www.uniprot.org/uniprotkb/Q9BXM7/entry',
  prkn: 'https://www.uniprot.org/uniprotkb/O60260/entry',
  reactomeMitophagy: 'https://reactome.org/content/detail/R-HSA-5205685',
  reactomeMitophagyParent: 'https://reactome.org/content/detail/R-HSA-5205647',
  pubmedPINK1PRKN: 'https://pubmed.ncbi.nlm.nih.gov/24660806/',
  pubchem: 'https://pubchem.ncbi.nlm.nih.gov/',
} as const

export const PROTEIN_ENTRIES = [
  { accession: 'Q9BXM7', gene: 'PINK1' },
  { accession: 'O60260', gene: 'PRKN' },
] as const

interface UniProtJson {
  primaryAccession?: string
  entryType?: string
  proteinExistence?: string
  organism?: { scientificName?: string }
  genes?: { geneName?: { value?: string } }[]
  proteinDescription?: { recommendedName?: { fullName?: { value?: string } } }
  comments?: { commentType?: string; texts?: { value?: string }[] }[]
  entryAudit?: { lastAnnotationUpdateDate?: string }
}

export async function fetchProtein(accession: string, signal?: AbortSignal): Promise<ProteinRecord> {
  const response = await fetch(`https://rest.uniprot.org/uniprotkb/${encodeURIComponent(accession)}.json`, {
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) throw new Error(`UniProt returned HTTP ${response.status} for ${accession}`)
  const data = await response.json() as UniProtJson
  const gene = data.genes?.[0]?.geneName?.value
  const name = data.proteinDescription?.recommendedName?.fullName?.value
  if (!data.primaryAccession || !gene || !name) throw new Error(`UniProt response for ${accession} was incomplete`)
  return {
    accession: data.primaryAccession,
    gene,
    name,
    organism: data.organism?.scientificName ?? 'Organism not specified in response',
    reviewed: data.entryType ?? 'Review status not specified',
    proteinEvidence: data.proteinExistence ?? 'Protein evidence not specified',
    functionText: data.comments?.find(c => c.commentType === 'FUNCTION')?.texts?.[0]?.value ?? 'No functional annotation returned.',
    sourceUrl: `https://www.uniprot.org/uniprotkb/${data.primaryAccession}/entry`,
    retrievedAt: new Date().toISOString(),
  }
}

export async function fetchCaseProteins(signal?: AbortSignal): Promise<ProteinRecord[]> {
  return Promise.all(PROTEIN_ENTRIES.map(entry => fetchProtein(entry.accession, signal)))
}

/** Source-attributed case-study statements; pathway relationship source is Reactome R-HSA-5205685. */
export const CASE_STUDY = {
  disease: 'Parkinson disease',
  framing: 'A research context, not a claim that environmental exposure causes disease.',
  pathway: 'PINK1–PRKN mediated mitophagy activation',
  pathwayId: 'R-HSA-5205685',
  pathwaySource: SOURCE_URLS.reactomeMitophagy,
  statements: [
    {
      id: 'pink1-damage',
      text: 'PINK1 is annotated as a mitochondrial-damage sensor that contributes to mitochondrial quality control.',
      source: 'UniProt · Q9BXM7',
      url: SOURCE_URLS.pink1,
      evidence: 'Curated annotation',
    },
    {
      id: 'pink1-prkn',
      text: 'Upon mitochondrial damage, PINK1 signalling supports recruitment and activation of PRKN.',
      source: 'Reactome · R-HSA-5205685',
      url: SOURCE_URLS.reactomeMitophagy,
      evidence: 'Curated pathway',
    },
    {
      id: 'prkn-mitophagy',
      text: 'PRKN ubiquitin-ligase activity contributes to marking damaged mitochondrial components for mitophagy.',
      source: 'UniProt · O60260; Reactome · R-HSA-5205685',
      url: SOURCE_URLS.prkn,
      evidence: 'Curated annotation',
    },
    {
      id: 'gene-disease',
      text: 'Pathogenic variants in PINK1 and PRKN are associated with rare early-onset Parkinson disease forms.',
      source: 'UniProt · Q9BXM7 / O60260',
      url: SOURCE_URLS.pink1,
      evidence: 'Disease annotation',
    },
  ],
} as const
