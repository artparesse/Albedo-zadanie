import { AUTH_ERROR_FIELDS, mapFieldErrors, translateApiMessage } from './formErrors'

export function createAuthForms() {
  return {
    login: {
      email: '',
      password: '',
    },
    register: {
      name: '',
      email: '',
      password: '',
      password_confirmation: '',
    },
  }
}

export function getPasswordFields(mode) {
  return mode === 'register' ? ['password', 'password_confirmation'] : ['password']
}

export function validateAuthForm(mode, form) {
  const errors = {}

  if (mode === 'register' && !form.name?.trim()) {
    errors.name = 'Imię i nazwisko jest wymagane.'
  }

  if (!form.email?.trim()) {
    errors.email = 'Email jest wymagany.'
  }

  if (!form.password) {
    errors.password = 'Hasło jest wymagane.'
  }

  if (mode === 'register' && !form.password_confirmation) {
    errors.password_confirmation = 'Powtórzenie hasła jest wymagane.'
  }

  return errors
}

export function getAuthRedirectPath(redirect, fallback = '/rooms') {
  if (typeof redirect !== 'string') {
    return fallback
  }

  if (!redirect.startsWith('/') || redirect.startsWith('//')) {
    return fallback
  }

  if (redirect === '/auth' || redirect.startsWith('/auth?') || redirect.startsWith('/auth/bootstrap-error')) {
    return fallback
  }

  return redirect
}

export function buildAuthErrorState(error) {
  const status = error?.response?.status
  const data = error?.response?.data ?? {}

  if (status === 422 && data.errors) {
    return {
      summary: 'Popraw błędy w formularzu.',
      fieldErrors: mapFieldErrors(data.errors, AUTH_ERROR_FIELDS),
    }
  }

  if (status === 401) {
    return {
      summary: 'Nieprawidłowy email lub hasło.',
      fieldErrors: {},
    }
  }

  if (status === 419) {
    return {
      summary: 'Sesja formularza wygasła. Spróbuj ponownie.',
      fieldErrors: {},
    }
  }

  if (status === 429) {
    return {
      summary: 'Za dużo prób. Spróbuj ponownie za chwilę.',
      fieldErrors: {},
    }
  }

  return {
    summary: translateApiMessage(data.message) || 'Nie udało się wykonać operacji. Spróbuj ponownie.',
    fieldErrors: {},
  }
}
