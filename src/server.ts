import express from "express";
import morgan  from "morgan";
import dotenv from "dotenv";
import {router} from "./routes/index";

dotenv.config();

const app=express();
app.use(express.json());
app.use(morgan("dev"));

app.use("/",router);

const PORT=process.env.PORT||3000;

app.listen(PORT,()=>{
    console.log('server is listening at PORT...',PORT);
})