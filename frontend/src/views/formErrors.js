import { reactive } from 'vue'

export const AUTH_ERROR_FIELDS = ['name', 'email', 'password', 'password_confirmation']

export const BOOKING_ERROR_FIELDS = ['room_id', 'starts_at', 'ends_at', 'participants_count']

const API_MESSAGE_TRANSLATIONS = {
  'The given data was invalid.': 'Przesłane dane są nieprawidłowe.',
  'Invalid credentials.': 'Nieprawidłowy email lub hasło.',
  'Unauthenticated.': 'Zaloguj się, aby kontynuować.',
  'CSRF token mismatch.': 'Sesja formularza wygasła. Spróbuj ponownie.',
  'Too many attempts. Please try again later.': 'Za dużo prób. Spróbuj ponownie za chwilę.',
  'Not found.': 'Nie znaleziono zasobu.',
  'Invalid status.': 'Wybrany status jest nieprawidłowy.',
  'The selected sort is invalid.': 'Wybrany parametr sortowania jest nieprawidłowy.',
  'The selected direction is invalid.': 'Wybrany kierunek sortowania jest nieprawidłowy.',
  'The selected status is invalid.': 'Wybrany status jest nieprawidłowy.',
  'Room is already booked for the selected time range.': 'Pokój jest już zarezerwowany w wybranym terminie.',
  'The selected room is invalid.': 'Wybrany pokój jest nieprawidłowy.',
  'The selected room id is invalid.': 'Wybrany pokój jest nieprawidłowy.',
  'The room id field is required.': 'Wybierz pokój.',
  'The starts at field is required.': 'Wybierz początek rezerwacji.',
  'The starts at field must be a valid date in YYYY-MM-DD format.': 'Początek rezerwacji musi być poprawną datą.',
  'The starts at field must not be in the past.': 'Początek rezerwacji nie może być w przeszłości.',
  'The ends at field is required.': 'Wybierz koniec rezerwacji.',
  'The ends at field must be a valid date in YYYY-MM-DD format.': 'Koniec rezerwacji musi być poprawną datą.',
  'The ends at field must be a date after starts at.': 'Koniec rezerwacji musi być po początku.',
  'The participants count field must be at least 1.': 'Liczba uczestników musi być większa od zera.',
  'The participants count must not be greater than room capacity.':
    'Liczba uczestników nie może przekraczać pojemności pokoju.',
  'The participants count field must not be greater than room capacity.':
    'Liczba uczestników nie może przekraczać pojemności pokoju.',
  'The name field is required.': 'Imię i nazwisko jest wymagane.',
  'The email field is required.': 'Email jest wymagany.',
  'The email has already been taken.': 'Ten email jest już zajęty.',
  'The password field is required.': 'Hasło jest wymagane.',
  'The password confirmation does not match.': 'Powtórzenie hasła nie pasuje.',
  'The password field confirmation does not match.': 'Powtórzenie hasła nie pasuje.',
}

export function translateApiMessage(message) {
  if (!message) {
    return ''
  }

  const normalized = String(message)

  return API_MESSAGE_TRANSLATIONS[normalized] || normalized
}

export function firstFieldError(messages) {
  const message = Array.isArray(messages) ? messages[0] : messages

  return translateApiMessage(message)
}

export function rawFirstFieldError(messages) {
  if (Array.isArray(messages)) {
    return messages[0] ? String(messages[0]) : ''
  }

  return messages ? String(messages) : ''
}

export function mapFieldErrors(errors = {}, allowedFields = []) {
  const allowed = new Set(allowedFields)

  return Object.fromEntries(
    Object.entries(errors)
      .filter(([field]) => allowed.size === 0 || allowed.has(field))
      .map(([field, messages]) => [field, firstFieldError(messages)])
      .filter(([, message]) => Boolean(message)),
  )
}

export function getFieldError(fieldErrors, name) {
  return fieldErrors[name] || ''
}

export function clearFieldError(fieldErrors, name) {
  if (fieldErrors[name]) {
    delete fieldErrors[name]
  }
}

export function clearFieldErrors(fieldErrors) {
  Object.keys(fieldErrors).forEach((field) => {
    delete fieldErrors[field]
  })
}

export function applyFieldErrors(fieldErrors, errors) {
  Object.assign(fieldErrors, errors)
}

export function useFieldErrors() {
  const errors = reactive({})

  return {
    errors,
    getFieldError: (name) => getFieldError(errors, name),
    setFieldErrors: (nextErrors) => {
      clearFieldErrors(errors)
      applyFieldErrors(errors, nextErrors)
    },
    applyFieldErrors: (nextErrors) => applyFieldErrors(errors, nextErrors),
    clearFieldError: (name) => clearFieldError(errors, name),
    clearFieldErrors: () => clearFieldErrors(errors),
  }
}
