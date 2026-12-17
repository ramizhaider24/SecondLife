import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Dataset } from './types'

interface Settings {
  dataset: Dataset
  setDataset: (value: Dataset) => void
  dark: boolean
  setDark: (value: boolean) => void
}

const Context = createContext<Settings | null>(null)

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* private browsing */
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<Dataset>(() => (read('dataset') === 'DEMO' ? 'DEMO' : 'REAL'))
  const [dark, setDark] = useState(() =>
    read('theme') ? read('theme') === 'dark' : window.matchMedia?.('(prefers-color-scheme: dark)').matches === true)
  useEffect(() => write('dataset', dataset), [dataset])
  useEffect(() => {
    write('theme', dark ? 'dark' : 'light')
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])
  return <Context.Provider value={{ dataset, setDataset, dark, setDark }}>{children}</Context.Provider>
}

export function useSettings(): Settings {
  const value = useContext(Context)
  if (!value) throw new Error('SettingsProvider is missing')
  return value
}
