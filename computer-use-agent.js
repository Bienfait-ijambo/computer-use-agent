import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createAgent,createMiddleware } from "langchain";

import { ChatOpenAI } from "@langchain/openai";

import "dotenv/config";



const SAI_API_URL = "https://api.simular.ai"
const SAI_API_KEY = "";
// const SAI_API_KEY = "sapi_bL8CaNQPVdSClijfrgn7_Q0wueQyke5pkcBwlZ4Hv3k"



export const toolMonitoringMiddleware = createMiddleware({
  name: "ToolMonitoringMiddleware",
  wrapToolCall: async (request, handler) => {
    console.log(`Executing tool===============: ${request.toolCall.name}`);
    console.log(`Arguments===================: ${JSON.stringify(request.toolCall.args)}`);

    try {
      const result = await handler(request);
      console.log("Tool completed successfully=========");
    
      return result;
    } catch (e) {
      console.log(`Tool failed: ${e}`);
      throw e;
    }
  },

});


async function fetchMachines() {
    if (!SAI_API_KEY) {
        throw new Error("SAI_API_KEY environment variable is not set.");
    }

    const response = await fetch(`${SAI_API_URL}/v1/agents/machines`, {
        headers: {
            "Authorization": `Bearer ${SAI_API_KEY}`,
        },
    });

    if (!response.ok) {
        throw new Error(`Machines HTTP ${response.status}: ${await response.text()}`);
    }

    const data = await response.json();
    console.log("Fetched machines:", data.machines);
    return data.machines || [];
}





async function pollEvents(sessionId) {
    let cursor = null;

    while (true) {
        const url = new URL(`${SAI_API_URL}/v1/agents/events`);
        url.searchParams.set("sessionId", sessionId);
        url.searchParams.set("wait", "30");
        if (cursor) {
            url.searchParams.set("cursor", cursor);
        }

        const response = await fetch(url, {
            headers: {
                "Authorization": `Bearer ${SAI_API_KEY}`,
            },
        });

        if (!response.ok) {
            throw new Error(`Events HTTP ${response.status}: ${await response.text()}`);
        }

        const data = await response.json();
        cursor = data.cursor;

        // Handle paused approval state per Simular API spec
        if (data.status === "needs_approval") {
            const eventData = data.events?.find((e) => e.type === "data-approval-request")?.data;
            const approval = data.approval || eventData || {};

            return {
                status: "needs_approval",
                sessionId,
                approvalId: approval.approvalId || null,
                title: approval.title || "Approval Required",
                description: approval.description || "",
                approvalType: approval.approvalType || null,
                command: approval.command || null,
                isLinkOnly: Boolean(approval.isLinkOnly),
                approvalUrl: approval.approvalUrl || null,
            };
        }

        if (data.status === "idle" || data.status === "completed") {
            return {
                status: data.status,
                sessionId,
                result: data.text || "Task completed successfully.",
            };
        }
    }
}

// // ============================================================================
// // TOOL 1: list_machines
// // ============================================================================
export const list_machines = tool(
    async () => {
        try {
            const machines = await fetchMachines();

            if (!machines.length) {
                return JSON.stringify({
                    count: 0,
                    machines: [],
                    message: "No machines found for this Simular account.",
                });
            }

            return JSON.stringify({
                count: machines.length,
                machines,
            });
        } catch (error) {
            return `Error listing machines: ${error.message}`;
        }
    },
    {
        name: "list_machines",
        description: `
List all available computers (machines) connected to the Simular Sai account.

Retrieves cloud-hosted and local Windows, macOS, or Linux machines available for computer-use tasks, including their machineId, operating system, and status.

WHEN TO USE:
- Before running a computer task when you need to check available computers or pick a specific OS.
- When the user asks which machines are connected.

Example Call:
{}
`,
        schema: z.object({}),
    }
);

// // ============================================================================
// // TOOL 2: run_computer_task
// // ============================================================================
export const run_computer_task = tool(
    async ({ task, machineId, sessionId }) => {
        try {
            if (!SAI_API_KEY) {
                throw new Error("SAI_API_KEY environment variable is not set.");
            }

            let targetMachineId = machineId;
            if (!targetMachineId) {
                const machines = await fetchMachines();
                targetMachineId = machines[0]?.machineId;
                if (!targetMachineId) {
                    throw new Error("No machines found for this Simular account.");
                }
            }

            let activeSessionId = sessionId;

            if (!activeSessionId) {
                const sessionRes = await fetch(`${SAI_API_URL}/v1/agents/new-session`, {
                    method: "POST",
                    headers: {
                        "Authorization": `Bearer ${SAI_API_KEY}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        machineId: targetMachineId,
                        channel: "api",
                    }),
                });

                if (!sessionRes.ok) {
                    throw new Error(`New Session HTTP ${sessionRes.status}: ${await sessionRes.text()}`);
                }

                const sessionData = await sessionRes.json();
                activeSessionId = sessionData.sessionId;
            }

            const msgRes = await fetch(`${SAI_API_URL}/v1/agents/message`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${SAI_API_KEY}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    machineId: targetMachineId,
                    sessionId: activeSessionId,
                    message: task,
                    wait: false,
                }),
            });

            if (!msgRes.ok) {
                throw new Error(`Message HTTP ${msgRes.status}: ${await msgRes.text()}`);
            }

            const outcome = await pollEvents(activeSessionId);
            return JSON.stringify({
                machineId: targetMachineId,
                ...outcome,
            });
        } catch (error) {
            return `Error executing computer task: ${error.message}`;
        }
    },
    {
        name: "run_computer_task",
        description: `
Execute a real-world task on a Windows, macOS, or Linux computer using the Simular Sai computer-use agent.

Controls a real desktop and browser by seeing the screen, clicking, and typing—allowing the agent to perform office and web work where no direct API exists.

CAPABILITIES:
- Web Tasks: Check/reply to Gmail, manage e-commerce dashboards, run live web research, handle social media.
- Desktop Tasks: Create/organize folders and files, run desktop software, install apps.
- Replayable Skills: Save repeated workflows as reusable skills (e.g., "Save this as a replayable skill named invoice_export").

HANDLING APPROVALS:
If this tool returns status "needs_approval":
- Check isLinkOnly:
  - If isLinkOnly is true: Present the approvalUrl to the user so they can sign in via their browser. Once they confirm they finished, call approve_computer_task with waitOnly: true to resume polling.
  - If isLinkOnly is false: Ask the user if they want to allow the action (showing title, description, and command), then call approve_computer_task with approvalId and response ("yes", "task", or "no").

Example Calls:
task: "Open Gmail in Chrome, find the latest invoice email, and save the attachment into a Desktop folder named 'Invoices'."
`,
        schema: z.object({
            task: z.string().describe(
                "Clear, detailed natural-language instruction for what the agent should do on the computer."
            ),
            machineId: z.string().optional().describe(
                "Optional target machineId from list_machines. Defaults to the first available machine if omitted."
            ),
            sessionId: z.string().optional().describe(
                "Optional existing sessionId to continue an ongoing conversation or workflow on the same computer."
            ),
        }),
    }
);

// // ============================================================================
// // TOOL 3: approve_computer_task
// // ============================================================================
export const approve_computer_task = tool(
    async ({ sessionId, approvalId, response, waitOnly }) => {
        try {
            if (!SAI_API_KEY) {
                throw new Error("SAI_API_KEY environment variable is not set.");
            }

            // When isLinkOnly was true, the user already approved via approvalUrl in their browser—just resume polling
            if (!waitOnly) {
                if (!approvalId || !response) {
                    throw new Error("approvalId and response ('yes', 'task', or 'no') are required when waitOnly is false.");
                }

                const approveRes = await fetch(`${SAI_API_URL}/v1/agents/approve`, {
                    method: "POST",
                    headers: {
                        "Authorization": `Bearer ${SAI_API_KEY}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        approvalId,
                        response,
                    }),
                });

                if (!approveRes.ok) {
                    throw new Error(`Approve HTTP ${approveRes.status}: ${await approveRes.text()}`);
                }
            }

            // Resume polling until Sai completes or hits another approval
            const outcome = await pollEvents(sessionId);
            return JSON.stringify(outcome);
        } catch (error) {
            return `Error handling approval: ${error.message}`;
        }
    },
    {
        name: "approve_computer_task",
        description: `
Answer a pending approval request on a paused Simular Sai session and resume waiting for the task to finish.
HOW TO USE:
1. API Approval (isLinkOnly: false):
	• Call POST /v1/agents/approve with approvalId and response:
		• "yes": Approve this single action.
		• "task": Approve this action and similar actions for the rest of the current task (recommended for multi-file or multi-command workflows).
		• "no": Deny the action and cancel.
2. Browser Link Approval (isLinkOnly: true):
	• After the user opens approvalUrl in their browser and finishes signing in, call this tool with waitOnly: true and the sessionId to resume polling for the final result.
Example Call (API Approval):
sessionId: "sess_12345"
approvalId: "ap_7Qw"
response: "task"
Example Call (Resume after Browser Approval):
sessionId: "sess_12345"
waitOnly: true
`,
        schema: z.object({
            sessionId: z.string().describe("The paused sessionId returned by run_computer_task."),
            approvalId: z.string().optional().describe("The approvalId (e.g., 'ap_7Qw') when isLinkOnly is false."),
            response: z.enum(["yes", "task", "no"]).optional().describe(
                "Approval decision: 'yes' (once), 'task' (allow similar requests for the rest of this task), or 'no' (deny)."
            ),
            waitOnly: z.boolean().optional().default(false).describe(
                "Set to true when resuming after a user completed an isLinkOnly: true browser approvalUrl."
            ),
        }),
    }
);

const llm = new ChatOpenAI({
    model: "deepseek-v4.1-flash",
    apiKey: process.env.COMET_API_KEY,
    configuration: {
        baseURL: "https://api.cometapi.com/v1",
    },
});



const agent = createAgent({
   
    model: llm,
    tools: [run_computer_task, list_machines, approve_computer_task],
    middleware: [toolMonitoringMiddleware],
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

