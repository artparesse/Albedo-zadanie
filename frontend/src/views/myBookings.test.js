import { describe, expect, it } from 'vitest'
import {
  bookingMatchesStatusFilter,
  DEFAULT_BOOKINGS_STATUS_FILTER,
  buildBookingsErrorState,
  buildBookingsQuery,
  canCancelBooking,
  formatBookingDate,
  getBookingStatusMeta,
  getCancelErrorMessage,
  normalizeBookingsResponse,
  replaceBooking,
} from './myBookings'

describe('my bookings helpers', () => {
  it('uses confirmed bookings as the default status filter', () => {
    expect(DEFAULT_BOOKINGS_STATUS_FILTER).toBe('confirmed')
    expect(buildBookingsQuery({ status: DEFAULT_BOOKINGS_STATUS_FILTER })).toMatchObject({
      status: 'confirmed',
    })
  })

  it('builds contract-safe query params and omits all-status filter', () => {
    expect(buildBookingsQuery({ page: 2, perPage: 25, status: null })).toEqual({
      page: 2,
      per_page: 25,
      sort: 'starts_at',
      direction: 'asc',
    })

    expect(buildBookingsQuery({ status: 'confirmed' })).toEqual({
      page: 1,
      per_page: 15,
      sort: 'starts_at',
      direction: 'asc',
      status: 'confirmed',
    })
  })

  it('normalizes paginated booking responses without unwrapping list envelope', () => {
    const booking = {
      id: 10,
      room: { id: 1, name: 'Small Meeting Room', capacity: 4 },
      starts_at: '2026-06-01',
      ends_at: '2026-06-02',
      participants_count: 3,
      status: 'confirmed',
      created_at: '2026-05-16T12:00:00Z',
      updated_at: '2026-05-16T12:00:00Z',
    }

    expect(
      normalizeBookingsResponse({
        data: [booking],
        links: { first: 'first', last: 'last', prev: null, next: 'next' },
        meta: { current_page: 1, from: 1, last_page: 3, per_page: 15, to: 1, total: 31 },
      }),
    ).toEqual({
      data: [booking],
      links: { first: 'first', last: 'last', prev: null, next: 'next' },
      meta: { current_page: 1, from: 1, last_page: 3, per_page: 15, to: 1, total: 31 },
    })
  })

  it('maps booking statuses to PrimeVue tag metadata and cancelability', () => {
    expect(getBookingStatusMeta('pending')).toEqual({ label: 'Oczekująca', severity: 'warn' })
    expect(getBookingStatusMeta('confirmed')).toEqual({ label: 'Potwierdzona', severity: 'success' })
    expect(getBookingStatusMeta('cancelled')).toEqual({ label: 'Anulowana', severity: 'secondary' })
    expect(canCancelBooking({ status: 'confirmed' })).toBe(true)
    expect(canCancelBooking({ status: 'cancelled' })).toBe(false)
  })

  it('keeps successful cancel updates consistent with active filters', () => {
    const bookings = [
      { id: 10, status: 'confirmed' },
      { id: 11, status: 'pending' },
    ]
    const cancelled = { id: 10, status: 'cancelled' }

    expect(replaceBooking(bookings, cancelled)).toEqual([cancelled, { id: 11, status: 'pending' }])
    expect(bookingMatchesStatusFilter(cancelled, null)).toBe(true)
    expect(bookingMatchesStatusFilter(cancelled, 'confirmed')).toBe(false)
    expect(bookingMatchesStatusFilter(cancelled, 'cancelled')).toBe(true)
  })

  it('formats booking dates for display and tolerates invalid values', () => {
    expect(formatBookingDate('')).toBe('-')
    expect(formatBookingDate('not-a-date')).toBe('-')
    expect(formatBookingDate('2026-06-01')).toBe('01.06.2026')
  })

  it('maps list and cancel API failures to user-facing messages', () => {
    expect(buildBookingsErrorState({ response: { status: 422, data: { message: 'Invalid status.' } } })).toEqual({
      severity: 'warn',
      summary: 'Wybrany status jest nieprawidłowy.',
    })
    expect(buildBookingsErrorState({ response: { status: 401 } })).toEqual({
      severity: 'warn',
      summary: 'Sesja wygasła. Zaloguj się ponownie.',
    })
    expect(getCancelErrorMessage({ response: { status: 404 } })).toBe(
      'Rezerwacja nie istnieje albo nie należy do aktualnego użytkownika.',
    )
    expect(getCancelErrorMessage({ response: { status: 429 } })).toBe('Za dużo prób. Spróbuj ponownie za chwilę.')
  })
})
