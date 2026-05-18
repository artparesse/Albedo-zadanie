import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const AuthView = () => import('../views/AuthView.vue')
const BookingFormView = () => import('../views/BookingFormView.vue')
const BootstrapErrorView = () => import('../views/BootstrapErrorView.vue')
const MyBookingsView = () => import('../views/MyBookingsView.vue')
const RoomsView = () => import('../views/RoomsView.vue')

export const routes = [
  {
    path: '/',
    redirect: '/rooms',
  },
  {
    path: '/auth',
    name: 'auth',
    component: AuthView,
    meta: { guestOnly: true },
  },
  {
    path: '/rooms',
    name: 'rooms',
    component: RoomsView,
    meta: { public: true },
  },
  {
    path: '/bookings/new',
    name: 'booking-create',
    component: BookingFormView,
    meta: { requiresAuth: true },
  },
  {
    path: '/bookings',
    name: 'bookings',
    component: MyBookingsView,
    meta: { requiresAuth: true },
  },
  {
    path: '/auth/bootstrap-error',
    name: 'auth-bootstrap-error',
    component: BootstrapErrorView,
    meta: { public: true },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/rooms',
  },
]

export function createAuthGuard(auth) {
  return async (to) => {
    if (to.meta.public) {
      if (!auth.isBootstrapped && !auth.loading) {
        void auth.bootstrap().catch(() => {
          auth.clearUser()
        })
      }

      return true
    }

    if (!auth.isBootstrapped) {
      try {
        await auth.bootstrap()
      } catch {
        if (to.meta.guestOnly) {
          auth.clearUser()

          return true
        }

        return {
          path: '/auth/bootstrap-error',
          query: to.fullPath ? { redirect: to.fullPath } : undefined,
        }
      }
    }

    if (to.meta.requiresAuth && !auth.isAuthenticated) {
      return {
        path: '/auth',
        query: to.fullPath ? { redirect: to.fullPath } : undefined,
      }
    }

    if (to.meta.guestOnly && auth.isAuthenticated) {
      return { path: '/rooms' }
    }

    return true
  }
}

export function getSafeRedirectPath(redirect, fallback = '/rooms') {
  if (typeof redirect !== 'string') {
    return fallback
  }

  if (!redirect.startsWith('/') || redirect.startsWith('//')) {
    return fallback
  }

  return redirect
}

export function createAppRouter() {
  const router = createRouter({
    history: createWebHistory(),
    routes,
  })

  router.beforeEach((to) => createAuthGuard(useAuthStore())(to))

  return router
}
