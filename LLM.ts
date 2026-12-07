import { ChatOpenAI } from "@langchain/openai";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";

export type LLMType =
  | "decisionModel"
  | "use_cheap_model"
  | "use_complex_model"
  | "use_reasoning_model"
  | "reranker"
  | "vision";


  

export class LLM {
  private static instances: Partial<Record<LLMType, BaseChatModel>> = {};

  public static getInstance<T extends BaseChatModel = ChatOpenAI>(
    type: LLMType = "decisionModel"
  ): T {
    if (!LLM.instances[type]) {
      if (!process.env.COMET_API_KEY) {
        throw new Error("COMET_API_KEY is not set");
      }

      const baseConfig = {
        apiKey: process.env.COMET_API_KEY,
        temperature: 0,
        configuration: {
           baseURL: "https://api.cometapi.com/v1",
        },
      };

      switch (type) {
        case "decisionModel":
          LLM.instances[type] = new ChatOpenAI({
            ...baseConfig,
            model: "gpt-6-luna",
            modelKwargs: {
              reasoning_effort: "none",
            },
          });
          break;

        case "use_cheap_model":
          LLM.instances[type] = new ChatOpenAI({
            ...baseConfig,
             modelKwargs: {
              reasoning_effort: "none",
            },
            model: "gpt-6-luna",
          });
          break;

        case "use_complex_model":
          LLM.instances[type] = new ChatOpenAI({
            ...baseConfig,
            model: "gpt-6.1-sol",
          });
          break;

        case "use_reasoning_model":
          LLM.instances[type] = new ChatOpenAI({
            ...baseConfig,
            model: "deepseek-v4.1-flash",
          });
          break;


           case "reranker":
          LLM.instances[type] = new ChatOpenAI({
            ...baseConfig,
            model: "gpt-4o-mini",
          });
          break;

           case "vision":
          LLM.instances[type] = new ChatOpenAI({
            ...baseConfig,
            model: "deepseek-v4-flash-vision",
          });
          break;

          

        default:
          throw new Error(`Unsupported LLM type: ${type}`);
      }
    }

    return LLM.instances[type] as T;
  }
}



// import { ChatFireworks } from "@langchain/community/chat_models/fireworks";
// const fireworksModel= new ChatFireworks({
//         model: "accounts/fireworks/models/glm-5p3-flash",
//         temperature: 0.7,
//         apiKey: process.env.FIRE_WORKS_API_KEY,
//       });
