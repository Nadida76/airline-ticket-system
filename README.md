# Airline Ticket System

Веб-приложение для поиска авиарейсов, оформления заказа, оплаты и выпуска электронных билетов.

## Стек проекта

### Backend
- Python 3.11+
- FastAPI
- SQLAlchemy
- PostgreSQL
- Uvicorn

### Frontend
- Node.js 20+
- Vite
- React
- Axios

## Структура проекта

```text
integrated_fixed_project/
├── backend/
│   ├── app/
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## 1. Подготовка базы данных PostgreSQL

Сначала создайте базу данных:

```sql
CREATE DATABASE airline_db;
```

Затем выполните SQL-скрипт инициализации:

```bash
psql -U postgres -d airline_db -f init.sql
```

Если PostgreSQL установлен локально, но команда `psql` не найдена, откройте SQL Shell (psql) или используйте pgAdmin и выполните содержимое файла `init.sql` вручную.

## 2. Настройка backend

Перейдите в папку backend:

```bash
cd integrated_fixed_project/backend
```

### Создание виртуального окружения

#### Windows

```bash
python -m venv venv
venv\Scripts\activate
```

#### Linux / macOS

```bash
python3 -m venv venv
source venv/bin/activate
```

### Установка зависимостей

```bash
pip install -r requirements.txt
```

### Настройка переменных окружения

Скопируйте файл `.env.example` в `.env`:

#### Windows

```bash
copy .env.example .env
```

#### Linux / macOS

```bash
cp .env.example .env
```

Откройте `.env` и при необходимости измените строку подключения к БД:

```env
DATABASE_URL=postgresql+psycopg2://postgres:postgres@localhost:5432/airline_db
```

Если у вас другой пароль пользователя `postgres`, замените его на свой.

### Запуск backend

```bash
uvicorn app.main:app --reload
```

После запуска backend будет доступен по адресу:

```text
http://127.0.0.1:8000
```

Swagger UI:

```text
http://127.0.0.1:8000/docs
```

## 3. Настройка frontend

Откройте второй терминал и перейдите в папку frontend:

```bash
cd integrated_fixed_project/frontend
```

### Очистка зависимостей

Если в архиве уже есть `node_modules`, лучше удалить их и установить заново.

#### Windows

```bash
rmdir /s /q node_modules
del package-lock.json
```

#### Linux / macOS

```bash
rm -rf node_modules package-lock.json
```

### Установка зависимостей

```bash
npm install
```

### Запуск frontend

```bash
npm run dev
```

После запуска frontend обычно будет доступен по адресу:

```text
http://localhost:5173
```

## 4. Порядок запуска проекта

### Терминал 1 — backend

```bash
cd integrated_fixed_project/backend
source venv/bin/activate
uvicorn app.main:app --reload
```

Для Windows:

```bash
cd integrated_fixed_project/backend
venv\Scripts\activate
uvicorn app.main:app --reload
```

### Терминал 2 — frontend

```bash
cd integrated_fixed_project/frontend
npm run dev
```

## 5. Проверка работы системы

1. Откройте frontend в браузере.
2. Найдите рейс по параметрам поиска.
3. Выберите тариф и оформите заказ.
4. Выполните оплату.
5. После подтверждения оплаты система должна:
   - изменить статус платежа;
   - изменить статус заказа;
   - создать билет;
   - уменьшить количество доступных мест;
   - создать уведомление пользователю.

## 6. Важное исправление в БД

Поле `routes.estimated_duration_minutes` должно иметь тип `INTEGER`, а не `TIMESTAMP`, потому что оно хранит продолжительность маршрута в минутах.

Корректный вариант:

```sql
estimated_duration_minutes INTEGER NOT NULL
```

## 7. Типичные ошибки и способы их устранения

### Ошибка подключения к БД

Проверьте:
- запущен ли PostgreSQL;
- существует ли база `airline_db`;
- совпадает ли пароль в `.env`.

### Ошибка `ModuleNotFoundError: No module named 'app'`

Запускайте backend из папки `backend`:

```bash
cd integrated_fixed_project/backend
uvicorn app.main:app --reload
```

### Ошибка CORS

Проверьте, что в `.env` указан frontend-адрес:

```env
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

### Ошибка `psycopg2.OperationalError`

Обычно это означает:
- неправильный логин или пароль PostgreSQL;
- база данных ещё не создана;
- PostgreSQL не запущен.

### Ошибка frontend при запросах к API

Проверьте:
- backend запущен на `http://127.0.0.1:8000`;
- frontend использует правильный `VITE_API_URL`;
- файл `src/api/client.js` совпадает с backend-маршрутами.

## 8. Полезные адреса

- Backend API: `http://127.0.0.1:8000`
- Swagger UI: `http://127.0.0.1:8000/docs`
- Frontend: `http://localhost:5173`

## 9. Рекомендуемый порядок первого запуска

1. Создать БД `airline_db`.
2. Выполнить `init.sql`.
3. Настроить `.env` в backend.
4. Установить зависимости backend.
5. Запустить backend.
6. Установить зависимости frontend.
7. Запустить frontend.
8. Проверить работу через браузер и Swagger.
