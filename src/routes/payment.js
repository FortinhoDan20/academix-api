const express = require('express')
const { auth } = require('../middleware/authMiddleware')
const { getAllPaids, getCurrentPaids, putYearAllPayment } = require('../controllers/payment')
const router = new express.Router()



router.get('/all', auth, getAllPaids)

router.get('/current', auth, getCurrentPaids)

router.patch('/update', putYearAllPayment)






module.exports = router