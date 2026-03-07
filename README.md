# Echoo — веб-мессенджер

Полнофункциональный мессенджер с чатами в реальном времени, голосовыми и видеозвонками (WebRTC), обменом файлами и современным UI в стиле «эхо» (glassmorphism).

## Стек

| Часть | Технологии |
|-------|-------------|
| **Backend** | FastAPI, SQLAlchemy 2.0 (async), PostgreSQL, Redis, Alembic, JWT |
| **Realtime** | WebSocket (чаты, статусы, сигнализация звонков), Redis Pub/Sub |
| **Звонки** | WebRTC (STUN/TURN), сигнализация через WebSocket |
| **Frontend** | React 18, Vite 5, TypeScript, Zustand, React Query |
| **Инфраструктура** | Docker, docker-compose, Nginx (reverse proxy, WebSocket, статика) |

## Структура проекта

```
Echoo/
├── backend/           # FastAPI: API, WebSocket, WebRTC-сигнализация, медиа
│   ├── app/
│   │   ├── api/       # REST и WebSocket-эндпоинты
│   │   ├── core/      # config, security, events
│   │   ├── models/    # SQLAlchemy
│   │   ├── schemas/   # Pydantic
│   │   ├── services/  # бизнес-логика
│   │   └── websocket/ # call manager
│   ├── alembic/       # миграции БД
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
├── frontend/          # Vite + React SPA
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   └── ...
│   ├── package.json
│   └── Dockerfile     # multi-stage: build → nginx
├── nginx/             # конфиг и Dockerfile для reverse proxy
├── docker-compose.yml
└── README.md
```

## Быстрый старт (Docker)

1. **Переменные окружения**  
   В корне или в `backend/` скопируйте `backend/.env.example` в `backend/.env` и при необходимости измените секреты (JWT, пароль БД).

2. **Внешняя сеть (для продакшена)**  
   Если используете домен/Let's Encrypt, создайте сеть:
   ```bash
   docker network create web
   ```
   Иначе закомментируйте в `docker-compose.yml` секцию `networks.web` и привязку nginx к ней.

3. **Запуск**
   ```bash
   docker-compose up --build -d
   ```

4. **Доступ**
   - Сайт: **http://localhost** (порт 80)
   - API: **http://localhost/api/**
   - WebSocket: **ws://localhost/ws**
   - Медиа (аватары, файлы): **http://localhost/media/**

Nginx отдаёт фронт из volume и проксирует `/api/` и `/ws` на backend. PostgreSQL и Redis поднимаются автоматически, миграции применяются при старте backend.

## Режим разработки

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows
# source .venv/bin/activate    # Linux/macOS
pip install -r requirements.txt
cp .env.example .env
# В .env для локальной БД: DATABASE_URL=postgresql+asyncpg://user:pass@localhost:5432/echoo
# и REDIS_URL=redis://localhost:6379/0 при локальных PostgreSQL/Redis
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API будет на **http://localhost:8000**, WebSocket — **ws://localhost:8000/ws**.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite запустит dev-сервер (обычно **http://localhost:5173**). В `vite.config` можно настроить proxy для `/api` и `/ws` на backend (например, на `http://localhost:8000`), чтобы не трогать CORS при разработке.

- **Сборка статики:** `npm run build` → выход в `frontend/dist/`.
- **Превью билда:** `npm run preview`.

## Возможности

- **Аутентификация:** регистрация, вход, refresh-токены, выход.
- **Профиль:** имя, био, аватар (загрузка файла), онлайн/офлайн, last seen.
- **Чаты:** приватные диалоги 1:1, создание по username, список с превью последнего сообщения (в т.ч. голос/видео/файл).
- **Сообщения:** текст, голосовые, видеозаметки, файлы; пагинация истории; статусы sent/delivered/read; счётчики непрочитанных.
- **Realtime:** доставка и прочтение через WebSocket; синхронизация онлайн через Redis Pub/Sub.
- **Звонки:** голосовые и видеозвонки по WebRTC; сигнализация через WebSocket; опционально TURN для сложных сетей.
- **Безопасность:** bcrypt для паролей; JWT с раздельными access/refresh; санитизация текста (bleach); лимиты размеров вложений; CORS.

## Переменные окружения (backend)

| Переменная | Назначение | По умолчанию / пример |
|------------|------------|------------------------|
| `DATABASE_URL` | Подключение к PostgreSQL (asyncpg) | `postgresql+asyncpg://echoo:echoo@db:5432/echoo` |
| `REDIS_URL` | URL Redis | `redis://redis:6379/0` |
| `JWT_SECRET_KEY` | Секрет access-токена | **Обязательно сменить в проде** |
| `JWT_REFRESH_SECRET_KEY` | Секрет refresh-токена | **Обязательно сменить в проде** |
| `CORS_ORIGINS` | Разрешённые origins (через запятую или JSON-массив) | `http://localhost:5173,http://localhost` |
| `STUN_URL` | STUN-сервер для WebRTC | `stun:stun.l.google.com:19302` |
| `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` | TURN (опционально) | — |

В docker-compose для backend можно передать `CORS_ORIGINS` в виде JSON-массива строк; в `.env` обычно задают строкой через запятую.

## Миграции БД

- В Docker миграции применяются при старте backend (`start.sh` → `alembic upgrade head`).
- Локально:
  ```bash
  cd backend
  alembic upgrade head
  ```
- Новая миграция:
  ```bash
  alembic revision --autogenerate -m "описание"
  alembic upgrade head
  ```

## Сборка фронта и обновление в Docker

После изменений во фронте:

1. Собрать статику: в `frontend/` выполнить `npm run build`.
2. Пересобрать образ и обновить контейнеры:
   ```bash
   docker-compose build frontend
   docker-compose up -d frontend nginx
   ```
   Контейнер `frontend` копирует собранные файлы в volume `frontend_static`, откуда их раздаёт nginx. После обновления фронта достаточно перезапустить контейнеры, которые используют этот volume.

## WebSocket-протокол (кратко)

- **Клиент:** `subscribe` / `unsubscribe` (чат), `message` (отправка), `read` (прочитано), сигналы звонков (offer/answer/ice).
- **Сервер:** события `message`, `status`, `presence`, а также события звонков для WebRTC.

## Безопасность и практики

- Пароли хранятся в виде хэшей (passlib/bcrypt).
- JWT с разными секретами и сроками жизни; refresh-токены в БД.
- Ограничение размера загружаемых файлов; санитизация текста сообщений.
- CORS, таймауты и лимиты в Nginx; логирование со стороны приложения и сервера.

## Лицензия и использование

Проект готов к развёртыванию в контейнерах; backend можно масштабировать горизонтально за счёт общего Redis (Pub/Sub и сессии). Для продакшена обязательно смените JWT-секреты и настройте TURN при необходимости (NAT/корпоративные сети).
