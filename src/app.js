require('dotenv').config();

const express = require('express');
const errorHandler = require('./middleware/errorHandler');


const customerRoutes = require('./routes/customer.routes');
const roomRoutes     = require('./routes/room.routes');
const bookingRoutes  = require('./routes/booking.routes');

const app = express();

// ── Body parsing ──────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Health check ──────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.status(200).json({ success: true, message: 'Server is healthy.' });
});

// ── API Routes ────────────────────────────────────────────────
app.use('/api/customers', customerRoutes);
app.use('/api/rooms',     roomRoutes);
app.use('/api/bookings',  bookingRoutes);

// ── 404 handler for unknown routes ───────────────────────────
app.use((req, res) => {
  res.status(404).json({
    error: true,
    message: `Route ${req.method} ${req.originalUrl} not found.`,
    status: 404,
  });
});

// ── Central error handler (must be last) ──────────────────────
app.use(errorHandler);

module.exports = app;

