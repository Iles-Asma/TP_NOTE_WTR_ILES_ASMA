import { getOrders, getShippedAt, saveOrders, saveShippedAt, withLock } from "./db";
import { publishOrderEvent } from "./sse";

/**============F5 : livraison automatique 20 secondes après l'expédition============*/
export const DELIVERY_DELAY_MS = 20_000;

const timers = new Map<number, NodeJS.Timeout>();

/** Lance (ou relance) le minuteur de livraison d'une commande. */
function startTimer(orderId: number, delayMs: number): void {
  clearTimeout(timers.get(orderId));
  timers.set(
    orderId,
    setTimeout(() => {
      timers.delete(orderId);
      withLock(() => deliver(orderId)).catch((err: unknown) => console.error(err));
    }, delayMs),
  );
}

/**============F5 : passe la commande à "delivered", seulement si elle est toujours "shipped"============*/
async function deliver(orderId: number): Promise<void> {
  const orders = await getOrders();
  const order = orders.find((o) => o.id === orderId);
  if (!order || order.status !== "shipped") return; // déjà livrée à la main entre-temps

  order.status = "delivered";
  await saveOrders(orders);
  /**============F5 / F7 : la livraison automatique est poussée par le serveur en SSE============*/
  publishOrderEvent("order-status", order);
  console.log(`Commande ${orderId} livrée automatiquement`);
}

/**============F5 : appelée lors du passage à "shipped" (sous verrou)============*/
export async function scheduleDelivery(orderId: number): Promise<void> {
  const dates = await getShippedAt();
  dates[String(orderId)] = new Date().toISOString();
  await saveShippedAt(dates);
  startTimer(orderId, DELIVERY_DELAY_MS);
}

/**============F5 : au démarrage, reprogramme les commandes encore "shipped" avec le temps restant============*/
export async function resumeDeliveries(): Promise<void> {
  const orders = await getOrders();
  const dates = await getShippedAt();
  for (const order of orders) {
    if (order.status !== "shipped") continue;
    const shippedAt = Date.parse(dates[String(order.id)] ?? new Date().toISOString());
    const remaining = Math.max(0, shippedAt + DELIVERY_DELAY_MS - Date.now());
    startTimer(order.id, remaining);
  }
}
