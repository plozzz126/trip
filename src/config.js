// Личный вариант. Номер варианта = номер в журнале (если больше 20 — минус 20).
export const VARIANT = 1
export const DEFAULT_COUNTRY = 'TUR' // вариант 1: Турция

export const HOME_COUNTRY = 'KAZ' // откуда едем: от этой страны строится маршрут по суше
export const WEATHER_PROFILE = 'city' // профиль оценки погоды из МП8: погода берётся для столицы

// Нужен модулю weekend.js из МП8 (дом по умолчанию)
export const HOME_PLACE = Object.freeze({ name: 'Алматы', region: 'Алматы', country: 'Казахстан', lat: 43.25, lon: 76.92 })
