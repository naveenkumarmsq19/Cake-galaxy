import { Order, Product, ProductReview } from "./models.js";
import { HttpError, text } from "./validation.js";

const PAGE_SIZE = 10;
const root = "/api/products/:productId/reviews";

export function reviewInput(body) {
  const rating = body?.rating;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpError(400, "Choose a rating from 1 to 5 stars.");
  }
  return { rating, comment: text(body?.comment, 1000) };
}

export function verifiedOrderFilter(productId, customerPhone) {
  return { customerPhone, "items.productId": productId, status: "delivered",
    paymentStatus: { $in: ["paid", "cod_paid"] }, testOrder: { $ne: true } };
}

async function activeProduct(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const productId = text(req.params.productId, 80);
  if (!await Product.exists({ id: productId, active: true, deletedAt: null })) {
    throw new HttpError(404, "This product is unavailable.");
  }
  return productId;
}

async function eligibility(productId, customerPhone) {
  const [order, existing] = await Promise.all([
    Order.exists(verifiedOrderFilter(productId, customerPhone)),
    ProductReview.exists({ productId, customerPhone })
  ]);
  return { eligible: Boolean(order) && !existing, alreadyReviewed: Boolean(existing) };
}

export function publicReview(record) {
  return { id: String(record._id), rating: record.rating, comment: record.comment,
    createdAt: record.createdAt, verifiedPurchase: true };
}

export function registerProductReviewRoutes(app, authenticated) {
  app.get(root, async (req, res) => {
    const productId = await activeProduct(req, res);
    const page = Number(req.query.page ?? 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000) {
      throw new HttpError(400, "Choose a valid review page.");
    }
    const [summary, records] = await Promise.all([
      ProductReview.aggregate([{ $match: { productId } }, { $group: {
        _id: null, count: { $sum: 1 }, average: { $avg: "$rating" }
      }}]),
      ProductReview.find({ productId }, { rating: 1, comment: 1, createdAt: 1 })
        .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean()
    ]);
    const count = summary[0]?.count || 0;
    res.json({ count, average: count ? Math.round(summary[0].average * 10) / 10 : null,
      reviews: records.map(publicReview), page, hasMore: page * PAGE_SIZE < count && page < 10000 });
  });
  app.get(root + "/eligibility", authenticated, async (req, res) => {
    const productId = await activeProduct(req, res);
    res.json(await eligibility(productId, req.customer));
  });
  app.post(root, authenticated, async (req, res) => {
    const productId = await activeProduct(req, res);
    const values = reviewInput(req.body);
    const status = await eligibility(productId, req.customer);
    if (status.alreadyReviewed) throw new HttpError(409, "You have already reviewed this product.");
    if (!status.eligible) throw new HttpError(403, "Only customers with a delivered purchase of this product can review it.");
    try {
      const review = await ProductReview.create({ productId, customerPhone: req.customer, ...values });
      res.status(201).json({ review: publicReview(review) });
    } catch (error) {
      if (error.code === 11000) throw new HttpError(409, "You have already reviewed this product.");
      throw error;
    }
  });
}
