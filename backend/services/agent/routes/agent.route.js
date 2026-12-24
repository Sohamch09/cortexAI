import expresss from "express"
import { agent } from "../controller/agent.controller.js"

const router=expresss.Router()

router.post("/chat", agent)

export default router