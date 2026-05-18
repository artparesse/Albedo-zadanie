import { translateApiMessage } from './formErrors'

export function canCreateBooking(auth) {
  return Boolean(auth?.isAuthenticated)
}

export function getCapacityLabel(capacity) {
  const lastDigit = capacity % 10
  const lastTwoDigits = capacity % 100
  const noun = lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14) ? 'osoby' : 'osób'

  return capacity === 1 ? '1 osoba' : `${capacity} ${noun}`
}

export function normalizeRooms(rooms = []) {
  return rooms.map((room) => ({
    ...room,
    capacityLabel: getCapacityLabel(room.capacity),
  }))
}

export function buildRoomBookingRoute(roomId) {
  return {
    path: '/bookings/new',
    query: { room_id: String(roomId) },
  }
}

export function buildRoomsErrorState(error) {
  const status = error?.response?.status

  if (status === 422) {
    return {
      severity: 'warn',
      summary: translateApiMessage(error?.response?.data?.message) || 'Nieprawidłowe parametry listy pokoi.',
    }
  }

  return {
    severity: 'error',
    summary: 'Nie udało się pobrać listy pokoi. Spróbuj ponownie za chwilę.',
  }
}
