import { describe, expect, it } from 'vitest'
import {
  buildAuthErrorState,
  createAuthForms,
  getAuthRedirectPath,
  getPasswordFields,
  validateAuthForm,
} from './authForm'

describe('auth form helpers', () => {
  it('maps Laravel validation errors to field messages and a summary', () => {
    const error = {
      response: {
        status: 422,
        data: {
          message: 'The given data was invalid.',
          errors: {
            email: ['The email has already been taken.'],
            password: ['The password field is required.'],
          },
        },
      },
    }

    expect(buildAuthErrorState(error)).toEqual({
      summary: 'Popraw błędy w formularzu.',
      fieldErrors: {
        email: 'Ten email jest już zajęty.',
        password: 'Hasło jest wymagane.',
      },
    })
  })

  it('returns clear summaries for authentication, csrf, and rate limit errors', () => {
    expect(buildAuthErrorState({ response: { status: 401, data: { message: 'Invalid credentials.' } } }).summary).toBe(
      'Nieprawidłowy email lub hasło.',
    )
    expect(buildAuthErrorState({ response: { status: 419 } }).summary).toBe(
      'Sesja formularza wygasła. Spróbuj ponownie.',
    )
    expect(buildAuthErrorState({ response: { status: 429 } }).summary).toBe(
      'Za dużo prób. Spróbuj ponownie za chwilę.',
    )
  })

  it('creates isolated login and register form state', () => {
    const forms = createAuthForms()
    forms.login.email = 'anna@example.com'
    forms.login.password = 'password123'
    forms.register.name = 'Anna'

    expect(forms.login).toEqual({ email: 'anna@example.com', password: 'password123' })
    expect(forms.register).toEqual({
      name: 'Anna',
      email: '',
      password: '',
      password_confirmation: '',
    })
  })

  it('lists password fields per form mode', () => {
    expect(getPasswordFields('login')).toEqual(['password'])
    expect(getPasswordFields('register')).toEqual(['password', 'password_confirmation'])
  })

  it('validates required fields before submitting', () => {
    expect(validateAuthForm('login', { email: '', password: '' })).toEqual({
      email: 'Email jest wymagany.',
      password: 'Hasło jest wymagane.',
    })
    expect(validateAuthForm('register', { name: '', email: '', password: '', password_confirmation: '' })).toEqual({
      name: 'Imię i nazwisko jest wymagane.',
      email: 'Email jest wymagany.',
      password: 'Hasło jest wymagane.',
      password_confirmation: 'Powtórzenie hasła jest wymagane.',
    })
  })

  it('keeps auth redirects inside the app and away from auth-only routes', () => {
    expect(getAuthRedirectPath('/bookings')).toBe('/bookings')
    expect(getAuthRedirectPath('https://example.com')).toBe('/rooms')
    expect(getAuthRedirectPath('/auth')).toBe('/rooms')
    expect(getAuthRedirectPath('/auth/bootstrap-error?redirect=/bookings')).toBe('/rooms')
  })
})
