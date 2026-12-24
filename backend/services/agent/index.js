// import express, { Router } from "express"
import express from "express"
import dotenv from "dotenv"
import connectDB from "./config/db.js"
import router from "./routes/agent.route.js"
// import router from "./routes/chat.routes.js"

dotenv.config()

const port=process.env.PORT

const app=express()
app.use(express.json())
app.use("/",router)

// app.use("/",router) 

app.get("/", (req, res) => {
    res.json({ message: "hello from agent" })
})

app.listen(port, () => {
    console.log(`agent started at port ${port}`);
    connectDB()
})