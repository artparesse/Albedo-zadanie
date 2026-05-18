# Albedo Booking

Prosta aplikacja do rezerwacji pokoi: backend w Laravelu 12, frontend w Vue 3
i lokalne środowisko na Docker Compose. Projekt powstał jako zadanie
rekrutacyjne, więc najważniejszy jest szybki start, czytelny kod i działające
połączenie backendu z frontendem.

## Co jest w projekcie

```text
backend/            API Laravel, migracje, seedery i testy Feature
frontend/           Vue 3 + Vite, Pinia, PrimeVue i testy Vitest
docker/             Dockerfile PHP i konfiguracja pgAdmin
docker-compose.yml  backend, frontend, PostgreSQL i pgAdmin
API_CONTRACT.md     opis endpointów i ustaleń backend/frontend
zadanie.md          treść zadania
```

## Wymagania

Do standardowego uruchomienia wystarczy Docker z Docker Compose. Nie trzeba
instalować lokalnie PHP, Composera, Node ani npm, bo kontenery robią to za nas.

## Uruchomienie

W katalogu głównym projektu:

```sh
docker compose up -d --build
```

Po pierwszym starcie przygotuj bazę i przykładowe pokoje:

```sh
docker compose exec backend php artisan migrate:fresh --seed
```

Frontend działa pod adresem:

```text
http://localhost:5173
```

Backend API działa pod:

```text
http://localhost:8000
```

Do sprawdzenia API:

```sh
curl -s http://localhost:8000/api/health
curl -s "http://localhost:8000/api/rooms?sort=id&direction=asc"
```

Ważne: używaj `localhost`, nie `127.0.0.1`. Auth działa przez cookies Sanctum,
a konfiguracja CORS i domeny sesji jest ustawiona pod `localhost:5173`.

Seeder dodaje cztery pokoje: `Board Room`, `Conference Room`, `Focus Room`
i `Training Room`. Użytkownika testowego najprościej utworzyć przez formularz
rejestracji w aplikacji.

## Dostępne usługi

| Usługa | Adres |
|---|---|
| Frontend | `http://localhost:5173` |
| Backend API | `http://localhost:8000` |
| Health check | `http://localhost:8000/api/health` |
| pgAdmin | `http://localhost:5050` |

Porty są wystawione tylko na loopback hosta.

## Konfiguracja

Kontener backendu tworzy `backend/.env` z `backend/.env.example`, jeśli plik
jeszcze nie istnieje. Docker Compose przekazuje też najważniejsze zmienne
środowiskowe do backendu i `VITE_API_BASE_URL` do frontendu.

Najważniejsze lokalne ustawienia:

| Zmienna | Wartość |
|---|---|
| `APP_URL` | `http://localhost:8000` |
| `FRONTEND_URL` | `http://localhost:5173` |
| `DB_HOST` | `postgres` |
| `DB_DATABASE` | `booking_app` |
| `DB_TEST_DATABASE` | `booking_app_testing` |
| `DB_USERNAME` | `booking_user` |
| `DB_PASSWORD` | `booking_password` |
| `SANCTUM_STATEFUL_DOMAINS` | `localhost:5173` |
| `SESSION_DOMAIN` | `localhost` |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` |
| `VITE_API_BASE_URL` | `http://localhost:8000` |

Te wartości są przeznaczone do lokalnego środowiska developerskiego. Nie są
konfiguracją produkcyjną.

## Testy

Backend:

```sh
docker compose exec backend php artisan test
docker compose exec backend ./vendor/bin/pint --test
```

Frontend:

```sh
docker compose exec frontend npm run test
docker compose exec frontend npm run build
```

## Najważniejsze decyzje

Auth jest zrobiony przez Laravel Sanctum w trybie SPA, czyli przez sesję
i cookies, a nie przez token trzymany w `localStorage`. Frontend przed
mutującymi requestami pobiera `GET /sanctum/csrf-cookie`, a potem wysyła requesty
z `withCredentials`.

API zwraca dane w wrapperze `{ "data": ... }`. Walidacja korzysta ze
standardowego formatu Laravela: `{ "message": "...", "errors": { ... } }`.

Rezerwacje są traktowane jako zakresy półotwarte `[starts_at, ends_at)`.
Dzięki temu rezerwacja kończąca się `2026-06-03` nie blokuje kolejnej, która
zaczyna się tego samego dnia.

Konflikty terminów są zabezpieczone w dwóch miejscach:

- aplikacja tworzy rezerwację w transakcji, blokuje wybrany pokój i sprawdza
  aktywne rezerwacje,
- PostgreSQL ma constraint `bookings_no_active_room_time_overlap`, który nie
  pozwoli zapisać dwóch aktywnych rezerwacji na ten sam pokój i nachodzący
  termin.

Pełniejszy opis endpointów jest w [API_CONTRACT.md](API_CONTRACT.md).

## pgAdmin

Logowanie:

| Pole | Wartość |
|---|---|
| URL | `http://localhost:5050` |
| Email | `admin@example.com` |
| Hasło | `admin_password` |

Połączenie z PostgreSQL:

| Pole | Wartość |
|---|---|
| Host | `postgres` |
| Port | `5432` |
| Database | `booking_app` |
| Username | `booking_user` |
| Password | `booking_password` |

## Przydatne komendy

Reset bazy:

```sh
docker compose exec backend php artisan migrate:fresh --seed
```

Logi:

```sh
docker compose logs backend --tail=120
docker compose logs frontend --tail=120
docker compose logs postgres --tail=80
```

Restart:

```sh
docker compose down
docker compose up -d --build
```

Pełny reset lokalnych wolumenów:

```sh
docker compose down -v
docker compose up -d --build
docker compose exec backend php artisan migrate:fresh --seed
```

## Co poprawiłbym mając więcej czasu

- Dodałbym widok kalendarza albo filtr dostępności pokoi po zakresie dat.
- Rozszerzyłbym `GET /api/rooms` o informację, czy pokój jest wolny w podanym
  terminie.
- Dodałbym maile z potwierdzeniem utworzenia i anulowania rezerwacji wraz z kolejkowaniem.
- Wydzieliłbym zdarzenia domenowe typu `BookingCreated` i `BookingCancelled`,
  żeby łatwiej podpiąć maile, audyt albo czyszczenie cache.
- Rozszerzyłbym auth o reset hasła.
