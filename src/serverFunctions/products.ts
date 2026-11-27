import { createServerFn } from "@tanstack/react-start";
import * as products from "@/server/products";
import { viewerMiddleware } from "./viewer";

export const listProducts = createServerFn()
  .middleware([viewerMiddleware])
  .validator((data: unknown) => products.listProductsInput.parse(data ?? {}))
  .handler(({ data, context: { viewer } }) => products.listProducts(viewer, data));

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => products.productInput.parse(data))
  .handler(({ data, context: { viewer } }) => products.saveProduct(viewer, data));

export const archiveProduct = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator((data: unknown) => products.archiveProductInput.parse(data))
  .handler(({ data, context: { viewer } }) => products.archiveProduct(viewer, data));
