import { useState } from 'react'
import { flagUrl } from '../api/countries.js'
import { countryName } from '../lib/borders.js'
import { formatMoment } from '../lib/format.js'
import { encodeTrip } from '../lib/trip.js'
import { useCountries } from '../state/CountriesContext.jsx'

export function Flag({ country, width = 32 }) {
  const [broken, setBroken] = useState(false)
  if (broken) return null
  return <img className="flag" src={flagUrl(country.cca2)} alt="" width={width} loading="lazy" onError={() => setBroken(true)} />
}

export function CountryTitle({ country }) {
  return (
    <span className="country">
      <Flag key={country.cca2} country={country} /> {countryName(country)}
    </span>
  )
}

/** Карточка одного источника данных: своя загрузка, своя ошибка, своя пометка о старых данных. */
export function Block({ title, block, onRetry, children }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {!block && <p className="muted" role="status">Загружаем…</p>}
      {block?.status === 'error' && (
        <p className="error" role="alert">
          {block.message} {block.canRetry && <button onClick={onRetry}>Повторить</button>}
        </p>
      )}
      {block?.stale && <p className="stale">Не удалось обновить. Данные от {formatMoment(block.savedAt)}.</p>}
      {block?.status === 'ok' && children(block.data)}
    </section>
  )
}

/** Показывает детей, только когда набор стран загружен: без него нет ни названий, ни маршрута. */
export function NeedCountries({ children }) {
  const { status, message, retry } = useCountries()
  if (status === 'loading') return <p className="muted" role="status">Загружаем список стран…</p>
  if (status === 'error') {
    return (
      <p className="error card" role="alert">
        {message} Без списка стран поездку не показать. <button onClick={retry}>Повторить</button>
      </p>
    )
  }
  return children
}

export function CopyLink({ trip }) {
  const [state, setState] = useState('idle')
  const url = `${location.origin}/trip${encodeTrip(trip)}`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setState('done')
      setTimeout(() => setState('idle'), 2000)
    } catch {
      setState('manual') // нет доступа к буферу — показываем ссылку, чтобы скопировать вручную
    }
  }
  if (state === 'manual') return <input aria-label="Ссылка на поездку" readOnly value={url} onFocus={(e) => e.target.select()} autoFocus />
  return <button onClick={copy}>{state === 'done' ? 'Скопировано ✓' : 'Скопировать ссылку'}</button>
}

/** Сумма: пока в поле не число ≥ 0, наружу ничего не уходит. */
export function MoneyInput({ value, onChange, ...rest }) {
  const [text, setText] = useState(String(value))
  const change = (e) => {
    setText(e.target.value)
    const n = Number(e.target.value)
    if (e.target.value !== '' && Number.isFinite(n) && n >= 0) onChange(n)
  }
  return <input type="number" min="0" step="any" inputMode="decimal" value={text} onChange={change} onBlur={() => setText(String(value))} {...rest} />
}
