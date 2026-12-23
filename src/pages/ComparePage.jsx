import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { todayUTC } from '../api/loadTrip.js'
import CountryPicker from '../components/CountryPicker.jsx'
import DateFields from '../components/DateFields.jsx'
import { CountryTitle, MoneyInput, NeedCountries } from '../components/ui.jsx'
import { DEFAULT_COUNTRY, WEATHER_PROFILE } from '../config.js'
import { DEFAULT_WEIGHTS, rankDestinations, summarizeTrip } from '../lib/compare.js'
import { formatNumber } from '../lib/format.js'
import { addDays, currencyOf, encodeTrip, tripDates } from '../lib/trip.js'
import { datesError } from '../lib/validate.js'
import { useCountries } from '../state/CountriesContext.jsx'
import { useTrip } from '../state/useTrip.js'

const NAMES = ['weather', 'holidays', 'rates']
const PARTS = [['weather', 'Погода'], ['budget', 'Бюджет'], ['holidays', 'Без праздников']]
const START = [{ country: DEFAULT_COUNTRY, daily: 1500 }, { country: 'GEO', daily: 100 }, { country: null, daily: 0 }]

function Rating({ request, weights }) {
  const { byCode } = useCountries()
  const { places, start, end } = request
  const dates = useMemo(() => tripDates(start, end), [start, end])
  const country = (i) => byCode.get(places[i]?.country)
  // направлений не больше трёх, поэтому три вызова хука; пустое место запросов не отправляет
  const loaded = [useTrip(country(0), dates, NAMES), useTrip(country(1), dates, NAMES), useTrip(country(2), dates, NAMES)]
  if (places.some((_, i) => NAMES.some((n) => !loaded[i].blocks[n]))) return <p className="muted" role="status">Сравниваем…</p>

  const items = places.map((p, i) => ({
    id: p.country,
    ...summarizeTrip({ country: country(i), dates, daily: p.daily, blocks: loaded[i].blocks, profile: WEATHER_PROFILE }),
  }))
  const known = (v) => v ?? '—'
  return (
    <ol className="ranking">
      {rankDestinations(items, weights).map(({ id, parts, total }) => {
        const item = items.find((i) => i.id === id)
        const { daily } = places.find((p) => p.country === id)
        return (
          <li className="card" key={id}>
            <div className="ranking-head">
              <Link to={`/trip${encodeTrip({ country: id, start, end, daily })}`}><CountryTitle country={byCode.get(id)} /></Link>
              <b className="total">{total ?? 'нет данных'}</b>
            </div>
            <p className="muted">
              Погода {known(parts.weather)} · бюджет {known(parts.budget)}{item.totalKzt !== null && ` (${formatNumber(item.totalKzt)} ₸)`} · без праздников {known(parts.holidays)}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

function Compare() {
  const { byCode } = useCountries()
  const [places, setPlaces] = useState(START)
  const [start, setStart] = useState(() => addDays(todayUTC(), 1))
  const [end, setEnd] = useState(() => addDays(todayUTC(), 7))
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS)
  const [request, setRequest] = useState(null)
  const [error, setError] = useState(null)
  const patch = (i, change) => setPlaces((list) => list.map((p, j) => (j === i ? { ...p, ...change } : p)))

  const submit = (e) => {
    e.preventDefault()
    const chosen = places.filter((p) => p.country)
    const problem =
      datesError(start, end, todayUTC()) ??
      (chosen.length < 2 ? 'Выберите хотя бы две страны.' : new Set(chosen.map((p) => p.country)).size < chosen.length ? 'Страны не должны повторяться.' : null)
    setError(problem)
    setRequest(problem ? null : { places: chosen, start, end })
  }

  return (
    <>
      <form className="card" onSubmit={submit} noValidate>
        <DateFields start={start} end={end} onStart={setStart} onEnd={setEnd} />
        <div className="grid">
          {places.map((p, i) => (
            <div key={i}>
              <CountryPicker label={`Направление ${i + 1}${i === 2 ? ' (можно пропустить)' : ''}`} value={p.country} onChange={(country) => patch(i, { country })} />
              {p.country && <label className="field">В день, {currencyOf(byCode.get(p.country)) ?? 'валюты нет'}<MoneyInput value={p.daily} onChange={(daily) => patch(i, { daily })} /></label>}
              {p.country && i === 2 && <button type="button" onClick={() => patch(i, { country: null })}>Убрать</button>}
            </div>
          ))}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">Сравнить</button>
      </form>
      <section className="card">
        <h2>Что для вас важнее</h2>
        <div className="row">
          {PARTS.map(([key, label]) => (
            <label className="field" key={key}>
              {label}: {weights[key]}
              <input type="range" min="0" max="100" step="5" value={weights[key]} onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) })} />
            </label>
          ))}
        </div>
      </section>
      {request && <Rating request={request} weights={weights} />}
    </>
  )
}

export default function ComparePage() {
  return (
    <>
      <h1>Куда лучше?</h1>
      <p className="muted">Два или три направления на одни даты. Каждая часть оценивается от 0 до 100, итог зависит от ваших весов.</p>
      <NeedCountries><Compare /></NeedCountries>
    </>
  )
}
