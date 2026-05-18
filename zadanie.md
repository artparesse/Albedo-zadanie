# Laravel Booking API + Vue Frontend

Kandydat ma zrobić proste REST API w Laravelu wraz z frontendem w Vue.js.

## Encje

### User

- `name`
- `email`
- `password`

### Room

- `name`
- `capacity`

### Booking

- `room_id`
- `user_id`
- `starts_at`
- `ends_at`
- `participants_count`
- `status`: `pending`, `confirmed`, `cancelled`

## Wymagania

### Endpointy (backend)

- `POST /api/register`
- `POST /api/login`
- `POST /api/logout`
- `GET /api/rooms`
- `POST /api/bookings`
- `GET /api/bookings`
- `PATCH /api/bookings/{id}/cancel`

### Widoki (frontend Vue)

- **Strona logowania / rejestracji** — formularz logowania i rejestracji
- **Lista pokoi** — widok dostępnych pokoi z ich pojemnością
- **Formularz rezerwacji** — wybór pokoju, daty (`starts_at`, `ends_at`) i liczby uczestników
- **Lista moich rezerwacji** — widok rezerwacji zalogowanego użytkownika z możliwością anulowania

### Reguły biznesowe

- Nie można zarezerwować pokoju, jeśli termin koliduje z inną aktywną rezerwacją
- `ends_at` musi być po `starts_at`
- `participants_count` nie może przekroczyć `room.capacity`
- User widzi tylko swoje rezerwacje
- Anulowane rezerwacje nie blokują terminu

## Techniczne

### Backend

- Laravel 10/11/12
- PHP 8.2+
- Sanctum albo inna prosta autoryzacja
- Migracje i seedery
- Walidacja requestów
- Minimum 3 testy Feature
- CORS skonfigurowany pod lokalny frontend

### Frontend

- Vue 3 (Composition API)
- Komunikacja z API przez `fetch` lub `axios`
- Obsługa tokena autoryzacyjnego (np. `localStorage`)
- Podstawowa obsługa błędów walidacji z backendu (wyświetlanie komunikatów przy polach formularza)
- Nie jest wymagany zaawansowany UI — liczy się działające połączenie z API

## Co kandydat ma oddać

Repozytorium GitHub/GitLab z:

- kodem backendu (Laravel) i frontendu (Vue) — mogą być w jednym repo lub w osobnych
- `README` z instrukcją uruchomienia obu aplikacji
- przykładowym `.env.example`
- informacją, co by poprawił mając więcej czasu
