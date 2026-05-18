import { beforeEach, describe, expect, it, vi } from 'vitest'

const csrfResponse = {
  status: 204,
  statusText: 'No Content',
  headers: {},
  config: {},
  data: null,
}

function jsonResponse(data) {
  return {
    status: 200,
    statusText: 'OK',
    headers: {},
    config: {},
    data,
  }
}

function createAdapter(responses = []) {
  const queue = [...responses]

  return vi.fn((config) => {
    if (queue.length === 0) {
      throw new Error(`Unexpected request: ${config.method?.toUpperCase()} ${config.url}`)
    }

    const next = queue.shift()
    return Promise.resolve(typeof next === 'function' ? next(config) : next)
  })
}

describe('api layer', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('auth functions call contract endpoints and unwrap user DTOs', async () => {
    const { register, login, me, logout } = await import('./auth')
    const user = { id: 1, name: 'Anna Kowalska', email: 'anna@example.com' }
    const adapter = createAdapter([
      csrfResponse,
      jsonResponse({ data: user }),
      csrfResponse,
      jsonResponse({ data: user }),
      jsonResponse({ data: user }),
      csrfResponse,
      { ...csrfResponse, config: {}, data: undefined },
    ])

    await expect(
      register(
        {
          name: 'Anna Kowalska',
          email: 'anna@example.com',
          password: 'password123',
          password_confirmation: 'password123',
        },
        { adapter },
      ),
    ).resolves.toEqual(user)
    await expect(login({ email: 'anna@example.com', password: 'password123' }, { adapter })).resolves.toEqual(
      user,
    )
    await expect(me({ adapter })).resolves.toEqual(user)
    await expect(logout({ adapter })).resolves.toBeUndefined()

    expect(adapter).toHaveBeenNthCalledWith(1, expect.objectContaining({ method: 'get', url: '/sanctum/csrf-cookie' }))
    expect(adapter).toHaveBeenNthCalledWith(2, expect.objectContaining({ method: 'post', url: '/api/register' }))
    expect(adapter).toHaveBeenNthCalledWith(3, expect.objectContaining({ method: 'get', url: '/sanctum/csrf-cookie' }))
    expect(adapter).toHaveBeenNthCalledWith(4, expect.objectContaining({ method: 'post', url: '/api/login' }))
    expect(adapter).toHaveBeenNthCalledWith(5, expect.objectContaining({ method: 'get', url: '/api/me' }))
    expect(adapter).toHaveBeenNthCalledWith(6, expect.objectContaining({ method: 'get', url: '/sanctum/csrf-cookie' }))
    expect(adapter).toHaveBeenNthCalledWith(7, expect.objectContaining({ method: 'post', url: '/api/logout' }))
  })

  it('lists rooms through the public rooms endpoint', async () => {
    const { listRooms } = await import('./rooms')
    const rooms = [
      { id: 1, name: 'Sala Baltic', capacity: 4 },
      { id: 2, name: 'Sala Horizon', capacity: 8 },
    ]
    const adapter = createAdapter([jsonResponse({ data: rooms })])

    await expect(listRooms({}, { adapter })).resolves.toEqual(rooms)

    expect(adapter).toHaveBeenCalledWith(expect.objectContaining({ method: 'get', url: '/api/rooms' }))
  })

  it('bookings functions preserve DTOs and paginated list shape', async () => {
    const { createBooking, listBookings, cancelBooking } = await import('./bookings')
    const booking = {
      id: 10,
      room: { id: 2, name: 'Sala Horizon', capacity: 8 },
      starts_at: '2026-06-01',
      ends_at: '2026-06-02',
      participants_count: 6,
      status: 'confirmed',
      created_at: '2026-05-17T08:00:00Z',
      updated_at: '2026-05-17T08:00:00Z',
    }
    const paginated = {
      data: [booking],
      links: { first: null, last: null, prev: null, next: null },
      meta: { current_page: 1, last_page: 1, per_page: 15, total: 1 },
    }
    const adapter = createAdapter([
      csrfResponse,
      jsonResponse({ data: booking }),
      jsonResponse(paginated),
      csrfResponse,
      jsonResponse({ data: { ...booking, status: 'cancelled' } }),
    ])
    const payload = {
      room_id: 2,
      starts_at: '2026-06-01',
      ends_at: '2026-06-02',
      participants_count: 6,
    }

    await expect(createBooking(payload, { adapter })).resolves.toEqual(booking)
    await expect(listBookings({ page: 2 }, { adapter })).resolves.toEqual(paginated)
    await expect(cancelBooking(10, { adapter })).resolves.toEqual({ ...booking, status: 'cancelled' })

    expect(adapter).toHaveBeenNthCalledWith(1, expect.objectContaining({ method: 'get', url: '/sanctum/csrf-cookie' }))
    expect(adapter).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ method: 'post', url: '/api/bookings', data: JSON.stringify(payload) }),
    )
    expect(adapter).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ method: 'get', url: '/api/bookings', params: { page: 2 } }),
    )
    expect(adapter).toHaveBeenNthCalledWith(4, expect.objectContaining({ method: 'get', url: '/sanctum/csrf-cookie' }))
    expect(adapter).toHaveBeenNthCalledWith(5, expect.objectContaining({ method: 'patch', url: '/api/bookings/10/cancel' }))
  })

  it('rethrows Laravel error responses without reshaping them', async () => {
    const { login } = await import('./auth')
    const { createBooking } = await import('./bookings')
    const validationError = {
      response: {
        status: 422,
        data: {
          message: 'The given data was invalid.',
          errors: { email: ['The email field is required.'] },
        },
      },
    }
    const conflictError = {
      response: {
        status: 409,
        data: {
          message: 'Room is already booked for the selected time range.',
          code: 'BOOKING_TIME_CONFLICT',
          errors: {
            starts_at: ['Room is already booked for the selected time range.'],
            ends_at: ['Room is already booked for the selected time range.'],
          },
        },
      },
    }
    const adapter = vi
      .fn()
      .mockResolvedValueOnce(csrfResponse)
      .mockRejectedValueOnce(validationError)
      .mockResolvedValueOnce(csrfResponse)
      .mockRejectedValueOnce(conflictError)

    await expect(login({ email: '', password: '' }, { adapter })).rejects.toBe(validationError)
    await expect(
      createBooking(
        {
          room_id: 2,
          starts_at: '2026-06-01',
          ends_at: '2026-06-02',
          participants_count: 6,
        },
        { adapter },
      ),
    ).rejects.toBe(conflictError)
  })
})
