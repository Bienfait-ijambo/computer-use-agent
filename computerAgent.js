import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createAgent,createMiddleware } from "langchain";

import { ChatOpenAI } from "@langchain/openai";

import "dotenv/config";



const SAI_API_URL = "https://api.simular.ai"
const SAI_API_KEY = "";
// const SAI_API_KEY = ""

const llm = new ChatOpenAI({
    model: "deepseek-v4.1-flash",
    apiKey: process.env.COMET_API_KEY,
    configuration: {
        baseURL: "https://api.cometapi.com/v1",
    },
});



const agent = createAgent({
    model: llm,
    tools: [...tools],
    middleware: [],
});

const response = await agent.invoke({
    messages: [
        {
            role: "user",
            content: "Run the following task on a computer: Open  in Chrome, and find the definition of ML based on wikipedia. Then, summarize it in a few sentences and save it to a text file on the Desktop named 'ML_summary.txt'."
        }
    ]
});
console.log("agent out put :////", response);

