import { RequestHandler } from "express";
import catchAsync from "../../utils/asyncCatch";
import PaymentServices from "./payment.services";
import sendResponse from "../../utils/sendResponse";
import status from "http-status";

const paymentRecorded: RequestHandler = catchAsync(async (req, res) => {

    const result = await PaymentServices.paymentRecordedIntoDb(req.user.id, req.body);
    sendResponse(res, {
        statusCode: status.OK,
        success: true,
        message: 'Payment Successfully Recorded',
        data: result,
    });
});

const checkedServerIpAddress: RequestHandler = catchAsync(async (req, res) => {

    const result = await PaymentServices.checkedServerIpAddress();
    sendResponse(res, {
        statusCode: status.OK,
        success: true,
        message: 'Successfully Find By Ip Address',
        data: result,
    });
});


const getLatestPaymentStatus: RequestHandler = catchAsync(async (req, res) => {

    const result = await PaymentServices.getLatestPaymentStatusFromDb(req.user.id);
    sendResponse(res, {
        statusCode: status.OK,
        success: true,
        message: 'Successfully Find By Latets Info',
        data: result,
    });
});

const verifySubscriptionPayment: RequestHandler = catchAsync(async (req, res) => {


    const result = await PaymentServices.verifySubscriptionPaymentIntoDb(req.params.paymantId as string, req.params.userId as string);
    sendResponse(res, {
        statusCode: status.OK,
        success: true,
        message: 'Successfully Verify  Payment',
        data: result,
    });
});

const reviewAutoPaymentByAdmin: RequestHandler = catchAsync(async (req, res) => {

    const { paymentId, action } = req.body;

    const result = await PaymentServices.reviewAutoPaymentByAdminIntoDb(paymentId, action)
    sendResponse(res, {
        statusCode: status.OK,
        success: true,
        message: 'Successfully Review',
        data: result,
    });

});


const findByAllPayment: RequestHandler = catchAsync(async (req, res) => {
    const result = await PaymentServices.findByAllPaymentIntoDb(req.query)
    sendResponse(res, {
        statusCode: status.OK,
        success: true,
        message: 'Successfully Find By All Payment',
        data: result,
    });

})

const PaymentController = {
    paymentRecorded,
    checkedServerIpAddress,
    getLatestPaymentStatus,
    verifySubscriptionPayment,
    reviewAutoPaymentByAdmin,
    findByAllPayment
};
export default PaymentController