import { useId, useState } from 'react'
import { countryName } from '../lib/borders.js'
import { useCountries } from '../state/CountriesContext.jsx'
import { CountryTitle } from './ui.jsx'

const norm = (s) => s.toLowerCase().replaceAll('ё', 'е')

/** Выбор страны с поиском по русскому или английскому названию и коду. */
export default function CountryPicker({ label, value, onChange }) {
  const { list, byCode } = useCountries()
  const [query, setQuery] = useState('')
  const id = useId()
  const selected = byCode.get(value)
  const q = norm(query.trim())
  const matches = q
    ? list
        .filter((c) => norm(countryName(c)).includes(q) || norm(c.name.common).includes(q) || c.cca3.toLowerCase() === q)
        .sort((a, b) => norm(countryName(b)).startsWith(q) - norm(countryName(a)).startsWith(q))
        .slice(0, 6)
    : []
  const pick = (code) => {
    onChange(code)
    setQuery('')
  }
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' || !q) return
    e.preventDefault() // Enter выбирает страну, а не отправляет форму
    if (matches[0]) pick(matches[0].cca3)
  }

  return (
    <div className="field picker">
      <label htmlFor={id}>{label}</label>
      {selected && <div className="picked"><CountryTitle country={selected} /></div>}
      <input id={id} type="search" autoComplete="off" placeholder="Другая страна: название или код" value={query}
        onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} />
      {matches.length > 0 && (
        <ul className="matches">
          {matches.map((c) => (
            <li key={c.cca3}>
              <button type="button" onClick={() => pick(c.cca3)}><CountryTitle country={c} /></button>
            </li>
          ))}
        </ul>
      )}
      {q && matches.length === 0 && <p className="muted">Ничего не найдено</p>}
    </div>
  )
}
