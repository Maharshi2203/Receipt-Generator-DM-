import express from "express";
import { createApp } from "./app";
import { connect } from "./db/connection";
import { migrate } from "./db/migrations";
import { errorHandler } from "./middleware/errors";

let ready: Promise<unknown> | undefined;

/** Vercel has no start step, so the first request connects and updates the database. After a failure, the next request tries again. */
function prepare(): Promise<unknown> {
  ready ??= connect()
    .then(migrate)
    .catch((error: unknown) => {
      ready = undefined;
      throw error;
    });
  return ready;
}

const app = express();
app.disable("x-powered-by");
app.use(async (_req, _res, next) => {
  await prepare();
  next();
});
app.use(createApp());
app.use(errorHandler);

export default app;
