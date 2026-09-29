import express from "express";
import cors from "cors";
import routes from "./routes/index";
import { errorHandler } from "./middlewares/errorHandler";

const app = express();

app.use(cors());
app.use(express.json());

app.use(routes);          // todas as rotas passam por aqui

app.use(errorHandler);    // sempre por último

export default app;