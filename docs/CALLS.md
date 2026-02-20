# Голосовые и видеозвонки (WebRTC)

## Запуск проекта

### Требования

- Python 3.11+
- Node.js 18+
- PostgreSQL
- Redis

### Backend (FastAPI)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows
# source .venv/bin/activate  # Linux/macOS
pip install -r requirements.txt
```

Создайте `.env` в `backend/` (см. `backend/.env.example`):

- `DATABASE_URL` — подключение к PostgreSQL
- `REDIS_URL` — подключение к Redis
- `JWT_SECRET_KEY`, `JWT_REFRESH_SECRET_KEY` — секреты для JWT

Запуск:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend (Vite)

```bash
cd frontend
npm install
npm run dev
```

По умолчанию фронт доступен на `http://localhost:5173` и ходит в API по тому же хосту (прокси в `vite.config`). Если API на другом хосте/порту, задайте в `.env`:

- `VITE_API_URL` — базовый URL API (например `http://localhost:8000/api`)
- `VITE_WS_URL` — URL WebSocket (например `ws://localhost:8000/ws`)

### WebSocket

Если фронт и бэкенд на одном домене (один сервер или обратный прокси), дополнительный `VITE_WS_URL` не нужен. Если бэкенд на другом порту/хосте — укажите полный URL WebSocket в `VITE_WS_URL` (например `ws://localhost:8000/ws`).

---

## Конфигурация STUN / TURN

Звонки работают по WebRTC (P2P). Для установления соединения используется **STUN**; при строгих файрволах может понадобиться **TURN**.

### STUN (обязательно)

По умолчанию используется публичный Google STUN:

- Backend: в `app/core/config.py` — `stun_url = "stun:stun.l.google.com:19302"` (можно переопределить через `.env`, если в конфиге добавлена переменная).
- Frontend: в `frontend/src/contexts/CallContext.tsx` используется `VITE_STUN_URL` или запасной вариант `stun:stun.l.google.com:19302`.

Чтобы задать свой STUN на фронте, в корне `frontend/` создайте `.env`:

```env
VITE_STUN_URL=stun:stun.l.google.com:19302
```

### TURN (опционально, coturn)

TURN нужен, если P2P не устанавливается (симметричный NAT, корпоративный файрвол). Пример с [coturn](https://github.com/coturn/coturn):

1. Установите и запустите coturn на сервере.
2. В конфиге coturn задайте `listening-port`, `relay-ip`, при необходимости `lt-cred-mech` и статичные или TURN REST credentials.
3. Backend: в `.env` добавьте (если бэкенд отдаёт TURN клиенту):

```env
STUN_URL=stun:stun.l.google.com:19302
TURN_URL=turn:your-turn-server.com:3478
TURN_USERNAME=your_turn_user
TURN_CREDENTIAL=your_turn_secret
```

4. Frontend: в `frontend/.env`:

```env
VITE_STUN_URL=stun:stun.l.google.com:19302
VITE_TURN_URL=turn:your-turn-server.com:3478
VITE_TURN_USERNAME=your_turn_user
VITE_TURN_CREDENTIAL=your_turn_secret
```

Пример минимального `coturn.conf`:

```conf
listening-port=3478
fingerprint
lt-cred-mech
user=your_turn_user:your_turn_secret
realm=your-domain.com
```

После правок `.env` перезапустите backend и frontend.

---

## Поведение звонков

- Кнопки «Позвонить» (голос) и «Видеозвонок» отображаются в шапке диалога только в чатах один-на-один и только если собеседник в сети.
- Входящий звонок показывается модальным окном с кнопками «Принять» и «Отклонить».
- Во время звонка доступны: отключение/включение микрофона, при видеозвонке — камеры, завершение звонка.
- Ошибки (пользователь не в сети, лимит вызовов) отображаются в верхнем баннере.
