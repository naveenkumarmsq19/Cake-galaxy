import { discountAmount, regularUnitPrice, unitPrice } from "@cake-galaxy/catalog";

// Display the server's final quote. Never feed client-supplied prices into catalogue pricing.
export const bagPrice = (item, product) => item.quoteId ? item.quotedPaise : unitPrice(item, product);
export const bagListPrice = (item, product) => item.quoteId ? item.quotedPaise : regularUnitPrice(item, product);
export const bagSaving = (item, product) => item.quoteId ? 0 : discountAmount(item, product);

export function orderLine(item) {
  const { productId, size, quantity, flavour, quoteId, quotedPaise, designFlavour, eggless, message, addons, uploadId } = item;
  if (quoteId) return { productId, size, quantity, flavour, quoteId, quotedPaise };
  return { productId, size, quantity, flavour, eggless, message, addons, uploadId,
    ...(designFlavour ? { designFlavour } : {}) };
}
