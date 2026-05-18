import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('api client', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('uses the API contract defaults for browser requests', async () => {
    const { api } = await import('./client')

    expect(api.defaults.baseURL).toBe('http://localhost:8000')
    expect(api.defaults.withCredentials).toBe(true)
    expect(api.defaults.withXSRFToken).toBe(true)
    expect(api.defaults.headers.common.Accept).toBe('application/json')
    expect(api.defaults.headers.common['X-Requested-With']).toBe('XMLHttpRequest')
  })

  it('uses VITE_API_BASE_URL when it is configured', async () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://api.test')

    const { api } = await import('./client')

    expect(api.defaults.baseURL).toBe('http://api.test')
  })

  it('notifies subscribers when the API returns 401 or 419', async () => {
    const { onApiUnauthorized, onApiCsrfMismatch, notifyApiError } = await import('./client')
    const unauthorizedHandler = vi.fn()
    const csrfHandler = vi.fn()

    const unsubscribeUnauthorized = onApiUnauthorized(unauthorizedHandler)
    const unsubscribeCsrfMismatch = onApiCsrfMismatch(csrfHandler)

    notifyApiError({ response: { status: 401 } })
    notifyApiError({ response: { status: 419 } })
    unsubscribeUnauthorized()
    unsubscribeCsrfMismatch()
    notifyApiError({ response: { status: 401 } })
    notifyApiError({ response: { status: 419 } })

    expect(unauthorizedHandler).toHaveBeenCalledTimes(1)
    expect(csrfHandler).toHaveBeenCalledTimes(1)
  })

  it('runs the unauthorized hook from the axios response interceptor', async () => {
    const { api, onApiUnauthorized } = await import('./client')
    const unauthorizedHandler = vi.fn()
    const unsubscribeUnauthorized = onApiUnauthorized(unauthorizedHandler)

    await expect(
      api.get('/api/me', {
        adapter: vi.fn().mockRejectedValue({
          response: { status: 401 },
          config: { method: 'get', url: '/api/me' },
        }),
      }),
    ).rejects.toMatchObject({ response: { status: 401 } })
    unsubscribeUnauthorized()

    expect(unauthorizedHandler).toHaveBeenCalledTimes(1)
  })

  it('refreshes CSRF and retries a 419 response once', async () => {
    const { api } = await import('./client')
    const response = {
      status: 204,
      statusText: 'No Content',
      headers: {},
      config: {},
      data: null,
    }
    const adapter = vi.fn()
    adapter
      .mockRejectedValueOnce({
        response: { status: 419 },
        config: { method: 'post', url: '/api/bookings', data: { room_id: 1 }, adapter },
      })
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({ ...response, data: { data: { id: 10 } } })

    const result = await api.request({
      method: 'post',
      url: '/api/bookings',
      data: { room_id: 1 },
      adapter,
    })

    expect(result.data).toEqual({ data: { id: 10 } })
    expect(adapter).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        method: 'get',
        url: '/sanctum/csrf-cookie',
      }),
    )
    expect(adapter).toHaveBeenCalledTimes(3)
  })

  it('does not retry a repeated 419 response more than once', async () => {
    const { api, onApiCsrfMismatch } = await import('./client')
    const csrfHandler = vi.fn()
    const unsubscribeCsrfMismatch = onApiCsrfMismatch(csrfHandler)
    const adapter = vi.fn()
    adapter
      .mockRejectedValueOnce({
        response: { status: 419 },
        config: { method: 'post', url: '/api/bookings', data: { room_id: 1 }, adapter },
      })
      .mockResolvedValueOnce({
        status: 204,
        statusText: 'No Content',
        headers: {},
        config: {},
        data: null,
      })
      .mockRejectedValueOnce({
        response: { status: 419 },
        config: {
          method: 'post',
          url: '/api/bookings',
          data: { room_id: 1 },
          adapter,
          _csrfRetried: true,
        },
      })

    await expect(
      api.request({
        method: 'post',
        url: '/api/bookings',
        data: { room_id: 1 },
        adapter,
      }),
    ).rejects.toMatchObject({ response: { status: 419 } })
    unsubscribeCsrfMismatch()

    expect(adapter).toHaveBeenCalledTimes(3)
    expect(csrfHandler).toHaveBeenCalledTimes(1)
  })
})
