import { BOOKING_ERROR_FIELDS, mapFieldErrors, translateApiMessage } from './formErrors'

export function createBookingForm() {
  return {
    room_id: null,
    starts_at: null,
    ends_at: null,
    participants_count: null,
  }
}

export function isValidDate(value) {
  return value instanceof Date && !Number.isNaN(value.getTime())
}

export function findSelectedRoom(rooms = [], roomId) {
  return rooms.find((room) => room.id === roomId) || null
}

export function getInitialRoomId(queryRoomId, rooms = []) {
  if (Array.isArray(queryRoomId) || queryRoomId === undefined || queryRoomId === null || queryRoomId === '') {
    return null
  }

  const roomId = Number(queryRoomId)

  if (!Number.isInteger(roomId)) {
    return null
  }

  return findSelectedRoom(rooms, roomId) ? roomId : null
}

export function formatBookingStayDate(value) {
  if (!isValidDate(value)) {
    throw new TypeError('Booking dates must be valid Date instances.')
  }

  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

export function validateBookingForm(form, rooms = []) {
  const errors = {}
  const selectedRoom = findSelectedRoom(rooms, form.room_id)

  if (!form.room_id) {
    errors.room_id = 'Wybierz pokój.'
  }

  if (!isValidDate(form.starts_at)) {
    errors.starts_at = 'Wybierz początek rezerwacji.'
  }

  if (!isValidDate(form.ends_at)) {
    errors.ends_at = 'Wybierz koniec rezerwacji.'
  }

  if (isValidDate(form.starts_at) && isValidDate(form.ends_at) && form.ends_at <= form.starts_at) {
    errors.ends_at = 'Koniec rezerwacji musi być po początku.'
  }

  if (!Number.isInteger(form.participants_count)) {
    errors.participants_count = 'Podaj liczbę uczestników.'
  } else if (form.participants_count < 1) {
    errors.participants_count = 'Liczba uczestników musi być większa od zera.'
  } else if (selectedRoom && form.participants_count > selectedRoom.capacity) {
    errors.participants_count = 'Liczba uczestników nie może przekraczać pojemności pokoju.'
  }

  return errors
}

export function buildBookingPayload(form) {
  if (!isValidDate(form.starts_at) || !isValidDate(form.ends_at)) {
    throw new TypeError('Booking dates must be valid Date instances.')
  }

  return {
    room_id: form.room_id,
    starts_at: formatBookingStayDate(form.starts_at),
    ends_at: formatBookingStayDate(form.ends_at),
    participants_count: form.participants_count,
  }
}

export function buildBookingErrorState(error) {
  const status = error?.response?.status
  const data = error?.response?.data ?? {}

  if (status === 422 && data.errors) {
    return {
      summary: 'Popraw błędy w formularzu.',
      fieldErrors: mapFieldErrors(data.errors, BOOKING_ERROR_FIELDS),
    }
  }

  if (status === 409) {
    return {
      summary: translateApiMessage(data.message) || 'Pokój jest już zarezerwowany w wybranym terminie.',
      fieldErrors: mapFieldErrors(data.errors, BOOKING_ERROR_FIELDS),
    }
  }

  if (status === 419) {
    return {
      summary: 'Sesja formularza wygasła. Spróbuj ponownie.',
      fieldErrors: {},
    }
  }

  if (status === 429) {
    return {
      summary: 'Za dużo prób. Spróbuj ponownie za chwilę.',
      fieldErrors: {},
    }
  }

  return {
    summary: translateApiMessage(data.message) || 'Nie udało się utworzyć rezerwacji. Spróbuj ponownie.',
    fieldErrors: {},
  }
}
