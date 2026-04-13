# Hotel Management System API

A production-grade backend for managing hotel customers, rooms, and bookings. Built with Node.js, Express, and PostgreSQL using raw SQL queries and SERIALIZABLE transactions to ensure data integrity.

## 🚀 Tech Stack

- **Runtime**: Node.js (v20+)
- **Framework**: Express.js
- **Database**: PostgreSQL
- **Database Driver**: `pg` (Pool)
- **Testing**: Jest + Supertest
- **Containerization**: Docker + Docker Compose

## 🛠️ Key Features

- **Double Booking Prevention**: Uses PostgreSQL `SERIALIZABLE` isolation level and overlap checks to prevent race conditions during booking creation.
- **Transactional Integrity**: All booking state transitions (check-in, check-out, cancellation) are wrapped in transactions.
- **RESTful API**: Clean separation of concerns with controllers and routes.
- **Error Handling**: Centralized error middleware mapping DB constraints to human-readable responses.
- **Multi-stage Docker Build**: Optimized production image running as a non-root user.

---

## 🏃 Getting Started

### 1. Prerequisites
- Docker & Docker Compose
- Node.js & npm (for local development/testing)

### 2. Quick Start with Docker
The easiest way to get the system running is using Docker Compose. This starts the app, a production DB, and a separate test DB.

```bash
# Clone the repository
# cd hotel-management

# Start all services
docker-compose up -d
```
The API will be available at `http://localhost:3000`.

### 3. Local Development
If you prefer running Node.js locally:
1.  **Environment Setup**:
    ```bash
    cp .env.example .env
    # Update .env with your local PostgreSQL credentials
    ```
2.  **Install Dependencies**:
    ```bash
    npm install
    ```
3.  **Run Migrations**:
    ```bash
    # Ensure your DB exists, then run the schema
    psql -d hotel_management -f src/sql/schema.sql
    ```
4.  **Start the Server**:
    ```bash
    npm run dev
    ```

### 4. Running Tests
Tests run against the isolated `hotel_test` database (port 5433 by default in Docker).
```bash
npm test
```

---

## 📖 API Documentation & `curl` Examples

### 👥 Customers (`/api/customers`)

**Create Customer**
```bash
curl -X POST http://localhost:3000/api/customers \
-H "Content-Type: application/json" \
-d '{
  "name": "Jane Doe",
  "email": "jane.doe@example.com",
  "phone": "+1234567890"
}'
```

**Get All Customers**
```bash
curl http://localhost:3000/api/customers
```

**Update Customer**
```bash
curl -X PUT http://localhost:3000/api/customers/1 \
-H "Content-Type: application/json" \
-d '{
  "name": "Jane Updated"
}'

**Delete Customer**
```bash
curl -X DELETE http://localhost:3000/api/customers/1
```

```

---

### 🛏️ Rooms (`/api/rooms`)

**Add a Room**
```bash
curl -X POST http://localhost:3000/api/rooms \
-H "Content-Type: application/json" \
-d '{
  "room_number": "101",
  "type": "suite",
  "price_per_night": 250.00
}'
```

**Get Available Rooms**
```bash
curl http://localhost:3000/api/rooms?status=available
```

---

### 📅 Bookings (`/api/bookings`)

**Create a Booking**
(Automatically calculates `total_amount` based on nights)
```bash
curl -X POST http://localhost:3000/api/bookings \
-H "Content-Type: application/json" \
-d '{
  "customer_id": 1,
  "room_id": 1,
  "check_in": "2026-05-01",
  "check_out": "2026-05-05"
}'
```

**Check-in Guest**
(Changes booking status to `checked_in` and room to `occupied`)
```bash
curl -X PATCH http://localhost:3000/api/bookings/1/checkin
```

**Check-out Guest**
(Changes booking status to `checked_out` and room back to `available`)
```bash
curl -X PATCH http://localhost:3000/api/bookings/1/checkout
```

**Cancel Booking**
(Only allowed if status is `confirmed`)
```bash
curl -X DELETE http://localhost:3000/api/bookings/1
```

**Get All Bookings (with JOINs)**
```bash
curl http://localhost:3000/api/bookings
```

---

## 🛡️ Validation & Errors

All error responses follow this shape:
```json
{
  "error": true,
  "message": "Human readable message",
  "status": 400
}
```
Common status codes:
- `400`: Missing fields or invalid dates.
- `404`: Record not found.
- `409`: Double booking conflict or unique constraint violation.
