import express, { Router } from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js"
import router from "./routes/auth.routes.js"

dotenv.config()

const port=process.env.PORT

const app=express()
app.use(express.json())
app.use("/",router)

app.get("/", (req, res) => {
    res.json({ message: "hello from auth" })
})

app.listen(port, () => {
    console.log(`auth startted at port ${port}`);
    connectDB()
})