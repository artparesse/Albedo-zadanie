# API

Ten plik opisuje, jak frontend Vue rozmawia z backendem Laravel. To nie jest
formalna specyfikacja OpenAPI, tylko praktyczna ściąga: endpointy, formaty
odpowiedzi, błędy i kilka decyzji, które są istotne przy sprawdzaniu projektu.

## Podstawy

- Backend lokalnie: `http://localhost:8000`
- Frontend lokalnie: `http://localhost:5173`
- Endpointy aplikacji mają prefiks `/api`.
- Wyjątek: `GET /sanctum/csrf-cookie`, czyli endpoint Sanctum do CSRF.
- API przyjmuje i zwraca JSON.
- Sukcesy zwracają dane w `{ "data": ... }`.
- Błędy walidacji mają standardowy format Laravela:

```json
{
  "message": "The given data was invalid.",
  "errors": {
    "email": ["The email field is required."]
  }
}
```

Daty pobytu (`starts_at`, `ends_at`) są stringami w formacie `YYYY-MM-DD`.
Znaczniki techniczne (`created_at`, `updated_at`) wracają jako ISO 8601 UTC.

## Auth

Projekt używa Laravel Sanctum w trybie SPA, czyli sesji i cookies. Frontend nie
trzyma tokena auth w `localStorage`, `sessionStorage` ani w Pinia.

Przed logowaniem, rejestracją i pierwszym mutującym requestem frontend pobiera:

```http
GET /sanctum/csrf-cookie
```

Klient HTTP musi wysyłać requesty z cookies:

```js
import axios from 'axios'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
})
```

Używamy `localhost`, nie `127.0.0.1`, bo cookie sesyjne jest ustawione pod
`localhost`.

## Kody błędów


| Kod   | Znaczenie                                         |
| ----- | ------------------------------------------------- |
| `401` | brak aktywnej sesji albo błędne dane logowania    |
| `404` | zasób nie istnieje albo nie należy do użytkownika |
| `409` | konflikt terminu rezerwacji                       |
| `419` | problem z CSRF                                    |
| `422` | błąd walidacji                                    |
| `429` | zbyt wiele prób                                   |


Przykład konfliktu terminu:

```json
{
  "message": "Room is already booked for the selected time range.",
  "code": "BOOKING_TIME_CONFLICT",
  "errors": {
    "starts_at": ["Room is already booked for the selected time range."],
    "ends_at": ["Room is already booked for the selected time range."]
  }
}
```

## Modele odpowiedzi

### User

```json
{
  "id": 1,
  "name": "Anna Kowalska",
  "email": "anna@example.com"
}
```

API nigdy nie zwraca hasła, tokenów ani identyfikatorów sesji.

### Room

```json
{
  "id": 1,
  "name": "Board Room",
  "capacity": 8
}
```

### Booking

```json
{
  "id": 10,
  "room": {
    "id": 1,
    "name": "Board Room",
    "capacity": 8
  },
  "starts_at": "2026-06-01",
  "ends_at": "2026-06-03",
  "participants_count": 3,
  "status": "confirmed",
  "created_at": "2026-05-16T12:00:00Z",
  "updated_at": "2026-05-16T12:00:00Z"
}
```

`Booking` zawiera zagnieżdżony pokój, żeby widok moich rezerwacji nie musiał
dociągać danych osobnym requestem.

## Endpointy

### GET /api/health

Prosty smoke check backendu.

Response `200`:

```json
{
  "data": {
    "status": "ok"
  }
}
```

### POST /api/register

Rejestruje użytkownika i od razu ustanawia sesję.

Request:

```json
{
  "name": "Anna Kowalska",
  "email": "anna@example.com",
  "password": "password123",
  "password_confirmation": "password123"
}
```

Response `201`:

```json
{
  "data": {
    "id": 1,
    "name": "Anna Kowalska",
    "email": "anna@example.com"
  }
}
```

Możliwe błędy: `419`, `422`, `429`.

### POST /api/login

Loguje użytkownika i ustanawia sesję.

Request:

```json
{
  "email": "anna@example.com",
  "password": "password123"
}
```

Response `200`: taki sam `User` jak przy rejestracji.

Przy błędnych danych API zwraca generyczny komunikat:

```json
{
  "message": "Invalid credentials."
}
```

Możliwe błędy: `401`, `419`, `422`, `429`.

### POST /api/logout

Wylogowuje użytkownika i unieważnia sesję.

Response:

```http
204 No Content
```

Możliwe błędy: `401`, `419`.

### GET /api/me

Zwraca aktualnego użytkownika. Frontend używa go po odświeżeniu strony, żeby
odtworzyć stan zalogowania z cookie.

Response `200`: `User`.

Możliwe błędy: `401`.

### GET /api/rooms

Publiczna lista pokoi.

Query params:


| Parametr    | Dozwolone wartości | Domyślnie |
| ----------- | ------------------ | --------- |
| `sort`      | `id`, `name`       | `id`      |
| `direction` | `asc`, `desc`      | `asc`     |


Response `200`:

```json
{
  "data": [
    {
      "id": 1,
      "name": "Board Room",
      "capacity": 8
    }
  ]
}
```

Możliwe błędy: `422`.

### POST /api/bookings

Tworzy rezerwację dla zalogowanego użytkownika.

Request:

```json
{
  "room_id": 1,
  "starts_at": "2026-06-01",
  "ends_at": "2026-06-03",
  "participants_count": 3
}
```

Frontend nie wysyła pól `user_id`, `status`, `created_at` ani `updated_at`.
Backend odrzuca takie pola przez `422`.

Najważniejsze reguły:

- `room_id` musi wskazywać istniejący pokój,
- `starts_at` i `ends_at` muszą być w formacie `YYYY-MM-DD`,
- `ends_at` musi być po `starts_at`,
- `starts_at` nie może być w przeszłości,
- `participants_count` musi być od `1` do pojemności pokoju,
- aktywne rezerwacje (`pending`, `confirmed`) blokują termin,
- anulowane rezerwacje nie blokują terminu.

Rezerwacje są zakresami półotwartymi `[starts_at, ends_at)`. Przykład:
`2026-06-01` - `2026-06-03` nie koliduje z `2026-06-03` - `2026-06-05`.

Response `201`: `Booking`.

Możliwe błędy: `401`, `409`, `419`, `422`, `429`.

### GET /api/bookings

Zwraca rezerwacje aktualnego użytkownika. Backend nie przyjmuje `user_id`
w query params, bo użytkownik wynika z sesji.

Query params:


| Parametr    | Dozwolone wartości                  | Domyślnie   |
| ----------- | ----------------------------------- | ----------- |
| `status`    | `pending`, `confirmed`, `cancelled` | brak filtra |
| `sort`      | `starts_at`, `created_at`           | `starts_at` |
| `direction` | `asc`, `desc`                       | `asc`       |
| `page`      | integer >= 1                        | `1`         |
| `per_page`  | integer 1-100                       | `15`        |


Response `200`:

```json
{
  "data": [
    {
      "id": 10,
      "room": {
        "id": 1,
        "name": "Board Room",
        "capacity": 8
      },
      "starts_at": "2026-06-01",
      "ends_at": "2026-06-03",
      "participants_count": 3,
      "status": "confirmed",
      "created_at": "2026-05-16T12:00:00Z",
      "updated_at": "2026-05-16T12:00:00Z"
    }
  ],
  "links": {
    "first": "http://localhost:8000/api/bookings?page=1",
    "last": "http://localhost:8000/api/bookings?page=1",
    "prev": null,
    "next": null
  },
  "meta": {
    "current_page": 1,
    "from": 1,
    "last_page": 1,
    "per_page": 15,
    "to": 1,
    "total": 1
  }
}
```

Możliwe błędy: `401`, `422`.

### PATCH /api/bookings/{id}/cancel

Anuluje własną rezerwację.

Zasady:

- cudza rezerwacja zwraca `404`,
- nieistniejąca rezerwacja zwraca `404`,
- ponowne anulowanie już anulowanej rezerwacji zwraca `200` i aktualny zasób.

Response `200`: `Booking` ze statusem `cancelled`.

Możliwe błędy: `401`, `404`, `419`, `429`.

## Jak frontend obsługuje błędy

- `401`: czyści stan użytkownika i przekierowuje na `/auth`,
- `409`: pokazuje toast konfliktu i podpina błędy pod pola dat,
- `419`: ponawia pobranie CSRF cookie; jeśli problem wraca, czyści auth,
- `422`: pokazuje błędy przy polach formularza,
- `429`: pokazuje komunikat o limicie prób,
- `500`: pokazuje ogólny komunikat błędu.

Mapowanie pól formularzy na klucze błędów:


| Formularz           | Klucz API               |
| ------------------- | ----------------------- |
| imię i nazwisko     | `name`                  |
| email               | `email`                 |
| hasło               | `password`              |
| powtórzone hasło    | `password_confirmation` |
| pokój               | `room_id`               |
| początek rezerwacji | `starts_at`             |
| koniec rezerwacji   | `ends_at`               |
| liczba uczestników  | `participants_count`    |


