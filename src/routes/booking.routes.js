const { Router } = require('express');
const {
  createBooking,
  getAllBookings,
  cancelBooking,
  checkIn,
  checkOut,
} = require('../controllers/booking.controller');
const validateRequest = require('../middleware/validateRequest');

const router = Router();

router.post('/',               validateRequest(['customer_id', 'room_id', 'check_in', 'check_out']), createBooking);
router.get('/',                                                                                        getAllBookings);
router.delete('/:id',                                                                                  cancelBooking);
router.patch('/:id/checkin',                                                                           checkIn);
router.patch('/:id/checkout',                                                                          checkOut);

module.exports = router;
