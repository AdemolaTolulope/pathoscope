import { useLocation } from 'react-router-dom'
import { Bell, ChevronRight, Menu, Moon, Search, Sun, Wifi } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Avatar, IconButton } from '../ui/ui'
import { NAV } from './Sidebar'

export function Topbar() {
  const { theme, toggleTheme, unreadCount, setNotifOpen, setSearchOpen, setMobileNavOpen } = useApp()
  const { pathname } = useLocation()
  const current = NAV.find(n => (n.end ? pathname === '/' : pathname.startsWith(n.to) && n.to !== '/')) ?? NAV[0]
  return <header className="topbar">
    <button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={18}/></button>
    <div className="breadcrumbs"><span>WORKSPACE</span><ChevronRight size={13}/><strong>{current.label}</strong></div>
    <button className="search-trigger" onClick={() => setSearchOpen(true)} aria-label="Open scientific search"><Search size={15}/><span>Search diseases, genes, proteins, pathways, chemicals…</span><kbd>⌘ K</kbd></button>
    <div className="topbar-right">
      <span className="system-state" title="UniProt public API is queried on molecular views"><Wifi size={13}/><span>Source access</span><i className="status-dot"/></span>
      <IconButton label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}</IconButton>
      <IconButton label={`Notifications, ${unreadCount} unread`} onClick={() => setNotifOpen(true)}><Bell size={17}/>{unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}</IconButton>
      <button className="profile-button"><Avatar name="Researcher"/><span className="profile-label"><b>Researcher</b><small>Workspace member</small></span></button>
    </div>
  </header>
}
