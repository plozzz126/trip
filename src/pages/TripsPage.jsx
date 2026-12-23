import { Link } from 'react-router-dom'
import ComparePair from '../components/ComparePair.jsx'
import { CopyLink, CountryTitle, MoneyInput, NeedCountries } from '../components/ui.jsx'
import { formatRange } from '../lib/format.js'
import { MAX_TRIPS, currencyOf, encodeTrip } from '../lib/trip.js'
import { useCountries } from '../state/CountriesContext.jsx'
import { useTrips } from '../state/TripsContext.jsx'

function Trips() {
  const { byCode } = useCountries()
  const { trips: all, dispatch } = useTrips()
  const trips = all.filter((t) => byCode.has(t.country))
  if (!trips.length) {
    return <section className="card"><p>Пока пусто. Спланируйте поездку и нажмите «Сохранить».</p><Link className="button primary" to="/">Новая поездка</Link></section>
  }
  return (
    <>
      <p className="muted">{trips.length} из {MAX_TRIPS}, по дате начала.</p>
      {trips.map((t) => {
        const country = byCode.get(t.country)
        const code = currencyOf(country)
        return (
          <article className="card trip" key={t.id}>
            <div>
              <Link to={`/trip${encodeTrip(t)}`}><CountryTitle country={country} /></Link>
              <div className="muted">{formatRange(t.start, t.end)}</div>
            </div>
            <label className="field">В день{code && `, ${code}`}<MoneyInput value={t.daily} onChange={(daily) => dispatch({ type: 'SET_DAILY', id: t.id, daily })} /></label>
            <div className="actions">
              <CopyLink trip={t} />
              <button className="danger" onClick={() => dispatch({ type: 'REMOVE', id: t.id })}>Удалить</button>
            </div>
          </article>
        )
      })}
      {trips.length >= 2 ? <ComparePair trips={trips} /> : <p className="muted">Сохраните ещё одну поездку, чтобы сравнить две рядом.</p>}
    </>
  )
}

export default function TripsPage() {
  return <><h1>Мои поездки</h1><NeedCountries><Trips /></NeedCountries></>
}
