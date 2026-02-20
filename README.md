## Echoo — полнофункциональный веб-мессенджер

Echoo — production-ready решение для защищенного обмена сообщениями в реальном времени. Проект включает в себя:

- **Backend**: FastAPI, SQLAlchemy 2.0 (async), PostgreSQL, Redis, Alembic, JWT-аутентификация
- **Realtime**: WebSocket + Redis Pub/Sub для масштабирования и синхронизации статусов
- **Frontend**: React + Vite + TypeScript, Zustand, React Query, адаптивный UI
- **Инфраструктура**: Docker, docker-compose, Nginx (reverse proxy + WebSocket), логирование, CORS

### Структура проекта

```
backend/      # FastAPI-приложение и Alembic миграции
frontend/     # Vite + React SPA клиент
nginx/        # Dockerfile и конфиг прокси
docker-compose.yml
```

### Быстрый старт (Docker)

1. Скопируйте `.env.example` в `.env` при необходимости и измените секреты.
2. Запустите сервисы:
   ```bash
   docker-compose up --build
   ```
3. После запуска:
   - Backend доступен на `http://localhost:8080/api`
   - WebSocket — `ws://localhost:8080/ws`
   - Frontend — `http://localhost:8080`

Docker-compose автоматически поднимает PostgreSQL и Redis, применяет миграции и запускает FastAPI за Nginx.

### Режим разработки

**Backend**
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # или .venv\Scripts\activate в Windows
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

**Frontend**
```bash
cd frontend
npm install
npm run dev
```
Vite dev-сервер проксирует API и WebSocket на `localhost:8000`, поэтому достаточно держать backend в режиме dev.

### Основные возможности

- Регистрация, вход, refresh/ logout
- Защищённые REST и WebSocket маршруты (JWT)
- Профиль пользователя, загрузка аватара, bio, online/offline + last seen
- Приватные чаты 1:1, создание по username, список диалогов
- История сообщений (пагинация), статусы `sent/delivered/read`, счётчики непрочитанных
- Реактивный UI: отправка сообщений через WS, уведомления о доставке/прочтении, переключение чатов
- Масштабируемая WebSocket архитектура через Redis Pub/Sub

### Сервисы и переменные окружения

| Переменная | Назначение | Значение по умолчанию |
|------------|------------|------------------------|
| `DATABASE_URL` | строка подключения к PostgreSQL | `postgresql+asyncpg://echoo:echoo@db:5432/echoo` |
| `REDIS_URL` | URL Redis | `redis://redis:6379/0` |
| `JWT_SECRET_KEY` | секрет access токена | `change-me-access` |
| `JWT_REFRESH_SECRET_KEY` | секрет refresh токена | `change-me-refresh` |
| `CORS_ORIGINS` | доверенные Origin | `http://localhost:8080` |

### Миграции

Alembic настроен на автоматическое применение миграций при старте контейнера. Для ручного запуска:
```bash
cd backend
alembic revision --autogenerate -m "description"
alembic upgrade head
```

### Тестирование

- Unit/интеграционные тесты можно писать с использованием `httpx.AsyncClient` и тестового Redis/PostgreSQL.
- Для фронтенда предусмотрена инфраструктура для React Testing Library.

### Безопасность и лучшие практики

- Хранение хэшей паролей через `passlib[bcrypt]`
- JWT с раздельными секретами и сроками жизни, refresh-токены хранятся в БД
- Ограничение размеров вложений, sanitizer для сообщений (bleach)
- CORS, rate-friendly настройки Nginx, журналирование FastAPI/Uvicorn

### Дополнительно

- Все статики (аватары) доступны по `/media/*` (Volume, Nginx alias)
- Состояние online хранится в Redis с TTL, last_seen обновляется при отключении WS
- WebSocket протокол:
  - `subscribe` / `unsubscribe`
  - `message` — отправка
  - `read` — отметка сообщений
  - Серверные события: `message`, `status`, `presence`

Проект готов к деплою в контейнеризированной среде и легко масштабируется (горизонтальное масштабирование backend с общим Redis). Удачного использования!
