

const SAI_API_KEY="YOUR_SAI_API_KEY_HERE"
const SAI_API_URL="https://api.simular.ai"

// curl -s "$SAI_API_URL/v1/agents/machines" \
//   -H "Authorization: Bearer $SAI_API_KEY"


// async function listMachines() {
//   try {
//     const response = await fetch(`${SAI_API_URL}/v1/agents/machines`, {
//       method: "GET",
//       headers: {
//         "Authorization": `Bearer ${SAI_API_KEY}`,
//         "Content-Type": "application/json",
//       },
//     });

//     if (!response.ok) {
//       const errorText = await response.text();
//       throw new Error(`HTTP ${response.status}: ${errorText}`);
//     }

//     const machines = await response.json();
//     console.log("Machines:", machines);
//     return machines;
//   } catch (error) {
//     console.error("Failed to fetch Sai machines:", error.message);
//     throw error;
//   }
// }




// -  How it behaves: The API immediately returns tracking IDs (sessionId, turnId, queued) within milliseconds 
// while Sai works on the computer in the background.

// - Best for: Long, multi-step tasks (e.g., downloading files, filling out web forms, 
//     or running scripts) that take 30 seconds to several minutes, where holding an HTTP connection open could cause a timeout.

async function sendAgentMessage(message, wait = false) {
  try {
    const response = await fetch(`${SAI_API_URL}/v1/agents/message`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${SAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message,
        wait,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    // When wait is false, the server returns standard JSON
    if (!wait) {
      const result = await response.json();
      console.log("Agent Response:", result);
      return result;
    }

    // When wait is true, the server streams Server-Sent Events (SSE)
    const rawText = await response.text();
    const events = rawText
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => {
        const jsonStr = line.slice(6).trim();
        return jsonStr === "[DONE]" ? null : JSON.parse(jsonStr);
      })
      .filter(Boolean);

    console.log("Streamed Events:", events);
    return events;
  } catch (error) {
    console.error("Failed to send message to Sai agent:", error.message);
    throw error;
  }
}

// Example usage
//  sendAgentMessage("Open Notepad, type Hello from
//  the Sai API, and save it to the desktop as hello.txt", true);






// async function sendFollowUp(sessionId, message, wait = false) {
//   const response = await fetch(`${SAI_API_URL}/v1/agents/message`, {
//     method: "POST",
//     headers: {
//       "Authorization": `Bearer ${SAI_API_KEY}`,
//       "Content-Type": "application/json",
//     },
//     body: JSON.stringify({
//       sessionId,
//       message,
//       wait,
//     }),
//   });

//   if (!response.ok) {
//     throw new Error(`HTTP ${response.status}: ${await response.text()}`);
//   }

//   return response.json();
// }

// // Example: Continue inside the active session
// sendFollowUp("V4AjDjQMNpr6WFAMk8nC", "Close Notepad", true);





// async function checkSessionEvents(sessionId) {
//   const response = await fetch(
//     `${SAI_API_URL}/v1/agents/events?sessionId=${sessionId}&wait=30`,
//     {
//       headers: {
//         "Authorization": `Bearer ${SAI_API_KEY}`,
//       },
//     }
//   );

//   const data = await response.json();
//   console.log("Session Events:", JSON.stringify(data, null, 2));
// }

// checkSessionEvents("V4AjDjQMNpr6WFAMk8nC");














// ==================================================================================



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
      throw new Error(`HTTP ${response.status}: ${await response.text()}`);
    }

    const data = await response.json();
    cursor = data.cursor;

    if (data.events?.length) {
      console.log("New Events:", JSON.stringify(data.events, null, 2));
    }

    if (data.status === "idle" || data.status === "completed") {
      console.log("Task finished. Final text:", data.text);
      return data;
    }
  }
}


async function listMachines() {
  const response = await fetch(`${SAI_API_URL}/v1/agents/machines`, {
    headers: {
      "Authorization": `Bearer ${SAI_API_KEY}`,
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }

  return response.json();
}

async function startNewSession(machineId) {
  const response = await fetch(`${SAI_API_URL}/v1/agents/new-session`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${SAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      machineId,
      channel: "api",
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }

  const session = await response.json();
  console.log("New Session Created:", session);
  return session;
}



// Updated run flow
async function run() {
  const machinesData = await listMachines();
  const machineId = machinesData.machines[0]?.machineId

  if (!machineId) {
    throw new Error("No machines found for this account.");
  }

  const newSession = await startNewSession(machineId);
  const sessionId = newSession.sessionId;

  await fetch(`${SAI_API_URL}/v1/agents/message`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${SAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      machineId,
      sessionId,
      message: "head on amazon an find me cheapest computer laptop",
      wait: false,
    }),
  });

  await pollEvents(sessionId);
}




run()