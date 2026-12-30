import status from 'http-status';
import { meta, QueryBuilder, QueryParams } from '../../builder/QueryBuilder';
import AppError from '../../errors/AppError';
import catchError from '../../errors/catchError';
import prisma from '../../shared/prisma';
import { searchableFields } from './products.constant';
import { Prisma } from '@prisma/client';

type CreateProductPayload = {
  productName: string;
  quantity: number;
  price: number;
  date: Date | string;
  supplierId: string;
};

type UpdateProductPayload = Partial<Pick<CreateProductPayload, 'productName' | 'quantity' | 'price' | 'date'>>;

const ensureOwnedSupplier = async (userId: string, supplierId: string) => {
  const supplier = await prisma.suppliers.findFirst({
    where: { id: supplierId, userId, isDeleted: false },
    select: { id: true },
  });

  if (!supplier) {
    throw new AppError(status.NOT_FOUND, 'Supplier not found.');
  }
};

const createProductIntoDb = async (payload: CreateProductPayload, userId: string) => {
  try {
    await ensureOwnedSupplier(userId, payload.supplierId);
    await prisma.products.create({
      data: {
        ...payload,
        userId,
        date: payload.date instanceof Date ? payload.date : new Date(payload.date),
        totalAmount: payload.quantity * payload.price,
      },
    });
    return {
      status: true,
      message: "Product created successfully"
    }
  } catch (error) {
    throw catchError(error);
  }
};

const getProductsFromDb = async (userId: string, query: QueryParams) => {
  try {
    const queryBuilder = new QueryBuilder(query);
    queryBuilder.search(searchableFields); // searchableFields তোমার প্রয়োজনমতো ডিফাইন করা থাকবে

    // যদি supplierId পাঠানো হয়, তবেই ফিল্টার করবে
    if (query.supplierId) {
      queryBuilder.filter(['supplierId']);
    }

    // স্কোপ সেটআপ
    const scopeConditions: any = {
      isDeleted: false,
      supplier: { is: { userId, isDeleted: false } },
    };

    if (query.supplierId) {
      scopeConditions.supplierId = query.supplierId;
    }

    queryBuilder.scope(scopeConditions);

    const builtQuery = queryBuilder.build('createdAt');

    const { startDate, endDate } = query;
    if (startDate || endDate) {
      builtQuery.where.date = {};
      if (startDate) {
        builtQuery.where.date.gte = new Date(startDate as string);
      }
      if (endDate) {
        builtQuery.where.date.lte = new Date(endDate as string);
      }
    }

    const [data, total, aggregationResult] = await Promise.all([
      prisma.products.findMany({
        where: builtQuery.where,
        select: {
          id: true,
          productName: true,
          quantity: true,
          sellingProducts: true,
          price: true,
          totalAmount: true,
          date: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: builtQuery.orderBy,
        skip: builtQuery.skip,
        take: builtQuery.take,
      }),
      prisma.products.count({ where: builtQuery.where }),

      prisma.products.aggregate({
        where: builtQuery.where,
        _sum: {
          totalAmount: true,
        },
      }),
    ]);

    const grandTotalAmount = aggregationResult._sum.totalAmount || 0;

    return {
      meta: meta(total, builtQuery),
      totalAmount: grandTotalAmount,
      data,
    };
  } catch (error) {
    throw catchError(error);
  }
};

const findProductByIdFromDb = async (userId: string, productId: string) => {
  try {
    return await prisma.products.findFirst({
      where: {
        id: productId,
        isDeleted: false,
        supplier: { is: { userId, isDeleted: false } },

      },
      select: {
        id: true,
        productName: true,
        quantity: true,
        price: true,
        totalAmount: true,
        date: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  } catch (error) {
    throw catchError(error);
  }
};

const updateProductIntoDb = async (
  userId: string,
  productId: string,
  payload: UpdateProductPayload,
) => {
  try {
    const existing = await prisma.products.findFirst({
      where: {
        id: productId,
        isDeleted: false,
        supplier: { is: { userId, isDeleted: false } },
      },
      select: { quantity: true, price: true },
    });

    if (!existing) {
      throw new AppError(status.NOT_FOUND, 'Product not found or already deleted.');
    }

    const quantity = typeof payload.quantity === 'number' ? payload.quantity : existing.quantity;
    const price = typeof payload.price === 'number' ? payload.price : existing.price;
    const result = await prisma.products.updateMany({
      where: {
        id: productId,
        isDeleted: false,
      },
      data: {
        ...payload,
        ...(payload.date !== undefined
          ? { date: payload.date instanceof Date ? payload.date : new Date(payload.date) }
          : {}),
        totalAmount: quantity * price,
      },
    });

    if (result.count === 0) {
      throw new AppError(status.NOT_FOUND, 'Product not found or already deleted.');
    }
    return { status: true, message: 'Product updated successfully' };
  } catch (error) {
    throw catchError(error);
  }
};

const deleteProductFromDb = async (userId: string, productId: string) => {
  try {


    await prisma.products.delete({
      where: { id: productId },

    });


    return { status: true, message: 'Product deleted successfully' };
  } catch (error) {
    throw catchError(error);
  }
};


const getMyAllProductsFromDb = async (userId: string, query: QueryParams) => {
  try {
    const queryBuilder = new QueryBuilder(query);
    queryBuilder.search(searchableFields);


    const scopeConditions: any = {
      isDeleted: false,
      supplier: { is: { userId, isDeleted: false } },
    };


    queryBuilder.scope(scopeConditions);

    const builtQuery = queryBuilder.build('createdAt');

    const { startDate, endDate } = query;
    if (startDate || endDate) {
      builtQuery.where.date = {};
      if (startDate) {
        builtQuery.where.date.gte = new Date(startDate as string);
      }
      if (endDate) {
        builtQuery.where.date.lte = new Date(endDate as string);
      }
    }

    const [data, total, aggregationResult] = await Promise.all([
      prisma.products.findMany({
        where: builtQuery.where,
        select: {
          id: true,
          productName: true,
          quantity: true,
          price: true,
          totalAmount: true,
          supplierId: true,
          date: true,
          createdAt: true,
          updatedAt: true,
          supplier: {
            select: {
              name: true,
              companyName: true,
              address: true,
              phone: true
            }
          }
        },
        orderBy: builtQuery.orderBy,
        skip: builtQuery.skip,
        take: builtQuery.take,
      }),
      prisma.products.count({ where: builtQuery.where }),

      prisma.products.aggregate({
        where: builtQuery.where,
        _sum: {
          totalAmount: true,
        },
      }),
    ]);

    const grandTotalAmount = aggregationResult._sum.totalAmount || 0;

    return {
      meta: meta(total, builtQuery),
      totalAmount: grandTotalAmount,
      data,
    };
  } catch (error) {
    throw catchError(error);
  }
};



type Stage = Prisma.InputJsonObject;
type Flag = "BLUE" | "RED";

const SORT_FIELDS = {
  rank: "rank",
  profit: "profit",
  margin: "marginPercent",
  qtySold: "qtySold",
  daysInStock: "daysInStock",
} as const;

type QueryParamss = {
  startDate?: string;
  endDate?: string;
  page?: number | string;
  limit?: number | string;
  flag?: Flag;
  sortBy?: keyof typeof SORT_FIELDS;
  sortOrder?: "asc" | "desc";
};

type Facet = {
  rows: Prisma.JsonObject[];
  total: { n: number }[];
  overview: Prisma.JsonObject[];
};

const CFG = {
  BLUE_MIN_MARGIN: 10, // margin % below this => RED
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 100,
};

const BD_OFFSET = "+06:00"; // বাংলাদেশ সময়
const BD_OFFSET_MS = 6 * 60 * 60 * 1000;

const EMPTY_OVERVIEW = {
  totalRevenue: 0,
  totalCost: 0,
  totalProfit: 0,
  overallMarginPercent: 0,
  expectedExtraProfitFromStock: 0,
  blueCount: 0,
  redCount: 0,
};

/* ---------------- helpers ---------------- */

const oid = (id: string) => ({ $oid: id });
const dt = (v: Date) => ({ $date: v.toISOString() });
const r2 = (expr: Prisma.InputJsonValue) => ({ $round: [expr, 2] });
const nameKey = (path: string) => ({
  $toLower: { $trim: { input: { $ifNull: [path, "Unknown"] } } },
});
const safeDiv = (num: Prisma.InputJsonValue, den: string) => ({
  $cond: [{ $gt: [den, 0] }, { $divide: [num, den] }, 0],
});

// তারিখ বাংলাদেশ সময় (+06:00) অনুযায়ী: দিনের শুরু 00:00:00, শেষ 23:59:59.999
const parseDate = (value?: string, endOfDay = false) => {
  if (!value) return undefined;

  let ymd = value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const raw = new Date(value);
    if (Number.isNaN(raw.getTime())) throw new Error(`Invalid date: ${value}`);
    ymd = new Date(raw.getTime() + BD_OFFSET_MS).toISOString().slice(0, 10);
  }

  const d = new Date(`${ymd}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}${BD_OFFSET}`);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${value}`);
  return d;
};

const toInt = (value: number | string | undefined, fallback: number) => {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/* ---------------- stage builders ---------------- */

// 1) Stock: every purchase batch -> purchased, lifetime sold, remaining stock, supplier info
const buildStockStages = (userId: string): Stage[] => [
  { $match: { userId: oid(userId), isDeleted: false } },
  {
    $lookup: {
      from: "invoice_items",
      localField: "_id",
      foreignField: "productId",
      pipeline: [
        { $match: { isDeleted: false } },
        { $group: { _id: null, sold: { $sum: "$productQuantity" } } },
      ],
      as: "soldAgg",
    },
  },
  {
    $lookup: {
      from: "suppliers",
      localField: "supplierId",
      foreignField: "_id",
      pipeline: [{ $project: { _id: 0, name: 1, phone: 1, companyName: 1 } }],
      as: "supplierArr",
    },
  },
  {
    $addFields: {
      sold: { $ifNull: [{ $arrayElemAt: ["$soldAgg.sold", 0] }, 0] },
      supplier: { $arrayElemAt: ["$supplierArr", 0] },
    },
  },
  {
    $addFields: { left: { $max: [{ $subtract: ["$quantity", "$sold"] }, 0] } },
  },
  {
    $project: {
      _id: 0,
      key: nameKey("$productName"),
      productName: { $ifNull: ["$productName", "Unknown"] },
      supplier: 1,
      batchDate: "$date",
      purchased: "$quantity",
      purchaseValue: { $multiply: ["$quantity", "$price"] },
      soldLifetime: "$sold",
      stockLeft: "$left",
      stockValue: { $multiply: ["$left", "$price"] },
      staleDate: { $cond: [{ $gt: ["$left", 0] }, "$date", null] },
    },
  },
];

// 2) Sales: invoices in the date range. Invoices with NO invoice items are skipped.
//    Revenue per product = InvoiceItem.amount (আসল বিক্রয়মূল্য).
//    - যদি invoice.amount আর আইটেমগুলোর যোগফল আলাদা হয় (যেমন ডিসকাউন্ট), তাহলে
//      আইটেমের অনুপাত ধরে invoice.amount ভাগ করা হয়, যাতে মোট বিক্রি ড্যাশবোর্ডের সাথে মেলে।
//    - পুরোনো ইনভয়েস (যেখানে আইটেমের amount নেই বা ০): আগের মতো cost-অনুপাতে ভাগ হয়।
const buildSalesBranch = (invoiceMatch: Stage): Stage => ({
  $unionWith: {
    coll: "invoices",
    pipeline: [
      { $match: invoiceMatch },
      {
        $lookup: {
          from: "invoice_items",
          localField: "_id",
          foreignField: "invoiceId",
          pipeline: [
            { $match: { isDeleted: false } },
            {
              $lookup: {
                from: "supplier_products",
                localField: "productId",
                foreignField: "_id",
                pipeline: [{ $project: { productName: 1, price: 1 } }],
                as: "product",
              },
            },
            { $unwind: "$product" },
            {
              $project: {
                _id: 0,
                productQuantity: 1,
                itemAmount: { $ifNull: ["$amount", 0] },
                productName: "$product.productName",
                itemCost: { $multiply: ["$productQuantity", "$product.price"] },
              },
            },
          ],
          as: "items",
        },
      },
      // skip invoices that have no invoice items
      { $match: { "items.0": { $exists: true } } },
      {
        $addFields: {
          invoiceCost: { $sum: "$items.itemCost" },
          invoiceQty: { $sum: "$items.productQuantity" },
          itemsAmount: { $sum: "$items.itemAmount" },
        },
      },
      { $unwind: "$items" },
      {
        $project: {
          _id: 0,
          key: nameKey("$items.productName"),
          productName: { $ifNull: ["$items.productName", "Unknown"] },
          qtySold: "$items.productQuantity",
          cost: "$items.itemCost",
          revenue: {
            $switch: {
              branches: [
                // নতুন ইনভয়েস: আইটেমের নিজের amount
                {
                  case: { $gt: ["$itemsAmount", 0] },
                  then: {
                    $multiply: [
                      "$items.itemAmount",
                      {
                        $cond: [
                          { $gt: ["$amount", 0] },
                          { $divide: ["$amount", "$itemsAmount"] },
                          1,
                        ],
                      },
                    ],
                  },
                },
                // পুরোনো ইনভয়েস: cost অনুপাতে
                {
                  case: { $gt: ["$invoiceCost", 0] },
                  then: {
                    $divide: [{ $multiply: ["$amount", "$items.itemCost"] }, "$invoiceCost"],
                  },
                },
                // cost ০ হলে পরিমাণ অনুপাতে
                {
                  case: { $gt: ["$invoiceQty", 0] },
                  then: {
                    $divide: [{ $multiply: ["$amount", "$items.productQuantity"] }, "$invoiceQty"],
                  },
                },
              ],
              default: 0,
            },
          },
        },
      },
    ],
  },
});

// 3) Merge stock + sales by product name (suppliers collected as a distinct set)
const MERGE_GROUP: Stage = {
  $group: {
    _id: "$key",
    productName: { $max: "$productName" },
    suppliers: { $addToSet: "$supplier" },
    purchased: { $sum: "$purchased" },
    purchaseValue: { $sum: "$purchaseValue" },
    soldLifetime: { $sum: "$soldLifetime" },
    stockLeft: { $sum: "$stockLeft" },
    stockValue: { $sum: "$stockValue" },
    oldestStockDate: { $min: "$staleDate" },
    firstPurchase: { $min: "$batchDate" },
    qtySold: { $sum: "$qtySold" },
    revenue: { $sum: "$revenue" },
    cost: { $sum: "$cost" },
  },
};

// 4) Margin, sell rate, flag, rank
const buildMetricStages = (start?: Date, end?: Date): Stage[] => [
  {
    $addFields: {
      suppliers: {
        $filter: { input: "$suppliers", as: "s", cond: { $ne: ["$$s", null] } },
      },
      profit: { $subtract: ["$revenue", "$cost"] },
      sellThroughPercent: safeDiv({ $multiply: ["$soldLifetime", 100] }, "$purchased"),
      daysInStock: {
        $cond: [
          { $ifNull: ["$oldestStockDate", false] },
          { $dateDiff: { startDate: "$oldestStockDate", endDate: "$$NOW", unit: "day" } },
          0,
        ],
      },
      periodDays: {
        $max: [
          1,
          {
            $dateDiff: {
              startDate: start ? dt(start) : "$firstPurchase",
              endDate: end ? dt(end) : "$$NOW",
              unit: "day",
            },
          },
        ],
      },
      avgBuyPrice: {
        $cond: [
          { $gt: ["$qtySold", 0] },
          { $divide: ["$cost", "$qtySold"] },
          safeDiv("$purchaseValue", "$purchased"),
        ],
      },
      avgSellPrice: {
        $cond: [{ $gt: ["$qtySold", 0] }, { $divide: ["$revenue", "$qtySold"] }, 0],
      },
    },
  },
  {
    $addFields: {
      marginPercent: safeDiv({ $multiply: ["$profit", 100] }, "$revenue"),
      unitsPerDay: { $divide: ["$qtySold", "$periodDays"] },
      potentialProfit: {
        $cond: [
          { $gt: ["$qtySold", 0] },
          { $multiply: ["$stockLeft", { $divide: ["$profit", "$qtySold"] }] },
          0,
        ],
      },
    },
  },
  {
    $addFields: {
      flag: {
        $cond: [
          {
            $and: [
              { $gt: ["$qtySold", 0] },
              { $gte: ["$marginPercent", CFG.BLUE_MIN_MARGIN] },
            ],
          },
          "BLUE",
          "RED",
        ],
      },
      reason: {
        $switch: {
          branches: [
            { case: { $eq: ["$qtySold", 0] }, then: "No sales in this period" },
            { case: { $lt: ["$marginPercent", 0] }, then: "Selling at a loss" },
            { case: { $lt: ["$marginPercent", CFG.BLUE_MIN_MARGIN] }, then: "Low margin" },
          ],
          default: "Good sales and good margin",
        },
      },
    },
  },
  // Drop products with no sales AND no stock
  { $match: { $or: [{ qtySold: { $gt: 0 } }, { stockLeft: { $gt: 0 } }] } },
  // Rank by profit: highest profit = rank 1, lowest profit = last.
  // $documentNumber accepts exactly ONE sortBy field, and profit is that one field.
  {
    $setWindowFields: {
      sortBy: { profit: -1 },
      output: { rank: { $documentNumber: {} } },
    },
  },
];

const ROW_PROJECTION: Stage = {
  _id: 0,
  rank: 1,
  productName: 1,
  suppliers: 1, // [{ name, phone, companyName }]
  flag: 1,
  reason: 1,
  buyingPrice: r2("$avgBuyPrice"),
  sellingPrice: r2("$avgSellPrice"),
  qtySold: 1,
  revenue: r2("$revenue"),
  productCost: r2("$cost"),
  profit: r2("$profit"),
  marginPercent: r2("$marginPercent"),
  sellThroughPercent: r2("$sellThroughPercent"),
  unitsPerDay: r2("$unitsPerDay"),
  stockLeft: 1,
  stockValue: r2("$stockValue"),
  daysInStock: 1,
  potentialProfit: r2("$potentialProfit"),
};

// 5) One pass: paginated rows + total + overview
const buildFacet = (opts: { flag?: Flag; sort: Stage; skip: number; limit: number }): Stage => {
  const flagMatch: Stage = opts.flag ? { flag: opts.flag } : {};
  return {
    $facet: {
      rows: [
        { $match: flagMatch },
        { $sort: opts.sort },
        { $skip: opts.skip },
        { $limit: opts.limit },
        { $project: ROW_PROJECTION },
      ],
      total: [{ $match: flagMatch }, { $count: "n" }],
      overview: [
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$revenue" },
            totalCost: { $sum: "$cost" },
            totalProfit: { $sum: "$profit" },
            expectedExtraProfitFromStock: { $sum: "$potentialProfit" },
            blueCount: { $sum: { $cond: [{ $eq: ["$flag", "BLUE"] }, 1, 0] } },
            redCount: { $sum: { $cond: [{ $eq: ["$flag", "RED"] }, 1, 0] } },
          },
        },
        {
          $project: {
            _id: 0,
            totalRevenue: r2("$totalRevenue"),
            totalCost: r2("$totalCost"),
            totalProfit: r2("$totalProfit"),
            overallMarginPercent: r2(
              safeDiv({ $multiply: ["$totalProfit", 100] }, "$totalRevenue"),
            ),
            expectedExtraProfitFromStock: r2("$expectedExtraProfitFromStock"),
            blueCount: 1,
            redCount: 1,
          },
        },
      ],
    },
  };
};



const winningProductFromDb = async (userId: string, query: QueryParamss) => {
  const start = parseDate(query.startDate);
  const end = parseDate(query.endDate, true);
  if (start && end && start > end) throw new Error("startDate must be before endDate");

  const page = toInt(query.page, 1);
  const limit = Math.min(toInt(query.limit, CFG.DEFAULT_LIMIT), CFG.MAX_LIMIT);
  const flag = query.flag === "BLUE" || query.flag === "RED" ? query.flag : undefined;

  const sortBy = query.sortBy && query.sortBy in SORT_FIELDS ? query.sortBy : "rank";
  const defaultDir = sortBy === "rank" ? 1 : -1;
  const dir = query.sortOrder ? (query.sortOrder === "asc" ? 1 : -1) : defaultDir;
  const sort: Stage = { [SORT_FIELDS[sortBy]]: dir, _id: 1 };

  const invoiceMatch: Stage = {
    userId: oid(userId),
    isDeleted: false,
    ...((start || end) && {
      date: { ...(start && { $gte: dt(start) }), ...(end && { $lte: dt(end) }) },
    }),
  };

  const pipeline: Stage[] = [
    ...buildStockStages(userId),
    buildSalesBranch(invoiceMatch),
    MERGE_GROUP,
    ...buildMetricStages(start, end),
    buildFacet({ flag, sort, skip: (page - 1) * limit, limit }),
  ];

  const raw = await prisma.products.aggregateRaw({
    pipeline,
    options: { allowDiskUse: true },
  });

  const [facet] = raw as unknown as Facet[];
  const total = facet?.total[0]?.n ?? 0;

  return {
    filter: { startDate: query.startDate ?? null, endDate: query.endDate ?? null },
    overview: facet?.overview[0] ?? EMPTY_OVERVIEW,
    products: facet?.rows ?? [],
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};
const TZ = "+06:00"; // Bangladesh time
const DAY_MS = 86400000;
const AMOUNT_IS_PER_UNIT = true; // amount = selling price per unit (set false if amount is the line total)
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

// ---------- Types ----------
// Pipeline stages are plain JSON objects. `any` keeps TypeScript from
// validating nested Mongo operators; a single cast is done at the call site.
type Expr = any;
type MongoStage = Record<string, any>;

interface ProductInfo {
  productName: string;
  price: number;
  quantity: number;
  sellingProducts: number;
  totalAmount: number;
  createdAt: Date;
  updatedAt: Date;
}

// ---------- Helpers ----------
const L = (v: Expr): MongoStage => ({ $literal: v });
const D = (iso: string): MongoStage => ({ $date: iso });
const dayStr = (d: Date): string =>
  new Date(d.getTime() + 6 * 3600000).toISOString().slice(0, 10);
const asStr = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() !== "" ? v : undefined;

// a / b * 100 (0 when b <= 0)
const pct = (a: Expr, b: Expr): MongoStage => ({
  $cond: [{ $gt: [b, 0] }, { $round: [{ $multiply: [{ $divide: [a, b] }, 100] }, 2] }, 0],
});
// a / b (0 when b <= 0)
const div = (a: Expr, b: Expr): MongoStage => ({
  $cond: [{ $gt: [b, 0] }, { $round: [{ $divide: [a, b] }, 2] }, 0],
});
const growth = (cur: string, prev: string): MongoStage => ({
  $cond: [
    { $gt: [prev, 0] },
    { $round: [{ $multiply: [{ $divide: [{ $subtract: [cur, prev] }, prev] }, 100] }, 2] },
    { $cond: [{ $gt: [cur, 0] }, 100, 0] },
  ],
});

const sums: MongoStage = {
  orders: { $sum: 1 },
  units: { $sum: "$units" },
  revenue: { $sum: "$revenue" },
  cost: { $sum: "$cost" },
  profit: { $sum: "$profit" },
};

// Adds up values only when condition `c` is true, otherwise adds 0
const sumsIn = (c: MongoStage): MongoStage => ({
  orders: { $sum: { $cond: [c, 1, 0] } },
  units: { $sum: { $cond: [c, "$units", 0] } },
  revenue: { $sum: { $cond: [c, "$revenue", 0] } },
  cost: { $sum: { $cond: [c, "$cost", 0] } },
  profit: { $sum: { $cond: [c, "$profit", 0] } },
});

const toPositiveInt = (v: unknown, fallback: number): number => {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

type AggregateArgs = Parameters<typeof prisma.invoiceItem.aggregateRaw>[0];

const spcificProductAnalysisIntoDb = async (
  _userId: string,
  productId: string,
  query: Record<string, unknown>
) => {
  try {
    // ---------- 0. Pagination (applies to daily & monthly charts) ----------
    const page = toPositiveInt(query.page, 1);
    const limit = Math.min(toPositiveInt(query.limit, DEFAULT_LIMIT), MAX_LIMIT);
    const skip = (page - 1) * limit;

    // ---------- 1. Date range ----------
    const startDate = asStr(query.startDate);
    const endDate = asStr(query.endDate);

    const now = new Date();
    const to: Date = endDate
      ? new Date(endDate.length === 10 ? `${endDate}T23:59:59.999+06:00` : endDate)
      : now;
    const from: Date = startDate
      ? new Date(startDate.length === 10 ? `${startDate}T00:00:00.000+06:00` : startDate)
      : new Date(to.getTime() - 29 * DAY_MS); // default: last 30 days

    if (isNaN(from.getTime()) || isNaN(to.getTime()) || from > to) {
      throw new Error("Invalid startDate or endDate");
    }

    const spanMs = to.getTime() - from.getTime();
    const prevFrom = new Date(from.getTime() - spanMs - 1);
    const prevTo = new Date(from.getTime() - 1);

    const startKey = dayStr(from); // YYYY-MM-DD
    const endKey = dayStr(to);
    const totalDays = Math.round((Date.parse(endKey) - Date.parse(startKey)) / DAY_MS) + 1;

    const endDayExcl = new Date(Date.parse(endKey) + DAY_MS).toISOString();

    const sy = Number(startKey.slice(0, 4));
    const sm = Number(startKey.slice(5, 7));
    const ey = Number(endKey.slice(0, 4));
    const em = Number(endKey.slice(5, 7));
    const endMonthExcl = new Date(Date.UTC(ey, em, 1)).toISOString(); // 1st of next month
    const totalMonths = (ey - sy) * 12 + (em - sm) + 1;

    // ---------- 2. Product (buying price, stock) ----------
    const product = (await prisma.products.findUnique({
      where: { id: productId },
      select: {
        productName: true,
        price: true,
        quantity: true,
        sellingProducts: true,
        totalAmount: true,
        createdAt: true,
        updatedAt: true,
      },
    })) as unknown as ProductInfo | null;

    if (!product) throw new Error("Product not found");

    const buyPrice: number = product.price;
    const stockLeft: number = Math.max(product.quantity - product.sellingProducts, 0);
    const daysSinceCreated: number = Math.max(
      Math.ceil((now.getTime() - product.createdAt.getTime()) / DAY_MS),
      1
    );

    // $match style filters (used at stage level)
    const inPeriod: MongoStage = {
      createdAt: { $gte: D(from.toISOString()), $lte: D(to.toISOString()) },
    };
    const inPrev: MongoStage = {
      createdAt: { $gte: D(prevFrom.toISOString()), $lte: D(prevTo.toISOString()) },
    };
    const dayKey: MongoStage = {
      $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: TZ },
    };

    // expression style filter (used inside $group via $cond)
    const inPeriodExpr: MongoStage = {
      $and: [
        { $gte: ["$createdAt", D(from.toISOString())] },
        { $lte: ["$createdAt", D(to.toISOString())] },
      ],
    };

    // daily / monthly chart:
    // group (range-only sums) -> gap fill (0) -> trim -> sort DESC (newest first) -> paginate -> project
    const series = (
      fmt: string,
      unit: "day" | "month",
      lo: string,
      hiExcl: string
    ): MongoStage[] => [
      {
        $group: {
          _id: { $dateToString: { format: fmt, date: "$createdAt", timezone: TZ } },
          ...sumsIn(inPeriodExpr),
        },
      },
      {
        $addFields: {
          date: {
            $dateFromString: {
              dateString: unit === "day" ? "$_id" : { $concat: ["$_id", "-01"] },
            },
          },
        },
      },
      { $densify: { field: "date", range: { step: 1, unit, bounds: [D(lo), D(hiExcl)] } } },
      {
        $fill: {
          output: {
            orders: { value: 0 },
            units: { value: 0 },
            revenue: { value: 0 },
            cost: { value: 0 },
            profit: { value: 0 },
          },
        },
      },
      { $match: { date: { $gte: D(lo), $lt: D(hiExcl) } } }, // drop days/months outside the range
      { $sort: { date: -1 } }, // newest first (descending)
      { $skip: skip },
      { $limit: limit },
      {
        $project: {
          _id: 0,
          label: { $dateToString: { format: fmt, date: "$date" } },
          orders: 1,
          units: 1,
          revenue: 1,
          cost: 1,
          profit: 1,
          margin: pct("$profit", "$revenue"),
        },
      },
    ];

    const bestDay = (sortField: "units" | "profit"): MongoStage[] => [
      { $match: inPeriod },
      { $group: { _id: dayKey, units: { $sum: "$units" }, profit: { $sum: "$profit" } } },
      { $sort: { [sortField]: -1 } },
      { $limit: 1 },
      { $project: { _id: 0, date: "$_id", units: 1, profit: 1 } },
    ];

    const zero: MongoStage = L({
      orders: 0,
      units: 0,
      revenue: 0,
      cost: 0,
      profit: 0,
      activeDays: 0,
    });
    const first = (f: string): MongoStage => ({
      $ifNull: [{ $arrayElemAt: [`$${f}`, 0] }, zero],
    });

    // ---------- 3. Single aggregation pipeline ----------
    const pipeline: MongoStage[] = [
      { $match: { productId: { $oid: productId } } },
      {
        $addFields: {
          units: "$productQuantity",
          unitPrice: AMOUNT_IS_PER_UNIT ? "$amount" : { $divide: ["$amount", "$productQuantity"] },
          revenue: AMOUNT_IS_PER_UNIT ? { $multiply: ["$amount", "$productQuantity"] } : "$amount",
          cost: { $multiply: [buyPrice, "$productQuantity"] },
        },
      },
      { $addFields: { profit: { $subtract: ["$revenue", "$cost"] } } },
      {
        $facet: {
          lifetime: [
            {
              $group: {
                _id: null,
                ...sums,
                firstSale: { $min: "$createdAt" },
                lastSale: { $max: "$createdAt" },
                days: { $addToSet: dayKey },
              },
            },
            { $addFields: { activeDays: { $size: "$days" } } },
          ],
          period: [
            { $match: inPeriod },
            {
              $group: {
                _id: null,
                ...sums,
                minPrice: { $min: "$unitPrice" },
                maxPrice: { $max: "$unitPrice" },
                days: { $addToSet: dayKey },
              },
            },
            { $addFields: { activeDays: { $size: "$days" } } },
          ],
          previous: [{ $match: inPrev }, { $group: { _id: null, ...sums } }],
          bestSellingDay: bestDay("units"),
          bestProfitDay: bestDay("profit"),
          daily: series("%Y-%m-%d", "day", `${startKey}T00:00:00.000Z`, endDayExcl),
          monthly: series(
            "%Y-%m",
            "month",
            `${startKey.slice(0, 7)}-01T00:00:00.000Z`,
            endMonthExcl
          ),
          yearly: [
            {
              $group: {
                _id: { $dateToString: { format: "%Y", date: "$createdAt", timezone: TZ } },
                ...sums,
              },
            },
            { $sort: { _id: -1 } }, // newest year first (descending)
            {
              $project: {
                _id: 0,
                label: "$_id",
                orders: 1,
                units: 1,
                revenue: 1,
                cost: 1,
                profit: 1,
                margin: pct("$profit", "$revenue"),
              },
            },
          ],
        },
      },
      {
        $set: {
          lifetime: first("lifetime"),
          period: first("period"),
          previous: first("previous"),
          bestSellingDay: { $arrayElemAt: ["$bestSellingDay", 0] },
          bestProfitDay: { $arrayElemAt: ["$bestProfitDay", 0] },
        },
      },
      {
        $project: {
          _id: 0,
          hasSalesInRange: { $gt: ["$period.orders", 0] },
          stock: {
            remaining: L(stockLeft),
            stockValue: L(stockLeft * buyPrice),
            sellThroughRate: L(
              product.quantity
                ? Number(((product.sellingProducts / product.quantity) * 100).toFixed(2))
                : 0
            ),
            estimatedDaysLeft: {
              $cond: [
                { $gt: ["$period.units", 0] },
                { $floor: { $divide: [L(stockLeft), { $divide: ["$period.units", totalDays] }] } },
                null,
              ],
            },
          },
          periodSummary: {
            orders: "$period.orders",
            unitsSold: "$period.units",
            revenue: { $round: ["$period.revenue", 2] },
            cost: { $round: ["$period.cost", 2] },
            profit: { $round: ["$period.profit", 2] },
            profitMargin: pct("$period.profit", "$period.revenue"), // profit / revenue
            markup: pct("$period.profit", "$period.cost"), // profit / cost
            profitPerUnit: div("$period.profit", "$period.units"),
            avgSellingPrice: div("$period.revenue", "$period.units"),
            minSellingPrice: { $ifNull: ["$period.minPrice", 0] },
            maxSellingPrice: { $ifNull: ["$period.maxPrice", 0] },
            avgUnitsPerDay: { $round: [{ $divide: ["$period.units", totalDays] }, 2] },
            activeSellingDays: "$period.activeDays",
            inactiveDays: { $subtract: [totalDays, "$period.activeDays"] },
            bestSellingDay: "$bestSellingDay",
            mostProfitableDay: "$bestProfitDay",
            growthVsPreviousPeriod: {
              revenue: growth("$period.revenue", "$previous.revenue"),
              profit: growth("$period.profit", "$previous.profit"),
            },
          },
          lifetimeSummary: {
            orders: "$lifetime.orders",
            unitsSold: "$lifetime.units",
            revenue: { $round: ["$lifetime.revenue", 2] },
            cost: { $round: ["$lifetime.cost", 2] },
            profit: { $round: ["$lifetime.profit", 2] },
            profitMargin: pct("$lifetime.profit", "$lifetime.revenue"),
            firstSaleDate: { $dateToString: { date: "$lifetime.firstSale", timezone: TZ } },
            lastSaleDate: { $dateToString: { date: "$lifetime.lastSale", timezone: TZ } },
            daysSinceCreated: L(daysSinceCreated),
            daysSinceLastSale: {
              $dateDiff: { startDate: "$lifetime.lastSale", endDate: "$$NOW", unit: "day" },
            },
            activeSellingDays: "$lifetime.activeDays",
            inactiveDays: { $max: [{ $subtract: [daysSinceCreated, "$lifetime.activeDays"] }, 0] },
          },
          charts: { daily: "$daily", monthly: "$monthly", yearly: "$yearly" },
        },
      },
      {
        $set: {
          "lifetimeSummary.status": {
            $switch: {
              branches: [
                { case: { $eq: [L(stockLeft), 0] }, then: "OUT_OF_STOCK" },
                {
                  case: { $eq: [{ $ifNull: ["$lifetimeSummary.daysSinceLastSale", null] }, null] },
                  then: "NO_SALES",
                },
                { case: { $lte: ["$lifetimeSummary.daysSinceLastSale", 7] }, then: "ACTIVE" },
                { case: { $lte: ["$lifetimeSummary.daysSinceLastSale", 30] }, then: "SLOW" },
              ],
              default: "STAGNANT",
            },
          },
        },
      },
    ];

    // Single cast: Prisma's InputJsonValue can't express Mongo's {$oid}/{$date} shapes
    const raw = await prisma.invoiceItem.aggregateRaw({ pipeline } as unknown as AggregateArgs);
    const [data] = raw as unknown as Record<string, unknown>[];

    return {
      range: { startDate: from, endDate: to, totalDays },
      pagination: {
        page,
        limit,
        daily: {
          total: totalDays,
          totalPages: Math.ceil(totalDays / limit),
          hasNextPage: page * limit < totalDays,
          hasPrevPage: page > 1,
        },
        monthly: {
          total: totalMonths,
          totalPages: Math.ceil(totalMonths / limit),
          hasNextPage: page * limit < totalMonths,
          hasPrevPage: page > 1,
        },
      },
      product: {
        name: product.productName,
        buyingPrice: buyPrice,
        purchasedQuantity: product.quantity,
        totalInvestment: product.totalAmount,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
      },
      ...(data ?? {}),
    };
  } catch (error) {
    throw catchError(error);
  }
};



const API_URL = "https://api.oushodh.dev/v1/medicines";

const IMPORT_ID = "oushodh-medicine-import";

const PAGE_SIZE = 25;
const MAX_REQUESTS = 250;
const TARGET_MEDICINES = 5700;

export const checkMetaIntoDb = async () => {
  const apiKey = process.env.OUSHODH_API_KEY;

  if (!apiKey) {
    throw new Error("OUSHODH_API_KEY is missing in environment variables");
  }

  // 1. Initialize import state
  let state = await prisma.medicineImportState.upsert({
    where: { id: IMPORT_ID },
    update: {},
    create: {
      id: IMPORT_ID,
      status: "RUNNING",
    },
  });

  // 2. Already completed
  if (state.status === "COMPLETED") {
    return {
      success: true,
      message: "Medicine import already completed",
      statistics: {
        totalRequests: state.totalRequests,
        totalPages: state.totalPages,
        totalInserted: state.totalInserted,
        totalSkipped: state.totalSkipped,
      },
    };
  }

  // 3. Check API request budget
  if (state.totalRequests >= MAX_REQUESTS) {
    await prisma.medicineImportState.update({
      where: { id: IMPORT_ID },
      data: { status: "BUDGET_REACHED" },
    });

    return {
      success: false,
      message: "API request limit reached",
      statistics: {
        totalRequests: state.totalRequests,
        totalInserted: state.totalInserted,
        totalSkipped: state.totalSkipped,
        remainingRequests: 0,
      },
    };
  }

  // 4. Stop if target reached
  if (state.totalInserted >= TARGET_MEDICINES) {
    await prisma.medicineImportState.update({
      where: { id: IMPORT_ID },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    return {
      success: true,
      message: "Target medicine count reached",
      totalInserted: state.totalInserted,
    };
  }

  // 5. Calculate page limit
  const remainingTarget = TARGET_MEDICINES - state.totalInserted;

  const currentLimit = Math.min(
    PAGE_SIZE,
    remainingTarget
  );

  // 6. Build pagination URL
  const params = new URLSearchParams({
    limit: String(currentLimit),
  });

  if (state.cursor) {
    params.set("cursor", state.cursor);
  }

  // 7. Count request before API call
  state = await prisma.medicineImportState.update({
    where: { id: IMPORT_ID },
    data: {
      totalRequests: {
        increment: 1,
      },
    },
  });

  // 8. Request API
  let response: Response;

  try {
    response = await fetch(
      `${API_URL}?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(30000),
      }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Network error";

    await prisma.medicineImportState.update({
      where: { id: IMPORT_ID },
      data: { lastError: message },
    });

    throw error;
  }

  // 9. Handle API error
  if (!response.ok) {
    const errorText = await response.text();

    await prisma.medicineImportState.update({
      where: { id: IMPORT_ID },
      data: {
        lastError: `HTTP ${response.status}: ${errorText}`,
      },
    });

    return {
      success: false,
      message: "Medicine API request failed",
      statusCode: response.status,
      totalRequests: state.totalRequests,
    };
  }

  // 10. Parse API response
  const result = await response.json();

  const apiData = result.data || result;
  const items = Array.isArray(apiData.items)
    ? apiData.items
    : [];

  const nextCursor = apiData.next ?? null;

  let insertedCount = 0;
  let skippedCount = 0;

  // 11. Save page data
  const transactionResult = await prisma.$transaction(
    async (tx) => {
      for (const medicine of items) {
        if (!medicine.id || !medicine.uuid) {
          skippedCount++;
          continue;
        }

        const medicineId = String(medicine.id);
        const uuid = String(medicine.uuid);

        // Duplicate check
        const existingMedicine = await tx.medicine.findFirst({
          where: {
            OR: [
              { medicineId },
              { uuid },
            ],
          },
          select: { id: true },
        });

        if (existingMedicine) {
          skippedCount++;
          continue;
        }

        // Manufacturer relationship
        let manufacturerId: string | null = null;

        const manufacturer = medicine.manufacturer;

        const manufacturerName =
          typeof manufacturer === "object"
            ? manufacturer?.name
            : manufacturer;

        const sourceId =
          typeof manufacturer === "object" &&
          manufacturer?.id != null
            ? Number(manufacturer.id)
            : null;

        if (manufacturerName) {
          const existingManufacturer =
            await tx.manufacturer.findFirst({
              where: {
                OR: [
                  { name: String(manufacturerName) },
                  ...(sourceId !== null && Number.isFinite(sourceId)
                    ? [{ sourceId }]
                    : []),
                ],
              },
            });

          if (existingManufacturer) {
            manufacturerId = existingManufacturer.id;
          } else {
            const newManufacturer =
              await tx.manufacturer.create({
                data: {
                  name: String(manufacturerName),
                  sourceId:
                    sourceId !== null && Number.isFinite(sourceId)
                      ? sourceId
                      : null,
                },
              });

            manufacturerId = newManufacturer.id;
          }
        }

        // Image
        const image =
          medicine.images?.[0] ||
          medicine.product_image ||
          null;

        // Price
        const rawPrice = medicine.price;

        const parsedPrice =
          rawPrice !== null &&
          rawPrice !== undefined &&
          rawPrice !== "" &&
          Number.isFinite(Number(rawPrice))
            ? Number(rawPrice)
            : null;

        // Insert medicine with manufacturer relation
        await tx.medicine.create({
          data: {
            medicineId,
            uuid,

            productName: medicine.product_name ?? null,
            brand: medicine.brand ?? null,
            genericName: medicine.generic_name ?? null,
            strength: medicine.strength ?? null,
            dosageForm: medicine.dosage_form ?? null,

            image,
            price: parsedPrice,

            manufacturerId,
          },
        });

        insertedCount++;
      }

      // 12. Update progress
      const updatedState =
        await tx.medicineImportState.update({
          where: { id: IMPORT_ID },
          data: {
            cursor: nextCursor,

            totalInserted: {
              increment: insertedCount,
            },

            totalSkipped: {
              increment: skippedCount,
            },

            totalPages: {
              increment: 1,
            },

            status: nextCursor ? "RUNNING" : "COMPLETED",

            lastError: null,

            completedAt: nextCursor ? null : new Date(),
          },
        });

      return updatedState;
    }
  );

  // 13. Statistics
  const remainingRequests = Math.max(
    0,
    MAX_REQUESTS - transactionResult.totalRequests
  );

  const remainingMedicines = Math.max(
    0,
    TARGET_MEDICINES - transactionResult.totalInserted
  );

  return {
    success: true,

    message: nextCursor
      ? "Medicine page imported successfully"
      : "All available medicine pages imported successfully",

    statistics: {
      currentRequest: transactionResult.totalRequests,
      maxRequests: MAX_REQUESTS,
      remainingRequests,

      currentPage: transactionResult.totalPages,

      pageSize: currentLimit,
      receivedThisPage: items.length,

      insertedThisPage: insertedCount,
      skippedThisPage: skippedCount,

      totalInserted: transactionResult.totalInserted,
      totalSkipped: transactionResult.totalSkipped,

      targetMedicines: TARGET_MEDICINES,
      remainingMedicines,

      totalProcessed:
        transactionResult.totalInserted +
        transactionResult.totalSkipped,

      estimatedRequestsRequired: Math.ceil(
        remainingMedicines / PAGE_SIZE
      ),
    },

    pagination: {
      limit: currentLimit,
      count: items.length,
      hasNextPage: Boolean(nextCursor),
      nextCursor,
      completed: !nextCursor,
    },
  };
};




const ProductsServices = {
  createProductIntoDb,
  getProductsFromDb,
  findProductByIdFromDb,
  updateProductIntoDb,
  deleteProductFromDb,
  getMyAllProductsFromDb,
  winningProductFromDb,
  spcificProductAnalysisIntoDb,
  checkMetaIntoDb
};

export default ProductsServices;