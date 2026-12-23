import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { todayUTC } from '../api/loadTrip.js'
import WeatherDays from '../components/WeatherDays.jsx'
import { Block, CopyLink, Flag, MoneyInput, NeedCountries } from '../components/ui.jsx'
import { HOME_COUNTRY } from '../config.js'
import { countryName, shortestPath } from '../lib/borders.js'
import { formatDay, formatNumber, formatRange, formatWeekday, holidayName, isTentative } from '../lib/format.js'
import { addRecent, tripId } from '../lib/storage.js'
import { MAX_TRIPS, MAX_TRIP_DAYS, currencyOf, decodeTrip, encodeTrip, holidaysInTrip, pluralRu, routeLabel, tripBudget, tripDates } from '../lib/trip.js'
import { useCountries } from '../state/CountriesContext.jsx'
import { useTrips } from '../state/TripsContext.jsx'
import { useTrip } from '../state/useTrip.js'

function BadLink({ children }) {
  return (
    <section className="card">
      <h1>Поездку не открыть</h1>
      <p>{children}</p>
      <Link className="button primary" to="/">Спланировать новую</Link>
    </section>
  )
}

function Route({ country }) {
  const { byCode, graph } = useCountries()
  const path = shortestPath(graph, HOME_COUNTRY, country.cca3)
  return (
    <section className="card">
      <h2>Дорога</h2>
      <p><b>{routeLabel(path)}</b></p>
      {path?.length > 1 && <p>{path.map((code) => countryName(byCode.get(code))).join(' → ')}</p>}
    </section>
  )
}

function Holidays({ data, dates }) {
  if (!data) return <p>В Nager.Date нет праздников этой страны, проверьте их отдельно.</p>
  const found = holidaysInTrip(data, dates)
  if (!found.length) return <p>На даты поездки праздников нет.</p>
  return (
    <>
      <p>В эти дни магазины и музеи могут не работать.</p>
      <ul className="list">
        {found.map((h) => (
          <li key={h.date}>
            <span><b>{formatDay(h.date)}</b> <span className="muted">{formatWeekday(h.date)}</span></span>
            <span>{holidayName(h.name)}{isTentative(h.name) && <span className="muted"> (дата предварительная)</span>}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function Budget({ data, code, daily, days }) {
  if (!code) return <p>У страны нет валюты в наборе данных, поэтому бюджет не считается.</p>
  const budget = tripBudget({ dailyLocal: daily, days, code, rates: data.rates })
  if (!budget) return <p>Для {code} нет курса к тенге, поэтому бюджет не считается.</p>
  const rate = data.rates[code.toLowerCase()]
  return (
    <>
      <p className="total">{formatNumber(budget.totalKzt)} ₸</p>
      <p>
        {formatNumber(daily)} {code} × {days} {pluralRu(days, ['день', 'дня', 'дней'])} = {formatNumber(budget.totalLocal)} {code}
      </p>
      {code !== 'KZT' && <p className="muted">1 {code} = {formatNumber(1 / rate)} ₸, курс на {formatDay(data.date)}</p>}
    </>
  )
}

function Trip({ trip, country, setDaily }) {
  const { start, end, daily } = trip
  const dates = useMemo(() => tripDates(start, end), [start, end])
  const { blocks, retry } = useTrip(country, dates)
  const { trips, dispatch } = useTrips()
  const id = tripId(trip)
  const saved = trips.some((t) => t.id === id)
  const code = currencyOf(country)

  const search = encodeTrip(trip)
  useEffect(() => addRecent(decodeTrip(search)), [search])

  return (
    <>
      <div className="title">
        <Flag key={country.cca2} country={country} width={64} />
        <div>
          <h1>{countryName(country)}</h1>
          <p className="muted">
            {country.capital?.[0] && `${country.capital[0]} · `}{formatRange(start, end)} · {dates.length}{'\u00a0'}{pluralRu(dates.length, ['день', 'дня', 'дней'])}
          </p>
        </div>
      </div>
      <div className="actions">
        {saved ? (
          <Link className="button" to="/trips">Сохранена в моих поездках</Link>
        ) : trips.length >= MAX_TRIPS ? (
          <Link className="button" to="/trips">Уже {MAX_TRIPS} поездок, удалите лишнюю</Link>
        ) : (
          <button className="primary" onClick={() => dispatch({ type: 'ADD', trip: { id, ...trip } })}>Сохранить поездку</button>
        )}
        <CopyLink trip={trip} />
      </div>

      <div className="grid">
        <Route country={country} />
        <Block title="Бюджет" block={blocks.rates} onRetry={() => retry('rates')}>
          {(data) => (
            <>
              {code && <label className="field">Расходы в день, {code}<MoneyInput value={daily} onChange={setDaily} /></label>}
              <Budget data={data} code={code} daily={daily} days={dates.length} />
            </>
          )}
        </Block>
        <Block title="Праздники в поездке" block={blocks.holidays} onRetry={() => retry('holidays')}>
          {(data) => <Holidays data={data} dates={dates} />}
        </Block>
        <Block title="О стране" block={blocks.wiki} onRetry={() => retry('wiki')}>
          {(data) => data
            ? <><p className="extract">{data.extract}</p>{data.url && <a href={data.url}>Читать в Википедии</a>}</>
            : <p>Статьи с таким названием в Википедии нет.</p>}
        </Block>
      </div>
      <Block title="Погода в столице" block={blocks.weather} onRetry={() => retry('weather')}>
        {(data) => <WeatherDays dates={dates} today={todayUTC()} data={data} />}
      </Block>
    </>
  )
}

function TripFromLink() {
  const [params, setParams] = useSearchParams()
  const { byCode } = useCountries()
  const { dispatch } = useTrips()
  const trip = decodeTrip(params.toString())
  if (!trip) return <BadLink>В ссылке неверная страна или даты. Поездка длится от 1 до {MAX_TRIP_DAYS} дней.</BadLink>
  const country = byCode.get(trip.country)
  if (!country) return <BadLink>Страны с кодом {trip.country} нет.</BadLink>
  const setDaily = (daily) => {
    setParams(encodeTrip({ ...trip, daily }).slice(1), { replace: true })
    dispatch({ type: 'SET_DAILY', id: tripId(trip), daily }) // если поездка сохранена, сумма меняется и там
  }
  return <Trip key={`${tripId(trip)}:${trip.end}`} trip={trip} country={country} setDaily={setDaily} />
}

export default function TripPage() {
  return <NeedCountries><TripFromLink /></NeedCountries>
}
