import { AxiosError } from 'axios'
import { installApiAdapter } from '../api/client'

const enabledValue = 'true'
const isoNow = '2026-05-17T12:00:00Z'
const conflictMessage = 'Room is already booked for the selected time range.'

const user = {
  id: 1,
  name: 'Anna Kowalska',
  email: 'anna@example.com',
}

const rooms = [
  { id: 1, name: 'Small Meeting Room', capacity: 4 },
  { id: 2, name: 'Conference Room', capacity: 12 },
  { id: 3, name: 'Workshop Room', capacity: 20 },
]

const state = {
  installed: false,
  authenticated: false,
  currentUser: user,
  nextBookingId: 13,
  bookings: [
    {
      id: 10,
      room: rooms[0],
      starts_at: '2026-06-02',
      ends_at: '2026-06-03',
      participants_count: 3,
      status: 'confirmed',
      created_at: '2026-05-16T12:00:00Z',
      updated_at: '2026-05-16T12:00:00Z',
    },
    {
      id: 11,
      room: rooms[1],
      starts_at: '2026-06-03',
      ends_at: '2026-06-04',
      participants_count: 6,
      status: 'cancelled',
      created_at: '2026-05-16T13:00:00Z',
      updated_at: '2026-05-16T14:00:00Z',
    },
    {
      id: 12,
      room: rooms[2],
      starts_at: '2026-06-04',
      ends_at: '2026-06-05',
      participants_count: 10,
      status: 'pending',
      created_at: '2026-05-16T15:00:00Z',
      updated_at: '2026-05-16T15:00:00Z',
    },
  ],
}

function parsePayload(config) {
  if (!config.data) {
    return {}
  }

  if (typeof config.data === 'string') {
    return JSON.parse(config.data)
  }

  return config.data
}

function ok(config, data, status = 200, statusText = 'OK') {
  return Promise.resolve({
    status,
    statusText,
    headers: {},
    config,
    data,
  })
}

function noContent(config) {
  return ok(config, undefined, 204, 'No Content')
}

function fail(config, status, data, statusText = 'Error') {
  const response = {
    status,
    statusText,
    headers: {},
    config,
    data,
  }

  return Promise.reject(new AxiosError(data?.message || statusText, undefined, config, undefined, response))
}

function validationError(config, errors) {
  return fail(config, 422, {
    message: 'The given data was invalid.',
    errors,
  }, 'Unprocessable Content')
}

function rateLimitError(config) {
  return fail(config, 429, { message: 'Too many attempts. Please try again later.' }, 'Too Many Requests')
}

function csrfMismatchError(config) {
  return fail(config, 419, { message: 'CSRF token mismatch.' }, 'Page Expired')
}

function requireAuth(config) {
  if (!state.authenticated) {
    return fail(config, 401, { message: 'Unauthenticated.' }, 'Unauthorized')
  }

  return null
}

function roomById(id) {
  return rooms.find((room) => room.id === Number(id)) || null
}

function isIntegerLike(value) {
  return Number.isInteger(value) || (typeof value === 'string' && /^\d+$/.test(value))
}

function isStayDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)

  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

function validateAllowedValue(errors, key, value, allowedValues) {
  if (value !== undefined && !allowedValues.includes(value)) {
    errors[key] = [`The selected ${key.replace('_', ' ')} is invalid.`]
  }
}

function validatePositiveInteger(errors, key, value, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value === undefined) {
    return
  }

  const numberValue = Number(value)

  if (!isIntegerLike(value) || numberValue < min || numberValue > max) {
    errors[key] = [`The ${key.replace('_', ' ')} field is invalid.`]
  }
}

function validateRoomsQuery(config) {
  const errors = {}

  validateAllowedValue(errors, 'sort', config.params?.sort, ['id', 'name'])
  validateAllowedValue(errors, 'direction', config.params?.direction, ['asc', 'desc'])

  return errors
}

function validateBookingsQuery(config) {
  const errors = {}

  validateAllowedValue(errors, 'status', config.params?.status, ['pending', 'confirmed', 'cancelled'])
  validateAllowedValue(errors, 'sort', config.params?.sort, ['starts_at', 'created_at'])
  validateAllowedValue(errors, 'direction', config.params?.direction, ['asc', 'desc'])
  validatePositiveInteger(errors, 'page', config.params?.page)
  validatePositiveInteger(errors, 'per_page', config.params?.per_page, { min: 1, max: 100 })

  return errors
}

function hasOverlap(roomId, startsAt, endsAt) {
  return state.bookings.some((booking) => {
    if (booking.room.id !== Number(roomId) || booking.status === 'cancelled') {
      return false
    }

    return booking.starts_at < endsAt && booking.ends_at > startsAt
  })
}

function paginateBookings(config) {
  const page = Number(config.params?.page || 1)
  const perPage = Number(config.params?.per_page || 15)
  const status = config.params?.status || null
  const filtered = status ? state.bookings.filter((booking) => booking.status === status) : [...state.bookings]
  const total = filtered.length
  const lastPage = Math.max(1, Math.ceil(total / perPage))
  const currentPage = Math.min(Math.max(page, 1), lastPage)
  const start = (currentPage - 1) * perPage
  const data = filtered.slice(start, start + perPage)
  const baseUrl = 'http://localhost:8000/api/bookings'

  return {
    data,
    links: {
      first: `${baseUrl}?page=1`,
      last: `${baseUrl}?page=${lastPage}`,
      prev: currentPage > 1 ? `${baseUrl}?page=${currentPage - 1}` : null,
      next: currentPage < lastPage ? `${baseUrl}?page=${currentPage + 1}` : null,
    },
    meta: {
      current_page: currentPage,
      from: total === 0 ? null : start + 1,
      last_page: lastPage,
      per_page: perPage,
      to: total === 0 ? null : start + data.length,
      total,
    },
  }
}

function createBooking(config) {
  const authFailure = requireAuth(config)

  if (authFailure) {
    return authFailure
  }

  const payload = parsePayload(config)
  const errors = {}
  const room = roomById(payload.room_id)

  ;['user_id', 'status', 'created_at', 'updated_at'].forEach((field) => {
    if (payload[field] !== undefined) {
      errors[field] = [`The ${field.replace('_', ' ')} field is prohibited.`]
    }
  })

  if (payload.room_id === undefined || payload.room_id === null || payload.room_id === '') {
    errors.room_id = ['The room id field is required.']
  } else if (!isIntegerLike(payload.room_id) || !room) {
    errors.room_id = ['The selected room id is invalid.']
  }

  if (!payload.starts_at) {
    errors.starts_at = ['The starts at field is required.']
  } else if (!isStayDate(payload.starts_at)) {
    errors.starts_at = ['The starts at field must be a valid date in YYYY-MM-DD format.']
  } else if (payload.starts_at < isoNow.slice(0, 10)) {
    errors.starts_at = ['The starts at field must not be in the past.']
  }

  if (!payload.ends_at) {
    errors.ends_at = ['The ends at field is required.']
  } else if (!isStayDate(payload.ends_at)) {
    errors.ends_at = ['The ends at field must be a valid date in YYYY-MM-DD format.']
  }

  const participantsCount = Number(payload.participants_count)

  if (!isIntegerLike(payload.participants_count) || participantsCount < 1) {
    errors.participants_count = ['The participants count field must be at least 1.']
  } else if (room && participantsCount > room.capacity) {
    errors.participants_count = ['The participants count must not be greater than room capacity.']
  }

  if (
    isStayDate(payload.starts_at) &&
    isStayDate(payload.ends_at) &&
    payload.ends_at <= payload.starts_at
  ) {
    errors.ends_at = ['The ends at field must be a date after starts at.']
  }

  if (Object.keys(errors).length > 0) {
    return validationError(config, errors)
  }

  const startsAt = payload.starts_at
  const endsAt = payload.ends_at

  if (hasOverlap(payload.room_id, startsAt, endsAt)) {
    return fail(config, 409, {
      message: conflictMessage,
      code: 'BOOKING_TIME_CONFLICT',
      errors: {
        starts_at: [conflictMessage],
        ends_at: [conflictMessage],
      },
    }, 'Conflict')
  }

  const booking = {
    id: state.nextBookingId,
    room,
    starts_at: startsAt,
    ends_at: endsAt,
    participants_count: participantsCount,
    status: 'confirmed',
    created_at: isoNow,
    updated_at: isoNow,
  }

  state.nextBookingId += 1
  state.bookings.unshift(booking)

  return ok(config, { data: booking }, 201, 'Created')
}

function routeRequest(config) {
  const method = config.method?.toLowerCase()
  const url = config.url

  if (method === 'get' && url === '/sanctum/csrf-cookie') {
    return noContent(config)
  }

  if (method === 'post' && url === '/api/login') {
    const payload = parsePayload(config)
    const errors = {}

    if (!payload.email) {
      errors.email = ['The email field is required.']
    }

    if (!payload.password) {
      errors.password = ['The password field is required.']
    }

    if (Object.keys(errors).length > 0) {
      return validationError(config, errors)
    }

    if (payload.email === 'csrf@example.com') {
      return csrfMismatchError(config)
    }

    if (payload.email === 'limit@example.com') {
      return rateLimitError(config)
    }

    if (payload.email !== user.email || payload.password !== 'password123') {
      return fail(config, 401, { message: 'Invalid credentials.' }, 'Unauthorized')
    }

    state.authenticated = true
    state.currentUser = user

    return ok(config, { data: user })
  }

  if (method === 'post' && url === '/api/register') {
    const payload = parsePayload(config)
    const errors = {}

    if (!payload.name) {
      errors.name = ['The name field is required.']
    }

    if (!payload.email) {
      errors.email = ['The email field is required.']
    } else if (payload.email === user.email) {
      errors.email = ['The email has already been taken.']
    }

    if (!payload.password) {
      errors.password = ['The password field is required.']
    }

    if (payload.password !== payload.password_confirmation) {
      errors.password = ['The password field confirmation does not match.']
    }

    if (Object.keys(errors).length > 0) {
      return validationError(config, errors)
    }

    if (payload.email === 'csrf@example.com') {
      return csrfMismatchError(config)
    }

    if (payload.email === 'limit@example.com') {
      return rateLimitError(config)
    }

    const registeredUser = { id: 2, name: payload.name, email: payload.email }

    state.authenticated = true
    state.currentUser = registeredUser

    return ok(config, { data: registeredUser }, 201, 'Created')
  }

  if (method === 'post' && url === '/api/logout') {
    const authFailure = requireAuth(config)

    if (authFailure) {
      return authFailure
    }

    state.authenticated = false
    state.currentUser = user

    return noContent(config)
  }

  if (method === 'get' && url === '/api/me') {
    const authFailure = requireAuth(config)

    if (authFailure) {
      return authFailure
    }

    return ok(config, { data: state.currentUser })
  }

  if (method === 'get' && url === '/api/rooms') {
    const errors = validateRoomsQuery(config)

    if (Object.keys(errors).length > 0) {
      return validationError(config, errors)
    }

    const sortedRooms = [...rooms]
    const sort = config.params?.sort || 'id'
    const direction = config.params?.direction || 'asc'
    sortedRooms.sort((a, b) => {
      const result = a[sort] > b[sort] ? 1 : a[sort] < b[sort] ? -1 : 0
      return direction === 'desc' ? -result : result
    })

    return ok(config, { data: sortedRooms })
  }

  if (method === 'post' && url === '/api/bookings') {
    return createBooking(config)
  }

  if (method === 'get' && url === '/api/bookings') {
    const authFailure = requireAuth(config)

    if (authFailure) {
      return authFailure
    }

    const errors = validateBookingsQuery(config)

    if (Object.keys(errors).length > 0) {
      return validationError(config, errors)
    }

    return ok(config, paginateBookings(config))
  }

  const cancelMatch = url?.match(/^\/api\/bookings\/(\d+)\/cancel$/)

  if (method === 'patch' && cancelMatch) {
    const authFailure = requireAuth(config)

    if (authFailure) {
      return authFailure
    }

    const bookingId = Number(cancelMatch[1])

    if (bookingId === 419) {
      return csrfMismatchError(config)
    }

    if (bookingId === 429) {
      return rateLimitError(config)
    }

    const booking = state.bookings.find((item) => item.id === bookingId)

    if (!booking) {
      return fail(config, 404, { message: 'Not found.' }, 'Not Found')
    }

    booking.status = 'cancelled'
    booking.updated_at = isoNow

    return ok(config, { data: booking })
  }

  return fail(config, 500, { message: `Unhandled mock route: ${method?.toUpperCase()} ${url}` })
}

export async function maybeInstallApiMocks() {
  if (!import.meta.env.DEV || import.meta.env.VITE_API_MOCKS !== enabledValue) {
    return false
  }

  if (!state.installed) {
    installApiAdapter((config) => routeRequest(config))
    state.installed = true
  }

  return true
}
