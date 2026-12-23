// Общий кеш всех API: память + localStorage. Запись — { savedAt, data }.
// Свежая запись отдаётся без запроса. Если сеть подвела, отдаётся старая с пометкой stale.
export const PREFIX = 'trip.cache:'
export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
const MAX_ENTRIES = 80

const memory = new Map()
const inflight = new Map() // одинаковые запросы, пока идёт первый, ждут его, а не отправляются снова

function read(key) {
  if (memory.has(key)) return memory.get(key)
  try {
    const entry = JSON.parse(localStorage.getItem(PREFIX + key))
    if (typeof entry?.savedAt !== 'number') return null
    memory.set(key, entry)
    return entry
  } catch {
    return null
  }
}

/** Оставить в localStorage не больше keep самых новых записей кеша. */
function prune(keep) {
  const entries = Object.keys(localStorage)
    .filter((k) => k.startsWith(PREFIX))
    .map((k) => ({ k, savedAt: Number(/"savedAt":(\d+)/.exec(localStorage.getItem(k))?.[1] ?? 0) }))
    .sort((a, b) => b.savedAt - a.savedAt)
  for (const { k } of entries.slice(keep)) localStorage.removeItem(k)
}

function write(key, entry) {
  memory.set(key, entry)
  try {
    const text = JSON.stringify(entry)
    try {
      localStorage.setItem(PREFIX + key, text)
    } catch {
      prune(MAX_ENTRIES / 4) // места нет — освобождаем и пробуем ещё раз
      localStorage.setItem(PREFIX + key, text)
    }
    prune(MAX_ENTRIES)
  } catch {
    // приватный режим или переполнение — остаётся кеш в памяти
  }
}

/** Данные по ключу: { data, savedAt, stale }. load вызывается, только если свежей записи нет. */
export async function cached(key, ttl, load) {
  const saved = read(key)
  const age = saved ? Date.now() - saved.savedAt : Infinity
  if (age >= 0 && age < ttl) return { ...saved, stale: false }

  if (!inflight.has(key)) {
    const job = load()
      .then((data) => {
        const entry = { savedAt: Date.now(), data }
        write(key, entry)
        return entry
      })
      .finally(() => inflight.delete(key))
    inflight.set(key, job)
  }
  try {
    return { ...(await inflight.get(key)), stale: false }
  } catch (err) {
    if (saved) return { ...saved, stale: true }
    throw err
  }
}
