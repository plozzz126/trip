import { describe, expect, it } from 'vitest'
import mini from './fixtures/mini.json'
import {
  buildGraph,
  countryName,
  crossings,
  dailyIndex,
  doublyLandlocked,
  gameReducer,
  initialGame,
  scoreGame,
  shortestPath,
  withinCrossings,
} from './borders.js'

// mini.json — 10 настоящих стран: KAZ и соседи, MNG, IND, LKA, AUS
const graph = buildGraph(mini)

describe('buildGraph', () => {
  it('вершина на каждую страну, соседи по алфавиту', () => {
    expect([...graph.keys()]).toEqual(['AUS', 'CHN', 'IND', 'KAZ', 'KGZ', 'LKA', 'MNG', 'RUS', 'TKM', 'UZB'])
    // в исходных данных у России PRK стоит раньше LVA — граф сортирует
    expect(graph.get('KAZ')).toEqual(['CHN', 'KGZ', 'RUS', 'TKM', 'UZB'])
  })

  it('коды, которых нет в наборе, отбрасываются', () => {
    expect(graph.get('KGZ')).toEqual(['CHN', 'KAZ', 'UZB']) // TJK нет в mini.json
    expect(graph.get('RUS')).toEqual(['CHN', 'KAZ', 'MNG'])
  })

  it('несимметричная граница становится двусторонней (LKA → IND есть, IND → LKA нет)', () => {
    expect(mini.find((c) => c.cca3 === 'IND').borders).not.toContain('LKA')
    expect(graph.get('IND')).toContain('LKA')
    expect(graph.get('LKA')).toEqual(['IND'])
  })

  it('все связи симметричны', () => {
    for (const [code, neighbors] of graph) {
      for (const n of neighbors) expect(graph.get(n)).toContain(code)
    }
  })

  it('остров и страна без поля borders — пустой массив', () => {
    expect(graph.get('AUS')).toEqual([])
    const g = buildGraph([{ cca3: 'AAA' }, { cca3: 'BBB', borders: ['AAA', 'ZZZ'] }])
    expect(g.get('AAA')).toEqual(['BBB'])
    expect(g.get('BBB')).toEqual(['AAA'])
  })

  it('пустой набор — пустой граф', () => {
    expect(buildGraph([]).size).toBe(0)
  })
})

describe('shortestPath и crossings', () => {
  it('кратчайший путь; при равной длине — сосед раньше по алфавиту (CHN, а не RUS)', () => {
    expect(shortestPath(graph, 'KAZ', 'MNG')).toEqual(['KAZ', 'CHN', 'MNG'])
    expect(shortestPath(graph, 'KAZ', 'LKA')).toEqual(['KAZ', 'CHN', 'IND', 'LKA'])
    expect(shortestPath(graph, 'LKA', 'TKM')).toEqual(['LKA', 'IND', 'CHN', 'KAZ', 'TKM'])
  })

  it('from === to → [from]', () => {
    expect(shortestPath(graph, 'KAZ', 'KAZ')).toEqual(['KAZ'])
    expect(shortestPath(graph, 'AUS', 'AUS')).toEqual(['AUS'])
    expect(crossings(graph, 'AUS', 'AUS')).toBe(0)
  })

  it('пути нет или код неизвестен → null', () => {
    expect(shortestPath(graph, 'KAZ', 'AUS')).toBeNull()
    expect(shortestPath(graph, 'KAZ', 'XXX')).toBeNull()
    expect(shortestPath(graph, 'XXX', 'KAZ')).toBeNull()
    expect(crossings(graph, 'AUS', 'KAZ')).toBeNull()
  })

  it('crossings = длина пути − 1', () => {
    expect(crossings(graph, 'KAZ', 'UZB')).toBe(1)
    expect(crossings(graph, 'KAZ', 'LKA')).toBe(3)
    expect(crossings(graph, 'TKM', 'MNG')).toBe(3)
  })
})

describe('withinCrossings', () => {
  it('в пределах k границ, без стартовой, по алфавиту', () => {
    expect(withinCrossings(graph, 'KAZ', 1)).toEqual(['CHN', 'KGZ', 'RUS', 'TKM', 'UZB'])
    expect(withinCrossings(graph, 'KAZ', 2)).toEqual(['CHN', 'IND', 'KGZ', 'MNG', 'RUS', 'TKM', 'UZB'])
    expect(withinCrossings(graph, 'KAZ', 6)).toEqual(['CHN', 'IND', 'KGZ', 'LKA', 'MNG', 'RUS', 'TKM', 'UZB'])
  })

  it('k < 1, неизвестный код, остров', () => {
    expect(withinCrossings(graph, 'KAZ', 0)).toEqual([])
    expect(withinCrossings(graph, 'KAZ', -2)).toEqual([])
    expect(withinCrossings(graph, 'XXX', 3)).toEqual([])
    expect(withinCrossings(graph, 'AUS', 3)).toEqual([])
  })
})

describe('doublyLandlocked, countryName, dailyIndex', () => {
  it('doublyLandlocked: соседи, которых нет в наборе, не учитываются', () => {
    // KAZ граничит с CHN и RUS (есть море), MNG тоже; у UZB и TKM в mini.json все соседи без моря
    expect(doublyLandlocked(mini)).toEqual(['TKM', 'UZB'])
  })

  it('doublyLandlocked: страна без соседей не считается', () => {
    expect(doublyLandlocked([{ cca3: 'AAA', landlocked: true, borders: [] }])).toEqual([])
  })

  it('countryName: русское → английское → код', () => {
    expect(countryName(mini[0])).toBe('Казахстан')
    expect(countryName({ cca3: 'AAA', name: { common: 'Aaa' } })).toBe('Aaa')
    expect(countryName({ cca3: 'AAA', translations: {} })).toBe('AAA')
  })

  it('dailyIndex: сумма кодов символов по модулю n', () => {
    // '2026-12-02': 50+48+50+54+45+49+50+45+48+50 = 489
    expect(dailyIndex('2026-12-02', 1000)).toBe(489)
    expect(dailyIndex('2026-12-02', 135)).toBe(84)
    expect(dailyIndex('2026-12-02', 1)).toBe(0)
    expect(dailyIndex('2026-12-02', 0)).toBe(-1)
    expect(dailyIndex('2026-12-02', -5)).toBe(-1)
  })
})

describe('scoreGame', () => {
  it('пример из ТЗ: 6 ходов при оптимуме 4 и одна подсказка → 600', () => {
    expect(scoreGame({ finished: true, steps: 6, optimal: 4, hints: 1 })).toBe(600)
  })

  it('идеальная игра — 1000, не дошёл — 0, минимум — 100', () => {
    expect(scoreGame({ finished: true, steps: 4, optimal: 4, hints: 0 })).toBe(1000)
    expect(scoreGame({ finished: false, steps: 4, optimal: 4, hints: 0 })).toBe(0)
    expect(scoreGame({ finished: true, steps: 20, optimal: 4, hints: 5 })).toBe(100)
  })
})

describe('gameReducer', () => {
  const start = (from = 'KAZ', to = 'MNG') => gameReducer(initialGame, { type: 'START', from, to }, graph)

  it('START: новая игра с путём [from]', () => {
    expect(start()).toEqual({ from: 'KAZ', to: 'MNG', path: ['KAZ'], hints: 0, status: 'playing' })
  })

  it('START с одинаковыми или неизвестными кодами — тот же объект', () => {
    expect(gameReducer(initialGame, { type: 'START', from: 'KAZ', to: 'KAZ' }, graph)).toBe(initialGame)
    expect(gameReducer(initialGame, { type: 'START', from: 'KAZ', to: 'XXX' }, graph)).toBe(initialGame)
    expect(gameReducer(initialGame, { type: 'START', from: 'XXX', to: 'KAZ' }, graph)).toBe(initialGame)
  })

  it('MOVE только в соседа текущей страны', () => {
    const s = start()
    expect(gameReducer(s, { type: 'MOVE', to: 'MNG' }, graph)).toBe(s) // MNG не сосед KAZ
    expect(gameReducer(s, { type: 'MOVE', to: 'XXX' }, graph)).toBe(s)
    const s2 = gameReducer(s, { type: 'MOVE', to: 'RUS' }, graph)
    expect(s2.path).toEqual(['KAZ', 'RUS'])
    expect(s2.status).toBe('playing')
  })

  it('дошёл до цели → won, после этого всё игнорируется', () => {
    const s = gameReducer(start(), { type: 'MOVE', to: 'CHN' }, graph)
    const won = gameReducer(s, { type: 'MOVE', to: 'MNG' }, graph)
    expect(won.status).toBe('won')
    expect(won.path).toEqual(['KAZ', 'CHN', 'MNG'])
    for (const a of [{ type: 'UNDO' }, { type: 'HINT' }, { type: 'GIVE_UP' }, { type: 'MOVE', to: 'RUS' }, { type: 'START', from: 'KAZ', to: 'IND' }]) {
      expect(gameReducer(won, a, graph)).toBe(won)
    }
  })

  it('UNDO убирает последний ход, но не стартовую страну', () => {
    const s = start()
    expect(gameReducer(s, { type: 'UNDO' }, graph)).toBe(s)
    const moved = gameReducer(s, { type: 'MOVE', to: 'RUS' }, graph)
    expect(gameReducer(moved, { type: 'UNDO' }, graph).path).toEqual(['KAZ'])
  })

  it('HINT считает подсказки, GIVE_UP → gaveup и дальше игнор', () => {
    const s = gameReducer(gameReducer(start(), { type: 'HINT' }, graph), { type: 'HINT' }, graph)
    expect(s.hints).toBe(2)
    const g = gameReducer(s, { type: 'GIVE_UP' }, graph)
    expect(g.status).toBe('gaveup')
    expect(gameReducer(g, { type: 'MOVE', to: 'RUS' }, graph)).toBe(g)
  })

  it('в состоянии idle ходы игнорируются, неизвестное действие — тот же объект', () => {
    for (const a of [{ type: 'MOVE', to: 'RUS' }, { type: 'UNDO' }, { type: 'HINT' }, { type: 'GIVE_UP' }, { type: 'WHAT' }]) {
      expect(gameReducer(initialGame, a, graph)).toBe(initialGame)
    }
  })

  it('исходное состояние не изменяется', () => {
    const s = start()
    const frozen = Object.freeze({ ...s, path: Object.freeze([...s.path]) })
    const next = gameReducer(frozen, { type: 'MOVE', to: 'CHN' }, graph)
    expect(frozen.path).toEqual(['KAZ'])
    expect(next).not.toBe(frozen)
    gameReducer(next, { type: 'UNDO' }, graph)
    expect(next.path).toEqual(['KAZ', 'CHN'])
  })
})
