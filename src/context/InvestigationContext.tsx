import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { DiseaseConcept } from '../data/api'
export type { DiseaseConcept } from '../data/api'
export interface InvestigationRecord {
  id: string
  disease: DiseaseConcept
  savedAt: string
}
interface InvestigationState {
  activeDisease: DiseaseConcept | null
  setActiveDisease: (disease: DiseaseConcept | null) => void
  savedInvestigations: InvestigationRecord[]
  saveActiveInvestigation: () => void
  removeInvestigation: (id: string) => void
}
const Store = createContext<InvestigationState | null>(null)
const ACTIVE_KEY = 'pathoscope-active-disease-v1'
const SAVED_KEY = 'pathoscope-investigations-v1'
function readJson<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback } catch { return fallback }
}
export function InvestigationProvider({ children }: { children: ReactNode }) {
  const [activeDisease, setActiveDisease] = useState<DiseaseConcept | null>(() => readJson(ACTIVE_KEY, null))
  const [savedInvestigations, setSavedInvestigations] = useState<InvestigationRecord[]>(() => readJson(SAVED_KEY, []))
  useEffect(() => { try { if (activeDisease) localStorage.setItem(ACTIVE_KEY, JSON.stringify(activeDisease)); else localStorage.removeItem(ACTIVE_KEY) } catch { /* persistence is optional */ } }, [activeDisease])
  useEffect(() => { try { localStorage.setItem(SAVED_KEY, JSON.stringify(savedInvestigations)) } catch { /* persistence is optional */ } }, [savedInvestigations])
  const saveActiveInvestigation = useCallback(() => {
    if (!activeDisease) return
    setSavedInvestigations(rows => rows.some(row => row.disease.identifier === activeDisease.identifier) ? rows : [{ id: crypto.randomUUID(), disease: activeDisease, savedAt: new Date().toISOString() }, ...rows])
  }, [activeDisease])
  const removeInvestigation = useCallback((id: string) => setSavedInvestigations(rows => rows.filter(row => row.id !== id)), [])
  const value = useMemo(() => ({ activeDisease, setActiveDisease, savedInvestigations, saveActiveInvestigation, removeInvestigation }), [activeDisease, savedInvestigations, saveActiveInvestigation, removeInvestigation])
  return <Store.Provider value={value}>{children}</Store.Provider>
}
export function useInvestigation() {
  const value = useContext(Store)
  if (!value) throw new Error('useInvestigation must be used within InvestigationProvider')
  return value
}
