import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router-dom'
import ComparePage from './pages/ComparePage.jsx'
import HomePage from './pages/HomePage.jsx'
import TripPage from './pages/TripPage.jsx'
import TripsPage from './pages/TripsPage.jsx'
import { CountriesProvider } from './state/CountriesContext.jsx'
import { TripsProvider, useTrips } from './state/TripsContext.jsx'

function Header() {
  const { trips } = useTrips()
  return (
    <header className="header">
      <Link to="/" className="logo">
        <img src="/favicon.svg" alt="" width="28" height="28" /> Планировщик поездки
      </Link>
      <nav>
        <NavLink to="/" end>Новая</NavLink>
        <NavLink to="/trips">Мои поездки{trips.length > 0 && ` (${trips.length})`}</NavLink>
        <NavLink to="/compare">Куда лучше</NavLink>
      </nav>
    </header>
  )
}

function NotFound() {
  return (
    <section className="card">
      <h1>404 — такой страницы нет</h1>
      <p>Проверьте адрес или <Link to="/">спланируйте новую поездку</Link>.</p>
    </section>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <TripsProvider>
        <Header />
        <main className="container">
          <CountriesProvider>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/trip" element={<TripPage />} />
              <Route path="/trips" element={<TripsPage />} />
              <Route path="/compare" element={<ComparePage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </CountriesProvider>
        </main>
        <footer className="footer muted">
          Данные: world-countries, <a href="https://open-meteo.com">Open-Meteo</a>, <a href="https://date.nager.at">Nager.Date</a>, currency-api,{' '}
          <a href="https://ru.wikipedia.org">Википедия</a>, flagcdn.com
        </footer>
      </TripsProvider>
    </BrowserRouter>
  )
}
