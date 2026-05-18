import { describe, expect, it, vi } from 'vitest'
import { createAuthGuard, getSafeRedirectPath, routes } from './index'

function makeAuthStore(overrides = {}) {
  return {
    bootstrap: vi.fn().mockResolvedValue(null),
    clearUser: vi.fn(),
    isAuthenticated: false,
    isBootstrapped: true,
    ...overrides,
  }
}

describe('router configuration', () => {
  it('defines the required application routes with auth metadata', () => {
    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '/', redirect: '/rooms' }),
        expect.objectContaining({ path: '/auth', name: 'auth', meta: { guestOnly: true } }),
        expect.objectContaining({ path: '/rooms', name: 'rooms', meta: { public: true } }),
        expect.objectContaining({
          path: '/bookings/new',
          name: 'booking-create',
          meta: { requiresAuth: true },
        }),
        expect.objectContaining({
          path: '/bookings',
          name: 'bookings',
          meta: { requiresAuth: true },
        }),
      ]),
    )
  })
})

describe('auth route guard', () => {
  it('allows public rooms route while starting background auth bootstrap', async () => {
    const auth = makeAuthStore({ isBootstrapped: false })
    const guard = createAuthGuard(auth)

    await expect(guard({ path: '/rooms', meta: { public: true }, query: {} })).resolves.toBe(true)

    expect(auth.bootstrap).toHaveBeenCalledTimes(1)
  })

  it('does not repeat background bootstrap for public routes after auth is bootstrapped', async () => {
    const auth = makeAuthStore({ isBootstrapped: true })
    const guard = createAuthGuard(auth)

    await expect(guard({ path: '/rooms', meta: { public: true }, query: {} })).resolves.toBe(true)

    expect(auth.bootstrap).not.toHaveBeenCalled()
  })

  it('bootstraps before protected route decisions and redirects guests to auth', async () => {
    const auth = makeAuthStore({ isBootstrapped: false })
    const guard = createAuthGuard(auth)

    await expect(
      guard({ path: '/bookings/new', fullPath: '/bookings/new', meta: { requiresAuth: true }, query: {} }),
    ).resolves.toEqual({ path: '/auth', query: { redirect: '/bookings/new' } })

    expect(auth.bootstrap).toHaveBeenCalledTimes(1)
  })

  it('allows authenticated users into protected routes', async () => {
    const auth = makeAuthStore({ isAuthenticated: true })
    const guard = createAuthGuard(auth)

    await expect(
      guard({ path: '/bookings', fullPath: '/bookings', meta: { requiresAuth: true }, query: {} }),
    ).resolves.toBe(true)
  })

  it('redirects authenticated users away from auth route', async () => {
    const auth = makeAuthStore({ isAuthenticated: true })
    const guard = createAuthGuard(auth)

    await expect(guard({ path: '/auth', meta: { guestOnly: true }, query: {} })).resolves.toEqual({
      path: '/rooms',
    })
  })

  it('redirects bootstrap failures to a controlled error route', async () => {
    const auth = makeAuthStore({
      isBootstrapped: false,
      bootstrap: vi.fn().mockRejectedValue(new Error('Server unavailable')),
    })
    const guard = createAuthGuard(auth)

    await expect(
      guard({ path: '/bookings', fullPath: '/bookings', meta: { requiresAuth: true }, query: {} }),
    ).resolves.toEqual({
      path: '/auth/bootstrap-error',
      query: { redirect: '/bookings' },
    })
  })

  it('allows auth route to render when guest bootstrap fails', async () => {
    const auth = makeAuthStore({
      isBootstrapped: false,
      bootstrap: vi.fn().mockRejectedValue(new Error('Server unavailable')),
    })
    const guard = createAuthGuard(auth)

    await expect(guard({ path: '/auth', fullPath: '/auth', meta: { guestOnly: true }, query: {} })).resolves.toBe(true)

    expect(auth.bootstrap).toHaveBeenCalledTimes(1)
    expect(auth.clearUser).toHaveBeenCalledTimes(1)
  })
})

describe('redirect path sanitizing', () => {
  it('allows only internal absolute paths', () => {
    expect(getSafeRedirectPath('/bookings/new')).toBe('/bookings/new')
    expect(getSafeRedirectPath('https://example.com')).toBe('/rooms')
    expect(getSafeRedirectPath('//example.com')).toBe('/rooms')
    expect(getSafeRedirectPath(['bookings'])).toBe('/rooms')
  })
})
