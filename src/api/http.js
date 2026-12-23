// Один fetch на все сервисы: таймаут и понятные сообщения вместо «Failed to fetch».
export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

/** JSON по адресу. 404 и пустой ответ 204 → null: «данных нет» — это не поломка. */
export async function getJson(url, service, timeout = 15_000) {
  let res
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeout) })
  } catch (err) {
    const slow = err?.name === 'TimeoutError'
    throw new ApiError(slow ? `${service}: сервер не ответил вовремя.` : `${service}: нет связи. Проверьте интернет.`, 0)
  }
  if (res.status === 404 || res.status === 204) return null
  if (res.status === 429) throw new ApiError(`${service}: слишком много запросов. Подождите минуту.`, 429)
  if (!res.ok) throw new ApiError(`${service}: ошибка сервера ${res.status}.`, res.status)
  try {
    return await res.json()
  } catch {
    throw new ApiError(`${service}: ответ не удалось прочитать.`, res.status)
  }
}
