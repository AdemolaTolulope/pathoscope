import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Theme } from '../types'

interface AppState {
  theme: Theme
  toggleTheme: () => void
  sidebarCollapsed: boolean
  toggleSidebar: () => void
  mobileNavOpen: boolean
  setMobileNavOpen: (v: boolean) => void
  unreadCount: number
  markAllRead: () => void
  notifOpen: boolean
  setNotifOpen: (v: boolean) => void
  searchOpen: boolean
  setSearchOpen: (v: boolean) => void
}
const Ctx = createContext<AppState | null>(null)
export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => { try { return (localStorage.getItem('pathoscope-theme') as Theme) || 'dark' } catch { return 'dark' } })
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('pathoscope-theme', theme) } catch { /* browser storage optional */ } }, [theme])
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(v => !v) } if (e.key === 'Escape') { setSearchOpen(false); setNotifOpen(false); setMobileNavOpen(false) } }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [])
  const toggleTheme = useCallback(() => setTheme(t => t === 'dark' ? 'light' : 'dark'), [])
  const toggleSidebar = useCallback(() => setSidebarCollapsed(v => !v), [])
  const markAllRead = useCallback(() => {}, [])
  const value = useMemo(() => ({ theme, toggleTheme, sidebarCollapsed, toggleSidebar, mobileNavOpen, setMobileNavOpen, unreadCount: 0, markAllRead, notifOpen, setNotifOpen, searchOpen, setSearchOpen }), [theme, toggleTheme, sidebarCollapsed, toggleSidebar, mobileNavOpen, notifOpen, searchOpen, markAllRead])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
export function useApp() { const ctx = useContext(Ctx); if (!ctx) throw new Error('useApp must be used inside AppProvider'); return ctx }
