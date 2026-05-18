import axios from 'axios'

const apiBaseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

const apiConfig = {
  baseURL: apiBaseURL,
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
}

export const api = axios.create(apiConfig)

const csrfApi = axios.create(apiConfig)
api.defaults.headers.common.Accept = 'application/json'
api.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest'
csrfApi.defaults.headers.common.Accept = 'application/json'
csrfApi.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest'

const unauthorizedHandlers = new Set()
const csrfMismatchHandlers = new Set()

function subscribe(handlers, handler) {
  handlers.add(handler)

  return () => {
    handlers.delete(handler)
  }
}

function notify(handlers, error) {
  handlers.forEach((handler) => {
    handler(error)
  })
}

export function onApiUnauthorized(handler) {
  return subscribe(unauthorizedHandlers, handler)
}

export function onApiCsrfMismatch(handler) {
  return subscribe(csrfMismatchHandlers, handler)
}

export function notifyApiError(error) {
  if (error?.response?.status === 401) {
    notify(unauthorizedHandlers, error)
  }

  if (error?.response?.status === 419) {
    notify(csrfMismatchHandlers, error)
  }
}

export function ensureCsrfCookie(config = {}) {
  return csrfApi.get('/sanctum/csrf-cookie', config)
}

export function installApiAdapter(adapter) {
  api.defaults.adapter = adapter
  csrfApi.defaults.adapter = adapter
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status
    const originalConfig = error?.config

    if (status === 419 && originalConfig && !originalConfig._csrfRetried) {
      originalConfig._csrfRetried = true

      try {
        await ensureCsrfCookie(
          originalConfig.adapter
            ? {
                adapter: originalConfig.adapter,
              }
            : undefined,
        )

        return api.request(originalConfig)
      } catch (csrfError) {
        notifyApiError(csrfError)
        throw csrfError
      }
    }

    notifyApiError(error)
    throw error
  },
)
