
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const messages = document.getElementById("messages");
const welcomeScreen = document.getElementById("welcomeScreen");
const newChatBtn = document.getElementById("newChatBtn");
const themeBtn = document.getElementById("themeBtn");
const chatArea = document.getElementById("chatArea");
const chatHistory = document.getElementById("chatHistory");

// Current conversation
let conversationHistory = [];
let currentChatId = null;


// Render AI response with Markdown, syntax highlighting and Copy buttons
function renderAIResponse(element, text) {

    if (window.marked && window.DOMPurify) {

        const html = marked.parse(text);

        element.innerHTML = DOMPurify.sanitize(html);

        // Apply Highlight.js syntax highlighting
        if (window.hljs) {
            element.querySelectorAll("pre code").forEach(code => {
                hljs.highlightElement(code);
            });
        }

        // Add Copy buttons to code blocks
        element.querySelectorAll("pre").forEach(pre => {

            const code = pre.querySelector("code");

            if (!code) return;

            const copyBtn = document.createElement("button");

            copyBtn.className = "copy-code-btn";
            copyBtn.textContent = "Copy";

            copyBtn.addEventListener("click", async () => {

                try {
                    await navigator.clipboard.writeText(code.innerText);

                    copyBtn.textContent = "Copied!";

                    setTimeout(() => {
                        copyBtn.textContent = "Copy";
                    }, 1500);

                } catch (error) {
                    copyBtn.textContent = "Copy failed";
                }

            });

            pre.appendChild(copyBtn);

        });

    } else {
        element.textContent = text;
    }
}


// Display message
function addMessage(text, sender) {

    const messageElement = document.createElement("div");

    messageElement.classList.add("message");

    if (sender === "user") {

        messageElement.classList.add("user-message");
        messageElement.textContent = text;

    } else {

        messageElement.classList.add("ai-message");
        renderAIResponse(messageElement, text);

    }

    messages.appendChild(messageElement);

    chatArea.scrollTop = chatArea.scrollHeight;

    return messageElement;
}


// Load all saved chats
async function loadChatHistory() {

    try {

        const response = await fetch("/api/chats");
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Unable to load chats.");
        }

        chatHistory.innerHTML = "";

        if (!data.chats.length) {
            chatHistory.textContent = "No conversations yet.";
            return;
        }

        data.chats.forEach(chat => {

            const item = document.createElement("div");
            item.className = "history-item";

            const title = document.createElement("span");
            title.className = "history-title";
            title.textContent = chat.title;

            title.addEventListener("click", () => {
                openChat(chat.id);
            });

            const actions = document.createElement("div");
            actions.className = "history-actions";

            const renameBtn = document.createElement("button");
            renameBtn.textContent = "✎";
            renameBtn.title = "Rename chat";

            renameBtn.addEventListener("click", event => {
                event.stopPropagation();
                renameChatItem(chat.id, chat.title);
            });

            const deleteBtn = document.createElement("button");
            deleteBtn.textContent = "🗑";
            deleteBtn.title = "Delete chat";

            deleteBtn.addEventListener("click", event => {
                event.stopPropagation();
                deleteChatItem(chat.id);
            });

            actions.append(renameBtn, deleteBtn);
            item.append(title, actions);

            if (String(chat.id) === String(currentChatId)) {
                item.classList.add("active-chat");
            }

            chatHistory.appendChild(item);

        });

    } catch (error) {

        console.error("Chat history error:", error);
        chatHistory.textContent = "Unable to load chat history.";

    }
}


// Open previous chat
async function openChat(chatId) {

    try {

        const response = await fetch(`/api/chats/${chatId}`);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Unable to open chat.");
        }

        currentChatId = data.chat_id;
        conversationHistory = [];

        messages.innerHTML = "";

        welcomeScreen.style.display = "none";

        data.messages.forEach(message => {

            addMessage(message.content, message.role);

            conversationHistory.push({
                role: message.role,
                content: message.content
            });

        });

        await loadChatHistory();

    } catch (error) {

        alert(error.message);

    }
}


// Rename chat
async function renameChatItem(chatId, oldTitle) {

    const newTitle = prompt("Enter new chat title:", oldTitle);

    if (newTitle === null || !newTitle.trim()) {
        return;
    }

    try {

        const response = await fetch(`/api/chats/${chatId}`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                title: newTitle.trim()
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Rename failed.");
        }

        await loadChatHistory();

    } catch (error) {

        alert(error.message);

    }
}


// Delete chat
async function deleteChatItem(chatId) {

    if (!confirm("Are you sure you want to delete this conversation?")) {
        return;
    }

    try {

        const response = await fetch(`/api/chats/${chatId}`, {
            method: "DELETE"
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Delete failed.");
        }

        if (String(currentChatId) === String(chatId)) {
            startNewChat();
        }

        await loadChatHistory();

    } catch (error) {

        alert(error.message);

    }
}


// Send message to Gemini
async function sendMessage() {

    const message = messageInput.value.trim();

    if (!message || sendBtn.disabled) {
        return;
    }

    welcomeScreen.style.display = "none";

    addMessage(message, "user");

    messageInput.value = "";
    messageInput.style.height = "auto";

    const loadingMessage = addMessage(
        "Nova AI is thinking...",
        "assistant"
    );

    sendBtn.disabled = true;

    try {

        const response = await fetch("/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: message,
                history: conversationHistory,
                chat_id: currentChatId
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Something went wrong.");
        }

        // Render formatted AI response
        renderAIResponse(loadingMessage, data.reply);

        // Remember current chat ID
        currentChatId = data.chat_id;

        // Update conversation context
        conversationHistory.push({
            role: "user",
            content: message
        });

        conversationHistory.push({
            role: "assistant",
            content: data.reply
        });

        // Refresh sidebar
        await loadChatHistory();

    } catch (error) {

        loadingMessage.textContent = "Error: " + error.message;

    } finally {

        sendBtn.disabled = false;
        messageInput.focus();
        chatArea.scrollTop = chatArea.scrollHeight;

    }
}


// Start a new chat
function startNewChat() {

    currentChatId = null;
    conversationHistory = [];

    messages.innerHTML = "";
    messageInput.value = "";
    messageInput.style.height = "auto";

    welcomeScreen.style.display = "flex";

    loadChatHistory();

    chatArea.scrollTop = 0;

}


// Button events
sendBtn.addEventListener("click", sendMessage);

newChatBtn.addEventListener("click", startNewChat);


// Enter key
messageInput.addEventListener("keydown", function (event) {

    if (event.key === "Enter" && !event.shiftKey) {

        event.preventDefault();
        sendMessage();

    }

});


// Theme toggle
themeBtn.addEventListener("click", function () {

    document.body.classList.toggle("light");

    themeBtn.textContent =
        document.body.classList.contains("light") ? "☾" : "☀";

});


// Suggestion buttons
document.querySelectorAll(".suggestion").forEach(button => {

    button.addEventListener("click", function () {

        messageInput.value = button.textContent
            .replace(/^[^\w]+/, "").trim();

        messageInput.focus();

    });

});


// Auto resize input
messageInput.addEventListener("input", function () {

    messageInput.style.height = "auto";

    messageInput.style.height =
        messageInput.scrollHeight + "px";

});


// Load saved history when page opens
loadChatHistory();

console.log("Nova AI is ready!");


// Mobile Sidebar Toggle
const menuBtn = document.getElementById("menuBtn");
const appContainer = document.querySelector(".app-container");
const sidebar = document.querySelector(".sidebar");

if (menuBtn && appContainer && sidebar) {

    menuBtn.addEventListener("click", (event) => {

        event.stopPropagation();
        appContainer.classList.toggle("sidebar-open");

    });

    document.addEventListener("click", (event) => {

        if (
            appContainer.classList.contains("sidebar-open") &&
            !sidebar.contains(event.target) &&
            !menuBtn.contains(event.target)
        ) {

            appContainer.classList.remove("sidebar-open");

        }

    });

    document.addEventListener("keydown", (event) => {

        if (event.key === "Escape") {
            appContainer.classList.remove("sidebar-open");
        }

    });

}
