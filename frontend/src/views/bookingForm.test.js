import { describe, expect, it } from 'vitest'
import {
  buildBookingErrorState,
  buildBookingPayload,
  createBookingForm,
  getInitialRoomId,
  validateBookingForm,
} from './bookingForm'

describe('booking form helpers', () => {
  it('creates a booking payload with stay dates and no owner or system fields', () => {
    const payload = buildBookingPayload({
      room_id: 3,
      starts_at: new Date('2026-06-01T10:00:00.000Z'),
      ends_at: new Date('2026-06-02T11:30:00.000Z'),
      participants_count: 4,
      user_id: 9,
      status: 'confirmed',
      created_at: '2026-05-16T12:00:00Z',
      updated_at: '2026-05-16T12:00:00Z',
    })

    expect(payload).toEqual({
      room_id: 3,
      starts_at: '2026-06-01',
      ends_at: '2026-06-02',
      participants_count: 4,
    })
  })

  it('validates required booking fields before submit', () => {
    expect(validateBookingForm(createBookingForm())).toEqual({
      room_id: 'Wybierz pokój.',
      starts_at: 'Wybierz początek rezerwacji.',
      ends_at: 'Wybierz koniec rezerwacji.',
      participants_count: 'Podaj liczbę uczestników.',
    })
  })

  it('validates date order and room capacity locally', () => {
    const rooms = [{ id: 1, name: 'Small Meeting Room', capacity: 4 }]
    const form = {
      room_id: 1,
      starts_at: new Date('2026-06-01T12:00:00.000Z'),
      ends_at: new Date('2026-06-01T11:00:00.000Z'),
      participants_count: 5,
    }

    expect(validateBookingForm(form, rooms)).toEqual({
      ends_at: 'Koniec rezerwacji musi być po początku.',
      participants_count: 'Liczba uczestników nie może przekraczać pojemności pokoju.',
    })
  })

  it('keeps an over-capacity participant count as a visible validation error', () => {
    const rooms = [{ id: 2, name: 'Focus Room', capacity: 2 }]
    const form = {
      room_id: 2,
      starts_at: new Date('2026-06-01T12:00:00.000Z'),
      ends_at: new Date('2026-06-02T12:00:00.000Z'),
      participants_count: 5,
    }

    expect(validateBookingForm(form, rooms)).toMatchObject({
      participants_count: 'Liczba uczestników nie może przekraczać pojemności pokoju.',
    })
    expect(form.participants_count).toBe(5)
  })

  it('selects the initial room from a valid room query value', () => {
    const rooms = [
      { id: 1, name: 'Small Meeting Room', capacity: 4 },
      { id: 3, name: 'Board Room', capacity: 10 },
    ]

    expect(getInitialRoomId('3', rooms)).toBe(3)
    expect(getInitialRoomId('999', rooms)).toBeNull()
    expect(getInitialRoomId(['3'], rooms)).toBeNull()
    expect(getInitialRoomId('room-3', rooms)).toBeNull()
  })

  it('maps Laravel validation errors and booking conflicts to field messages', () => {
    expect(
      buildBookingErrorState({
        response: {
          status: 422,
          data: {
            errors: {
              participants_count: ['The participants count must not be greater than room capacity.'],
            },
          },
        },
      }),
    ).toEqual({
      summary: 'Popraw błędy w formularzu.',
      fieldErrors: {
        participants_count: 'Liczba uczestników nie może przekraczać pojemności pokoju.',
      },
    })

    expect(
      buildBookingErrorState({
        response: {
          status: 409,
          data: {
            message: 'Room is already booked for the selected time range.',
            errors: {
              starts_at: ['Room is already booked for the selected time range.'],
              ends_at: ['Room is already booked for the selected time range.'],
            },
          },
        },
      }),
    ).toEqual({
      summary: 'Pokój jest już zarezerwowany w wybranym terminie.',
      fieldErrors: {
        starts_at: 'Pokój jest już zarezerwowany w wybranym terminie.',
        ends_at: 'Pokój jest już zarezerwowany w wybranym terminie.',
      },
    })
  })
})
