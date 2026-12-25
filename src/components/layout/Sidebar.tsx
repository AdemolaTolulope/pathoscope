import { NavLink, useLocation } from 'react-router-dom'
import { Activity, Atom, BookOpenCheck, ChevronLeft, ChevronRight, FlaskConical, GitBranch, LayoutDashboard, Leaf, Microscope, Network, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { useState } from 'react'
import { cn } from '../../lib/utils'
import { useApp } from '../../context/AppContext'
import { useInvestigation } from '../../context/InvestigationContext'

export const NAV = [
  { to: '/', label: 'Discovery Command Centre', icon: LayoutDashboard, group: 'RESEARCH', end: true },
  { to: '/disease', label: 'Disease Intelligence', icon: Activity, group: 'RESEARCH' },
  { to: '/molecular', label: 'Molecular Intelligence', icon: Atom, group: 'BIOLOGY' },
  { to: '/structural', label: 'Structural Lab', icon: Microscope, group: 'BIOLOGY' },
  { to: '/interactions', label: 'Interaction Intelligence', icon: Network, group: 'BIOLOGY' },
  { to: '/environment', label: 'Environmental Intelligence', icon: Leaf, group: 'EXPOSURE' },
  { to: '/compounds', label: 'Compound Intelligence', icon: FlaskConical, group: 'EXPOSURE' },
  { to: '/pathways', label: 'Pathway Explorer', icon: GitBranch, group: 'BIOLOGY' },
  { to: '/agent', label: 'AI Research Agent', icon: Search, group: 'TOOLS' },
  { to: '/evidence', label: 'Evidence & Reports', icon: BookOpenCheck, group: 'TOOLS' },
]

export function Logo({ collapsed = false }: { collapsed?: boolean }) {
  return <div className="brand-lockup"><span className="brand-mark"><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5 20.5 12.3 7.5 16.1 14 20 7.5 24 14.2"/><circle cx="5" cy="20.5" r="2"/><circle cx="12.3" cy="7.5" r="2"/><circle cx="16.1" cy="14" r="2"/><circle cx="20" cy="7.5" r="2"/><circle cx="24" cy="14.2" r="2"/></svg></span>{!collapsed && <span><b>PATHOSCOPE</b><small>DISCOVERY INTELLIGENCE</small></span>}</div>
}

export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar, mobileNavOpen, setMobileNavOpen } = useApp()
  const { activeDisease } = useInvestigation()
  const [mobileCollapsed, setMobileCollapsed] = useState(false)
  const location = useLocation()
  const nav = (compact: boolean, close?: () => void) => {
    let group = ''
    return <nav className="sidebar-nav" aria-label="Research workspaces">{NAV.map(item => {
      const heading = item.group !== group ? <p className="nav-group" key={`${item.group}-heading`}>{item.group}</p> : null
      group = item.group
      return <div key={item.to}>{heading}<NavLink to={item.to} end={item.end} onClick={close} title={compact ? item.label : undefined} className={({ isActive }) => cn('nav-link', isActive && 'active', compact && 'compact')}><item.icon size={16} strokeWidth={1.7}/>{!compact && <span>{item.label}</span>}{!compact && location.pathname === item.to && <span className="nav-active-dot"/>}</NavLink></div>
    })}</nav>
  }
  return <>
    <aside className={cn('sidebar', sidebarCollapsed && 'sidebar-collapsed')}>
      <div className="sidebar-brand"><Logo collapsed={sidebarCollapsed}/></div>
      <div className="workspace-switch"><span className="workspace-avatar">N</span>{!sidebarCollapsed && <span className="workspace-copy"><b>{activeDisease?.label ?? 'Biomedical research'}</b><small>{activeDisease?.identifier ?? 'MULTI-DISEASE WORKSPACE'}</small></span>}<ChevronDownSmall collapsed={sidebarCollapsed}/></div>
      <div className="nav-scroll">{nav(sidebarCollapsed)}</div>
      <div className="sidebar-bottom"><div className="connection-state"><i className="status-dot"/>{!sidebarCollapsed && <><span>Scientific sources</span><small>10 live integrations</small></>}</div><button className="collapse-control" onClick={toggleSidebar} aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{sidebarCollapsed ? <PanelLeftOpen size={16}/> : <><PanelLeftClose size={16}/><span>Collapse sidebar</span></>}</button></div>
    </aside>
    {mobileNavOpen && <div className="mobile-nav-overlay" onClick={() => setMobileNavOpen(false)}><aside className="mobile-sidebar" onClick={e => e.stopPropagation()}><div className="sidebar-brand"><Logo/><button className="icon-button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><ChevronLeft size={18}/></button></div><div className="workspace-switch"><span className="workspace-avatar">N</span><span className="workspace-copy"><b>{activeDisease?.label ?? 'Biomedical research'}</b><small>{activeDisease?.identifier ?? 'MULTI-DISEASE WORKSPACE'}</small></span><ChevronRight size={14}/></div><div className="nav-scroll">{nav(mobileCollapsed, () => setMobileNavOpen(false))}</div><button onClick={() => setMobileCollapsed(v => !v)} className="mobile-secondary">{mobileCollapsed ? 'Expand labels' : 'Compact labels'}</button></aside></div>}
  </>
}
function ChevronDownSmall({ collapsed }: { collapsed: boolean }) { return collapsed ? null : <ChevronRight className="workspace-chevron" size={14}/> }
