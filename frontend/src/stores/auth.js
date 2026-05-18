import { defineStore } from 'pinia'
import { login as apiLogin, logout as apiLogout, me, register as apiRegister } from '../api/auth'
import { onApiCsrfMismatch, onApiUnauthorized } from '../api/client'

function isStatus(error, status) {
  return error?.response?.status === status
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    isBootstrapped: false,
    loading: false,
  }),

  getters: {
    isAuthenticated: (state) => state.user !== null,
  },

  actions: {
    clearUser() {
      this.user = null
    },

    async bootstrap() {
      this.loading = true

      try {
        const user = await me()
        this.user = user

        return user
      } catch (error) {
        this.user = null

        if (isStatus(error, 401)) {
          return null
        }

        throw error
      } finally {
        this.isBootstrapped = true
        this.loading = false
      }
    },

    async login(payload) {
      this.loading = true

      try {
        const user = await apiLogin(payload)
        this.user = user
        this.isBootstrapped = true

        return user
      } finally {
        this.loading = false
      }
    },

    async register(payload) {
      this.loading = true

      try {
        const user = await apiRegister(payload)
        this.user = user
        this.isBootstrapped = true

        return user
      } finally {
        this.loading = false
      }
    },

    async logout() {
      this.loading = true

      try {
        await apiLogout()
      } catch (error) {
        if (!isStatus(error, 401)) {
          throw error
        }
      } finally {
        this.user = null
        this.isBootstrapped = true
        this.loading = false
      }
    },
  },
})

let unregisterAuthApiHandlers = null

export function registerAuthApiHandlers(pinia, router = null) {
  if (unregisterAuthApiHandlers) {
    return unregisterAuthApiHandlers
  }

  const redirectToAuth = async () => {
    const currentRoute = router?.currentRoute?.value

    if (!router || !currentRoute?.meta?.requiresAuth) {
      return
    }

    await router.push({
      path: '/auth',
      query: currentRoute.fullPath ? { redirect: currentRoute.fullPath } : undefined,
    })
  }
  const clearAuthUser = () => {
    useAuthStore(pinia).clearUser()
    void redirectToAuth()
  }
  const unsubscribeUnauthorized = onApiUnauthorized(clearAuthUser)
  const unsubscribeCsrfMismatch = onApiCsrfMismatch(clearAuthUser)

  unregisterAuthApiHandlers = () => {
    unsubscribeUnauthorized()
    unsubscribeCsrfMismatch()
    unregisterAuthApiHandlers = null
  }

  return unregisterAuthApiHandlers
}
