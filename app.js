const chatMessages = document.getElementById("chatMessages");
const welcomeScreen = document.getElementById("welcomeScreen");
const promptInput = document.getElementById("promptInput");
const sendButton = document.getElementById("sendButton");
const inputWrapper = document.querySelector(".input-wrapper");
const newChatButton = document.getElementById("newChatButton");
const settingsButton = document.getElementById("settingsButton");
const settingsOverlay = document.getElementById("settingsOverlay");
const settingsDialog = document.getElementById("settingsDialog");
const closeSettingsButton = document.getElementById("closeSettingsButton");
const saveSettingsButton = document.getElementById("saveSettingsButton");
const clearButton = document.getElementById("clearButton");
const endpointInput = document.getElementById("endpointInput");
const modelSelect = document.getElementById("modelSelect");
const modelHint = document.getElementById("modelHint");
const streamToggle = document.getElementById("streamToggle");
const connectionStatus = document.getElementById("connectionStatus");
const suggestionChips = document.querySelectorAll(".suggestion-chip");
const sidebar = document.getElementById("sidebar");
const chatList = document.getElementById("chatList");
const authOverlay = document.getElementById("authOverlay");
const authDialog = document.getElementById("authDialog");
const loginTab = document.getElementById("loginTab");
const registerTab = document.getElementById("registerTab");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const loginError = document.getElementById("loginError");
const registerError = document.getElementById("registerError");
const guestButton = document.getElementById("guestButton");
const authHeaderButton = document.getElementById("authHeaderButton");
const userBadge = document.getElementById("userBadge");
const accountSection = document.getElementById("accountSection");
const accountDivider = document.getElementById("accountDivider");
const accountInfo = document.getElementById("accountInfo");
const logoutButton = document.getElementById("logoutButton");
const composerHint = document.getElementById("composerHint");

const STORAGE_KEY = "yachiq-ai-settings";
const AUTH_TOKEN_KEY = "yachiq-auth-token";
const AUTH_MODE_KEY = "yachiq-auth-mode";

const SYSTEM_PROMPT =
  "Eres Yachiq AI, un asistente inteligente, amable y claro. Respondes en español de forma concisa y útil, salvo que el usuario pida otro idioma.";

const conversation = [];
let loading = false;
let typingRow = null;
let loadingTextTimer = null;

const LOADING_PHRASES = [
  "Yachiq está pensando",
  "Analizando tu mensaje",
  "Preparando la respuesta",
  "Generando respuesta"
];
let abortController = null;
let availableModels = [];
let currentUser = null;
let authMode = null;
let currentChatId = null;
let savedChats = [];

function getDefaultEndpoint() {
  const isLocalServer =
    window.location.protocol === "http:" || window.location.protocol === "https:";
  return isLocalServer ? "/api/ollama" : "http://127.0.0.1:11434";
}

const DEFAULT_MODEL = "qwen3:latest";

const defaultSettings = {
  endpoint: getDefaultEndpoint(),
  model: DEFAULT_MODEL,
  stream: true
};

function findPreferredModel(models, selectedModel = "") {
  if (selectedModel && models.includes(selectedModel)) {
    return selectedModel;
  }

  const exact = models.find((name) => name === DEFAULT_MODEL || name === "qwen3");
  if (exact) return exact;

  const startsWithQwen3 = models.find((name) => name.startsWith("qwen3"));
  if (startsWithQwen3) return startsWithQwen3;

  const settings = loadSettings();
  if (settings.model && models.includes(settings.model)) {
    return settings.model;
  }

  return models[0] || "";
}

function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY) || "";
}

function setAuthSession(token, user) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_MODE_KEY, "user");
  currentUser = user;
  authMode = "user";
}

function setGuestMode() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.setItem(AUTH_MODE_KEY, "guest");
  currentUser = null;
  authMode = "guest";
}

function clearAuthSession() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_MODE_KEY);
  currentUser = null;
  authMode = null;
}

function isLoggedIn() {
  return authMode === "user" && !!currentUser && !!getAuthToken();
}

function isGuest() {
  return authMode === "guest";
}

function authHeaders(extra = {}) {
  const headers = { ...extra };
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: authHeaders({
      "Content-Type": "application/json",
      ...(options.headers || {})
    })
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(data.error || `Error ${response.status}`);
  }

  return data;
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const settings = { ...defaultSettings, ...saved };

    const isLocalServer =
      window.location.protocol === "http:" || window.location.protocol === "https:";
    if (isLocalServer) {
      settings.endpoint = "/api/ollama";
    }

    return settings;
  } catch {
    return { ...defaultSettings };
  }
}

function saveSettings() {
  const settings = {
    endpoint: endpointInput.value.trim(),
    model: modelSelect.value,
    stream: streamToggle.checked
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  return settings;
}

function applySettings(settings) {
  const isLocalServer =
    window.location.protocol === "http:" || window.location.protocol === "https:";

  endpointInput.value = isLocalServer ? "/api/ollama" : settings.endpoint || getDefaultEndpoint();
  endpointInput.readOnly = isLocalServer;
  streamToggle.checked = settings.stream !== false;

  if (settings.model) {
    ensureModelOption(settings.model);
    modelSelect.value = settings.model;
  }
}

function ensureModelOption(modelName) {
  const exists = [...modelSelect.options].some((opt) => opt.value === modelName);
  if (!exists) {
    const option = document.createElement("option");
    option.value = modelName;
    option.textContent = modelName;
    modelSelect.appendChild(option);
  }
}

function buildApiUrl(path) {
  const endpoint = loadSettings().endpoint.replace(/\/+$/, "");
  let cleanPath = path.startsWith("/") ? path : `/${path}`;

  if (endpoint.startsWith("/")) {
    cleanPath = cleanPath.replace(/^\/api/, "");
  }

  return `${endpoint}${cleanPath}`;
}

function setConnectionStatus(state, text) {
  connectionStatus.className = `connection-status ${state}`;
  connectionStatus.title = text;
  connectionStatus.querySelector(".status-text").textContent = text;
}

function showToast(message) {
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("visible");
  setTimeout(() => toast.classList.remove("visible"), 2400);
}

function updateWelcomeVisibility() {
  const hasMessages = conversation.length > 0 || chatMessages.children.length > 0;
  welcomeScreen.hidden = hasMessages;
  chatMessages.hidden = !hasMessages;
}

function updateAuthUI() {
  const loggedIn = isLoggedIn();
  const guest = isGuest();

  sidebar.hidden = !loggedIn;
  authHeaderButton.hidden = loggedIn;
  userBadge.hidden = !loggedIn;

  if (loggedIn) {
    userBadge.textContent = currentUser.username;
    userBadge.className = "user-badge";
    composerHint.textContent =
      "Tus chats se guardan en tu cuenta y están disponibles en otros dispositivos.";
    accountSection.hidden = false;
    accountDivider.hidden = false;
    accountInfo.textContent = `Sesión iniciada como ${currentUser.username}`;
  } else if (guest) {
    composerHint.textContent =
      "Modo invitado: tus chats no se guardan. Crea una cuenta para conservarlos.";
    accountSection.hidden = true;
    accountDivider.hidden = true;
  }
}

function openAuthModal({ required = false } = {}) {
  switchAuthTab("login");
  authOverlay.hidden = false;
  document.body.style.overflow = "hidden";
  authOverlay.dataset.required = required ? "true" : "false";
}

function closeAuthModal() {
  if (authOverlay.dataset.required === "true" && !authMode) return;
  authOverlay.hidden = true;
  document.body.style.overflow = "";
}

function switchAuthTab(tab) {
  const isLogin = tab === "login";
  loginTab.classList.toggle("active", isLogin);
  registerTab.classList.toggle("active", !isLogin);
  loginForm.hidden = !isLogin;
  registerForm.hidden = isLogin;
  loginError.hidden = true;
  registerError.hidden = true;
}

function renderChatList() {
  chatList.innerHTML = "";

  if (!savedChats.length) {
    const empty = document.createElement("p");
    empty.className = "chat-list-empty";
    empty.textContent = "Aún no tienes chats guardados.";
    chatList.appendChild(empty);
    return;
  }

  savedChats.forEach((chat) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `chat-item${chat.id === currentChatId ? " active" : ""}`;
    button.textContent = chat.title;
    button.title = chat.title;
    button.addEventListener("click", () => loadChat(chat.id));
    chatList.appendChild(button);
  });
}

function renderConversation(messages) {
  chatMessages.innerHTML = "";
  conversation.length = 0;

  messages.forEach((msg) => {
    if (msg.role === "user" || msg.role === "assistant") {
      conversation.push({ role: msg.role, content: msg.content });
      addMessage(msg.role, msg.content, false);
    }
  });

  updateWelcomeVisibility();
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function createAvatar(role) {
  const avatar = document.createElement("div");
  avatar.className = `avatar ${role}-avatar`;

  if (role === "user") {
    avatar.textContent = "Tú";
  } else {
    avatar.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3L4 8v8l8 5 8-5V8l-8-5z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
      </svg>
    `;
  }

  return avatar;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMessageContent(text) {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function setMessageContent(contentEl, text) {
  contentEl.innerHTML = formatMessageContent(text);
}

function addMessage(role, content, scroll = true) {
  const row = document.createElement("div");
  row.className = `message-row ${role}`;

  if (role === "system") {
    const contentEl = document.createElement("div");
    contentEl.className = "message-content";
    contentEl.textContent = content;
    row.appendChild(contentEl);
  } else {
    row.appendChild(createAvatar(role));
    const contentEl = document.createElement("div");
    contentEl.className = "message-content";
    if (role === "assistant") {
      setMessageContent(contentEl, content);
    } else {
      contentEl.textContent = content;
    }
    row.appendChild(contentEl);
  }

  chatMessages.appendChild(row);
  if (scroll) chatMessages.scrollTop = chatMessages.scrollHeight;
  updateWelcomeVisibility();
  return row.querySelector(".message-content");
}

function stopLoadingTextCycle() {
  if (loadingTextTimer) {
    clearInterval(loadingTextTimer);
    loadingTextTimer = null;
  }
}

function startLoadingTextCycle(textEl) {
  stopLoadingTextCycle();
  if (!textEl) return;

  let phraseIndex = 0;

  function showPhrase() {
    textEl.classList.remove("is-visible");
    window.setTimeout(() => {
      if (!typingRow || !textEl.isConnected) return;
      textEl.textContent = LOADING_PHRASES[phraseIndex];
      phraseIndex = (phraseIndex + 1) % LOADING_PHRASES.length;
      textEl.classList.add("is-visible");
    }, 180);
  }

  textEl.textContent = LOADING_PHRASES[0];
  phraseIndex = 1;
  textEl.classList.add("is-visible");
  loadingTextTimer = window.setInterval(showPhrase, 2400);
}

function showTypingIndicator() {
  removeTypingIndicator();

  const row = document.createElement("div");
  row.className = "message-row assistant message-row--loading";
  row.id = "typingRow";
  row.appendChild(createAvatar("assistant"));

  const content = document.createElement("div");
  content.className = "message-content";
  content.innerHTML = `
    <div class="loading-response" role="status" aria-live="polite" aria-label="Yachiq está generando una respuesta">
      <div class="liquid-loader" aria-hidden="true">
        <span class="liquid-loader__orb"></span>
        <span class="liquid-loader__orb"></span>
        <span class="liquid-loader__orb"></span>
      </div>
      <span class="loading-response__text"></span>
    </div>
  `;
  row.appendChild(content);

  chatMessages.appendChild(row);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  typingRow = row;
  startLoadingTextCycle(content.querySelector(".loading-response__text"));
  updateWelcomeVisibility();
}

function removeTypingIndicator() {
  stopLoadingTextCycle();
  if (typingRow) {
    typingRow.remove();
    typingRow = null;
  }
}

function dismissLoadingForContent(contentElRef, chunk) {
  if (!contentElRef.started) {
    contentElRef.started = true;
    contentElRef.fullContent = chunk;
    removeTypingIndicator();
    contentElRef.el = addMessage("assistant", chunk);
    return;
  }

  if (contentElRef.el) {
    contentElRef.fullContent = (contentElRef.fullContent || "") + chunk;
    setMessageContent(contentElRef.el, contentElRef.fullContent);
  }
}

function addSystemMessage(content) {
  return addMessage("system", content);
}

function autoGrowTextarea() {
  promptInput.style.height = "auto";
  promptInput.style.height = `${Math.min(promptInput.scrollHeight, 160)}px`;
}

function updateSendButton() {
  const connected = connectionStatus.classList.contains("connected");
  sendButton.disabled = loading || !promptInput.value.trim() || !connected;
}

function setLoadingState(state) {
  loading = state;
  sendButton.classList.toggle("is-loading", state);
  sendButton.setAttribute("aria-busy", String(state));
  sendButton.setAttribute("aria-label", state ? "Generando respuesta..." : "Enviar mensaje");
  promptInput.disabled = state;
  inputWrapper?.classList.toggle("is-loading", state);
  updateSendButton();
}

function makeChatTitle(text) {
  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean || "Nueva conversación";
}

function resetChat() {
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
  conversation.length = 0;
  currentChatId = null;
  chatMessages.innerHTML = "";
  removeTypingIndicator();
  setLoadingState(false);
  welcomeScreen.hidden = false;
  chatMessages.hidden = true;
  renderChatList();
}

async function fetchChats() {
  if (!isLoggedIn()) return;
  const data = await apiRequest("/api/chats");
  savedChats = data.chats || [];
  renderChatList();
}

async function loadChat(chatId) {
  if (!isLoggedIn()) return;

  const data = await apiRequest(`/api/chats/${chatId}`);
  currentChatId = data.chat.id;
  renderConversation(data.chat.messages || []);
  renderChatList();
}

async function persistChat() {
  if (!isLoggedIn() || conversation.length === 0) return;

  const payload = {
    title: makeChatTitle(conversation[0]?.content || "Nueva conversación"),
    messages: conversation.map((msg) => ({ role: msg.role, content: msg.content }))
  };

  if (!currentChatId) {
    const data = await apiRequest("/api/chats", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    currentChatId = data.chat.id;
  } else {
    await apiRequest(`/api/chats/${currentChatId}`, {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  }

  await fetchChats();
}

async function deleteAllChats() {
  if (!isLoggedIn()) {
    resetChat();
    return;
  }

  await apiRequest("/api/chats", { method: "DELETE" });
  savedChats = [];
  resetChat();
}

function openSettings() {
  settingsOverlay.hidden = false;
  settingsDialog.showModal?.();
  document.body.style.overflow = "hidden";
}

function closeSettings() {
  settingsOverlay.hidden = true;
  settingsDialog.close?.();
  document.body.style.overflow = "";
}

function populateModels(models, selectedModel = "") {
  modelSelect.innerHTML = "";
  availableModels = models;

  if (!models.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No hay modelos disponibles";
    modelSelect.appendChild(option);
    modelSelect.disabled = true;
    modelHint.textContent = "No se detectaron modelos. Verifica que Ollama esté en ejecución.";
    return;
  }

  modelSelect.disabled = false;
  models.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    modelSelect.appendChild(option);
  });

  const preferred = findPreferredModel(models, selectedModel);
  modelSelect.value = preferred;
  modelHint.textContent = `${models.length} modelo(s) detectado(s) en Ollama. Predeterminado: ${DEFAULT_MODEL}.`;
}

async function fetchAvailableModels() {
  const response = await fetch(buildApiUrl("/api/tags"), {
    method: "GET",
    signal: AbortSignal.timeout?.(8000)
  });

  if (!response.ok) {
    throw new Error(`No se pudo obtener modelos (${response.status}).`);
  }

  const data = await response.json();
  return (data.models ?? []).map((item) => item.name).filter(Boolean);
}

async function checkOllamaConnection({ silent = false } = {}) {
  setConnectionStatus("checking", "Conectando...");

  try {
    const models = await fetchAvailableModels();
    populateModels(models);
    const currentModel = modelSelect.value;
    setConnectionStatus("connected", `Conectado · ${currentModel}`);

    const settings = loadSettings();
    if (settings.model !== currentModel) {
      modelSelect.value = currentModel;
      saveSettings();
    }

    updateSendButton();

    if (!silent) {
      showToast(`Conectado a Ollama (${currentModel})`);
    }

    return true;
  } catch (error) {
    populateModels([]);
    setConnectionStatus(
      "disconnected",
      error instanceof Error ? error.message : "Sin conexión"
    );
    updateSendButton();
    return false;
  }
}

function getMessagesForApi() {
  return [{ role: "system", content: SYSTEM_PROMPT }, ...conversation];
}

async function readStreamResponse(response, contentElRef) {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("No fue posible leer la respuesta en streaming.");
  }

  const decoder = new TextDecoder();
  let partial = "";
  let fullContent = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    partial += decoder.decode(value, { stream: true });
    const lines = partial.split("\n");
    partial = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;

      let payload;
      try {
        payload = JSON.parse(line);
      } catch {
        continue;
      }

      if (payload.message?.content) {
        const chunk = payload.message.content;
        if (chunk.length > 0) {
          if (!contentElRef.started) {
            fullContent = chunk;
            dismissLoadingForContent(contentElRef, chunk);
          } else {
            fullContent += chunk;
            contentElRef.fullContent = fullContent;
            if (contentElRef.el) {
              setMessageContent(contentElRef.el, fullContent);
            }
          }
          chatMessages.scrollTop = chatMessages.scrollHeight;
        }
      }

      if (payload.error) {
        throw new Error(payload.error);
      }
    }
  }

  return fullContent.trim();
}

async function fetchAssistantReply() {
  const settings = loadSettings();
  const model = settings.model || modelSelect.value;
  const stream = settings.stream;

  if (!model) {
    throw new Error("Selecciona un modelo en configuración.");
  }

  abortController = new AbortController();

  const response = await fetch(buildApiUrl("/api/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: getMessagesForApi(),
      stream
    }),
    signal: abortController.signal
  });

  if (!response.ok) {
    let detail = "";
    try {
      const errorData = await response.json();
      detail = errorData.error || JSON.stringify(errorData);
    } catch {
      detail = await response.text();
    }
    throw new Error(detail || `Error ${response.status}`);
  }

  if (stream) {
    const contentElRef = { el: null, started: false };
    const content = await readStreamResponse(response, contentElRef);

    if (!contentElRef.started) {
      removeTypingIndicator();
      const fallback = content || "(Sin contenido devuelto)";
      contentElRef.el = addMessage("assistant", fallback);
      return fallback;
    }

    return content || "(Sin contenido devuelto)";
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(data.error);
  }

  const content = data?.message?.content?.trim() || "(Sin contenido devuelto)";
  removeTypingIndicator();
  addMessage("assistant", content);
  return content;
}

async function handleSend(textOverride) {
  if (loading || !connectionStatus.classList.contains("connected")) return;

  const text = (textOverride ?? promptInput.value).trim();
  if (!text) return;

  conversation.push({ role: "user", content: text });
  addMessage("user", text);
  promptInput.value = "";
  autoGrowTextarea();
  updateSendButton();
  setLoadingState(true);
  showTypingIndicator();

  try {
    const reply = await fetchAssistantReply();
    conversation.push({ role: "assistant", content: reply });

    if (isLoggedIn()) {
      try {
        await persistChat();
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "No se pudo guardar el chat"
        );
      }
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return;
    }

    removeTypingIndicator();
    conversation.pop();

    const lastUserRow = [...chatMessages.querySelectorAll(".message-row.user")].pop();
    lastUserRow?.remove();

    const message =
      error instanceof Error ? error.message : "Error desconocido al contactar Ollama.";
    addSystemMessage(`No se pudo obtener respuesta: ${message}`);
    setConnectionStatus("disconnected", "Error de conexión");
  } finally {
    abortController = null;
    setLoadingState(false);
  }
}

async function handleLogin(event) {
  event.preventDefault();
  loginError.hidden = true;

  try {
    const data = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username: document.getElementById("loginUsername").value.trim(),
        password: document.getElementById("loginPassword").value
      })
    });

    setAuthSession(data.token, data.user);
    closeAuthModal();
    updateAuthUI();
    await fetchChats();
    showToast(`Bienvenido, ${data.user.username}`);
  } catch (error) {
    loginError.textContent =
      error instanceof Error ? error.message : "No se pudo iniciar sesión";
    loginError.hidden = false;
  }
}

async function handleRegister(event) {
  event.preventDefault();
  registerError.hidden = true;

  const password = document.getElementById("registerPassword").value;
  const confirm = document.getElementById("registerPasswordConfirm").value;

  if (password !== confirm) {
    registerError.textContent = "Las contraseñas no coinciden.";
    registerError.hidden = false;
    return;
  }

  try {
    const data = await apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        username: document.getElementById("registerUsername").value.trim(),
        password
      })
    });

    setAuthSession(data.token, data.user);
    closeAuthModal();
    updateAuthUI();
    await fetchChats();
    showToast(`Cuenta creada. Bienvenido, ${data.user.username}`);
  } catch (error) {
    registerError.textContent =
      error instanceof Error ? error.message : "No se pudo crear la cuenta";
    registerError.hidden = false;
  }
}

function handleGuest() {
  resetChat();
  setGuestMode();
  closeAuthModal();
  updateAuthUI();
  showToast("Modo invitado: los chats no se guardarán");
}

async function handleLogout() {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } catch {
    /* ignore */
  }

  clearAuthSession();
  resetChat();
  closeSettings();
  updateAuthUI();
  openAuthModal({ required: true });
  showToast("Sesión cerrada");
}

async function restoreSession() {
  const token = getAuthToken();
  const mode = localStorage.getItem(AUTH_MODE_KEY);

  if (token && mode === "user") {
    try {
      const data = await apiRequest("/api/auth/me");
      setAuthSession(token, data.user);
      await fetchChats();
      return true;
    } catch {
      clearAuthSession();
    }
  }

  if (mode === "guest") {
    setGuestMode();
    return true;
  }

  return false;
}

async function initAuth() {
  const restored = await restoreSession();

  if (restored) {
    updateAuthUI();
    return;
  }

  updateAuthUI();
  openAuthModal({ required: true });
}

async function init() {
  applySettings(loadSettings());
  await initAuth();
  await checkOllamaConnection({ silent: true });

  if (connectionStatus.classList.contains("connected") && modelSelect.value) {
    saveSettings();
  }
}

sendButton.addEventListener("click", () => handleSend());
newChatButton.addEventListener("click", () => resetChat());
settingsButton.addEventListener("click", openSettings);
closeSettingsButton.addEventListener("click", closeSettings);
authHeaderButton.addEventListener("click", () => openAuthModal());
guestButton.addEventListener("click", handleGuest);
loginTab.addEventListener("click", () => switchAuthTab("login"));
registerTab.addEventListener("click", () => switchAuthTab("register"));
loginForm.addEventListener("submit", handleLogin);
registerForm.addEventListener("submit", handleRegister);
logoutButton.addEventListener("click", handleLogout);

saveSettingsButton.addEventListener("click", async () => {
  saveSettings();
  closeSettings();
  const ok = await checkOllamaConnection({ silent: true });
  showToast(ok ? "Configuración guardada y conectada" : "Configuración guardada, sin conexión");
});

settingsOverlay.querySelector("[data-close-settings]").addEventListener("click", closeSettings);

clearButton.addEventListener("click", async () => {
  await deleteAllChats();
  closeSettings();
  showToast(isLoggedIn() ? "Historial borrado de tu cuenta" : "Historial borrado");
});

promptInput.addEventListener("input", () => {
  autoGrowTextarea();
  updateSendButton();
});

promptInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    handleSend();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!settingsOverlay.hidden) closeSettings();
    else if (!authOverlay.hidden && authOverlay.dataset.required !== "true") closeAuthModal();
  }
});

suggestionChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const prompt = chip.dataset.prompt;
    if (prompt) handleSend(prompt);
  });
});

updateSendButton();
autoGrowTextarea();
init();
