import { useCallback, useEffect, useRef, useState } from 'react'
import { BLOCKS, loadTrip } from '../api/loadTrip.js'

const EMPTY = {}

/**
 * Блоки поездки: { blocks: { weather, holidays, rates, wiki }, retry(name) }. Нет блока — ещё загружается.
 * Запросы зависят только от страны и дат: при изменении суммы в день сеть не трогаем.
 */
export function useTrip(country, dates, names = BLOCKS) {
  const key = country && dates?.length ? `${country.cca3}:${dates[0]}:${dates.at(-1)}` : null
  const [state, setState] = useState({ key: null, blocks: EMPTY })
  const latest = useRef({})
  useEffect(() => {
    latest.current = { key, country, dates, names }
  })

  const run = useCallback((only) => {
    const { key, country, dates, names } = latest.current
    if (!key) return
    const onBlock = (name, block) => {
      if (latest.current.key !== key) return // пока ждали, открыли другую поездку
      setState((s) => ({ key, blocks: { ...(s.key === key ? s.blocks : EMPTY), [name]: block } }))
    }
    loadTrip(country, dates, { names: only ?? names, onBlock })
  }, [])

  useEffect(() => run(), [key, run])

  const retry = (name) => {
    setState((s) => ({ ...s, blocks: { ...s.blocks, [name]: undefined } }))
    run([name])
  }
  return { blocks: state.key === key ? state.blocks : EMPTY, retry }
}
