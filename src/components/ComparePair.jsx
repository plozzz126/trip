import { useMemo, useState } from 'react'
import { WEATHER_PROFILE } from '../config.js'
import { countryName } from '../lib/borders.js'
import { compareTrips, summarizeTrip } from '../lib/compare.js'
import { formatNumber, formatRange } from '../lib/format.js'
import { tripDates } from '../lib/trip.js'
import { useCountries } from '../state/CountriesContext.jsx'
import { useTrip } from '../state/useTrip.js'

const NAMES = ['weather', 'holidays', 'rates']

function useSummary(trip) {
  const { byCode } = useCountries()
  const country = byCode.get(trip.country)
  const dates = useMemo(() => tripDates(trip.start, trip.end), [trip.start, trip.end])
  const { blocks } = useTrip(country, dates, NAMES)
  return { ready: NAMES.every((n) => blocks[n]), summary: summarizeTrip({ country, dates, daily: trip.daily, blocks, profile: WEATHER_PROFILE }) }
}

function Table({ a, b }) {
  const left = useSummary(a)
  const right = useSummary(b)
  if (!left.ready || !right.ready) return <p className="muted" role="status">Сравниваем…</p>
  const cell = (value, best) => <td className={best ? 'best' : ''}>{value === null ? <span className="muted">нет данных</span> : formatNumber(value)}{best && ' ✓'}</td>
  return (
    <>
      <table>
        <thead>
          <tr><th /><ColumnHead trip={a} /><ColumnHead trip={b} /></tr>
        </thead>
        <tbody>
          {compareTrips(left.summary, right.summary).map((r) => (
            <tr key={r.key}><th>{r.label}</th>{cell(r.a, r.better === 'a')}{cell(r.b, r.better === 'b')}</tr>
          ))}
        </tbody>
      </table>
      <p className="muted">Галочка — где лучше: выше оценка погоды, меньше праздников, дешевле. Погода считается только по дням, на которые уже есть прогноз.</p>
    </>
  )
}

function ColumnHead({ trip }) {
  const { byCode } = useCountries()
  return <th>{countryName(byCode.get(trip.country))}<br /><small className="muted">{formatRange(trip.start, trip.end)}</small></th>
}

/** Задача варианта 1: две сохранённые поездки рядом. */
export default function ComparePair({ trips }) {
  const { byCode } = useCountries()
  const [ids, setIds] = useState([null, null])
  // удалённая поездка заменяется первой подходящей, поэтому выбор вычисляется, а не хранится
  const a = trips.find((t) => t.id === ids[0]) ?? trips.find((t) => t.id !== ids[1])
  const b = trips.find((t) => t.id === ids[1] && t !== a) ?? trips.find((t) => t !== a)
  const select = (label, trip, other, set) => (
    <label className="field">
      {label}
      <select value={trip.id} onChange={(e) => set(e.target.value)}>
        {trips.filter((t) => t !== other).map((t) => <option key={t.id} value={t.id}>{countryName(byCode.get(t.country))}, {formatRange(t.start, t.end)}</option>)}
      </select>
    </label>
  )
  return (
    <section className="card">
      <h2>Две поездки рядом</h2>
      <div className="row">
        {select('Первая', a, b, (id) => setIds([id, b.id]))}
        {select('Вторая', b, a, (id) => setIds([a.id, id]))}
      </div>
      <Table a={a} b={b} />
    </section>
  )
}
