// Контракт МП7 «Через границы». Только чистые функции: без fetch, state и JSX.
// graph — результат buildGraph: Map<cca3, string[]> (соседи по алфавиту, связи в обе стороны).

const byCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** Граф стран: код → соседи по алфавиту. Связи симметричны, неизвестные коды отбрасываются. */
export function buildGraph(countries) {
  const sets = new Map()
  for (const c of countries ?? []) {
    if (c?.cca3) sets.set(c.cca3, new Set())
  }
  for (const c of countries ?? []) {
    if (!c?.cca3) continue
    for (const b of c.borders ?? []) {
      if (b === c.cca3 || !sets.has(b)) continue
      // в данных бывает: у A сосед B, а у B соседа A нет — добавляем связь в обе стороны
      sets.get(c.cca3).add(b)
      sets.get(b).add(c.cca3)
    }
  }
  const graph = new Map()
  for (const code of [...sets.keys()].sort(byCode)) {
    graph.set(code, [...sets.get(code)].sort(byCode))
  }
  return graph
}

/** Кратчайший путь (BFS) от from до to включительно; соседи перебираются по алфавиту. */
export function shortestPath(graph, from, to) {
  if (!graph?.has(from) || !graph.has(to)) return null
  if (from === to) return [from]
  const prev = new Map([[from, null]])
  const queue = [from]
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]
    for (const next of graph.get(current)) {
      if (prev.has(next)) continue
      prev.set(next, current)
      if (next === to) {
        const path = [to]
        for (let p = current; p !== null; p = prev.get(p)) path.push(p)
        return path.reverse()
      }
      queue.push(next)
    }
  }
  return null
}

/** Число границ на кратчайшем пути или null. */
export function crossings(graph, from, to) {
  const path = shortestPath(graph, from, to)
  return path ? path.length - 1 : null
}

/** Расстояния (в границах) от from до всех достижимых стран, включая саму from. */
export function distancesFrom(graph, from) {
  const dist = new Map()
  if (!graph?.has(from)) return dist
  dist.set(from, 0)
  const queue = [from]
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]
    for (const next of graph.get(current)) {
      if (dist.has(next)) continue
      dist.set(next, dist.get(current) + 1)
      queue.push(next)
    }
  }
  return dist
}

/** Страны, до которых не больше k границ, без стартовой, по алфавиту. */
export function withinCrossings(graph, from, k) {
  if (!(k >= 1) || !graph?.has(from)) return []
  const result = []
  for (const [code, d] of distancesFrom(graph, from)) {
    if (d >= 1 && d <= k) result.push(code)
  }
  return result.sort(byCode)
}

/** Страны без выхода к морю, у которых все соседи тоже без выхода к морю. */
export function doublyLandlocked(countries) {
  const list = countries ?? []
  const graph = buildGraph(list)
  const landlocked = new Set(list.filter((c) => c?.landlocked === true).map((c) => c.cca3))
  return [...landlocked]
    .filter((code) => {
      const neighbors = graph.get(code) ?? []
      return neighbors.length > 0 && neighbors.every((n) => landlocked.has(n))
    })
    .sort(byCode)
}

/** Название страны: по-русски, иначе по-английски, иначе код. */
export function countryName(country) {
  return country?.translations?.rus?.common || country?.name?.common || country?.cca3
}

/** Номер «задания дня»: сумма кодов символов «ГГГГ-ММ-ДД» по модулю n. */
export function dailyIndex(dateISO, n) {
  if (!(n >= 1)) return -1
  let sum = 0
  for (const ch of String(dateISO)) sum += ch.charCodeAt(0)
  return sum % n
}

// Правила подсчёта очков в одном месте — на защите меняются здесь (и в тестах)
export const SCORE_BASE = 1000
export const STEP_PENALTY = 150 // за каждый ход сверх оптимума
export const HINT_PENALTY = 100 // за каждую подсказку
export const SCORE_MIN = 100

/** Очки за игру. */
export function scoreGame({ finished, steps, optimal, hints }) {
  if (!finished) return 0
  return Math.max(SCORE_MIN, SCORE_BASE - STEP_PENALTY * (steps - optimal) - HINT_PENALTY * hints)
}

export const initialGame = Object.freeze({ from: null, to: null, path: [], hints: 0, status: 'idle' })

/** Состояние игры меняется только через действия. Игнор = тот же объект. */
export function gameReducer(state, action, graph) {
  if (state.status === 'won' || state.status === 'gaveup') return state
  switch (action?.type) {
    case 'START': {
      const { from, to } = action
      if (from === to || !graph?.has(from) || !graph.has(to)) return state
      return { from, to, path: [from], hints: 0, status: 'playing' }
    }
    case 'MOVE': {
      if (state.status !== 'playing') return state
      const current = state.path[state.path.length - 1]
      if (!(graph?.get(current) ?? []).includes(action.to)) return state
      return {
        ...state,
        path: [...state.path, action.to],
        status: action.to === state.to ? 'won' : 'playing',
      }
    }
    case 'UNDO':
      if (state.status !== 'playing' || state.path.length <= 1) return state
      return { ...state, path: state.path.slice(0, -1) }
    case 'HINT':
      if (state.status !== 'playing') return state
      return { ...state, hints: state.hints + 1 }
    case 'GIVE_UP':
      if (state.status !== 'playing') return state
      return { ...state, status: 'gaveup' }
    default:
      return state
  }
}
