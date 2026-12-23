import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { todayUTC } from '../api/loadTrip.js'
import CountryPicker from '../components/CountryPicker.jsx'
import DateFields from '../components/DateFields.jsx'
import { CountryTitle, NeedCountries } from '../components/ui.jsx'
import { DEFAULT_COUNTRY } from '../config.js'
import { formatRange } from '../lib/format.js'
import { loadRecent, tripId } from '../lib/storage.js'
import { addDays, currencyOf, encodeTrip } from '../lib/trip.js'
import { datesError } from '../lib/validate.js'
import { useCountries } from '../state/CountriesContext.jsx'

function TripForm() {
  const { byCode } = useCountries()
  const navigate = useNavigate()
  const [country, setCountry] = useState(DEFAULT_COUNTRY)
  const [start, setStart] = useState(() => addDays(todayUTC(), 1))
  const [end, setEnd] = useState(() => addDays(todayUTC(), 7))
  const [daily, setDaily] = useState('')
  const [error, setError] = useState(null)
  const code = currencyOf(byCode.get(country))

  const submit = (e) => {
    e.preventDefault()
    const sum = Number(daily) // пустое поле → 0
    const problem = datesError(start, end, todayUTC()) ?? (Number.isFinite(sum) && sum >= 0 ? null : 'Сумма в день — число не меньше нуля.')
    setError(problem)
    if (!problem) navigate(`/trip${encodeTrip({ country, start, end, daily: sum })}`)
  }

  return (
    <form className="card" onSubmit={submit} noValidate>
      <CountryPicker label="Куда едем" value={country} onChange={setCountry} />
      <DateFields start={start} end={end} onStart={setStart} onEnd={setEnd} />
      <label className="field">
        Расходы в день{code ? `, ${code}` : ''}
        <input type="number" min="0" step="any" inputMode="decimal" placeholder="0" value={daily} onChange={(e) => setDaily(e.target.value)} />
      </label>
      {!code && <p className="muted">В наборе стран у этой страны нет валюты, бюджет посчитать не получится.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary">Спланировать</button>
    </form>
  )
}

function Recent() {
  const { byCode } = useCountries()
  const [recent] = useState(loadRecent)
  const known = recent.filter((t) => byCode.has(t.country))
  if (!known.length) return null
  return (
    <section className="card">
      <h2>Недавно открытые</h2>
      <p className="muted">Откроются и без интернета.</p>
      <ul className="list">
        {known.map((t) => (
          <li key={tripId(t)}>
            <Link to={`/trip${encodeTrip(t)}`}><CountryTitle country={byCode.get(t.country)} /></Link>
            <span className="muted">{formatRange(t.start, t.end)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function HomePage() {
  return (
    <>
      <h1>Ехать или нет?</h1>
      <p className="muted">Выберите страну и даты. Покажем маршрут по суше, погоду в столице, праздники и бюджет в тенге.</p>
      <NeedCountries>
        <TripForm />
        <Recent />
      </NeedCountries>
    </>
  )
}
