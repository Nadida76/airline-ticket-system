DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS tickets CASCADE;
DROP TABLE IF EXISTS passengers CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS fares CASCADE;
DROP TABLE IF EXISTS flights CASCADE;
DROP TABLE IF EXISTS routes CASCADE;
DROP TABLE IF EXISTS service_classes CASCADE;
DROP TABLE IF EXISTS airports CASCADE;
DROP TABLE IF EXISTS airlines CASCADE;
DROP TABLE IF EXISTS users CASCADE;

CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    phone VARCHAR(30),
    role VARCHAR(30) NOT NULL DEFAULT 'passenger',
    registration_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    account_status VARCHAR(20) NOT NULL DEFAULT 'active',
    CONSTRAINT chk_users_role CHECK (role IN ('passenger', 'operator', 'admin', 'service')),
    CONSTRAINT chk_users_status CHECK (account_status IN ('active', 'blocked', 'inactive'))
);
COMMENT ON TABLE users IS
'Таблица пользователей системы. Содержит учетные записи, используемые для аутентификации, авторизации и разграничения доступа.';
COMMENT ON COLUMN users.id IS 'Первичный ключ таблицы пользователей. Уникальный идентификатор учетной записи пользователя.';
COMMENT ON COLUMN users.username IS 'Логин пользователя, используемый для входа в систему.';
COMMENT ON COLUMN users.password_hash IS 'Хэш пароля пользователя, используемый для безопасной аутентификации без хранения пароля в открытом виде.';
COMMENT ON COLUMN users.email IS 'Адрес электронной почты пользователя, применяемый для связи, подтверждения действий и уведомлений.';
COMMENT ON COLUMN users.phone IS 'Контактный номер телефона пользователя.';
COMMENT ON COLUMN users.role IS 'Роль пользователя в системе, определяющая уровень доступа и доступные функции.';
COMMENT ON COLUMN users.registration_date IS 'Дата и время регистрации учетной записи пользователя в системе.';
COMMENT ON COLUMN users.account_status IS 'Статус учетной записи пользователя, отражающий текущее состояние доступа к системе.';

CREATE TABLE passengers (
    id BIGSERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    birth_date DATE NOT NULL,
    gender VARCHAR(10),
    citizenship VARCHAR(100),
    document_type VARCHAR(30) NOT NULL DEFAULT 'passport',
    document_number VARCHAR(50) NOT NULL UNIQUE,
    document_expiry_date DATE,
    phone VARCHAR(30),
    email VARCHAR(150),
    CONSTRAINT chk_passengers_gender CHECK (gender IS NULL OR gender IN ('male', 'female', 'other'))
);
COMMENT ON TABLE passengers IS
'Таблица пассажиров. Хранит персональные данные пассажиров, для которых оформляются авиабилеты по заказам пользователей.';
COMMENT ON COLUMN passengers.id IS
'Первичный ключ таблицы пассажиров. Уникальный идентификатор пассажира.';
COMMENT ON COLUMN passengers.last_name IS
'Фамилия пассажира в соответствии с удостоверяющим личность документом.';
COMMENT ON COLUMN passengers.first_name IS
'Имя пассажира в соответствии с удостоверяющим личность документом.';
COMMENT ON COLUMN passengers.middle_name IS
'Отчество или дополнительное имя пассажира при наличии.';
COMMENT ON COLUMN passengers.birth_date IS
'Дата рождения пассажира.';
COMMENT ON COLUMN passengers.gender IS
'Пол пассажира.';
COMMENT ON COLUMN passengers.citizenship IS
'Гражданство пассажира.';
COMMENT ON COLUMN passengers.document_type IS
'Тип документа, удостоверяющего личность пассажира.';
COMMENT ON COLUMN passengers.document_number IS
'Номер документа, удостоверяющего личность пассажира.';
COMMENT ON COLUMN passengers.document_expiry_date IS
'Дата окончания срока действия документа пассажира.';
COMMENT ON COLUMN passengers.phone IS
'Контактный номер телефона пассажира.';
COMMENT ON COLUMN passengers.email IS
'Адрес электронной почты пассажира для направления маршрут-квитанции и уведомлений.';

CREATE TABLE airlines (
    id BIGSERIAL PRIMARY KEY,
    airline_name VARCHAR(150) NOT NULL,
    iata_code CHAR(2),
    icao_code CHAR(3),
    country VARCHAR(100),
    contact_phone VARCHAR(30),
    contact_email VARCHAR(150),
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    CONSTRAINT uq_airlines_name UNIQUE (airline_name),
    CONSTRAINT uq_airlines_iata UNIQUE (iata_code),
    CONSTRAINT uq_airlines_icao UNIQUE (icao_code),
    CONSTRAINT chk_airlines_status CHECK (status IN ('active', 'inactive'))
);
COMMENT ON TABLE airlines IS
'Справочная таблица авиакомпаний. Содержит сведения об авиаперевозчиках, выполняющих рейсы в системе.';
COMMENT ON COLUMN airlines.id IS
'Первичный ключ таблицы авиакомпаний. Уникальный идентификатор авиаперевозчика.';
COMMENT ON COLUMN airlines.airline_name IS
'Полное наименование авиакомпании.';
COMMENT ON COLUMN airlines.iata_code IS
'Двухсимвольный код авиакомпании по стандарту IATA.';
COMMENT ON COLUMN airlines.icao_code IS
'Трехсимвольный код авиакомпании по стандарту ICAO.';
COMMENT ON COLUMN airlines.country IS
'Страна регистрации авиакомпании.';
COMMENT ON COLUMN airlines.contact_phone IS
'Контактный номер телефона авиакомпании.';
COMMENT ON COLUMN airlines.contact_email IS
'Контактный адрес электронной почты авиакомпании.';
COMMENT ON COLUMN airlines.status IS
'Статус авиакомпании в системе, определяющий возможность использования ее рейсов.';

CREATE TABLE airports (
    id BIGSERIAL PRIMARY KEY,
    airport_name VARCHAR(200) NOT NULL,
    city VARCHAR(100) NOT NULL,
    country VARCHAR(100) NOT NULL,
    iata_code CHAR(3) NOT NULL UNIQUE,
    icao_code CHAR(4),
    timezone_name VARCHAR(64),
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    CONSTRAINT uq_airports_name_city UNIQUE (airport_name, city),
    CONSTRAINT uq_airports_icao UNIQUE (icao_code),
    CONSTRAINT chk_airports_status CHECK (status IN ('active', 'inactive'))
);
COMMENT ON TABLE airports IS
'Справочная таблица аэропортов. Хранит данные об аэропортах отправления и прибытия, используемых в маршрутах и рейсах.';
COMMENT ON COLUMN airports.id IS
'Первичный ключ таблицы аэропортов. Уникальный идентификатор аэропорта.';
COMMENT ON COLUMN airports.airport_name IS
'Официальное наименование аэропорта.';
COMMENT ON COLUMN airports.city IS
'Город, в котором расположен аэропорт.';
COMMENT ON COLUMN airports.country IS
'Страна, в которой расположен аэропорт.';
COMMENT ON COLUMN airports.iata_code IS
'Трехбуквенный код аэропорта по стандарту IATA.';
COMMENT ON COLUMN airports.icao_code IS
'Четырехбуквенный код аэропорта по стандарту ICAO.';
COMMENT ON COLUMN airports.timezone_name IS
'Часовой пояс аэропорта, используемый при расчете времени вылета и прилета.';
COMMENT ON COLUMN airports.status IS
'Статус использования аэропорта в системе.';

CREATE TABLE routes (
    id BIGSERIAL PRIMARY KEY,
    departure_airport_id BIGINT NOT NULL REFERENCES airports(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    arrival_airport_id BIGINT NOT NULL REFERENCES airports(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    route_code VARCHAR(20) UNIQUE,
    distance_km NUMERIC(10,2),
	estimated_duration_minutes TIMESTAMP NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT chk_routes_airports CHECK (departure_airport_id <> arrival_airport_id),
    CONSTRAINT uq_routes_direction UNIQUE (departure_airport_id, arrival_airport_id)
);
COMMENT ON TABLE routes IS
'Таблица маршрутов. Описывает связь между аэропортом отправления и аэропортом прибытия и используется при формировании рейсов.';
COMMENT ON COLUMN routes.id IS
'Первичный ключ таблицы маршрутов. Уникальный идентификатор маршрута.';
COMMENT ON COLUMN routes.departure_airport_id IS
'Внешний ключ на таблицу airports. Идентификатор аэропорта отправления по маршруту.';
COMMENT ON COLUMN routes.arrival_airport_id IS
'Внешний ключ на таблицу airports. Идентификатор аэропорта прибытия по маршруту.';
COMMENT ON COLUMN routes.distance_km IS
'Протяженность маршрута в километрах.';
COMMENT ON COLUMN routes.estimated_duration_minutes IS
'Ориентировочная продолжительность перелета по маршруту в минутах.';
COMMENT ON COLUMN routes.is_active IS
'Статус маршрута в системе.';

CREATE TABLE flights (
    id BIGSERIAL PRIMARY KEY,
    airline_id BIGINT NOT NULL REFERENCES airlines(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    route_id BIGINT NOT NULL REFERENCES routes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    flight_number VARCHAR(20) NOT NULL UNIQUE,
    departure_datetime TIMESTAMP NOT NULL,
    arrival_datetime TIMESTAMP NOT NULL,
    aircraft_type VARCHAR(100),
    total_seats INTEGER NOT NULL,
    available_seats INTEGER NOT NULL,
    flight_status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
    CONSTRAINT chk_flights_times CHECK (arrival_datetime > departure_datetime),
    CONSTRAINT chk_flights_total_seats CHECK (total_seats > 0),
    CONSTRAINT chk_flights_available_seats CHECK (available_seats >= 0 AND available_seats <= total_seats),
    CONSTRAINT chk_flights_status CHECK (flight_status IN ('scheduled', 'boarding', 'departed', 'arrived', 'cancelled', 'delayed'))
);
COMMENT ON TABLE flights IS
'Таблица рейсов. Содержит сведения о конкретных рейсах, включая номер рейса, авиакомпанию, маршрут, дату и время вылета и прилета, статус и количество доступных мест.';
COMMENT ON COLUMN flights.id IS
'Первичный ключ таблицы рейсов. Уникальный идентификатор рейса.';
COMMENT ON COLUMN flights.flight_number IS
'Номер рейса, отображаемый пользователю и используемый в операционной деятельности.';
COMMENT ON COLUMN flights.airline_id IS
'Внешний ключ на таблицу airlines. Идентификатор авиакомпании, выполняющей рейс.';
COMMENT ON COLUMN flights.route_id IS
'Внешний ключ на таблицу routes. Идентификатор маршрута, по которому выполняется рейс.';
COMMENT ON COLUMN flights.departure_datetime IS
'Дата и время отправления рейса.';
COMMENT ON COLUMN flights.arrival_datetime IS
'Дата и время прибытия рейса.';
COMMENT ON COLUMN flights.aircraft_type IS
'Тип воздушного судна, назначенного на выполнение рейса.';
COMMENT ON COLUMN flights.total_seats IS
'Общее количество мест на рейсе.';
COMMENT ON COLUMN flights.available_seats IS
'Количество мест, доступных для бронирования и продажи на текущий момент.';
COMMENT ON COLUMN flights.flight_status IS
'Текущий статус рейса, например запланирован, задержан, отменен или выполнен.';

CREATE TABLE service_classes (
    id BIGSERIAL PRIMARY KEY,
    class_name VARCHAR(50) NOT NULL UNIQUE,
    class_code VARCHAR(10) NOT NULL UNIQUE,
    baggage_allowance_kg INTEGER NOT NULL DEFAULT 0,
    cabin_baggage_kg INTEGER NOT NULL DEFAULT 0,
    refundable BOOLEAN NOT NULL DEFAULT FALSE,
    exchangeable BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT
);
COMMENT ON TABLE service_classes IS
'Справочная таблица классов обслуживания. Определяет доступные классы обслуживания пассажиров, используемые при формировании тарифов и билетов.';
COMMENT ON COLUMN service_classes.id IS
'Первичный ключ таблицы классов обслуживания. Уникальный идентификатор класса обслуживания.';
COMMENT ON COLUMN service_classes.class_name IS
'Наименование класса обслуживания, например экономический, бизнес или первый.';
COMMENT ON COLUMN service_classes.description IS
'Текстовое описание особенностей и условий соответствующего класса обслуживания.';
COMMENT ON COLUMN service_classes.baggage_allowance_kg IS
'Норма провоза багажа, предусмотренная для данного класса обслуживания.';

CREATE TABLE fares (
    id BIGSERIAL PRIMARY KEY,
    flight_id BIGINT NOT NULL REFERENCES flights(id) ON UPDATE CASCADE ON DELETE CASCADE,
    class_id BIGINT NOT NULL REFERENCES service_classes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    fare_code VARCHAR(30),
    price NUMERIC(12,2) NOT NULL,
    currency_code CHAR(3) NOT NULL DEFAULT 'XOF',
    baggage_included BOOLEAN NOT NULL DEFAULT TRUE,
    exchange_allowed BOOLEAN NOT NULL DEFAULT FALSE,
    refund_allowed BOOLEAN NOT NULL DEFAULT FALSE,
    fare_rules TEXT,
    CONSTRAINT chk_fares_price CHECK (price >= 0),
    CONSTRAINT uq_fares_flight_class UNIQUE (flight_id, class_id)
);
COMMENT ON TABLE fares IS
'Таблица тарифов. Содержит сведения о тарифах для конкретных рейсов и классов обслуживания, включая стоимость и условия применения.';
COMMENT ON COLUMN fares.id IS
'Первичный ключ таблицы тарифов. Уникальный идентификатор тарифа.';
COMMENT ON COLUMN fares.flight_id IS
'Внешний ключ на таблицу flights. Идентификатор рейса, к которому относится тариф.';
COMMENT ON COLUMN fares.class_id IS
'Внешний ключ на таблицу service_classes. Идентификатор класса обслуживания, для которого действует тариф.';
COMMENT ON COLUMN fares.price IS
'Стоимость перевозки по данному тарифу.';
COMMENT ON COLUMN fares.currency_code IS
'Код валюты, в которой выражена стоимость тарифа.';
COMMENT ON COLUMN fares.refund_allowed IS
'Условия возврата и обмена, применяемые к данному тарифу.';
COMMENT ON COLUMN fares.baggage_included IS
'Условия перевозки багажа, действующие в рамках тарифа.';

CREATE TABLE orders (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    order_number VARCHAR(30) NOT NULL UNIQUE,
    order_date_created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    order_status VARCHAR(30) NOT NULL DEFAULT 'created',
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    currency_code CHAR(3) NOT NULL DEFAULT 'XOF',
    payment_deadline TIMESTAMP,
    comment TEXT,
    CONSTRAINT chk_orders_total_amount CHECK (total_amount >= 0),
    CONSTRAINT chk_orders_status CHECK (order_status IN ('created', 'reserved', 'paid', 'ticketed', 'cancelled', 'refunded'))
);
COMMENT ON TABLE orders IS
'Таблица заказов. Хранит информацию о заказах, создаваемых пользователями при бронировании и покупке авиабилетов.';
COMMENT ON COLUMN orders.id IS
'Первичный ключ таблицы заказов. Уникальный идентификатор заказа.';
COMMENT ON COLUMN orders.user_id IS
'Внешний ключ на таблицу users. Идентификатор пользователя, оформившего заказ.';
COMMENT ON COLUMN orders.order_number IS
'Уникальный номер заказа, используемый для идентификации и поиска заказа в системе.';
COMMENT ON COLUMN orders.order_date_created_at IS
'Дата и время создания заказа.';
COMMENT ON COLUMN orders.total_amount IS
'Итоговая сумма заказа по всем включенным в него билетам и услугам.';
COMMENT ON COLUMN orders.order_status IS
'Текущий статус заказа, отражающий этап его обработки.';
COMMENT ON COLUMN orders.payment_deadline IS
'Предельная дата и время, до которых заказ должен быть оплачен.';

CREATE TABLE tickets (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON UPDATE CASCADE ON DELETE CASCADE,
    passenger_id BIGINT NOT NULL REFERENCES passengers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    flight_id BIGINT NOT NULL REFERENCES flights(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    fare_id BIGINT NOT NULL REFERENCES fares(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    ticket_number VARCHAR(30) NOT NULL UNIQUE,
    booking_reference VARCHAR(20),
    seat_number VARCHAR(10),
    baggage_count INTEGER NOT NULL DEFAULT 0,
    ticket_status VARCHAR(20) NOT NULL DEFAULT 'issued',
    issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_tickets_baggage_count CHECK (baggage_count >= 0),
    CONSTRAINT chk_tickets_status CHECK (ticket_status IN ('issued', 'void', 'refunded', 'used'))
);
COMMENT ON TABLE tickets IS
'Таблица билетов. Содержит сведения об оформленных билетах и связывает заказ, пассажира, рейс и выбранный тариф.';
COMMENT ON COLUMN tickets.id IS
'Первичный ключ таблицы билетов. Уникальный идентификатор билета.';
COMMENT ON COLUMN tickets.order_id IS
'Внешний ключ на таблицу orders. Идентификатор заказа, в рамках которого оформлен билет.';
COMMENT ON COLUMN tickets.passenger_id IS
'Внешний ключ на таблицу passengers. Идентификатор пассажира, на которого оформлен билет.';
COMMENT ON COLUMN tickets.flight_id IS
'Внешний ключ на таблицу flights. Идентификатор рейса, для которого выпущен билет.';
COMMENT ON COLUMN tickets.fare_id IS
'Внешний ключ на таблицу fares. Идентификатор выбранного тарифа.';
COMMENT ON COLUMN tickets.ticket_number IS
'Уникальный номер электронного билета.';
COMMENT ON COLUMN tickets.seat_number IS
'Номер места, назначенного пассажиру на рейсе.';
COMMENT ON COLUMN tickets.issued_at IS
'Дата и время оформления билета.';
COMMENT ON COLUMN tickets.ticket_status IS
'Текущий статус билета, например оформлен, аннулирован, возвращен или использован.';

CREATE TABLE payments (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON UPDATE CASCADE ON DELETE CASCADE,
    payment_method VARCHAR(30) NOT NULL,
    amount NUMERIC(12,2) NOT NULL,
    currency_code CHAR(3) NOT NULL DEFAULT 'XOF',
    transaction_id VARCHAR(100) UNIQUE,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'pending',
    payment_date_at TIMESTAMP,
    provider_name VARCHAR(100),
    provider_response TEXT,
    CONSTRAINT chk_payments_amount CHECK (amount >= 0),
    CONSTRAINT chk_payments_status CHECK (payment_status IN ('pending', 'paid', 'failed', 'cancelled', 'refunded'))
);
COMMENT ON TABLE payments IS
'Таблица платежей. Хранит сведения о платежных операциях по заказам, включая сумму, способ оплаты, статус и дату проведения платежа.';
COMMENT ON COLUMN payments.id IS
'Первичный ключ таблицы платежей. Уникальный идентификатор платежной операции.';
COMMENT ON COLUMN payments.order_id IS
'Внешний ключ на таблицу orders. Идентификатор заказа, к которому относится платеж.';
COMMENT ON COLUMN payments.payment_date_at IS
'Дата и время регистрации платежной операции.';
COMMENT ON COLUMN payments.amount IS
'Сумма платежа по заказу.';
COMMENT ON COLUMN payments.payment_method IS
'Способ оплаты, использованный пользователем при внесении платежа.';
COMMENT ON COLUMN payments.payment_status IS
'Статус платежа, отражающий результат его обработки.';
COMMENT ON COLUMN payments.transaction_id IS
'Уникальный номер транзакции, предоставляемый платежной системой или внутренним сервисом обработки платежей.';

CREATE TABLE notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
    notification_type VARCHAR(30) NOT NULL DEFAULT 'system',
    message_text TEXT NOT NULL,
    sent_date_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_date_at TIMESTAMP,
    delivery_status VARCHAR(20) NOT NULL DEFAULT 'sent',
    CONSTRAINT chk_notifications_type CHECK (notification_type IN ('system', 'email', 'sms', 'payment', 'ticket')),
    CONSTRAINT chk_notifications_delivery_status CHECK (delivery_status IN ('queued', 'sent', 'delivered', 'read', 'failed'))
);
COMMENT ON TABLE notifications IS
'Таблица уведомлений. Предназначена для хранения уведомлений, отправляемых пользователям при изменении состояния заказа, оплаты или оформления билета.';
COMMENT ON COLUMN notifications.id IS
'Первичный ключ таблицы уведомлений. Уникальный идентификатор уведомления.';
COMMENT ON COLUMN notifications.user_id IS
'Внешний ключ на таблицу users. Идентификатор пользователя, которому адресовано уведомление.';
COMMENT ON COLUMN notifications.notification_type IS
'Тип уведомления, например информационное, платежное, сервисное или системное.';
COMMENT ON COLUMN notifications.message_text IS
'Текст уведомления, отображаемый пользователю.';
COMMENT ON COLUMN notifications.sent_date_at IS
'Дата и время отправки или формирования уведомления.';
COMMENT ON COLUMN notifications.read_date_at IS
'Признак прочтения уведомления пользователем.';

CREATE INDEX idx_routes_departure_airport_id ON routes(departure_airport_id);
CREATE INDEX idx_routes_arrival_airport_id ON routes(arrival_airport_id);
CREATE INDEX idx_flights_airline_id ON flights(airline_id);
CREATE INDEX idx_flights_route_id ON flights(route_id);
CREATE INDEX idx_flights_departure_time ON flights(departure_datetime);
CREATE INDEX idx_fares_flight_id ON fares(flight_id);
CREATE INDEX idx_fares_class_id ON fares(class_id);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_created_at ON orders(order_date_created_at);
CREATE INDEX idx_tickets_order_id ON tickets(order_id);
CREATE INDEX idx_tickets_passenger_id ON tickets(passenger_id);
CREATE INDEX idx_tickets_flight_id ON tickets(flight_id);
CREATE INDEX idx_tickets_fare_id ON tickets(fare_id);
CREATE INDEX idx_payments_order_id ON payments(order_id);
CREATE INDEX idx_notifications_user_id ON notifications(user_id);