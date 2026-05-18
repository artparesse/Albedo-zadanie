<script setup>
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import { useAuthStore } from '../stores/auth'
import { getAppHeaderNavItems } from './appHeaderNav'

const auth = useAuthStore()
const router = useRouter()
const toast = useToast()
const isLoggingOut = ref(false)

const navItems = computed(() => getAppHeaderNavItems(auth.isAuthenticated))
const isAuthPending = computed(() => !auth.isBootstrapped || auth.loading)
const userInitials = computed(() => {
  const name = auth.user?.name?.trim()

  if (!name) {
    return ''
  }

  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
})

async function handleLogout() {
  if (isLoggingOut.value) {
    return
  }

  isLoggingOut.value = true

  try {
    await auth.logout()
    await router.push('/rooms')
  } catch {
    toast.add({
      severity: 'error',
      summary: 'Nie udało się wylogować',
      detail: 'Spróbuj ponownie za chwilę.',
      life: 4000,
    })
  } finally {
    isLoggingOut.value = false
  }
}
</script>

<template>
  <header class="app-header">
    <RouterLink class="app-brand" to="/rooms" aria-label="Albedo Booking">
      <span class="app-brand-mark" aria-hidden="true">AB</span>
      <span class="app-brand-copy">
        <span class="app-brand-name">Albedo Booking</span>
        <span class="app-brand-context">Rezerwacje pokoi</span>
      </span>
    </RouterLink>

    <nav class="app-nav" aria-label="Główna nawigacja">
      <RouterLink
        v-for="item in navItems"
        :key="item.to"
        class="app-nav-link"
        active-class="is-active"
        :to="item.to"
      >
        <i :class="item.icon" aria-hidden="true" />
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>

    <div class="app-account">
      <Button
        v-if="isAuthPending"
        icon="pi pi-spin pi-spinner"
        label="Sprawdzanie"
        severity="secondary"
        text
        size="small"
        disabled
        type="button"
      />
      <template v-else-if="auth.isAuthenticated">
        <div class="app-user" :title="auth.user?.email">
          <span v-if="userInitials" class="app-user-avatar" aria-hidden="true">{{ userInitials }}</span>
          <span class="app-user-name">{{ auth.user?.name }}</span>
        </div>
        <Button
          icon="pi pi-sign-out"
          label="Wyloguj"
          severity="secondary"
          outlined
          size="small"
          :loading="isLoggingOut || auth.loading"
          type="button"
          @click="handleLogout"
        />
      </template>
      <Button v-else as="router-link" to="/auth" icon="pi pi-sign-in" label="Zaloguj" size="small" />
    </div>
  </header>
</template>
