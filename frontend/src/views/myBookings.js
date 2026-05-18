import { translateApiMessage } from './formErrors'

export const DEFAULT_BOOKINGS_STATUS_FILTER = 'confirmed'

export const bookingStatusOptions = [
  { label: 'Wszystkie statusy', value: null },
  { label: 'Oczekujące', value: 'pending' },
  { label: 'Potwierdzone', value: 'confirmed' },
  { label: 'Anulowane', value: 'cancelled' },
]

const bookingStatusMeta = {
  pending: {
    label: 'Oczekująca',
    severity: 'warn',
  },
  confirmed: {
    label: 'Potwierdzona',
    severity: 'success',
  },
  cancelled: {
    label: 'Anulowana',
    severity: 'secondary',
  },
}

export function getBookingStatusMeta(status) {
  return (
    bookingStatusMeta[status] || {
      label: status || 'Nieznany',
      severity: 'info',
    }
  )
}

export function canCancelBooking(booking) {
  return booking?.status !== 'cancelled'
}

export function bookingMatchesStatusFilter(booking, status) {
  return !status || booking?.status === status
}

export function buildBookingsQuery({ page = 1, perPage = 15, status = null, sort = 'starts_at', direction = 'asc' } = {}) {
  const query = {
    page,
    per_page: perPage,
    sort,
    direction,
  }

  if (status) {
    query.status = status
  }

  return query
}

export function normalizeBookingsResponse(response = {}) {
  return {
    data: Array.isArray(response.data) ? response.data : [],
    links: response.links || {
      first: null,
      last: null,
      prev: null,
      next: null,
    },
    meta: {
      current_page: response.meta?.current_page ?? 1,
      from: response.meta?.from ?? null,
      last_page: response.meta?.last_page ?? 1,
      per_page: response.meta?.per_page ?? 15,
      to: response.meta?.to ?? null,
      total: response.meta?.total ?? 0,
    },
  }
}

export function replaceBooking(bookings = [], updatedBooking) {
  return bookings.map((booking) => (booking.id === updatedBooking.id ? updatedBooking : booking))
}

export function formatBookingDate(value) {
  if (!value) {
    return '-'
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)

    return new Intl.DateTimeFormat('pl-PL', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(year, month - 1, day))
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '-'
  }

  return new Intl.DateTimeFormat('pl-PL', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function buildBookingsErrorState(error) {
  const status = error?.response?.status
  const message = error?.response?.data?.message

  if (status === 401) {
    return {
      severity: 'warn',
      summary: 'Sesja wygasła. Zaloguj się ponownie.',
    }
  }

  if (status === 422) {
    return {
      severity: 'warn',
      summary: translateApiMessage(message) || 'Nieprawidłowe parametry listy rezerwacji.',
    }
  }

  if (status === 419) {
    return {
      severity: 'warn',
      summary: 'Sesja formularza wygasła. Odśwież stronę i spróbuj ponownie.',
    }
  }

  return {
    severity: 'error',
    summary: translateApiMessage(message) || 'Nie udało się pobrać rezerwacji. Spróbuj ponownie za chwilę.',
  }
}

export function getCancelErrorMessage(error) {
  const status = error?.response?.status
  const message = error?.response?.data?.message

  if (status === 404) {
    return 'Rezerwacja nie istnieje albo nie należy do aktualnego użytkownika.'
  }

  if (status === 401) {
    return 'Sesja wygasła. Zaloguj się ponownie.'
  }

  if (status === 419) {
    return 'Sesja formularza wygasła. Spróbuj ponownie.'
  }

  if (status === 429) {
    return 'Za dużo prób. Spróbuj ponownie za chwilę.'
  }

  return translateApiMessage(message) || 'Nie udało się anulować rezerwacji. Spróbuj ponownie.'
}
