export interface ChatMessage {
  id: string;
  sender: "user" | "zoya";
  text: string;
}

export function downloadChatLog(messages: ChatMessage[], username: string = "Arbaz") {
  if (!messages || messages.length === 0) {
    return false;
  }

  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeStr = now.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const fileDate = now.toISOString().slice(0, 10);

  let content = `=====================================================\n`;
  content += `       ZOYA AI ASSISTANT - CONVERSATION LOG          \n`;
  content += `=====================================================\n`;
  content += `Creator / User : ${username}\n`;
  content += `Date           : ${dateStr}\n`;
  content += `Time           : ${timeStr}\n`;
  content += `Total Messages : ${messages.length}\n`;
  content += `=====================================================\n\n`;

  messages.forEach((msg, idx) => {
    const speaker = msg.sender === "user" ? username.toUpperCase() : "ZOYA";
    const linePrefix = `[#${idx + 1}] ${speaker}:`;
    content += `${linePrefix}\n${msg.text}\n\n`;
  });

  content += `=====================================================\n`;
  content += `Export completed. Powered by Zoya Voice Assistant.\n`;
  content += `=====================================================\n`;

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  const sanitizedName = username.trim().toLowerCase().replace(/[^a-z0-9]/g, "-") || "user";
  anchor.download = `zoya-chat-${sanitizedName}-${fileDate}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return true;
}
