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
const imageInput = document.getElementById("imageInput");
const attachImageButton = document.getElementById("attachImageButton");
const imagePreviewStrip = document.getElementById("imagePreviewStrip");
const visionModeBadge = document.getElementById("visionModeBadge");
const visionModeText = document.getElementById("visionModeText");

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
let pendingImages = [];
let imagesLoading = false;
let preferredTextModel = "";

function getDefaultEndpoint() {
  const isLocalServer =
    window.location.protocol === "http:" || window.location.protocol === "https:";
  return isLocalServer ? "/api/ollama" : "http://127.0.0.1:11434";
}

const DEFAULT_MODEL = "qwen3:latest";
const DEFAULT_VISION_MODEL = "qwen3-vl:latest";
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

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

  const textQwen3 = models.find(
    (name) =>
      name.startsWith("qwen3") &&
      !name.toLowerCase().includes("vl") &&
      !name.toLowerCase().includes("vision")
  );
  if (textQwen3) return textQwen3;

  const settings = loadSettings();
  if (settings.model && models.includes(settings.model)) {
    return settings.model;
  }

  return models[0] || "";
}

function isVisionCapableModel(name = "") {
  const lower = name.toLowerCase();
  return (
    lower.includes("qwen3-vl") ||
    lower.includes("qwen3.5") ||
    lower.includes("qwen3.6") ||
    lower.includes("vision") ||
    /(^|[:/-])vl([:-]|$)/.test(lower)
  );
}

function findVisionModel(models = availableModels) {
  const preferredNames = [
    "qwen3-vl:8b-instruct",
    "qwen3-vl:8b-instruct-q4_K_M",
    "qwen3-vl:30b-a3b-instruct",
    DEFAULT_VISION_MODEL,
    "qwen3-vl:latest",
    "qwen3-vl",
    "qwen3-vl:8b",
    "qwen3-vl:4b",
    "qwen3-vl:2b"
  ];

  for (const name of preferredNames) {
    if (models.includes(name)) return name;
  }

  const qwen3vl = models.find((name) => name.toLowerCase().includes("qwen3-vl"));
  if (qwen3vl) return qwen3vl;

  const qwenMultimodal = models.find((name) => {
    const lower = name.toLowerCase();
    return lower.startsWith("qwen3.5") || lower.startsWith("qwen3.6");
  });
  if (qwenMultimodal) return qwenMultimodal;

  return models.find((name) => isVisionCapableModel(name)) || "";
}

async function ensureAvailableModels() {
  if (availableModels.length) {
    return availableModels;
  }

  const models = await fetchAvailableModels();
  populateModels(models, modelSelect.value || loadSettings().model);
  return availableModels;
}

async function resolveModelForRequest({ hasImages = false } = {}) {
  const settings = loadSettings();
  const selected = settings.model || modelSelect.value;
  const models = await ensureAvailableModels();

  if (!hasImages) {
    return selected;
  }

  if (selected && isVisionCapableModel(selected) && models.includes(selected)) {
    return selected;
  }

  const visionModel = findVisionModel(models);
  if (!visionModel) {
    throw new Error(
      "Para analizar imágenes necesitas un modelo de visión. Ejecuta: ollama pull qwen3-vl"
    );
  }

  return visionModel;
}

function updateVisionModeUI() {
  const visionModel = findVisionModel();

  if (pendingImages.length && visionModel) {
    if (!preferredTextModel) {
      preferredTextModel = modelSelect.value || loadSettings().model || DEFAULT_MODEL;
    }

    ensureModelOption(visionModel);
    modelSelect.value = visionModel;
    visionModeBadge.hidden = false;
    visionModeText.textContent = `Modo visión: ${visionModel}`;
    setConnectionStatus("connected", `Visión · ${visionModel}`);
    return;
  }

  visionModeBadge.hidden = true;

  if (preferredTextModel && availableModels.includes(preferredTextModel)) {
    modelSelect.value = preferredTextModel;
    setConnectionStatus("connected", `Conectado · ${preferredTextModel}`);
  } else if (modelSelect.value) {
    setConnectionStatus("connected", `Conectado · ${modelSelect.value}`);
  }

  preferredTextModel = "";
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
      const entry = { role: msg.role, content: msg.content };
      if (msg.images?.length) {
        entry.images = msg.images;
      }
      conversation.push(entry);
      addMessage(msg.role, msg.content, false, msg.images || []);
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

function appendImagesToContent(contentEl, images = []) {
  if (!images.length) return;

  const gallery = document.createElement("div");
  gallery.className = "message-images";

  images.forEach((imageData) => {
    const img = document.createElement("img");
    img.className = "message-image";
    img.src = imageData.startsWith("data:") ? imageData : `data:image/jpeg;base64,${imageData}`;
    img.alt = "Imagen adjunta";
    img.loading = "lazy";
    gallery.appendChild(img);
  });

  contentEl.appendChild(gallery);
}

function addMessage(role, content, scroll = true, images = []) {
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
    appendImagesToContent(contentEl, images);
    if (role === "assistant") {
      setMessageContent(contentEl, content);
    } else if (content) {
      const textEl = document.createElement("div");
      textEl.textContent = content;
      contentEl.appendChild(textEl);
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
  const hasContent = !!promptInput.value.trim() || pendingImages.length > 0;
  sendButton.disabled = loading || imagesLoading || !hasContent || !connected;

  const attachDisabled = loading || imagesLoading || pendingImages.length >= MAX_IMAGES;
  attachImageButton.classList.toggle("is-disabled", attachDisabled);
  attachImageButton.setAttribute("aria-disabled", String(attachDisabled));
  if (attachDisabled) {
    attachImageButton.removeAttribute("for");
  } else {
    attachImageButton.setAttribute("for", "imageInput");
  }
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

function makeChatTitle(text, hasImages = false) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean) {
    return clean.length > 42 ? `${clean.slice(0, 42)}…` : clean;
  }
  return hasImages ? "Imagen adjunta" : "Nueva conversación";
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function renderImagePreviewStrip() {
  imagePreviewStrip.innerHTML = "";

  if (!pendingImages.length) {
    imagePreviewStrip.hidden = true;
    updateVisionModeUI();
    updateSendButton();
    return;
  }

  imagePreviewStrip.hidden = false;

  pendingImages.forEach((image, index) => {
    const item = document.createElement("div");
    item.className = "image-preview-item";

    const img = document.createElement("img");
    img.src = image.previewUrl;
    img.alt = image.name;
    item.appendChild(img);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "image-preview-remove";
    removeBtn.title = "Quitar imagen";
    removeBtn.setAttribute("aria-label", `Quitar ${image.name}`);
    removeBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
    `;
    removeBtn.addEventListener("click", () => removePendingImage(index));
    item.appendChild(removeBtn);

    imagePreviewStrip.appendChild(item);
  });

  updateVisionModeUI();
  updateSendButton();
}

function removePendingImage(index) {
  const [removed] = pendingImages.splice(index, 1);
  if (removed?.previewUrl) {
    URL.revokeObjectURL(removed.previewUrl);
  }
  renderImagePreviewStrip();
}

function clearPendingImages() {
  pendingImages.forEach((image) => {
    if (image.previewUrl) {
      URL.revokeObjectURL(image.previewUrl);
    }
  });
  pendingImages = [];
  if (imageInput) {
    imageInput.value = "";
  }
  renderImagePreviewStrip();
}

async function handleImageSelection(fileList) {
  const files = [...fileList];
  if (!files.length) return;

  const remainingSlots = MAX_IMAGES - pendingImages.length;
  if (remainingSlots <= 0) {
    showToast(`Máximo ${MAX_IMAGES} imágenes por mensaje.`);
    return;
  }

  imagesLoading = true;
  updateSendButton();

  try {
    await ensureAvailableModels();

    for (const file of files.slice(0, remainingSlots)) {
      if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
        showToast(`${file.name}: formato no soportado.`);
        continue;
      }

      if (file.size > MAX_IMAGE_BYTES) {
        showToast(`${file.name} supera el límite de 10 MB.`);
        continue;
      }

      try {
        const base64 = await fileToBase64(file);
        pendingImages.push({
          name: file.name,
          base64,
          previewUrl: URL.createObjectURL(file)
        });
      } catch (error) {
        showToast(error instanceof Error ? error.message : "No se pudo cargar la imagen.");
      }
    }

    if (files.length > remainingSlots) {
      showToast(`Solo se añadieron ${remainingSlots} imagen(es).`);
    }

    renderImagePreviewStrip();

    if (pendingImages.length && !findVisionModel()) {
      showToast("Instala un modelo de visión: ollama pull qwen3-vl");
    } else if (pendingImages.length) {
      showToast(`Imagen lista · se usará ${findVisionModel()}`);
    }
  } finally {
    imagesLoading = false;
    updateSendButton();
  }
}

function resetChat() {
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
  conversation.length = 0;
  currentChatId = null;
  chatMessages.innerHTML = "";
  clearPendingImages();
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

  const firstMessage = conversation[0];
  const payload = {
    title: makeChatTitle(firstMessage?.content || "", !!firstMessage?.images?.length),
    messages: conversation.map((msg) => {
      const stored = { role: msg.role, content: msg.content };
      if (msg.images?.length) {
        stored.hasImages = true;
        if (!stored.content.trim()) {
          stored.content = "[Imagen adjunta]";
        }
      }
      return stored;
    })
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
  modelHint.textContent = `${models.length} modelo(s) detectado(s) en Ollama. Texto: ${DEFAULT_MODEL} · Visión: ${DEFAULT_VISION_MODEL}.`;

  if (pendingImages.length) {
    updateVisionModeUI();
  }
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
  const apiMessages = conversation.map((msg) => {
    const out = { role: msg.role, content: msg.content };

    if (msg.role === "user" && msg.images?.length) {
      out.images = msg.images;
      if (!out.content.trim()) {
        out.content = "Describe la imagen adjunta.";
      }
    }

    return out;
  });

  return [{ role: "system", content: SYSTEM_PROMPT }, ...apiMessages];
}

function extractAssistantContent(data) {
  const content = data?.message?.content;
  if (typeof content === "string" && content.trim()) {
    return content.trim();
  }

  if (typeof data?.response === "string" && data.response.trim()) {
    return data.response.trim();
  }

  return "";
}

function buildChatRequestPayload(model, messages, { stream = true, hasImages = false } = {}) {
  const payload = {
    model,
    messages,
    stream
  };

  if (hasImages) {
    payload.options = { num_predict: 4096 };
  }

  return payload;
}

async function parseChatResponse(response) {
  const text = (await response.text()).trim();
  if (!text) {
    throw new Error("El servidor devolvió una respuesta vacía.");
  }

  try {
    return JSON.parse(text);
  } catch {
    let content = "";
    let lastPayload = null;

    for (const line of text.split("\n")) {
      if (!line.trim()) continue;

      try {
        const payload = JSON.parse(line);
        lastPayload = payload;

        if (payload.error) {
          throw new Error(payload.error);
        }

        const chunk = payload.message?.content;
        if (typeof chunk === "string" && chunk) {
          content += chunk;
        }
      } catch (error) {
        if (error instanceof SyntaxError) {
          continue;
        }
        throw error;
      }
    }

    if (content.trim()) {
      return { message: { content: content.trim() } };
    }

    if (lastPayload) {
      return lastPayload;
    }
  }

  throw new Error("No se pudo interpretar la respuesta del modelo.");
}

function processStreamPayload(payload, contentElRef, state) {
  if (payload.error) {
    throw new Error(payload.error);
  }

  const thinking = payload.message?.thinking;
  if (thinking && typingRow && !contentElRef.started) {
    const textEl = typingRow.querySelector(".loading-response__text");
    if (textEl) {
      textEl.textContent = state.hasImages
        ? "Analizando la imagen..."
        : "Yachiq está pensando";
      textEl.classList.add("is-visible");
    }
  }

  const chunk = payload.message?.content;
  if (typeof chunk !== "string" || !chunk) {
    return;
  }

  if (!contentElRef.started) {
    state.fullContent = chunk;
    dismissLoadingForContent(contentElRef, chunk);
  } else {
    state.fullContent += chunk;
    contentElRef.fullContent = state.fullContent;
    if (contentElRef.el) {
      setMessageContent(contentElRef.el, state.fullContent);
    }
  }

  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function processStreamLine(line, contentElRef, state) {
  if (!line.trim()) return;

  let payload;
  try {
    payload = JSON.parse(line);
  } catch {
    return;
  }

  processStreamPayload(payload, contentElRef, state);
}

async function readStreamResponse(response, contentElRef, { hasImages = false } = {}) {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("No fue posible leer la respuesta en streaming.");
  }

  const decoder = new TextDecoder();
  let partial = "";
  const state = { fullContent: "", hasImages };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    partial += decoder.decode(value, { stream: true });
    const lines = partial.split("\n");
    partial = lines.pop() ?? "";

    for (const line of lines) {
      processStreamLine(line, contentElRef, state);
    }
  }

  partial += decoder.decode();
  if (partial.trim()) {
    processStreamLine(partial, contentElRef, state);
  }

  return state.fullContent.trim();
}

async function fetchAssistantReply(messageImages = []) {
  const settings = loadSettings();
  const hasImages =
    messageImages.length > 0 || conversation.some((msg) => msg.images?.length);
  const model = await resolveModelForRequest({ hasImages });
  const useStream = hasImages || settings.stream;

  if (!model) {
    throw new Error("Selecciona un modelo en configuración.");
  }

  if (hasImages) {
    setConnectionStatus("connected", `Analizando · ${model}`);
    showToast(`Analizando imagen con ${model}`);
  }

  abortController = new AbortController();

  const response = await fetch(buildApiUrl("/api/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      buildChatRequestPayload(model, getMessagesForApi(), {
        stream: useStream,
        hasImages
      })
    ),
    signal: abortController.signal
  });

  if (!response.ok) {
    let detail = "";
    try {
      detail = await response.text();
      try {
        const errorData = JSON.parse(detail);
        detail = errorData.error || detail;
      } catch {
        /* keep raw text */
      }
    } catch {
      detail = "";
    }
    throw new Error(detail || `Error ${response.status}`);
  }

  if (useStream) {
    const contentElRef = { el: null, started: false };
    const content = await readStreamResponse(response, contentElRef, { hasImages });

    if (!contentElRef.started) {
      removeTypingIndicator();
      if (!content) {
        throw new Error(
          "El modelo agotó su capacidad de respuesta al analizar la imagen. Intenta con una imagen más pequeña."
        );
      }
      contentElRef.el = addMessage("assistant", content);
      return content;
    }

    if (!content) {
      throw new Error(
        "El modelo agotó su capacidad de respuesta al analizar la imagen. Intenta con una imagen más pequeña."
      );
    }

    return content;
  }

  const data = await parseChatResponse(response);
  if (data.error) {
    throw new Error(data.error);
  }

  const content = extractAssistantContent(data);
  removeTypingIndicator();

  if (!content) {
    throw new Error(
      "El modelo agotó su capacidad de respuesta al analizar la imagen. Intenta con una imagen más pequeña."
    );
  }

  addMessage("assistant", content);
  return content;
}

async function handleSend(textOverride) {
  if (loading || !connectionStatus.classList.contains("connected")) return;

  const text = (textOverride ?? promptInput.value).trim();
  const images = pendingImages.map((image) => image.base64);
  if (!text && !images.length) return;

  const userMessage = { role: "user", content: text };
  if (images.length) {
    userMessage.images = images;
  }

  conversation.push(userMessage);
  addMessage("user", text, true, images);
  promptInput.value = "";
  clearPendingImages();
  autoGrowTextarea();
  updateSendButton();
  setLoadingState(true);
  showTypingIndicator();
  if (images.length) {
    const textEl = typingRow?.querySelector(".loading-response__text");
    if (textEl) {
      textEl.textContent = "Analizando la imagen...";
      textEl.classList.add("is-visible");
    }
  }

  try {
    const reply = await fetchAssistantReply(images);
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
    updateVisionModeUI();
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
attachImageButton.addEventListener("click", (event) => {
  if (attachImageButton.classList.contains("is-disabled")) {
    event.preventDefault();
    return;
  }
});
imageInput.addEventListener("change", () => {
  const files = imageInput.files;
  handleImageSelection(files);
  imageInput.value = "";
});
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
