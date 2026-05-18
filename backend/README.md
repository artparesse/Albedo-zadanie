# Backend

Backend aplikacji rezerwacji pokoi. API jest napisane w Laravelu 12 i działa
lokalnie w kontenerze Docker Compose pod adresem `http://localhost:8000`.

Najczęściej używane komendy z katalogu głównego projektu:

```sh
docker compose exec backend php artisan migrate:fresh --seed
docker compose exec backend php artisan test
docker compose exec backend ./vendor/bin/pint --test
```

Endpointy i formaty odpowiedzi są opisane w głównym pliku
`API_CONTRACT.md`.
