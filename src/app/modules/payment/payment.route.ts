

import express from 'express';
import auth from '../../middlewares/auth';
import { Role } from '@prisma/client';
import validationRequest from '../../middlewares/validationRequest';
import PaymentValidation from './payment.validation';
import PaymentController from './payment.controller';

const router = express.Router();


router.post("/payment-recorded",
    auth(Role.USER),
    validationRequest(PaymentValidation.createPaymentSchema),
    PaymentController.paymentRecorded);

router.get('/ip-address', PaymentController.checkedServerIpAddress);

router.get('/latest-payment-status', auth(Role.USER), PaymentController.getLatestPaymentStatus);

router.get('/verify-subscription-plan/:paymantId/:userId',
    auth(Role.ADMIN),
    PaymentController.verifySubscriptionPayment
);

router.patch("/review-auto-payment",
    auth(Role.ADMIN),
    validationRequest(PaymentValidation.ReviewAutoPaymentSchema),
    PaymentController.reviewAutoPaymentByAdmin);

router.get("/all-payment", auth(Role.ADMIN), PaymentController.findByAllPayment)

const PaymentRouter = router;
export default PaymentRouter