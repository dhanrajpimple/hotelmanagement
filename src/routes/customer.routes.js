const { Router } = require('express');
const {
  createCustomer,
  getAllCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
} = require('../controllers/customer.controller');
const validateRequest = require('../middleware/validateRequest');

const router = Router();

router.post('/',     validateRequest(['name', 'email']), createCustomer);
router.get('/',                                          getAllCustomers);
router.get('/:id',                                       getCustomerById);
router.put('/:id',                                       updateCustomer);
router.delete('/:id',                                    deleteCustomer);

module.exports = router;
