import express from 'express';
import auth from '../../middlewares/auth';
import { Role } from '@prisma/client';
import validationRequest from '../../middlewares/validationRequest';
import SubscriptionUserValidation from './subscription_user.validation';
import SubscriptionUserController from './subscription_user.controller';


const router = express.Router();


router.post('/added_subscription_user', auth(Role.ADMIN),
    validationRequest(SubscriptionUserValidation.createSubscriptionUserSchema),
    SubscriptionUserController.addedSubscriptionUser
);


router.get(
  "/my-status",
  auth(Role.USER),
  SubscriptionUserController.mySubscriptionStatus
);

const SubscriptionUserRouter = router;

export default SubscriptionUserRouter