import express from "express";
import UserRoutes from "../modules/User/user.route";
import SupplierRoutes from "../modules/supplier/supplier.route";
import ProductsRoutes from "../modules/products/products.route";
import TransactionsRoutes from "../modules/transactions/transactions.route";
import InvoicesRouter from "../modules/Invoices/Invoices.route";
import ExpensesRouter from "../modules/expenses/expenses.route";
import InsightsRouter from "../modules/Insights/Insights.route";
import SubscriptionUserRouter from "../modules/subscription_user/subscription_user.route";
import PaymentRouter from "../modules/payment/payment.route";



const router = express.Router();

const moduleRoutes = [


  {
    path: "/user",
    route: UserRoutes
  },
  {
    path: "/supplier",
    route: SupplierRoutes
  },
  {
    path: "/product",
    route: ProductsRoutes
  },
  {
    path: "/transaction",
    route: TransactionsRoutes
  },
  {
    path: "/invoices",
    route: InvoicesRouter
  },
  {
    path: "/expenses",
    route: ExpensesRouter
  },
  {
    path: "/insights",
    route: InsightsRouter
  },
  {
    path: '/subscription_user',
    route: SubscriptionUserRouter
  },
  {
    path: '/payment',
    route: PaymentRouter
  }

];

moduleRoutes.forEach((route) => router.use(route.path, route.route));

export default router;