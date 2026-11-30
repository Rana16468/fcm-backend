import { RequestHandler, Response } from "express";
import catchAsync from "../../utils/asyncCatch";
import SubscriptionUserServices from "./subscription_user.services";
import sendResponse from "../../utils/sendResponse";
import status from "http-status";
import jwt from "jsonwebtoken";
import config from "../../config";

const SUB_COOKIE_NAME = "sub_sig";
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

interface ISubSignedPayload {
  userId: string;
  hasSubscription: boolean;
  plan: "free" | "paid" | null;
  startOn: string | Date | null;
  endOn: string | Date | null;
}

const getCookieOptions = () => {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? "none" : "lax") as "none" | "lax",
    path: "/",
  };
};
export const clearSubStatusCookie = (res: Response) => {
  res.clearCookie(SUB_COOKIE_NAME, getCookieOptions());
};

const addedSubscriptionUser: RequestHandler = catchAsync(async (req, res) => {
  const result = await SubscriptionUserServices.addedSubscriptionUserIntoDb(req.body);

  // নতুন সাবস্ক্রিপশন যোগ/আপডেট হলে পুরনো ১৫ মিনিটের কুকি ক্লিয়ার করে দিবে
  clearSubStatusCookie(res);

  sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message: "Successfully Recorded",
    data: result,
  });
});

const mySubscriptionStatus: RequestHandler = catchAsync(async (req, res) => {
  const userId = req.user.id as string;
  const secret = config.jwt_access_secret as string;

  const rawCookie = req.cookies?.[SUB_COOKIE_NAME];

  if (rawCookie) {
    try {
      const decoded = jwt.verify(rawCookie, secret) as ISubSignedPayload;

      const isSameUser = decoded.userId === userId;
      const isNotExpired = decoded.endOn
        ? Date.now() < new Date(decoded.endOn).getTime()
        : false;

      if (isSameUser && (!decoded.hasSubscription || isNotExpired)) {
        return sendResponse(res, {
          statusCode: status.OK,
          success: true,
          message: "Find My Supscription Status",
          data: {
            hasSubscription: decoded.hasSubscription,
            plan: decoded.plan,
            startOn: decoded.startOn,
            endOn: decoded.endOn,
          },
        });
      }
    } catch {
      // কুকি মেয়াদোত্তীর্ণ বা সিগনেচার ইনভ্যালিড হলে নিচে DB থেকে ফ্রেশ আনা হবে
    }
  }

  const result = await SubscriptionUserServices.mySubscriptionStatusIntoDb(userId);

  const signedToken = jwt.sign(
    {
      userId,
      hasSubscription: result.hasSubscription,
      plan: result.plan,
      startOn: result.startOn,
      endOn: result.endOn,
    },
    secret,
    { expiresIn: "15m" }
  );

  res.cookie(SUB_COOKIE_NAME, signedToken, {
    ...getCookieOptions(),
    maxAge: FIFTEEN_MINUTES_MS,
  });

  return sendResponse(res, {
    statusCode: status.OK,
    success: true,
    message: "Find My Supscription Status",
    data: result,
  });
});

const SubscriptionUserController = {
  addedSubscriptionUser,
  mySubscriptionStatus,
  clearSubStatusCookie,
};

export default SubscriptionUserController;