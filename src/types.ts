// Types fournis par le cahier des charges
export type User = {
  id: number;
  name: string;
  username: string;
  email: string;
};

export type Product = {
  id: number;
  name: string;
  stock: number; 
};

export type Status = "preparing" | "shipped" | "delivered" | "cancelled";

export type Order = {
  id: number;
  userId: User["id"]; 
  productId: Product["id"];
  quantity: number;
  status: Status;
  createdAt: string;
};

// Types internes pour le (SSE)
export type OrderEventName = "order-created" | "order-status" | "order-cancelled";
export type StockEventName = "stock-updated";
