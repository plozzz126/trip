import { todayUTC } from '../api/loadTrip.js'

export default function DateFields({ start, end, onStart, onEnd }) {
  return (
    <div className="row">
      <label className="field">Начало<input type="date" required min={todayUTC()} value={start} onChange={(e) => onStart(e.target.value)} /></label>
      <label className="field">Конец<input type="date" required min={start || todayUTC()} value={end} onChange={(e) => onEnd(e.target.value)} /></label>
    </div>
  )
}
