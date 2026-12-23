// Набор стран (~1,4 МБ) скачивается один раз за сессию; в кеше — только нужные поля.
import { DAY, cached } from './cache.js'
import { ApiError, getJson } from './http.js'

const URL_COUNTRIES = 'https://cdn.jsdelivr.net/npm/world-countries@5.1.0/countries.json'

const slim = ({ cca3, cca2, name, translations, capital, currencies, borders }) => ({
  cca3,
  cca2,
  name: { common: name.common },
  translations: { rus: { common: translations?.rus?.common } },
  capital,
  currencies,
  borders,
})

export function loadCountries() {
  return cached('countries', DAY, async () => {
    const list = await getJson(URL_COUNTRIES, 'Набор стран', 60_000)
    if (!Array.isArray(list)) throw new ApiError('Набор стран: файл не найден.', 404)
    return list.map(slim)
  })
}

export const flagUrl = (cca2) => `https://flagcdn.com/w80/${cca2.toLowerCase()}.png`
