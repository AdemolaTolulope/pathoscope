import { Navigate, Route, Routes } from 'react-router-dom'
import { Sidebar } from './components/layout/Sidebar'
import { Topbar } from './components/layout/Topbar'
import { GlobalSearch, NotificationDrawer } from './components/layout/Overlays'
import { useApp } from './context/AppContext'
import { Overview } from './pages/Overview'
import { ModulePage } from './pages/ModulePage'

function Shell() {
  const { sidebarCollapsed } = useApp()
  return <div className="app-shell"><Sidebar/><div className={`app-main ${sidebarCollapsed ? 'nav-compact' : ''}`}><Topbar/><main><Routes><Route path="/" element={<Overview/>}/><Route path="/disease" element={<ModulePage/>}/><Route path="/molecular" element={<ModulePage/>}/><Route path="/structural" element={<ModulePage/>}/><Route path="/interactions" element={<ModulePage/>}/><Route path="/environment" element={<ModulePage/>}/><Route path="/compounds" element={<ModulePage/>}/><Route path="/pathways" element={<ModulePage/>}/><Route path="/agent" element={<ModulePage/>}/><Route path="/evidence" element={<ModulePage/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></main></div><NotificationDrawer/><GlobalSearch/></div>
}
export default Shell
