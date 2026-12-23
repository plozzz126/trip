import { WEATHER_PROFILE } from '../config.js'
import { formatDay, formatWeekday } from '../lib/format.js'
import { pluralRu } from '../lib/trip.js'
import { dayScore, formatSun, weekendScore } from '../lib/weekend.js'

const level = (score) => (score >= 75 ? 'good' : score >= 50 ? 'fair' : 'poor')
const agoLabel = (years) => (years === 1 ? 'так было год назад' : `так было ${years} ${pluralRu(years, ['год', 'года', 'лет'])} назад`)

function Day({ date, day, archive, isPast }) {
  const score = day && dayScore(day, WEATHER_PROFILE)
  const old = archive?.temps[date]
  return (
    <li className="day">
      <div className="day-date"><b>{formatDay(date)}</b> <span className="muted">{formatWeekday(date)}</span></div>
      {day ? (
        <>
          <span className="temp">{Math.round(day.tmax)}°</span>
          <span className={`score ${level(score)}`} title="Оценка дня из 100">{score}</span>
          <span className="muted details">
            {day.rainProb !== null && <>дождь {day.rainProb} % · </>}солнце {formatSun(day.sunSec)}{day.windMax !== null && <> · ветер {Math.round(day.windMax)}{'\u00a0'}км/ч</>}
          </span>
        </>
      ) : (
        <>
          {typeof old === 'number' && <span className="temp muted">{Math.round(old)}°</span>}
          <span className="muted details">
            {isPast ? 'день уже прошёл' : 'прогноза пока нет'}{typeof old === 'number' && `, ${agoLabel(archive.years)}`}
          </span>
        </>
      )}
    </li>
  )
}

export default function WeatherDays({ dates, today, data }) {
  const { capital, days, archive, archiveError } = data
  const byDate = new Map(days.map((d) => [d.date, d]))
  return (
    <>
      <p>
        {capital.name}.{' '}
        {days.length > 0 && <>Средняя оценка погоды: <b>{weekendScore(days, WEATHER_PROFILE)} из 100</b>{days.length < dates.length && ` (${days.length} из ${dates.length} ${pluralRu(dates.length, ['дня', 'дней', 'дней'])})`}</>}
      </p>
      <ul className="days">
        {dates.map((date) => <Day key={date} date={date} day={byDate.get(date)} archive={archive} isPast={date < today} />)}
      </ul>
      {archiveError && <p className="muted">Температуру прошлого года показать не удалось. {archiveError}</p>}
    </>
  )
}
