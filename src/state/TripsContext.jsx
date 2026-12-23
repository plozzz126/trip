/* eslint-disable react/only-export-components */
import { createContext, useContext, useEffect, useMemo, useReducer } from 'react'
import { loadTrips, saveTrips } from '../lib/storage.js'
import { tripsReducer } from '../lib/trip.js'

const TripsContext = createContext(null)

export function TripsProvider({ children }) {
  const [state, dispatch] = useReducer(tripsReducer, undefined, loadTrips)
  useEffect(() => saveTrips(state), [state])
  const value = useMemo(() => ({ trips: state.trips, dispatch }), [state])
  return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
}

export const useTrips = () => useContext(TripsContext)
