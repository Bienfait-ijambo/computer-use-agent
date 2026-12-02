import "dotenv/config";
import fs from "node:fs";
import { z } from "zod";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import { createAgent, createMiddleware } from "langchain";
import { HumanMessage } from "@langchain/core/messages";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatFireworks } from "@langchain/community/chat_models/fireworks";


import { ChatOpenAI } from "@langchain/openai";
import "dotenv/config";

const model = new ChatOpenAI({
  model: "deepseek-v4.1-flash", // use the exact model ID CometAPI documents
  apiKey: process.env.COMET_API_KEY,
  configuration: {
    baseURL: "https://api.cometapi.com/v1",
  },
});

const response = await model.invoke("Explain what an API is in one sentence.");
console.log(response.content);