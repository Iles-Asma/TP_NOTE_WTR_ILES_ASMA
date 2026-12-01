import { getOrders, getProducts, getUsers, saveOrders, saveProducts } from "./db";
import { scheduleDelivery } from "./delivery";
import { HttpError } from "./errors";
import { publishOrderEvent, publishStockEvent } from "./sse";
import type { Order, Status } from "./types";

const STATUSES: readonly Status[] = ["preparing", "shipped", "delivered", "cancelled"];

/**============F3 : transitions autorisées vers l'avant (preparing -> shipped -> delivered)============*/
const NEXT_STATUS: Partial<Record<Status, Status>> = {
  preparing: "shipped",
  shipped: "delivered",
};

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isStatus(value: unknown): value is Status {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

export function parseId(raw: string): number {
  const id = Number(raw);
  if (!isPositiveInteger(id)) throw new HttpError(400, "Identifiant invalide");
  return id;
}

export async function findOrder(id: number): Promise<Order> {
  const order = (await getOrders()).find((o) => o.id === id);
  if (!order) throw new HttpError(404, `Commande ${id} introuvable`);
  return order;
}

/**============F2 : création d'une commande avec contrôle des champs, du client, du produit et du stock============*/
export async function createOrder(body: unknown): Promise<Order> {
  if (typeof body !== "object" || body === null) {
    throw new HttpError(400, "Corps JSON attendu : { userId, productId, quantity }");
  }
  const { userId, productId, quantity } = body as Record<string, unknown>;
  if (userId === undefined || productId === undefined || quantity === undefined) {
    throw new HttpError(400, "Champs obligatoires : userId, productId, quantity");
  }
  if (!isPositiveInteger(userId)) throw new HttpError(400, "userId doit être un entier positif");
  if (!isPositiveInteger(productId)) throw new HttpError(400, "productId doit être un entier positif");
  if (!isPositiveInteger(quantity)) throw new HttpError(400, "quantity doit être un entier positif");

  /**============F2 : le client et le produit doivent exister, le stock doit suffire============*/
  const users = await getUsers();
  if (!users.some((u) => u.id === userId)) throw new HttpError(404, `Client ${userId} introuvable`);

  const products = await getProducts();
  const product = products.find((p) => p.id === productId);
  if (!product) throw new HttpError(404, `Produit ${productId} introuvable`);
  if (product.stock < quantity) {
    throw new HttpError(409, `Stock insuffisant pour "${product.name}" (disponible : ${product.stock})`);
  }

  const orders = await getOrders();
  const order: Order = {
    id: orders.reduce((max, o) => Math.max(max, o.id), 0) + 1,
    userId,
    productId,
    quantity,
    status: "preparing",
    createdAt: new Date().toISOString(),
  };

  /**============F2 : le stock du produit diminue d'autant============*/
  product.stock -= quantity;
  await saveProducts(products);
  await saveOrders([...orders, order]);

  /**============F7 : création de commande + variation de stock diffusées en SSE============*/
  publishOrderEvent("order-created", order);
  publishStockEvent("stock-updated", product, -quantity);
  return order;
}

/**============F3 / F4 : changement de statut ou annulation============*/
export async function updateOrderStatus(id: number, body: unknown): Promise<Order> {
  const status = typeof body === "object" && body !== null ? (body as Record<string, unknown>).status : undefined;
  if (!isStatus(status)) {
    throw new HttpError(400, `Champ "status" invalide (valeurs : ${STATUSES.join(", ")})`);
  }

  const orders = await getOrders();
  const order = orders.find((o) => o.id === id);
  if (!order) throw new HttpError(404, `Commande ${id} introuvable`);

  /**============F4 : annulation seulement en préparation, le stock est rendu au produit============*/
  if (status === "cancelled") {
    if (order.status !== "preparing") {
      throw new HttpError(409, `Une commande "${order.status}" ne peut plus être annulée`);
    }
    const products = await getProducts();
    const product = products.find((p) => p.id === order.productId);
    order.status = "cancelled";
    await saveOrders(orders);
    /**============F7 : annulation diffusée en SSE============*/
    publishOrderEvent("order-cancelled", order);
    if (product) {
      product.stock += order.quantity;
      await saveProducts(products);
      /**============F7 : variation de stock diffusée en SSE============*/
      publishStockEvent("stock-updated", product, order.quantity);
    }
    return order;
  }

  /**============F3 : un statut à la fois, sans retour en arrière============*/
  const expected = NEXT_STATUS[order.status];
  if (status !== expected) {
    throw new HttpError(
      409,
      expected
        ? `Transition interdite : "${order.status}" ne peut passer qu'à "${expected}"`
        : `La commande est "${order.status}", son statut ne peut plus changer`,
    );
  }
  order.status = status;
  await saveOrders(orders);
  /**============F7 : changement de statut diffusé en SSE============*/
  publishOrderEvent("order-status", order);

  /**============F5 : à l'expédition, la livraison automatique est programmée dans 20 secondes============*/
  if (status === "shipped") await scheduleDelivery(order.id);
  return order;
}
