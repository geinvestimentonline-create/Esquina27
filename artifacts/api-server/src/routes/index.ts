import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import productsRouter from "./products";
import variationsRouter from "./variations";
import movementsRouter from "./movements";
import dashboardRouter from "./dashboard";
import historyRouter from "./history";
import skuLinksRouter from "./sku-links";
import importRouter from "./import";
import ordersRouter from "./orders";
import pricingRouter from "./pricing";
import visionRouter from "./vision";
import tinyRouter from "./tiny";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(usersRouter);
router.use(importRouter);
router.use(ordersRouter);
router.use(pricingRouter);
router.use(productsRouter);
router.use(variationsRouter);
router.use(movementsRouter);
router.use(dashboardRouter);
router.use(historyRouter);
router.use(skuLinksRouter);
router.use(visionRouter);
router.use(tinyRouter);

export default router;
