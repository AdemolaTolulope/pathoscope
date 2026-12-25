export type Theme = 'dark' | 'light'

export interface Metric {
  id: string
  label: string
  value: string
  delta: string
  deltaTone: 'up' | 'down' | 'flat'
  spark: number[]
  hint: string
}

export interface Discovery {
  id: string
  code: string
  title: string
  target: string
  pathway: string
  confidence: number // 0–100, demonstration value
  status: 'Validated' | 'Candidate' | 'Under review' | 'Exploratory'
  updated: string
  owner: string
}

export interface AgentStep {
  id: string
  agent: string
  task: string
  status: 'running' | 'complete' | 'queued' | 'attention'
  progress: number
  time: string
}

export interface NotificationItem {
  id: string
  title: string
  body: string
  time: string
  tone: 'cyan' | 'emerald' | 'amber' | 'red'
  unread: boolean
  module: string
}

export interface SearchEntry {
  id: string
  kind: 'Target' | 'Compound' | 'Pathway' | 'Report' | 'Agent task' | 'Module'
  title: string
  subtitle: string
  route: string
}

export interface ActivityPoint {
  week: string
  screens: number
  validations: number
  agentRuns: number
}

export interface PathwayNode {
  id: string
  label: string
  x: number
  y: number
  tone: 'cyan' | 'emerald' | 'amber' | 'muted'
}
