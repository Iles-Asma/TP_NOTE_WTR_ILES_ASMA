import type { Response } from "express";
import type { Order, OrderEventName, Product, StockEventName } from "./types";

/**============F7 : SSE codé à la main (aucune bibliothèque)============*/

type Subscriber = {
  id: number;
  res: Response;
};

const subscribers = new Set<Subscriber>();
let nextSubscriberId = 1;

/** Écrit un événement nommé au format SSE : "event: <nom>\ndata: <json>\n\n". */
function write(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/** Ouvre un flux SSE et enregistre l'abonné. */
export function subscribe(res: Response): Subscriber {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();

  const subscriber: Subscriber = { id: nextSubscriberId++, res };
  subscribers.add(subscriber);
  console.log(`SSE : abonné ${subscriber.id} connecté, total ${subscribers.size}`);

  /**============F8 : l'abonné qui quitte la page (onglet fermé, changement de page) est retiré============*/
  res.on("close", () => {
    subscribers.delete(subscriber);
    console.log(`SSE : abonné ${subscriber.id} déconnecté, total ${subscribers.size}`);
  });

  return subscriber;
}

/**============F7 : événement de commande (création, changement de statut, annulation)============*/
export function publishOrderEvent(event: OrderEventName, order: Order): void {
  for (const s of subscribers) write(s.res, event, { order });
}

/**============F7 : événement de stock, nommé différemment des événements de commande============*/
export function publishStockEvent(event: StockEventName, product: Product, delta: number): void {
  for (const s of subscribers) write(s.res, event, { product, delta });
}
