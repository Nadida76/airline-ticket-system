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

CREATE TABLE airlines (
    id BIGSERIAL PRIMARY KEY,
    airline_name VARCHAR(150) NOT NULL UNIQUE,
    iata_code CHAR(2) UNIQUE,
    icao_code CHAR(3) UNIQUE,
    country VARCHAR(100),
    contact_phone VARCHAR(30),
    contact_email VARCHAR(150),
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    CONSTRAINT chk_airlines_status CHECK (status IN ('active', 'inactive'))
);

CREATE TABLE airports (
    id BIGSERIAL PRIMARY KEY,
    airport_name VARCHAR(200) NOT NULL,
    city VARCHAR(100) NOT NULL,
    country VARCHAR(100) NOT NULL,
    iata_code CHAR(3) NOT NULL UNIQUE,
    icao_code CHAR(4) UNIQUE,
    timezone_name VARCHAR(64),
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    CONSTRAINT uq_airports_name_city UNIQUE (airport_name, city),
    CONSTRAINT chk_airports_status CHECK (status IN ('active', 'inactive'))
);

CREATE TABLE routes (
    id BIGSERIAL PRIMARY KEY,
    departure_airport_id BIGINT NOT NULL REFERENCES airports(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    arrival_airport_id BIGINT NOT NULL REFERENCES airports(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    route_code VARCHAR(20) UNIQUE,
    distance_km NUMERIC(10,2),
    estimated_duration_minutes INTEGER NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT chk_routes_airports CHECK (departure_airport_id <> arrival_airport_id),
    CONSTRAINT chk_routes_duration CHECK (estimated_duration_minutes > 0),
    CONSTRAINT uq_routes_direction UNIQUE (departure_airport_id, arrival_airport_id)
);

CREATE TABLE service_classes (
    id BIGSERIAL PRIMARY KEY,
    class_name VARCHAR(50) NOT NULL UNIQUE,
    class_code VARCHAR(10) NOT NULL UNIQUE,
    baggage_allowance_kg INTEGER NOT NULL DEFAULT 0,
    cabin_baggage_kg INTEGER NOT NULL DEFAULT 0,
    refundable BOOLEAN NOT NULL DEFAULT FALSE,
    exchangeable BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT,
    CONSTRAINT chk_service_classes_baggage CHECK (baggage_allowance_kg >= 0),
    CONSTRAINT chk_service_classes_cabin_baggage CHECK (cabin_baggage_kg >= 0)
);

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

CREATE TABLE orders (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    flight_id BIGINT NOT NULL REFERENCES flights(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    fare_id BIGINT NOT NULL REFERENCES fares(id) ON UPDATE CASCADE ON DELETE RESTRICT,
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

CREATE TABLE passengers (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES orders(id) ON UPDATE CASCADE ON DELETE CASCADE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    birth_date DATE NOT NULL,
    gender VARCHAR(20),
    citizenship VARCHAR(100),
    document_type VARCHAR(30) NOT NULL DEFAULT 'passport',
    document_number VARCHAR(50) NOT NULL,
    document_expiry_date DATE,
    phone VARCHAR(30),
    email VARCHAR(150),
    CONSTRAINT chk_passengers_gender CHECK (gender IS NULL OR gender IN ('male', 'female', 'other'))
);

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

CREATE TABLE IF NOT EXISTS auth_sessions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sid VARCHAR(128) NOT NULL UNIQUE,
    refresh_token_hash VARCHAR(255),
    user_agent TEXT,
    ip_address VARCHAR(64),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP NULL
);

CREATE INDEX IF NOT EXISTS ix_auth_sessions_user_id
    ON auth_sessions(user_id);

CREATE INDEX IF NOT EXISTS ix_auth_sessions_sid
    ON auth_sessions(sid);

CREATE INDEX IF NOT EXISTS ix_auth_sessions_expires_at
    ON auth_sessions(expires_at);

CREATE INDEX IF NOT EXISTS ix_auth_sessions_revoked_at
    ON auth_sessions(revoked_at);
    
CREATE INDEX idx_routes_departure_airport_id ON routes(departure_airport_id);
CREATE INDEX idx_routes_arrival_airport_id ON routes(arrival_airport_id);
CREATE INDEX idx_flights_airline_id ON flights(airline_id);
CREATE INDEX idx_flights_route_id ON flights(route_id);
CREATE INDEX idx_flights_departure_time ON flights(departure_datetime);
CREATE INDEX idx_fares_flight_id ON fares(flight_id);
CREATE INDEX idx_fares_class_id ON fares(class_id);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_flight_id ON orders(flight_id);
CREATE INDEX idx_orders_fare_id ON orders(fare_id);
CREATE INDEX idx_orders_created_at ON orders(order_date_created_at);
CREATE INDEX idx_passengers_order_id ON passengers(order_id);
CREATE INDEX idx_passengers_document_number ON passengers(document_number);
CREATE INDEX idx_tickets_order_id ON tickets(order_id);
CREATE INDEX idx_tickets_passenger_id ON tickets(passenger_id);
CREATE INDEX idx_tickets_flight_id ON tickets(flight_id);
CREATE INDEX idx_tickets_fare_id ON tickets(fare_id);
CREATE INDEX idx_payments_order_id ON payments(order_id);
CREATE INDEX idx_notifications_user_id ON notifications(user_id);

COMMENT ON TABLE users IS 'Таблица пользователей системы.';
COMMENT ON TABLE airlines IS 'Справочная таблица авиакомпаний.';
COMMENT ON TABLE airports IS 'Справочная таблица аэропортов.';
COMMENT ON TABLE routes IS 'Таблица маршрутов между аэропортами.';
COMMENT ON TABLE service_classes IS 'Справочная таблица классов обслуживания.';
COMMENT ON TABLE flights IS 'Таблица рейсов.';
COMMENT ON TABLE fares IS 'Таблица тарифов по рейсам и классам обслуживания.';
COMMENT ON TABLE orders IS 'Таблица заказов пользователей.';
COMMENT ON TABLE passengers IS 'Пассажиры, привязанные к заказу.';
COMMENT ON TABLE tickets IS 'Таблица оформленных билетов.';
COMMENT ON TABLE payments IS 'Таблица платежей по заказам.';
COMMENT ON TABLE notifications IS 'Таблица пользовательских уведомлений.';

INSERT INTO users (username, password_hash, email, phone, role, account_status) VALUES
('SSLopes', 'Na29021030!', 'nadida76@gmail.com', '+245900000001', 'passenger', 'active'),
('operator1', 'demo_hash_operator', 'operator1@gmail.gw.com', '+245900000002', 'operator', 'active'),
('SarahLopes', 'Na29021030!', 'sarahlopes@gmail.gw.com', '+245900000003', 'admin', 'active');

INSERT INTO airlines (airline_name, iata_code, icao_code, country, contact_phone, contact_email, status) VALUES
('Guinea Bissau Airways', 'GB', 'GBW', 'Guinea-Bissau', '+2454400001', 'info@gbairways.example', 'active'),
('West Africa Connect', 'WC', 'WAC', 'Senegal', '+2213300001', 'support@wac.example', 'active');

INSERT INTO airports (airport_name, city, country, iata_code, icao_code, timezone_name, status) VALUES
('Osvaldo Vieira International Airport', 'Bissau', 'Guinea-Bissau', 'OXB', 'GGOV', 'Africa/Bissau', 'active'),
('Blaise Diagne International Airport', 'Dakar', 'Senegal', 'DSS', 'GOBD', 'Africa/Dakar', 'active'),
('Nelson Mandela International Airport', 'Praia', 'Cabo Verde', 'RAI', 'GVNP', 'Atlantic/Cape_Verde', 'active'),
('Humberto Delgado Airport', 'Lisbon', 'Portugal', 'LIS', 'LPPT', 'Europe/Lisbon', 'active');

INSERT INTO routes (departure_airport_id, arrival_airport_id, route_code, distance_km, estimated_duration_minutes, is_active) VALUES
(1, 2, 'OXB-DSS', 360.00, 70, TRUE),
(1, 3, 'OXB-RAI', 890.00, 150, TRUE),
(1, 4, 'OXB-LIS', 3010.00, 280, TRUE),
(2, 1, 'DSS-OXB', 360.00, 70, TRUE);

INSERT INTO service_classes (class_name, class_code, baggage_allowance_kg, cabin_baggage_kg, refundable, exchangeable, description) VALUES
('Economy', 'ECON', 20, 8, FALSE, TRUE, 'Базовый экономический класс обслуживания.'),
('Business', 'BUS', 30, 10, TRUE, TRUE, 'Бизнес-класс с расширенными условиями.'),
('First', 'FIRST', 40, 12, TRUE, TRUE, 'Первый класс с максимальным уровнем сервиса.');

INSERT INTO flights (airline_id, route_id, flight_number, departure_datetime, arrival_datetime, aircraft_type, total_seats, available_seats, flight_status) VALUES
(1, 1, 'GB101', '2026-04-10 09:00:00', '2026-04-10 10:10:00', 'ATR 72', 72, 48, 'scheduled'),
(1, 2, 'GB202', '2026-04-11 11:30:00', '2026-04-11 14:00:00', 'Embraer 190', 96, 60, 'scheduled'),
(2, 3, 'WC303', '2026-04-12 22:00:00', '2026-04-13 02:40:00', 'Airbus A320', 150, 105, 'scheduled'),
(2, 4, 'WC104', '2026-04-15 16:00:00', '2026-04-15 17:10:00', 'ATR 72', 72, 50, 'scheduled');

INSERT INTO fares (flight_id, class_id, fare_code, price, currency_code, baggage_included, exchange_allowed, refund_allowed, fare_rules) VALUES
(1, 1, 'GB101-ECON', 185.00, 'XOF', TRUE, FALSE, FALSE, 'Невозвратный тариф эконом-класса.'),
(1, 2, 'GB101-BUS', 320.00, 'XOF', TRUE, TRUE, TRUE, 'Возвратный тариф бизнес-класса.'),
(2, 1, 'GB202-ECON', 260.00, 'XOF', TRUE, TRUE, FALSE, 'Экономический тариф.'),
(2, 2, 'GB202-BUS', 470.00, 'XOF', TRUE, TRUE, TRUE, 'Бизнес-тариф.'),
(3, 1, 'WC303-ECON', 540.00, 'XOF', TRUE, TRUE, FALSE, 'Экономический тариф на международный рейс.'),
(3, 2, 'WC303-BUS', 930.00, 'XOF', TRUE, TRUE, TRUE, 'Бизнес-тариф на международный рейс.'),
(4, 1, 'WC104-ECON', 180.00, 'XOF', TRUE, FALSE, FALSE, 'Экономический тариф обратного рейса.');

-- Демонстрационный заказ с реальными связями
INSERT INTO orders (user_id, flight_id, fare_id, order_number, order_status, total_amount, currency_code, payment_deadline, comment) VALUES
(1, 1, 1, 'ORD-DEMO-0001', 'ticketed', 185.00, 'XOF', '2026-04-09 23:59:59', 'Демонстрационный заказ');

INSERT INTO passengers (order_id, first_name, last_name, middle_name, birth_date, gender, citizenship, document_type, document_number, document_expiry_date, phone, email) VALUES
(1, 'Senikson', 'Lopes', 'Sandro', '1996-04-12', 'male', 'Guinea-Bissau', 'passport', 'C00234565', '2031-04-11', '+245955000001', 'sandro.lopes@gmail.com'),
(1, 'Maria', 'Silva', NULL, '1998-09-03', 'female', 'Portugal', 'passport', 'C00543214', '2030-09-02', '+351910000001', 'maria.silva@gmail.com');

INSERT INTO payments (order_id, payment_method, amount, currency_code, transaction_id, payment_status, payment_date_at, provider_name, provider_response) VALUES
(1, 'bank_card', 185.00, 'XOF', 'TXN-DEMO-0001', 'paid', '2026-04-09 18:42:00', 'DemoPay', 'Payment successful');

INSERT INTO tickets (order_id, passenger_id, flight_id, fare_id, ticket_number, booking_reference, seat_number, baggage_count, ticket_status, issued_at) VALUES
(1, 1, 1, 1, 'TKT-DEMO-0001', 'ORD-DEMO-0001', '12A', 1, 'issued', '2026-04-09 18:43:00'),
(1, 2, 1, 1, 'TKT-DEMO-0002', 'ORD-DEMO-0001', '12B', 1, 'issued', '2026-04-09 18:43:10');

UPDATE flights SET available_seats = available_seats - 2 WHERE id = 1;

INSERT INTO notifications (user_id, notification_type, message_text, sent_date_at, delivery_status) VALUES
(1, 'payment', 'Оплата по заказу ORD-DEMO-0001 успешно выполнена.', '2026-04-09 18:42:05', 'sent'),
(1, 'ticket', 'Ваши электронные билеты TKT-DEMO-0001 и TKT-DEMO-0002 успешно оформлены.', '2026-04-09 18:43:05', 'sent');