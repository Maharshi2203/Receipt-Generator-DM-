import { existsSync } from "node:fs";
import { resolve } from "node:path";
import cookieParser from "cookie-parser";
import express, { type Express } from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { getConnection } from "./db/connection";
import { csrfProtection } from "./middleware/csrf";
import { errorHandler, unknownRoute } from "./middleware/errors";
import { authRoutes } from "./modules/auth/routes";
import { memberRoutes } from "./modules/members/routes";
import { receiptRoutes } from "./modules/receipts/routes";
import { settingsRoutes } from "./modules/settings/routes";
import { userRoutes } from "./modules/users/routes";

export function createApp(clientDir?: string): Express {
  const app = express();
  app.set("trust proxy", env.TRUST_PROXY);
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", "data:", "blob:"],
          fontSrc: ["'self'", "data:"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: env.COOKIE_SECURE ? [] : null,
        },
      },
      strictTransportSecurity: env.COOKIE_SECURE,
      referrerPolicy: { policy: "no-referrer" },
    }),
  );

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.get("/health", async (_req, res) => {
    await getConnection().db?.command({ ping: 1 });
    res.json({ status: "ok" });
  });
  api.use(express.json({ limit: "100kb" }), cookieParser(), csrfProtection);
  api.use("/auth", authRoutes);
  api.use("/users", userRoutes);
  api.use("/members", memberRoutes);
  api.use("/settings", settingsRoutes);
  api.use("/receipts", receiptRoutes);
  api.use(unknownRoute);
  app.use("/api", api);

  if (clientDir && existsSync(clientDir)) {
    app.use(
      "/assets",
      express.static(resolve(clientDir, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }),
    );
    app.use(express.static(clientDir, { index: false }));
    app.get("/{*path}", (_req, res) => {
      res.set("Cache-Control", "no-cache").sendFile(resolve(clientDir, "index.html"));
    });
  }

  app.use(errorHandler);
  return app;
}
