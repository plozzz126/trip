/* eslint-disable react/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { loadCountries } from '../api/countries.js'
import { buildGraph, countryName } from '../lib/borders.js'

const CountriesContext = createContext(null)

/** { status: 'loading' | 'ok' | 'error', list, byCode, graph, retry } */
export function CountriesProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', list: [] })

  const load = useCallback(() => {
    loadCountries().then(
      ({ data }) => setState({ status: 'ok', list: [...data].sort((a, b) => countryName(a).localeCompare(countryName(b), 'ru')) }),
      (err) => setState({ status: 'error', list: [], message: err.message }),
    )
  }, [])
  useEffect(load, [load])

  const value = useMemo(
    () => ({
      ...state,
      byCode: new Map(state.list.map((c) => [c.cca3, c])),
      graph: buildGraph(state.list),
      retry: () => {
        setState({ status: 'loading', list: [] })
        load()
      },
    }),
    [state, load],
  )
  return <CountriesContext.Provider value={value}>{children}</CountriesContext.Provider>
}

export const useCountries = () => useContext(CountriesContext)
