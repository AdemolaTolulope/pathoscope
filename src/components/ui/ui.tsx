import type { ReactNode } from 'react'

export function Avatar({ name }: { name: string }) {
  const initials = name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()
  return <span className="user-avatar" aria-hidden="true">{initials}</span>
}

export function IconButton({ children, label, onClick }: { children: ReactNode; label: string; onClick?: () => void }) {
  return <button type="button" className="icon-button" aria-label={label} title={label} onClick={onClick}>{children}</button>
}
