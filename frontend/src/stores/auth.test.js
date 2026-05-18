import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { notifyApiError } from '../api/client'
import { login, logout, me, register } from '../api/auth'

vi.mock('../api/auth', () => ({
  login: vi.fn(),
  logout: vi.fn(),
  me: vi.fn(),
  register: vi.fn(),
}))

describe('auth store', () => {
  let unregisterHandlers

  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    unregisterHandlers = null
  })

  afterEach(() => {
    unregisterHandlers?.()
    vi.unstubAllGlobals()
  })

  it('starts without an authenticated user or token state', async () => {
    const { useAuthStore } = await import('./auth')
    const auth = useAuthStore()

    expect(auth.user).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.isBootstrapped).toBe(false)
    expect(auth.loading).toBe(false)
    expect(auth).not.toHaveProperty('token')
  })

  it('does not read or write browser token storage', async () => {
    const localStorageMock = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    }
    const sessionStorageMock = {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    }
    vi.stubGlobal('localStorage', localStorageMock)
    vi.stubGlobal('sessionStorage', sessionStorageMock)
    const { useAuthStore } = await import('./auth')
    const auth = useAuthStore()

    auth.clearUser()

    expect(localStorageMock.getItem).not.toHaveBeenCalled()
    expect(localStorageMock.setItem).not.toHaveBeenCalled()
    expect(localStorageMock.removeItem).not.toHaveBeenCalled()
    expect(sessionStorageMock.getItem).not.toHaveBeenCalled()
    expect(sessionStorageMock.setItem).not.toHaveBeenCalled()
    expect(sessionStorageMock.removeItem).not.toHaveBeenCalled()
  })

  it('bootstraps an existing session through GET /api/me', async () => {
    const user = { id: 1, name: 'Anna Kowalska', email: 'anna@example.com' }
    me.mockResolvedValue(user)
    const { useAuthStore } = await import('./auth')
    const auth = useAuthStore()

    await expect(auth.bootstrap()).resolves.toEqual(user)

    expect(me).toHaveBeenCalledTimes(1)
    expect(auth.user).toEqual(user)
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.isBootstrapped).toBe(true)
    expect(auth.loading).toBe(false)
  })

  it('treats a 401 bootstrap response as a missing session', async () => {
    me.mockRejectedValue({ response: { status: 401, data: { message: 'Unauthenticated.' } } })
    const { useAuthStore } = await import('./auth')
    const auth = useAuthStore()

    await expect(auth.bootstrap()).resolves.toBeNull()

    expect(auth.user).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.isBootstrapped).toBe(true)
    expect(auth.loading).toBe(false)
  })

  it('rethrows non-401 bootstrap failures and keeps state consistent', async () => {
    const serverError = { response: { status: 500, data: { message: 'Server error.' } } }
    me.mockRejectedValue(serverError)
    const { useAuthStore } = await import('./auth')
    const auth = useAuthStore()

    await expect(auth.bootstrap()).rejects.toBe(serverError)

    expect(auth.user).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.isBootstrapped).toBe(true)
    expect(auth.loading).toBe(false)
  })

  it('sets the authenticated user after login and register', async () => {
    const loginUser = { id: 1, name: 'Anna Kowalska', email: 'anna@example.com' }
    const registerUser = { id: 2, name: 'Piotr Nowak', email: 'piotr@example.com' }
    login.mockResolvedValue(loginUser)
    register.mockResolvedValue(registerUser)
    const { useAuthStore } = await import('./auth')
    const auth = useAuthStore()

    await expect(auth.login({ email: 'anna@example.com', password: 'password123' })).resolves.toEqual(loginUser)
    await expect(
      auth.register({
        name: 'Piotr Nowak',
        email: 'piotr@example.com',
        password: 'password123',
        password_confirmation: 'password123',
      }),
    ).resolves.toEqual(registerUser)

    expect(auth.user).toEqual(registerUser)
    expect(auth.isAuthenticated).toBe(true)
    expect(auth.isBootstrapped).toBe(true)
  })

  it('propagates auth action failures and resets loading', async () => {
    const validationError = {
      response: {
        status: 422,
        data: {
          message: 'The given data was invalid.',
          errors: { email: ['The email field is required.'] },
        },
      },
    }
    login.mockRejectedValue(validationError)
    const { useAuthStore } = await import('./auth')
    const auth = useAuthStore()

    await expect(auth.login({ email: '', password: '' })).rejects.toBe(validationError)

    expect(auth.user).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.loading).toBe(false)
  })

  it('clears local auth state after logout and global 401 responses', async () => {
    const user = { id: 1, name: 'Anna Kowalska', email: 'anna@example.com' }
    login.mockResolvedValue(user)
    logout.mockResolvedValue()
    const { registerAuthApiHandlers, useAuthStore } = await import('./auth')
    const pinia = createPinia()
    setActivePinia(pinia)
    unregisterHandlers = registerAuthApiHandlers(pinia)
    const auth = useAuthStore()

    await auth.login({ email: 'anna@example.com', password: 'password123' })
    await auth.logout()

    expect(logout).toHaveBeenCalledTimes(1)
    expect(auth.user).toBeNull()
    expect(auth.isAuthenticated).toBe(false)

    await auth.login({ email: 'anna@example.com', password: 'password123' })
    notifyApiError({ response: { status: 401 } })

    expect(auth.user).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
  })

  it('redirects protected routes to auth after global 401 responses', async () => {
    const user = { id: 1, name: 'Anna Kowalska', email: 'anna@example.com' }
    const router = {
      currentRoute: {
        value: {
          fullPath: '/bookings',
          meta: { requiresAuth: true },
        },
      },
      push: vi.fn().mockResolvedValue(),
    }
    login.mockResolvedValue(user)
    const { registerAuthApiHandlers, useAuthStore } = await import('./auth')
    const pinia = createPinia()
    setActivePinia(pinia)
    unregisterHandlers = registerAuthApiHandlers(pinia, router)
    const auth = useAuthStore()

    await auth.login({ email: 'anna@example.com', password: 'password123' })
    notifyApiError({ response: { status: 401 } })
    await Promise.resolve()

    expect(auth.user).toBeNull()
    expect(router.push).toHaveBeenCalledWith({
      path: '/auth',
      query: { redirect: '/bookings' },
    })
  })

  it('clears local auth state when logout returns 401', async () => {
    const user = { id: 1, name: 'Anna Kowalska', email: 'anna@example.com' }
    login.mockResolvedValue(user)
    logout.mockRejectedValue({ response: { status: 401, data: { message: 'Unauthenticated.' } } })
    const { useAuthStore } = await import('./auth')
    const auth = useAuthStore()

    await auth.login({ email: 'anna@example.com', password: 'password123' })
    await expect(auth.logout()).resolves.toBeUndefined()

    expect(auth.user).toBeNull()
    expect(auth.isAuthenticated).toBe(false)
    expect(auth.isBootstrapped).toBe(true)
    expect(auth.loading).toBe(false)
  })
})
