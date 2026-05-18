import { api, ensureCsrfCookie } from './client'

function unwrapData(response) {
  return response.data.data
}

export async function createBooking(payload, config = {}) {
  await ensureCsrfCookie(config)
  const response = await api.post('/api/bookings', payload, config)

  return unwrapData(response)
}

export async function listBookings(params = {}, config = {}) {
  const response = await api.get('/api/bookings', {
    ...config,
    params,
  })

  return response.data
}

export async function cancelBooking(id, config = {}) {
  await ensureCsrfCookie(config)
  const response = await api.patch(`/api/bookings/${id}/cancel`, undefined, config)

  return unwrapData(response)
}
