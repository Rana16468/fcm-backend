import express, { Application, Request, Response } from "express";
import cors from "cors";
import cron from "node-cron";
import router from "./app/routes";
import globalErrorHandler from "./app/middlewares/globalErrorHandler";
import notFound from "./app/middlewares/notFound";
import cookieParser from "cookie-parser";
import monitorRouter, { recordRequestMetrics } from "./app/utils/metrics/metricsMiddleware";
import systemArtc from "./app/utils/metrics/systemArtc";
import config from "./app/config";
import autoPaymentVarification from "./app/utils/autoPaymentVarification";
import DeleteUnAuthPayment from "./app/utils/DeleteUnAuthPayment";
import { checkMetaIntoDb } from "./app/modules/products/products.services";




const app: Application = express();

// CORS কনফিগারেশন সংশোধন করা হয়েছে
app.use(
  cors({
    origin: config.allowed_origins,
    credentials: true,
  })
);

// parsers
app.use(express.json());
app.use(cookieParser());
app.use(recordRequestMetrics);

// router setup
app.use("/api/v1", router);
app.use("/api/v1/monitor", monitorRouter);

// autoPaymentVarification

app.get("/", (req: Request, res: Response) => {
  res.send(systemArtc());
});

cron.schedule("*/15 * * * *", async () => {

  try {
    await autoPaymentVarification();

  } catch (error) {
    console.error("Auto payment verification cron failed:", error);
  } finally {

  }
});
cron.schedule("*/30 * * * *", async () => {
  const result = await DeleteUnAuthPayment();
  console.log(result);
});

// cron.schedule("* * * * *", async () => {
//   try {
//     await checkMetaIntoDb();
//   } catch (error) {
//     console.error("Check Meta Into DB cron failed:", error);
//   }
// });

app.use(globalErrorHandler);

app.use(notFound);

export default app;

//docker build command 
/*
1. docker-compose down
2. docker-compose up --build -d
3. docker-compose logs -f backend
*/

// radis 

/* docker stop ts_express_redis
docker start ts_express_redis */

// radis run docker run -d --name ts_express_redis -p 6379:6379 redis:7-alpine