import fs from "node:fs";
import path from "node:path";
import { Config, JsonDB } from "node-json-db";
import type { Order, Product, User } from "./types";

const DB_FILE = process.env.DB_FILE ?? path.join(process.cwd(), "data", "db.json");
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

/**============F1 : persistance JsonDB (saveOnPush = true : chaque écriture est enregistrée sur disque immédiatement)============*/
const db = new JsonDB(new Config(DB_FILE, true, true, "/"));

/**============F1 : au moins 2 utilisateurs et 3 produits============*/
const SEED_USERS: User[] = [
  { id: 1, name: "Alice Martin", username: "alice", email: "alice@example.com" },
  { id: 2, name: "Bob Durand", username: "bob", email: "bob@example.com" },
];

const SEED_PRODUCTS: Product[] = [
  { id: 1, name: "Clavier mécanique", stock: 10 },
  { id: 2, name: "Souris sans fil", stock: 5 },
  { id: 3, name: "Écran 27 pouces", stock: 3 },
];

/**============F1 : crée les données initiales uniquement si elles n'existent pas encore (survit au redémarrage)============*/
export async function initDb(): Promise<void> {
  if (!(await db.exists("/users"))) await db.push("/users", SEED_USERS);
  if (!(await db.exists("/products"))) await db.push("/products", SEED_PRODUCTS);
  if (!(await db.exists("/orders"))) await db.push("/orders", []);
  if (!(await db.exists("/shippedAt"))) await db.push("/shippedAt", {});
}

export const getUsers = (): Promise<User[]> => db.getObject<User[]>("/users");
export const getProducts = (): Promise<Product[]> => db.getObject<Product[]>("/products");
export const getOrders = (): Promise<Order[]> => db.getObject<Order[]>("/orders");

export const saveProducts = (products: Product[]): Promise<void> => db.push("/products", products);
export const saveOrders = (orders: Order[]): Promise<void> => db.push("/orders", orders);

/**============F5 : date d'expédition de chaque commande (clé = id de commande), pour reprendre la livraison après un redémarrage============*/
export type ShippedAt = Record<string, string>;
export const getShippedAt = (): Promise<ShippedAt> => db.getObject<ShippedAt>("/shippedAt");
export const saveShippedAt = (dates: ShippedAt): Promise<void> => db.push("/shippedAt", dates);

/**============F2 : verrou, les écritures s'exécutent une par une pour que deux commandes simultanées ne lisent pas le même stock============*/
let queue: Promise<unknown> = Promise.resolve();
export function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}
