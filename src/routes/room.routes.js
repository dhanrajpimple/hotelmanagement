const { Router } = require('express');
const { createRoom, getAllRooms, updateRoom } = require('../controllers/room.controller');
const validateRequest = require('../middleware/validateRequest');

const router = Router();

router.post('/', validateRequest(['room_number', 'type', 'price_per_night']), createRoom);
router.get('/',                                                                getAllRooms);
router.put('/:id',                                                             updateRoom);

module.exports = router;
