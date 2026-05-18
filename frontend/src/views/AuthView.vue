<script setup>
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Password from 'primevue/password'
import FieldError from '../components/FieldError.vue'
import { useAuthStore } from '../stores/auth'
import { buildAuthErrorState, createAuthForms, getAuthRedirectPath, validateAuthForm } from './authForm'
import { useFieldErrors } from './formErrors'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const toast = useToast()

const mode = ref('login')
const forms = reactive(createAuthForms())
const submitting = ref(false)
const errorSummary = ref('')
const fieldErrors = useFieldErrors()

const isRegister = computed(() => mode.value === 'register')
const activeForm = computed(() => forms[mode.value])
const submitLabel = computed(() => (isRegister.value ? 'Utwórz konto' : 'Zaloguj'))
const submitIcon = computed(() => (isRegister.value ? 'pi pi-user-plus' : 'pi pi-sign-in'))
const isLocked = computed(() => submitting.value || auth.loading)

function fieldError(name) {
  return fieldErrors.getFieldError(name)
}

function clearErrors() {
  errorSummary.value = ''
  fieldErrors.clearFieldErrors()
}

function clearAuthFieldError(name) {
  fieldErrors.clearFieldError(name)
}

function setMode(nextMode) {
  if (isLocked.value || mode.value === nextMode) {
    return
  }

  mode.value = nextMode
  clearErrors()
}

async function submit() {
  clearErrors()

  const validationErrors = validateAuthForm(mode.value, activeForm.value)

  if (Object.keys(validationErrors).length > 0) {
    errorSummary.value = 'Uzupełnij wymagane pola.'
    fieldErrors.applyFieldErrors(validationErrors)
    return
  }

  submitting.value = true

  try {
    if (isRegister.value) {
      await auth.register({ ...forms.register })
    } else {
      await auth.login({ ...forms.login })
    }

    toast.add({
      severity: 'success',
      summary: isRegister.value ? 'Konto zostało utworzone' : 'Zalogowano',
      life: 2600,
    })

    await router.push(getAuthRedirectPath(route.query.redirect))
  } catch (error) {
    const mapped = buildAuthErrorState(error)
    errorSummary.value = mapped.summary
    fieldErrors.applyFieldErrors(mapped.fieldErrors)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="route-shell" aria-labelledby="auth-title">
    <section class="route-panel auth-panel">
      <div class="auth-copy">
        <p class="route-eyebrow">Konto</p>
        <h1 id="auth-title">Dostęp do rezerwacji</h1>
        <p>
          Zaloguj się albo utwórz konto, żeby dodawać rezerwacje i zarządzać swoimi terminami.
        </p>
      </div>

      <div class="auth-form-shell" aria-live="polite">
        <div class="auth-mode-switch" role="tablist" aria-label="Tryb formularza">
          <Button
            type="button"
            label="Logowanie"
            icon="pi pi-sign-in"
            :severity="mode === 'login' ? 'primary' : 'secondary'"
            :outlined="mode !== 'login'"
            :disabled="isLocked"
            role="tab"
            :aria-selected="mode === 'login'"
            @click="setMode('login')"
          />
          <Button
            type="button"
            label="Rejestracja"
            icon="pi pi-user-plus"
            :severity="mode === 'register' ? 'primary' : 'secondary'"
            :outlined="mode !== 'register'"
            :disabled="isLocked"
            role="tab"
            :aria-selected="mode === 'register'"
            @click="setMode('register')"
          />
        </div>

        <Message v-if="errorSummary" severity="error" :closable="false">
          {{ errorSummary }}
        </Message>

        <form class="auth-form" novalidate @submit.prevent="submit">
          <label v-if="isRegister" class="form-field" for="auth-name">
            <span>Imię i nazwisko</span>
            <InputText
              id="auth-name"
              v-model="forms.register.name"
              autocomplete="name"
              :invalid="Boolean(fieldError('name'))"
              :aria-describedby="fieldError('name') ? 'auth-name-error' : undefined"
              :disabled="isLocked"
              @update:model-value="clearAuthFieldError('name')"
            />
            <FieldError id="auth-name-error" :message="fieldError('name')" />
          </label>

          <label class="form-field" for="auth-email">
            <span>Email</span>
            <InputText
              id="auth-email"
              v-model="activeForm.email"
              type="email"
              autocomplete="email"
              :invalid="Boolean(fieldError('email'))"
              :aria-describedby="fieldError('email') ? 'auth-email-error' : undefined"
              :disabled="isLocked"
              @update:model-value="clearAuthFieldError('email')"
            />
            <FieldError id="auth-email-error" :message="fieldError('email')" />
          </label>

          <label class="form-field" for="auth-password">
            <span>Hasło</span>
            <Password
              id="auth-password"
              v-model="activeForm.password"
              :feedback="isRegister"
              prompt-label="Wpisz hasło"
              weak-label="Słabe"
              medium-label="Średnie"
              strong-label="Mocne"
              toggle-mask
              :autocomplete="isRegister ? 'new-password' : 'current-password'"
              :invalid="Boolean(fieldError('password'))"
              :aria-describedby="fieldError('password') ? 'auth-password-error' : undefined"
              :disabled="isLocked"
              fluid
              @update:model-value="clearAuthFieldError('password')"
            />
            <FieldError id="auth-password-error" :message="fieldError('password')" />
          </label>

          <label v-if="isRegister" class="form-field" for="auth-password-confirmation">
            <span>Powtórz hasło</span>
            <Password
              id="auth-password-confirmation"
              v-model="forms.register.password_confirmation"
              :feedback="false"
              prompt-label="Wpisz hasło"
              weak-label="Słabe"
              medium-label="Średnie"
              strong-label="Mocne"
              toggle-mask
              autocomplete="new-password"
              :invalid="Boolean(fieldError('password_confirmation'))"
              :aria-describedby="fieldError('password_confirmation') ? 'auth-password-confirmation-error' : undefined"
              :disabled="isLocked"
              fluid
              @update:model-value="clearAuthFieldError('password_confirmation')"
            />
            <FieldError id="auth-password-confirmation-error" :message="fieldError('password_confirmation')" />
          </label>

          <Button
            class="auth-submit"
            type="submit"
            :label="submitLabel"
            :icon="submitIcon"
            :loading="isLocked"
            :disabled="isLocked"
          />
        </form>
      </div>
    </section>
  </main>
</template>
