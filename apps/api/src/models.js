import mongoose from "mongoose";

const options = { timestamps: true };
const customerSchema = new mongoose.Schema({ phone: { type: String, unique: true, required: true } }, options);
const sessionSchema = new mongoose.Schema({
  tokenHash: { type: String, unique: true, required: true },
  phone: { type: String, required: true },
  csrfToken: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, options);
const challengeSchema = new mongoose.Schema({
  requestId: { type: String, unique: true, required: true },
  phone: { type: String, required: true },
  codeHash: String,
  testMode: { type: Boolean, default: false },
  channel: { type: String, enum: ["test", "development", "whatsapp", "sms"], default: "sms" },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, options);
challengeSchema.index({ phone: 1, createdAt: -1 });
const productSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  name: String, price: Number, images: { type: [String], default: [] }, menuCategory: String, variantPrices: { type: Map, of: Number, default: {} }, variantLabels: { type: Map, of: String, default: {} }, category: [String], flavour: String, image: String,
  badge: String, description: String, weights: [Number], unit: String, eggless: Boolean,
  categoryMode: { type: String, enum: ["auto", "manual"], default: "auto" },
  photo: { type: Boolean, default: false }, active: { type: Boolean, default: true },
  menuImported: { type: Boolean, default: false }, deletedAt: { type: Date, default: null },
  leadDays: { type: Number, min: 0, max: 31, default: 0 }
}, options);
const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true },
  slug: { type: String, required: true, unique: true },
  keywords: { type: [String], default: [] },
  image: { type: String, default: "" },
  sortOrder: { type: Number, default: 100 },
  active: { type: Boolean, default: true }
}, options);
const areaSchema = new mongoose.Schema({
  pincode: { type: String, unique: true, required: true },
  deliveryFee: { type: Number, required: true },
  active: { type: Boolean, default: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", index: true },
  radiusOnly: { type: Boolean, default: false },
  kitchenCode: String
}, options);
const branchSchema = new mongoose.Schema({
  code: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  address: { type: String, required: true },
  basePincode: { type: String, required: true },
  location: { lat: Number, lng: Number },
  locationVerified: { type: Boolean, default: false },
  radiusKm: { type: Number, default: 5 },
  active: { type: Boolean, default: true }
}, options);
const adminUserSchema = new mongoose.Schema({
  email: { type: String, unique: true, required: true },
  name: { type: String, required: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ["super_admin", "branch_manager"], required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", default: null },
  active: { type: Boolean, default: true }
}, options);
const adminSessionSchema = new mongoose.Schema({
  tokenHash: { type: String, unique: true, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "AdminUser", required: true },
  csrfToken: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, options);
const uploadSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true },
  ownerPhone: { type: String, required: true },
  fileId: mongoose.Schema.Types.ObjectId,
  contentType: String
}, options);
const customSchema = new mongoose.Schema({
  reference: { type: String, unique: true, required: true },
  ownerPhone: { type: String, required: true },
  uploadId: String, sample: String, occasion: String, weight: String, flavour: String,
  productId: String, flavourTier: { type: String, enum: ["basic", "standard", "premium"] },
  weightKg: Number, estimatedCakePrice: Number, // Paise, admin-only reference; not shown to customers.
  quotedPrice: { type: Number, min: 1, max: 100_000_000 }, // Final amount in paise, entered by admin.
  quoteNotes: String, quotedAt: Date,
  quotedBy: { type: mongoose.Schema.Types.ObjectId, ref: "AdminUser" },
  notes: String, requiredDate: String, customPincode: String,
  customLocation: { lat: Number, lng: Number },
  customPhone: String, status: { type: String, default: "requested" },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", index: true }
}, options);
const orderSchema = new mongoose.Schema({
  reference: { type: String, unique: true, required: true },
  customerPhone: { type: String, index: true, required: true },
  sender: mongoose.Schema.Types.Mixed,
  idempotencyKey: { type: String, required: true },
  items: [mongoose.Schema.Types.Mixed],
  studioQuoteIds: { type: [String], default: undefined },
  address: mongoose.Schema.Types.Mixed,
  delivery: mongoose.Schema.Types.Mixed,
  gst: mongoose.Schema.Types.Mixed,
  subtotal: Number, deliveryFee: Number, tax: Number, amount: Number,
  currency: { type: String, default: "INR" },
  razorpayOrderId: String, razorpayPaymentId: String,
  providerSetupState: { type: String, enum: ["creating", "idle"], default: "idle" }, providerSetupStartedAt: Date, providerSetupToken: String,
  paymentMethod: { type: String, enum: ["online", "cod", "test_cod"], default: "online" },
  paymentStatus: { type: String, default: "pending" },
  codCollectedAt: Date, codCollectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "AdminUser" },
  testOrder: { type: Boolean, default: false },
  status: { type: String, default: "pending_payment" },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", index: true },
  assignmentHistory: [mongoose.Schema.Types.Mixed],
  whatsappConsent: Boolean,
  notificationStatus: { type: String, default: "pending" },
  cancellation: mongoose.Schema.Types.Mixed
}, options);
// A single insert claims every custom quote, even for concurrent checkouts with different keys.
orderSchema.index({ studioQuoteIds: 1 }, { unique: true, sparse: true });
orderSchema.index({ customerPhone: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ razorpayOrderId: 1 }, { sparse: true });
orderSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });

export const Customer = mongoose.model("Customer", customerSchema);
export const Session = mongoose.model("Session", sessionSchema);
export const LoginChallenge = mongoose.model("LoginChallenge", challengeSchema);
const productImageSchema = new mongoose.Schema({
  id: { type: String, unique: true, required: true }, productId: { type: String, required: true, index: true },
  fileId: { type: mongoose.Schema.Types.ObjectId, required: true }, hash: String, length: Number
}, options);
productImageSchema.index({ productId: 1, hash: 1 });
const catalogueReleaseSchema = new mongoose.Schema({ key: { type: String, unique: true, required: true }, appliedAt: Date }, options);
export const CatalogueRelease = mongoose.model("CatalogueRelease", catalogueReleaseSchema);
export const Product = mongoose.model("Product", productSchema);
export const Category = mongoose.model("Category", categorySchema);
export const ProductImage = mongoose.model("ProductImage", productImageSchema);
export const ServiceArea = mongoose.model("ServiceArea", areaSchema);
export const Branch = mongoose.model("Branch", branchSchema);
export const AdminUser = mongoose.model("AdminUser", adminUserSchema);
export const AdminSession = mongoose.model("AdminSession", adminSessionSchema);
export const Upload = mongoose.model("Upload", uploadSchema);
export const CustomRequest = mongoose.model("CustomRequest", customSchema);
export const Order = mongoose.model("Order", orderSchema);

// One public review per verified buyer per product; customer identity is private.
const productReviewSchema = new mongoose.Schema({
  productId: { type: String, required: true },
  customerPhone: { type: String, required: true, select: false },
  rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  comment: { type: String, required: true, trim: true, maxlength: 1000 }
}, options);
productReviewSchema.index({ productId: 1, customerPhone: 1 }, { unique: true });
productReviewSchema.index({ productId: 1, createdAt: -1, _id: -1 });
export const ProductReview = mongoose.model("ProductReview", productReviewSchema);
