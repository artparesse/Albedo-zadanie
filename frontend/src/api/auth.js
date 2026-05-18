import { api, ensureCsrfCookie } from './client'

function unwrapData(response) {
  return response.data.data
}

export async function csrf(config = {}) {
  await ensureCsrfCookie(config)
}

export async function register(payload, config = {}) {
  await csrf(config)
  const response = await api.post('/api/register', payload, config)

  return unwrapData(response)
}

export async function login(payload, config = {}) {
  await csrf(config)
  const response = await api.post('/api/login', payload, config)

  return unwrapData(response)
}

export async function logout(config = {}) {
  await csrf(config)
  await api.post('/api/logout', undefined, config)
}

export async function me(config = {}) {
  const response = await api.get('/api/me', config)

  return unwrapData(response)
}
