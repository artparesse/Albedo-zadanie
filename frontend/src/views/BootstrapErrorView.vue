<script setup>
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { getSafeRedirectPath } from '../router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()

async function retryBootstrap() {
  try {
    await auth.bootstrap()
    await router.push(
      auth.isAuthenticated ? getSafeRedirectPath(router.currentRoute.value.query.redirect) : '/auth',
    )
  } catch {
    auth.clearUser()
  }
}
</script>

<template>
  <main class="route-shell" aria-labelledby="bootstrap-error-title">
    <section class="route-panel">
      <p class="route-eyebrow">Sesja</p>
      <h1 id="bootstrap-error-title">Nie udało się sprawdzić sesji</h1>
      <Message severity="error" :closable="false">
        Spróbuj ponownie. Jeśli problem wróci, przejdź do logowania.
      </Message>
      <div class="route-actions">
        <Button
          icon="pi pi-refresh"
          label="Spróbuj ponownie"
          :loading="auth.loading"
          @click="retryBootstrap"
        />
        <Button as="router-link" to="/auth" severity="secondary" label="Przejdź do logowania" />
      </div>
    </section>
  </main>
</template>
