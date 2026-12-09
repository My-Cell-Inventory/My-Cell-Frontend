import { useEffect, useState } from 'react'

interface ColombiaDateTime {
  date: string
  time: string
  iso: string
}

function getColombiaDateTime(): ColombiaDateTime {
  const now = new Date()
  const date = new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Bogota',
    weekday: 'long',
    year: 'numeric',
  }).format(now)

  return {
    date: `${date.charAt(0).toLocaleUpperCase('es-CO')}${date.slice(1)}`,
    time: new Intl.DateTimeFormat('es-CO', {
      hour: '2-digit',
      hour12: true,
      minute: '2-digit',
      timeZone: 'America/Bogota',
    }).format(now),
    iso: now.toISOString(),
  }
}

export function useColombiaDateTime(): ColombiaDateTime {
  const [dateTime, setDateTime] = useState(getColombiaDateTime)

  useEffect(() => {
    const interval = window.setInterval(() => {
      setDateTime(getColombiaDateTime())
    }, 30_000)

    return () => window.clearInterval(interval)
  }, [])

  return dateTime
}
