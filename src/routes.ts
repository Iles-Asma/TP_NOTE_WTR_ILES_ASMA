import { Router } from "express";
import { getOrders, getProducts, getUsers, withLock } from "./db";
import { HttpError } from "./errors";
import { createOrder, findOrder, parseId, updateOrderStatus } from "./orders";
import { sendTo, subscribe } from "./sse";

/**============F6 : API REST (routes, verbes et codes de retour documentés dans le README)============*/
export const api = Router();

api.get("/users", async (_req, res) => {
  res.json(await getUsers());
});

api.get("/products", async (_req, res) => {
  res.json(await getProducts());
});

api.get("/products/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const product = (await getProducts()).find((p) => p.id === id);
  if (!product) throw new HttpError(404, `Produit ${id} introuvable`);
  res.json(product);
});

api.get("/orders", async (_req, res) => {
  res.json(await getOrders());
});

api.get("/orders/:id", async (req, res) => {
  res.json(await findOrder(parseId(req.params.id)));
});

/**============F2 : POST /api/orders -> 201 | 400 | 404 | 409============*/
api.post("/orders", async (req, res) => {
  const order = await withLock(() => createOrder(req.body));
  res.status(201).location(`/api/orders/${order.id}`).json(order);
});

/**============F3 / F4 : PATCH /api/orders/:id { status } -> 200 | 400 | 404 | 409============*/
api.patch("/orders/:id", async (req, res) => {
  const id = parseId(req.params.id);
  res.json(await withLock(() => updateOrderStatus(id, req.body)));
});

/**============F7 : GET /api/events -> flux SSE global (toutes les commandes + le stock)============*/
api.get("/events", (_req, res) => {
  subscribe(res, null);
});

/**============F10 : GET /api/orders/:id/events -> flux SSE de cette seule commande (tri fait par le serveur)============*/
api.get("/orders/:id/events", async (req, res) => {
  const order = await findOrder(parseId(req.params.id)); // 404 si la commande n'existe pas
  const subscriber = subscribe(res, order.id);
  sendTo(subscriber, "order-snapshot", { order }); // état actuel dès la connexion
});
