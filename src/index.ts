import path from "node:path";
import express from "express";
import { initDb } from "./db";
import { resumeDeliveries } from "./delivery";
import { errorHandler } from "./errors";
import { api } from "./routes";

const PORT = Number(process.env.PORT ?? 3000);

async function main(): Promise<void> {
  await initDb();
  /**============F5 : reprend les livraisons des commandes expédiées avant un redémarrage============*/
  await resumeDeliveries();

  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.use("/api", api);
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Route inconnue" });
  });
  app.use(errorHandler);

  app.listen(PORT, () => {
    console.log(`Serveur démarré sur http://localhost:${PORT}`);
  });
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
