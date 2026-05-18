import { createApp } from 'vue'
import { createPinia } from 'pinia'
import PrimeVue from 'primevue/config'
import Aura from '@primeuix/themes/aura'
import ToastService from 'primevue/toastservice'
import App from './App.vue'
import { createAppRouter } from './router'
import { registerAuthApiHandlers } from './stores/auth'
import 'primeicons/primeicons.css'
import './style.css'

async function bootstrap() {
  if (import.meta.env.DEV && import.meta.env.VITE_API_MOCKS === 'true') {
    await import('./mocks/apiMock').then(({ maybeInstallApiMocks }) => maybeInstallApiMocks())
  }

  const app = createApp(App)
  const pinia = createPinia()
  const router = createAppRouter()

  app.use(pinia)
  app.use(PrimeVue, {
    theme: {
      preset: Aura,
      options: {
        darkModeSelector: false,
      },
    },
  })
  app.use(ToastService)
  registerAuthApiHandlers(pinia, router)
  app.use(router)

  app.mount('#app')
}

bootstrap()
