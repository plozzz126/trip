// Краткая справка о стране из русской Википедии. Кеш 24 часа.
import { countryName } from '../lib/borders.js'
import { DAY, cached } from './cache.js'
import { getJson } from './http.js'

export function loadWiki(country) {
  const title = countryName(country)
  return cached(`wiki:${country.cca3}`, DAY, async () => {
    const url = `https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replaceAll(' ', '_'))}`
    const json = await getJson(url, 'Википедия')
    if (!json || json.type === 'disambiguation') return null
    return { title: json.title, extract: json.extract ?? '', url: json.content_urls?.desktop?.page ?? null }
  })
}
