import { getModel } from "../config/llmModels.js"

const VALID_AGENTS = {
    chat: "chat",
    search: "search",
    coding: "coding",
    pdf: "pdf",
    ppt: "ppt",
    imagegeneration: "ImageGeneration",
}

export const router = async (state) => {
    const llm = await getModel("router")

    const prompt = `You are an agent router. Choose the single best agent for the user's request.

Available agents:
- chat
- search
- coding
- pdf
- ppt
- ImageGeneration

Rules:
- chat: General conversation, greetings, opinions, explanations, or anything that does not clearly require another specialized agent.
- search: Questions needing current/real-time information, latest news, live facts, weather, prices, or web lookup.
- coding: Writing, debugging, reviewing, explaining, or refactoring code, algorithms, APIs, databases, or software errors.
- pdf: Creating, summarizing, reading, extracting, or answering questions about PDF documents.
- ppt: Creating slide decks, presentation outlines, PowerPoint content, or pitch deck structures.
- ImageGeneration: Generating, drawing, designing, or creating images, illustrations, logos, or artwork.

Output rule:
- Return ONLY ONE WORD matching one of the available agent names exactly (chat, search, coding, pdf, ppt, ImageGeneration). Do not include punctuation, quotes, or extra explanation.

User request: ${state.prompt}`

    const response = await llm.invoke(prompt)
    // const rawText = typeof response.content === "string" ? response.content : ""
    // const normalized = rawText.trim().split(/\s+/)[0]?.replace(/[^a-zA-Z]/g, "").toLowerCase()
    // const selectedAgent = VALID_AGENTS[normalized] ?? "chat"

    return { 
        ...state,
        agent: response.content
               .trim()
               .toLowerCase()
    }
}