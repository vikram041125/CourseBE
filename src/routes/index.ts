import { Router } from "express";
import {
  addCourse,
  register,
  cancel,
  allot
} from "../controllers/courseControllers";

export const router = Router();
router.post("/add/courseOffering", addCourse);
router.post("/register", register);
router.post("/cancel", cancel);
router.get("/allot/:courseOfferingId", allot);
