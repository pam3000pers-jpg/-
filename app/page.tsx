/* eslint-disable react-hooks/purity, react-hooks/immutability, react-hooks/set-state-in-effect */
"use client";

import { useState, useRef, useEffect, useMemo, memo } from "react";
import {
  Send,
  Bot,
  User,
  Menu,
  Settings,
  Sparkles,
  Coffee,
  Calendar,
  FileText,
  Brain,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Sun,
  Moon,
  Monitor,
  Copy,
  BarChart3,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type Message = {
  id: string;
  role: "user" | "model";
  content: string;
};

type ChatSession = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: string;
  isReasoning?: boolean;
};

const INITIAL_SUGGESTIONS = [
  { icon: Calendar, label: "Составь план на день" },
  { icon: Coffee, label: "Идеи для ужина" },
  { icon: FileText, label: "Напиши структуру письма" },
];

type Theme = "light" | "dark" | "system";

export default function ChatApp() {
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isReasoningEnabled, setIsReasoningEnabled] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>("system");
  const [isStatsVisible, setIsStatsVisible] = useState(false);
  const [isStatsHovered, setIsStatsHovered] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // States for renaming
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  // Load and sync sidebar state from localStorage
  useEffect(() => {
    const savedSidebar = localStorage.getItem("my-assistant-sidebar-open");
    if (savedSidebar !== null) {
      setIsSidebarOpen(savedSidebar === "true");
    }
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatAreaRef = useRef<HTMLDivElement>(null);
  const boundsRef = useRef<HTMLDivElement>(null);
  const prevMessagesLengthRef = useRef(0);

  // Synchronize theme with localStorage and documentElement
  useEffect(() => {
    const savedTheme = localStorage.getItem("my-assistant-theme-v1") as Theme | null;
    if (savedTheme) {
      setTheme(savedTheme);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("my-assistant-theme-v1", theme);
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);

    if (
      theme === "dark" ||
      (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
    ) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = (e: MediaQueryListEvent) => {
      if (theme === "system") {
        if (e.matches) {
          root.classList.add("dark");
        } else {
          root.classList.remove("dark");
        }
      }
    };

    mediaQuery.addEventListener("change", handleSystemThemeChange);
    return () => mediaQuery.removeEventListener("change", handleSystemThemeChange);
  }, [theme]);

  // Load from localStorage on client side once mounted
  useEffect(() => {
    const savedChats = localStorage.getItem("my-assistant-chats-v1");
    const savedActiveId = localStorage.getItem("my-assistant-active-chat-id-v1");
    if (savedChats) {
      try {
        const parsed = JSON.parse(savedChats) as ChatSession[];
        setChats(parsed);
        if (savedActiveId && parsed.some(c => c.id === savedActiveId)) {
          setActiveChatId(savedActiveId);
        } else if (parsed.length > 0) {
          setActiveChatId(parsed[0].id);
        }
      } catch (e) {
        console.error("Error reading chats:", e);
      }
    }
  }, []);

  // Save changes to chats
  useEffect(() => {
    if (chats.length > 0) {
      localStorage.setItem("my-assistant-chats-v1", JSON.stringify(chats));
    } else {
      localStorage.removeItem("my-assistant-chats-v1");
    }
  }, [chats]);

  // Save active id changes
  useEffect(() => {
    if (activeChatId) {
      localStorage.setItem("my-assistant-active-chat-id-v1", activeChatId);
    } else {
      localStorage.removeItem("my-assistant-active-chat-id-v1");
    }
  }, [activeChatId]);

  const activeChat = chats.find((c) => c.id === activeChatId);
  const messages = useMemo(() => {
    return activeChat ? activeChat.messages : [];
  }, [activeChat]);

  const totalStats = useMemo(() => {
    let totalChars = 0;
    let totalTokens = 0;
    messages.forEach((m) => {
      const stats = getMessageStats(m.content);
      totalChars += stats.chars;
      totalTokens += stats.tokens;
    });
    return { chars: totalChars, tokens: totalTokens };
  }, [messages]);


  const scrollToBottom = (force = false) => {
    const container = chatContainerRef.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const distanceToBottom = scrollHeight - scrollTop - clientHeight;
    
    // Smooth scroll to bottom if forced (e.g. user sends message),
    // or if the user is close to the bottom (within 450px, representing "scrolled up slightly")
    if (force || distanceToBottom <= 450 || scrollTop === 0) {
      container.scrollTo({
        top: scrollHeight,
        behavior: "smooth",
      });
    }
  };

  useEffect(() => {
    const currentLength = messages.length;
    const lastMsg = messages[currentLength - 1];
    
    // Force direct scroll down when user sends a message, or on first render,
    // or when the message array initializes
    const isUserSent = lastMsg?.role === "user";
    const becameLoading = isLoading && !prevMessagesLengthRef.current;
    
    const force = isUserSent || (currentLength > prevMessagesLengthRef.current && prevMessagesLengthRef.current === 0) || becameLoading;

    scrollToBottom(force);
    prevMessagesLengthRef.current = currentLength;
  }, [messages, isLoading]);

  // Auto-hide stats after 4 seconds of inactivity, unless hovered or streaming
  useEffect(() => {
    if (messages.length === 0) {
      setIsStatsVisible(false);
      return;
    }

    if (isLoading || isStatsHovered) {
      setIsStatsVisible(true);
      return;
    }

    setIsStatsVisible(true);
    const timer = setTimeout(() => {
      setIsStatsVisible(false);
    }, 4000);

    return () => clearTimeout(timer);
  }, [messages.length, isLoading, isStatsHovered]);

  const handleCreateNewChat = () => {
    const newId = Date.now().toString();
    const newChat: ChatSession = {
      id: newId,
      title: "Новый диалог",
      messages: [],
      createdAt: new Date().toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      isReasoning: isReasoningEnabled,
    };
    setChats((prev) => [newChat, ...prev]);
    setActiveChatId(newId);
    setIsMobileSidebarOpen(false);
  };

  const handleDeleteChat = (id: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    const updated = chats.filter((c) => c.id !== id);
    setChats(updated);
    if (activeChatId === id) {
      if (updated.length > 0) {
        setActiveChatId(updated[0].id);
      } else {
        setActiveChatId(null);
      }
    }
  };

  const handleStartRename = (id: string, title: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setEditingChatId(id);
    setEditingTitle(title);
  };

  const handleSaveRename = (id: string) => {
    if (!editingTitle.trim()) return;
    setChats((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: editingTitle.trim() } : c))
    );
    setEditingChatId(null);
    setEditingTitle("");
  };

  const handleCancelRename = () => {
    setEditingChatId(null);
    setEditingTitle("");
  };

  const handleSend = async (text: string) => {
    if (!text.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: text.trim(),
    };

    let currentId = activeChatId;
    let updatedChats = [...chats];

    if (!currentId) {
      currentId = Date.now().toString();
      const newChat: ChatSession = {
        id: currentId,
        title: text.trim().length > 30 ? text.trim().substring(0, 30) + "..." : text.trim(),
        messages: [userMessage],
        createdAt: new Date().toLocaleDateString("ru-RU", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }),
        isReasoning: isReasoningEnabled,
      };
      updatedChats = [newChat, ...chats];
      setChats(updatedChats);
      setActiveChatId(currentId);
    } else {
      updatedChats = chats.map((c) => {
        if (c.id === currentId) {
          const oldTitle = c.title;
          const shouldRename = oldTitle === "Новый диалог" || oldTitle === "";
          return {
            ...c,
            title: shouldRename
              ? (text.trim().length > 30 ? text.trim().substring(0, 30) + "..." : text.trim())
              : c.title,
            messages: [...c.messages, userMessage],
          };
        }
        return c;
      });
      setChats(updatedChats);
    }

    setIsLoading(true);

    const botMessageId = (Date.now() + 1).toString();

    // Prepare assistant response loading container
    setChats((prev) =>
      prev.map((c) => {
        if (c.id === currentId) {
          return {
            ...c,
            messages: [
              ...c.messages,
              { id: botMessageId, role: "model", content: "" },
            ],
          };
        }
        return c;
      })
    );

    try {
      const processingChat = updatedChats.find((c) => c.id === currentId);
      const historyToSend = processingChat ? processingChat.messages : [userMessage];

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: historyToSend,
          reasoning: isReasoningEnabled,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("text/html")) {
        throw new Error("HTML_GATEWAY_RESPONSE");
      }

      if (!response.ok) {
        if (response.status === 429) {
          throw new Error("QUOTA_EXCEEDED");
        }
        throw new Error(`API error: ${response.status}`);
      }
      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");

      let done = false;
      let streamedContent = "";

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          const chunkStr = decoder.decode(value, { stream: true });
          
          // Double-check chunk content for HTML indicator as well
          if (streamedContent === "" && chunkStr.trim().startsWith("<!DOCTYPE")) {
            throw new Error("HTML_GATEWAY_RESPONSE");
          }

          streamedContent += chunkStr;

          setChats((prev) =>
            prev.map((c) => {
              if (c.id === currentId) {
                return {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === botMessageId ? { ...m, content: streamedContent } : m
                  ),
                };
              }
              return c;
            })
          );
        }
      }
    } catch (error) {
      console.error("Chat error:", error);
      const isHtmlErr = error instanceof Error && error.message === "HTML_GATEWAY_RESPONSE";
      const isQuotaErr = error instanceof Error && (error.message === "QUOTA_EXCEEDED" || error.message.includes("429") || error.message.includes("Quota"));
      setChats((prev) =>
        prev.map((c) => {
          if (c.id === currentId) {
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === botMessageId
                  ? {
                      ...m,
                      content: isHtmlErr
                        ? "Сервер проснулся и готовится к работе! Пожалуйста, подождите 5-10 секунд и отправьте сообщение заново, чтобы начать диалог. 🚀"
                        : isQuotaErr
                        ? "Превышена квота или лимит запросов (Gemini API Quota/Rate Limit Exceeded). Пожалуйста, подождите 1 минуту и отправьте сообщение снова. ⏳"
                        : "К сожалению, произошла ошибка соединения. Попробуйте еще раз. 🛠️",
                    }
                  : m
              ),
            };
          }
          return c;
        })
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-[100dvh] bg-app-bg text-app-text font-sans selection:bg-blue-900/40 selection:text-white overflow-hidden relative transition-colors duration-300">
      
      {/* Mobile Sidebar Backdrop and Drawer */}
      <AnimatePresence>
        {isMobileSidebarOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileSidebarOpen(false)}
              className="fixed inset-0 bg-black z-40 lg:hidden cursor-default"
              id="mobile-drawer-backdrop"
            />
            {/* Drawer */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed top-0 left-0 bottom-0 w-80 bg-sidebar-bg border-r border-sidebar-border p-4 z-50 flex flex-col lg:hidden shadow-2xl transition-colors duration-300"
              id="mobile-drawer"
            >
              <div className="flex items-center justify-between mb-6 px-1">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
                    <Sparkles className="w-3.5 h-3.5 text-white" />
                  </div>
                  <span className="font-semibold tracking-wide text-sm text-app-text-title">Мой Ассистент</span>
                </div>
                <button
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="p-1.5 hover:bg-hover-chat-bg rounded-lg text-app-text-muted hover:text-app-text transition-colors"
                  id="close-mobile-menu-btn"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={handleCreateNewChat}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-blue-700 to-blue-600 text-white hover:from-blue-600 hover:to-blue-500 transition-all rounded-xl text-xs font-semibold mb-6 shadow-md shadow-blue-900/30 ring-1 ring-blue-500/25 active:scale-95"
                id="create-new-chat-mobile-btn"
              >
                <Plus className="w-4 h-4" />
                Новый чат
              </button>

              <div className="flex-1 overflow-y-auto pr-1 space-y-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-sidebar-border [&::-webkit-scrollbar-thumb]:rounded-full">
                <div className="px-2 mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-app-text-muted">История диалогов</span>
                </div>
                {chats.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 px-4 text-center border border-dashed border-sidebar-border rounded-2xl bg-card-bg/20">
                    <MessageSquare className="w-8 h-8 text-app-text-muted mb-2" />
                    <p className="text-xs text-app-text-muted font-medium max-w-[200px]">Отправьте первое сообщение, чтобы создать диалог.</p>
                  </div>
                ) : (
                  chats.map((chat) => {
                    const isActive = chat.id === activeChatId;
                    const isEditing = chat.id === editingChatId;

                    return (
                      <div
                        key={chat.id}
                        className={`group relative flex items-center w-full rounded-xl transition-all duration-200 mb-1.5 border ${
                          isActive
                            ? "bg-active-chat-bg border-card-border text-app-text font-semibold shadow-sm"
                            : "border-transparent text-app-text-muted hover:bg-hover-chat-bg hover:text-app-text"
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex items-center w-full gap-1 p-2">
                            <input
                              type="text"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleSaveRename(chat.id);
                                if (e.key === "Escape") handleCancelRename();
                              }}
                              className="flex-1 bg-app-bg text-app-text text-xs py-1.5 px-2.5 rounded-lg border border-blue-500 focus:outline-none"
                              autoFocus
                            />
                            <button
                              onClick={() => handleSaveRename(chat.id)}
                              className="p-1 hover:text-green-400 text-app-text-muted transition-all hover:bg-hover-chat-bg rounded"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={handleCancelRename}
                              className="p-1 hover:text-red-400 text-app-text-muted transition-all hover:bg-hover-chat-bg rounded"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center w-full">
                            <button
                              onClick={() => {
                                setActiveChatId(chat.id);
                                setIsMobileSidebarOpen(false);
                              }}
                              className="flex-1 flex items-center gap-3 text-left py-3 px-3.5 text-xs font-medium truncate"
                            >
                              <MessageSquare className={`w-4 h-4 flex-shrink-0 ${isActive ? "text-blue-500" : "text-app-text-muted"}`} />
                              <div className="truncate flex-1">
                                <p className="truncate font-medium">{chat.title}</p>
                                <p className="text-[10px] text-app-text-muted font-normal mt-0.5">{chat.createdAt}</p>
                              </div>
                            </button>
                            <div className="flex items-center gap-1 pr-2">
                              <button
                                onClick={(e) => handleStartRename(chat.id, chat.title, e)}
                                className="p-1 text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg rounded transition-all"
                                title="Переименовать"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button
                                onClick={(e) => handleDeleteChat(chat.id, e)}
                                className="p-1 text-app-text-muted hover:text-red-400 hover:bg-hover-chat-bg rounded transition-all"
                                title="Удалить"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-4 border-t border-sidebar-border mt-4 space-y-4">
                {/* Панель настройки темы в мобильном меню */}
                <div className="space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-app-text-muted px-2">Тема оформления</span>
                  <div className="flex bg-card-bg/60 p-1 rounded-xl border border-card-border/60 gap-1">
                    <button
                      onClick={() => setTheme("light")}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer ${
                        theme === "light"
                          ? "bg-white text-slate-900 shadow-sm shadow-slate-200"
                          : "text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg/30"
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>Светлая</span>
                    </button>
                    <button
                      onClick={() => setTheme("dark")}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer ${
                        theme === "dark"
                          ? "bg-slate-800 text-white shadow-sm shadow-black/20"
                          : "text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg/30"
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>Темная</span>
                    </button>
                    <button
                      onClick={() => setTheme("system")}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all duration-200 cursor-pointer ${
                        theme === "system"
                          ? "bg-blue-600 text-white shadow-sm"
                          : "text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg/30"
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>Системная</span>
                    </button>
                  </div>
                </div>

                {chats.length > 0 && (
                  <button
                    onClick={() => {
                      if (confirm("Вы уверены, что хотите удалить всю историю чатов?")) {
                        setChats([]);
                        setActiveChatId(null);
                        setIsMobileSidebarOpen(false);
                      }
                    }}
                    className="flex items-center gap-3 px-4 py-2 text-app-text-muted hover:text-red-500 transition-colors w-full rounded-xl hover:bg-red-500/10 text-xs font-semibold cursor-pointer"
                    id="clear-history-mobile-btn"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Очистить историю
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Desktop Sidebar */}
      <motion.div
        initial={false}
        animate={{
          width: isSidebarOpen ? 320 : 0,
          opacity: isSidebarOpen ? 1 : 0,
          padding: isSidebarOpen ? "1.25rem" : "0rem",
          borderRightWidth: isSidebarOpen ? "1px" : "0px",
        }}
        transition={{
          type: "spring",
          stiffness: 280,
          damping: 26,
        }}
        className="hidden lg:flex flex-col bg-sidebar-bg border-sidebar-border overflow-hidden select-none shrink-0"
      >
        <div className="w-[280px] flex-1 flex flex-col h-full shrink-0">
          <div className="flex items-center justify-between mb-8 px-2 select-none">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-600 flex items-center justify-center shadow-[0_4px_20px_rgba(59,130,246,0.3)] glow-logo shrink-0">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div className="flex flex-col">
                <span className="font-display font-black tracking-tight text-[15px] text-app-text-title leading-tight">Мой Помощник</span>
                <span className="text-[9px] text-blue-500 dark:text-blue-400 font-bold tracking-widest uppercase mt-0.5 font-mono">EXPERT AI</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="px-2 py-0.5 bg-indigo-500/10 dark:bg-indigo-400/10 rounded-full border border-indigo-500/15 dark:border-indigo-400/15 hidden xl:block">
                <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 font-mono">v1.2</span>
              </div>
              <button
                onClick={() => {
                  setIsSidebarOpen(false);
                  localStorage.setItem("my-assistant-sidebar-open", "false");
                }}
                className="p-1.5 hover:bg-hover-chat-bg rounded-lg text-app-text-muted hover:text-app-text transition-colors cursor-pointer"
                title="Свернуть панель"
                id="collapse-sidebar-btn"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          </div>

        <button
          onClick={handleCreateNewChat}
          className="w-full flex items-center justify-center gap-2 px-4 py-3.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-indigo-700 text-white hover:opacity-95 hover:shadow-[0_4px_15px_rgba(99,102,241,0.25)] transition-all rounded-2xl text-xs font-bold mb-6 ring-1 ring-white/10 active:scale-[0.98] cursor-pointer"
          id="create-new-chat-desktop-btn"
        >
          <Plus className="w-4 h-4" />
          Новый диалог
        </button>

        <div className="flex-1 overflow-y-auto pr-1 space-y-1.5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-sidebar-border [&::-webkit-scrollbar-thumb]:rounded-full">
          <div className="px-2 mb-3">
            <span className="text-[10px] font-bold uppercase tracking-widest text-app-text-muted/70">История диалогов</span>
          </div>
          {chats.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center border border-dashed border-sidebar-border rounded-2xl bg-card-bg/25 mt-2">
              <MessageSquare className="w-8 h-8 text-app-text-muted/60 mb-2" />
              <p className="text-[11px] text-app-text-muted font-medium leading-relaxed max-w-[180px]">Отправьте первое сообщение, чтобы начать диалог.</p>
            </div>
          ) : (
            chats.map((chat) => {
              const isActive = chat.id === activeChatId;
              const isEditing = chat.id === editingChatId;

              return (
                <div
                  key={chat.id}
                  className={`group relative flex items-center w-full rounded-xl transition-all duration-200 border ${
                    isActive
                      ? "bg-active-chat-bg border-card-border text-app-text font-semibold shadow-sm shadow-black/5"
                      : "border-transparent text-app-text-muted hover:bg-hover-chat-bg hover:text-app-text"
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center w-full gap-1 p-2">
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveRename(chat.id);
                          if (e.key === "Escape") handleCancelRename();
                        }}
                        className="flex-1 bg-app-bg text-app-text text-xs py-1.5 px-2.5 rounded-lg border border-blue-500 focus:outline-none"
                        autoFocus
                      />
                      <button
                        onClick={() => handleSaveRename(chat.id)}
                        className="p-1 hover:text-green-400 text-app-text-muted transition-all hover:bg-hover-chat-bg rounded"
                        title="Сохранить"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={handleCancelRename}
                        className="p-1 hover:text-red-400 text-app-text-muted transition-all hover:bg-hover-chat-bg rounded"
                        title="Отмена"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center w-full">
                      <button
                        onClick={() => setActiveChatId(chat.id)}
                        className="flex-1 flex items-center gap-3 text-left py-3 px-3.5 text-xs font-semibold truncate"
                      >
                        <MessageSquare className={`w-4 h-4 flex-shrink-0 transition-colors ${isActive ? "text-indigo-500" : "text-app-text-muted/80 group-hover:text-app-text"}`} />
                        <div className="truncate flex-1">
                          <p className="truncate font-semibold tracking-tight">{chat.title}</p>
                          <p className="text-[10px] text-app-text-muted font-normal mt-0.5">{chat.createdAt}</p>
                        </div>
                      </button>

                      {/* Hover action buttons */}
                      <div className="flex items-center gap-1 pr-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
                        <button
                          onClick={(e) => handleStartRename(chat.id, chat.title, e)}
                          className="p-1 text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg rounded transition-all"
                          title="Переименовать"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => handleDeleteChat(chat.id, e)}
                          className="p-1 text-app-text-muted hover:text-red-500 hover:bg-hover-chat-bg rounded transition-all"
                          title="Удалить"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="pt-4 border-t border-sidebar-border mt-4 space-y-4">
          {/* Панель настройки темы в десктопном меню */}
          <div className="space-y-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-app-text-muted/70 px-2">Тема оформления</span>
            <div className="flex bg-card-bg/65 p-1 rounded-2xl border border-card-border/60 gap-1">
              <button
                onClick={() => setTheme("light")}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                  theme === "light"
                    ? "bg-white text-slate-900 shadow-sm shadow-slate-200"
                    : "text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg/30"
                }`}
                title="Светлая тема"
              >
                <Sun className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Светлая</span>
              </button>
              <button
                onClick={() => setTheme("dark")}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                  theme === "dark"
                    ? "bg-slate-800 text-white shadow-sm shadow-black/20"
                    : "text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg/30"
                }`}
                title="Темная тема"
              >
                <Moon className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Темная</span>
              </button>
              <button
                onClick={() => setTheme("system")}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                  theme === "system"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg/30"
                }`}
                title="Системная тема"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Системная</span>
              </button>
            </div>
          </div>

          {chats.length > 0 && (
            <button
              onClick={() => {
                if (confirm("Вы уверены, что хотите удалить всю историю чатов?")) {
                  setChats([]);
                  setActiveChatId(null);
                }
              }}
              className="flex items-center gap-3 px-4 py-2.5 text-app-text-muted hover:text-red-500 transition-colors w-full rounded-xl hover:bg-red-500/10 text-xs font-bold cursor-pointer"
              id="clear-history-desktop-btn"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              Очистить историю
            </button>
          )}
        </div>
      </div>
    </motion.div>

      {/* Main Chat Area */}
      <div ref={chatAreaRef} className="flex-1 flex flex-col h-full bg-app-bg relative overflow-hidden transition-colors duration-300">
        
        {/* Desktop Sidebar Toggle Button (Floating when closed) */}
        <AnimatePresence>
          {!isSidebarOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8, x: -20 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.8, x: -20 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              className="hidden lg:block absolute left-4 top-4 z-30"
            >
              <button
                onClick={() => {
                  setIsSidebarOpen(true);
                  localStorage.setItem("my-assistant-sidebar-open", "true");
                }}
                className="p-2.5 bg-card-bg hover:bg-hover-chat-bg text-app-text rounded-2xl border border-card-border shadow-lg transition-all active:scale-95 cursor-pointer flex items-center justify-center group"
                title="Развернуть панель"
                id="expand-sidebar-btn"
              >
                <PanelLeftOpen className="w-5 h-5 text-indigo-500 group-hover:scale-110 transition-transform duration-250" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        
        {/* Mobile Header */}
        <div className="lg:hidden flex justify-between items-center p-4 border-b border-sidebar-border bg-sidebar-bg/90 backdrop-blur-md sticky top-0 z-10 w-full transition-colors duration-300">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 hover:bg-hover-chat-bg rounded-xl text-app-text transition-colors active:scale-95"
              title="Открыть меню"
              id="open-mobile-menu-btn"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 select-none">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-600 flex items-center justify-center shadow-md shadow-blue-500/10 glow-logo">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="flex flex-col">
                <span className="font-display font-black tracking-tight text-[13px] text-app-text-title leading-tight">Мой Помощник</span>
                <span className="text-[8px] text-blue-500 dark:text-blue-400 font-bold tracking-widest uppercase">PRO</span>
              </div>
            </div>
          </div>
          <button
            onClick={handleCreateNewChat}
            className="text-xs font-bold px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:opacity-95 text-white rounded-xl transition-all shadow-md shadow-blue-900/15 flex items-center gap-1 active:scale-95 cursor-pointer"
            id="mobile-new-chat-header-btn"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Новый</span>
          </button>
        </div>

        {/* Chat Stats - Auto-hide, Collapsible Floating Pill inside a safe draggable boundary */}
        <div ref={boundsRef} className="absolute inset-x-4 top-[72px] lg:top-4 bottom-28 pointer-events-none z-20">
          {messages.length > 0 && (
            <motion.div
              drag
              dragMomentum={false}
              dragConstraints={boundsRef}
              dragElastic={0.05}
              onMouseEnter={() => setIsStatsHovered(true)}
              onMouseLeave={() => setIsStatsHovered(false)}
              className="absolute top-0 right-0 pointer-events-auto touch-none cursor-grab active:cursor-grabbing select-none"
            >
              <AnimatePresence mode="wait">
                {isStatsVisible ? (
                  <motion.button
                    key="expanded"
                    initial={{ opacity: 0, scale: 0.9, x: 10 }}
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    exit={{ opacity: 0, scale: 0.9, x: 10 }}
                    transition={{ duration: 0.15, ease: "easeOut" }}
                    onClick={() => setIsStatsVisible(false)}
                    className="flex items-center gap-2 bg-slate-900/95 dark:bg-slate-950/90 hover:bg-black dark:hover:bg-black/80 backdrop-blur-md px-3 py-1.5 rounded-full border border-sidebar-border shadow-lg text-[10px] text-zinc-300 select-none cursor-grab active:cursor-grabbing transition-colors"
                    title="Нажмите, чтобы свернуть (можно перетаскивать)"
                  >
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="font-semibold text-zinc-400 text-[9px] uppercase tracking-wider hidden xs:inline">Диалог:</span>
                    <span className="text-white font-bold">{messages.length}</span>
                    <span className="opacity-30 text-zinc-500">|</span>
                    <span>{totalStats.chars.toLocaleString()} симв.</span>
                    <span className="opacity-30 text-zinc-500">|</span>
                    <span className="text-blue-400 font-semibold">≈{totalStats.tokens.toLocaleString()} т.</span>
                  </motion.button>
                ) : (
                  <motion.button
                    key="collapsed"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 0.4, scale: 1 }}
                    whileHover={{ opacity: 1, scale: 1.05 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.12 }}
                    onClick={() => setIsStatsVisible(true)}
                    className="flex items-center justify-center bg-sidebar-bg/90 dark:bg-slate-900/90 hover:bg-sidebar-bg dark:hover:bg-slate-900 backdrop-blur-md p-1.5 rounded-full border border-sidebar-border/80 shadow-sm cursor-grab active:cursor-grabbing text-app-text-muted"
                    title="Показать статистику диалога (можно перетаскивать)"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                  </motion.button>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </div>

        {/* Messages */}
        <div ref={chatContainerRef} className="flex-1 overflow-y-auto w-full [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:bg-sidebar-border [&::-webkit-scrollbar-thumb]:rounded-full transition-colors duration-300">
          <div className="max-w-3xl mx-auto w-full p-4 sm:p-6 space-y-7 pb-44">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center min-h-[65vh] text-center pt-10 px-4">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className="w-20 h-20 bg-gradient-to-tr from-blue-500/10 via-indigo-500/10 to-purple-500/10 dark:from-blue-500/20 dark:to-purple-500/20 rounded-3xl flex items-center justify-center mb-8 shadow-2xl shadow-indigo-500/5 dark:shadow-indigo-500/20 ring-1 ring-indigo-500/20 dark:ring-indigo-500/40 relative"
                >
                  <div className="absolute inset-0.5 rounded-3xl bg-gradient-to-tr from-blue-500/20 via-indigo-500/20 to-purple-500/20 animate-pulse blur" />
                  <Sparkles className="w-9 h-9 text-indigo-500 dark:text-indigo-400 shrink-0 select-none relative z-10 glow-logo" />
                </motion.div>
                <motion.h1
                  initial={{ y: 15, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.15, duration: 0.5 }}
                  className="text-3xl sm:text-4xl font-display font-black mb-4 tracking-tight leading-none text-app-text-title"
                >
                  Чем я могу <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-600 dark:from-blue-400 dark:via-indigo-300 dark:to-purple-400 animate-pulse">помочь сегодня?</span>
                </motion.h1>
                <motion.p
                  initial={{ y: 15, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.25, duration: 0.5 }}
                  className="text-app-text-muted max-w-lg mx-auto mb-14 text-sm sm:text-base leading-relaxed font-medium"
                >
                  Интеллектуальный помощник на базе передовых нейросетей. Поручите мне составление планов, программирование, редактирование текстов или глубокий анализ.
                </motion.p>
                <motion.div
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.35, duration: 0.5 }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-3xl"
                >
                  {INITIAL_SUGGESTIONS.map((s, i) => (
                    <motion.button
                      key={i}
                      whileHover={{ y: -4, scale: 1.015 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => handleSend(s.label)}
                      className="flex flex-col items-start p-5 sm:p-6 bg-card-bg/65 border border-card-border/80 rounded-2xl hover:bg-card-bg hover:border-indigo-500/30 dark:hover:border-indigo-400/30 transition-all text-left group shadow-sm hover:shadow-[0_12px_30px_rgba(0,0,0,0.03)] dark:hover:shadow-[0_12px_30px_rgba(0,0,0,0.25)] cursor-pointer"
                    >
                      <div className="p-2.5 bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 rounded-xl mb-4 group-hover:bg-indigo-500 group-hover:text-white transition-all duration-300">
                        <s.icon className="w-5 h-5 transition-transform group-hover:rotate-6" />
                      </div>
                      <span className="text-sm font-semibold text-app-text leading-snug group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {s.label}
                      </span>
                      <span className="text-[10px] text-app-text-muted/65 mt-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                        Нажмите, чтобы спросить &rarr;
                      </span>
                    </motion.button>
                  ))}
                </motion.div>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((message) => {
                  const isCurrentStreaming =
                    isLoading &&
                    message.role === "model" &&
                    message.id === messages[messages.length - 1]?.id;
                  return (
                    <MessageItem
                      key={message.id}
                      message={message}
                      isStreaming={isCurrentStreaming}
                      isReasoningEnabled={isCurrentStreaming ? isReasoningEnabled : false}
                      isLoading={isLoading}
                    />
                  );
                })}
              </AnimatePresence>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area */}
        <div className="absolute bottom-0 left-0 w-full bg-gradient-to-t from-app-bg via-app-bg/95 to-transparent p-4 pb-6 sm:pb-8 pt-12 transition-colors duration-300 z-10">
          <div className="max-w-3xl mx-auto relative">
            <ChatInput
              key={activeChatId || "empty"}
              isLoading={isLoading}
              onSend={handleSend}
              isReasoningEnabled={isReasoningEnabled}
              setIsReasoningEnabled={setIsReasoningEnabled}
            />
            <p className="text-center text-[10px] text-app-text-muted/65 mt-3 font-semibold tracking-wide uppercase select-none font-mono">
              Нейросеть может ошибаться. Пожалуйста, проверяйте важные сведения.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// Simple component representing an elevated programmer code block
function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy code block: ", err);
    }
  };

  return (
    <div className="my-4.5 rounded-2xl overflow-hidden border border-card-border bg-slate-950 dark:bg-black/40 shadow-xl text-slate-200 font-mono text-xs max-w-full">
      <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-white/5 select-none">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500/80 shadow-sm shadow-red-500/10" />
          <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/80 shadow-sm shadow-yellow-500/10" />
          <span className="w-2.5 h-2.5 rounded-full bg-green-500/80 shadow-sm shadow-green-500/10" />
          <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 ml-2.5 font-mono">
            {language || "code"}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400 hover:text-white transition-colors py-1 px-2.5 rounded-lg hover:bg-white/5 active:scale-95 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-green-400" />
              <span className="text-green-400">Скопировано!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 opacity-80" />
              <span>Копировать</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 sm:p-5 overflow-x-auto text-[13px] text-zinc-300 leading-relaxed no-scrollbar select-text max-w-full">
        <code>{code}</code>
      </pre>
    </div>
  );
}

// Simple text formatter to handle markdown bolding and whitespace
const FormatText = memo(function FormatText({
  content,
  role,
  isStreaming,
  isReasoning,
}: {
  content: string;
  role: string;
  isStreaming?: boolean;
  isReasoning?: boolean;
}) {
  const [isThinkingExpanded, setIsThinkingExpanded] = useState(false);

  if (role === "user") {
    return (
      <span className="whitespace-pre-wrap leading-relaxed text-[15px] font-medium font-sans">
        {content}
      </span>
    );
  }

  let thinkingPart: string | null = null;
  let finalContent = content;

  const thinkStartMatch = content.match(/<think\s*>/i);
  const thinkEndMatches = Array.from(content.matchAll(/<\/\s*think\s*>/gi));
  const thinkEndMatch = thinkEndMatches.length > 0 ? thinkEndMatches[thinkEndMatches.length - 1] : null;

  // Robust parsing: extract reasoning from think tags or fallback nicely
  if (thinkStartMatch && thinkEndMatch) {
    const thinkStartIndex = thinkStartMatch.index!;
    const thinkStartLength = thinkStartMatch[0].length;
    const thinkEndIndex = thinkEndMatch.index!;
    const thinkEndLength = thinkEndMatch[0].length;

    thinkingPart = content
      .substring(thinkStartIndex + thinkStartLength, thinkEndIndex)
      .trim();
    finalContent = (
      content.substring(0, thinkStartIndex) +
      content.substring(thinkEndIndex + thinkEndLength)
    ).trim();
  } else if (thinkStartMatch) {
    const thinkStartIndex = thinkStartMatch.index!;
    const thinkStartLength = thinkStartMatch[0].length;

    thinkingPart = content
      .substring(thinkStartIndex + thinkStartLength)
      .trim();
    finalContent = content.substring(0, thinkStartIndex).trim();
  } else if (thinkEndMatch) {
    const thinkEndIndex = thinkEndMatch.index!;
    const thinkEndLength = thinkEndMatch[0].length;

    thinkingPart = content.substring(0, thinkEndIndex).trim();
    finalContent = content.substring(thinkEndIndex + thinkEndLength).trim();
  } else if (isReasoning && isStreaming) {
    // If we are currently streaming in reasoning mode but haven't received tags yet, 
    // treat what's streamed so far as the thinking process.
    thinkingPart = content.trim();
    finalContent = "";
  }

  const isCurrentlyThinking =
    isStreaming &&
    ((!!thinkStartMatch && !thinkEndMatch) ||
      (!!isReasoning && !thinkEndMatch));
  const showThinkingBody = isThinkingExpanded || isCurrentlyThinking;

  // Split final text into code blocks and normal paragraphs
  const blocks = finalContent.split(/(```[\s\S]*?```)/g);

  // Parse bolding markers within single text segments
  const parseLineContent = (text: string) => {
    const segments = text.split(/(\*\*.*?\*\*)/g);
    return segments.map((seg, idx) => {
      if (seg.startsWith("**") && seg.endsWith("**")) {
        return (
          <strong key={idx} className="font-extrabold text-app-text-title font-display">
            {seg.slice(2, -2)}
          </strong>
        );
      }
      return seg;
    });
  };

  return (
    <div className="flex flex-col space-y-4">
      {thinkingPart !== null && (
        <div className="border border-purple-500/15 dark:border-purple-500/25 bg-purple-500/5 rounded-2xl overflow-hidden shadow-sm transition-all">
          <button
            onClick={() => setIsThinkingExpanded(!isThinkingExpanded)}
            className="flex items-center justify-between w-full p-3.5 text-purple-600 dark:text-purple-400 hover:bg-purple-500/5 transition-colors cursor-pointer select-none"
          >
            <div className="flex items-center gap-2.5">
              <Brain
                className={`w-4 h-4 shrink-0 duration-3000 ${isCurrentlyThinking ? "animate-spin text-purple-500" : "text-purple-500/60"}`}
              />
              <span className="text-xs font-bold uppercase tracking-widest font-mono">
                {isCurrentlyThinking
                  ? "Глубокое осмысление..."
                  : "Рассуждения велись:"}
              </span>
              {isCurrentlyThinking && (
                <span className="flex items-center ml-1.5 space-x-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-bounce" style={{ animationDelay: "300ms" }} />
                </span>
              )}
            </div>
            {showThinkingBody ? (
              <ChevronUp className="w-4 h-4 opacity-70" />
            ) : (
              <ChevronDown className="w-4 h-4 opacity-70" />
            )}
          </button>

          <AnimatePresence>
            {showThinkingBody && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="p-4.5 pt-1.5 border-t border-purple-500/10 text-[13.5px] text-purple-600/80 dark:text-purple-300/70 whitespace-pre-wrap font-mono leading-relaxed bg-purple-500/[0.02]">
                  {thinkingPart}
                  {isCurrentlyThinking && (
                    <span className="inline-block w-1.5 h-3.5 ml-1 bg-purple-500/70 animate-pulse align-baseline rounded-sm" />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {finalContent && (
        <div className="whitespace-pre-wrap space-y-3 text-[15px] font-sans font-medium text-bubble-bot-text leading-relaxed">
          {blocks.map((block, i) => {
            if (block.startsWith("```")) {
              const codeLines = block.split("\n");
              const lang = codeLines[0].replace("```", "").trim();
              const code = codeLines.slice(1, -1).join("\n");
              return <CodeBlock key={i} code={code} language={lang} />;
            }

            // Normal markdown block - parse line by line
            const lines = block.split("\n");
            return (
              <div key={i} className="space-y-2">
                {lines.map((line, lIdx) => {
                  const isLastLine = i === blocks.length - 1 && lIdx === lines.length - 1;
                  const cursor = isLastLine && isStreaming && (!isCurrentlyThinking || finalContent.trim().length > 0) ? (
                    <span className="inline-block w-1.5 h-3.5 ml-1 bg-indigo-500 dark:bg-indigo-400 animate-pulse align-baseline rounded-sm" />
                  ) : null;

                  if (line.trim() === "") {
                    return <div key={lIdx} className="h-1" />;
                  }

                  // Bullet lists
                  if (line.startsWith("- ") || line.startsWith("* ")) {
                    return (
                      <div key={lIdx} className="flex gap-2.5 ml-2.5 mt-1 items-start leading-relaxed text-[15px]">
                        <span className="text-indigo-500 dark:text-indigo-400 mt-2 h-1.5 w-1.5 rounded-full bg-indigo-500/80 dark:bg-indigo-400/80 shrink-0 select-none" />
                        <span className="flex-1 font-medium text-bubble-bot-text">
                          {parseLineContent(line.substring(2))}
                          {cursor}
                        </span>
                      </div>
                    );
                  }

                  // Numbered lists
                  const numberedMatch = line.match(/^(\d+)\.\s(.*)/);
                  if (numberedMatch) {
                    const num = numberedMatch[1];
                    const rawContent = numberedMatch[2];
                    return (
                      <div key={lIdx} className="flex gap-2.5 ml-2 mt-1 items-start leading-relaxed text-[15px]">
                        <span className="text-indigo-600 dark:text-indigo-400 mt-0.5 font-mono text-[10px] font-extrabold shrink-0 select-none bg-indigo-500/10 dark:bg-indigo-400/10 px-2 py-0.5 rounded border border-indigo-500/15 dark:border-indigo-400/15 leading-none">
                          {num}
                        </span>
                        <span className="flex-1 font-medium text-bubble-bot-text mt-0.5">
                          {parseLineContent(rawContent)}
                          {cursor}
                        </span>
                      </div>
                    );
                  }

                  // Subheaders
                  if (line.startsWith("### ")) {
                    return (
                      <h3 key={lIdx} className="text-sm font-bold mt-4 mb-1 text-app-text-title font-display tracking-tight leading-snug">
                        {parseLineContent(line.substring(4))}
                        {cursor}
                      </h3>
                    );
                  }
                  if (line.startsWith("## ")) {
                    return (
                      <h2 key={lIdx} className="text-base font-extrabold mt-5 mb-2 text-app-text-title font-display border-b border-card-border/40 pb-1 tracking-tight">
                        {parseLineContent(line.substring(3))}
                        {cursor}
                      </h2>
                    );
                  }
                  if (line.startsWith("# ")) {
                    return (
                      <h1 key={lIdx} className="text-lg font-black mt-6 mb-3.5 text-app-text-title font-display tracking-tight border-b border-card-border pb-1.5">
                        {parseLineContent(line.substring(2))}
                        {cursor}
                      </h1>
                    );
                  }

                  // Standard paragraphs
                  return (
                    <p key={lIdx} className="leading-relaxed font-semibold font-sans text-bubble-bot-text">
                      {parseLineContent(line)}
                      {cursor}
                    </p>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

const MessageItem = memo(function MessageItem({
  message,
  isStreaming,
  isReasoningEnabled,
  isLoading,
}: {
  message: Message;
  isStreaming: boolean;
  isReasoningEnabled: boolean;
  isLoading: boolean;
}) {
  const isUser = message.role === "user";
  const stats = useMemo(() => getMessageStats(message.content), [message.content]);

  return (
    <motion.div
      initial={
        isUser
          ? { opacity: 0, x: 28, y: 14, scale: 0.95 }
          : { opacity: 0, x: -28, y: 14, scale: 0.95 }
      }
      animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, y: 10 }}
      transition={{
        type: "spring",
        stiffness: 220,
        damping: 20,
        mass: 0.75,
      }}
      className={`flex gap-3.5 sm:gap-4 ${isUser ? "flex-row-reverse" : "flex-row"}`}
    >
      <div
        className={`w-8 h-8 sm:w-9 sm:h-9 flex-shrink-0 rounded-full flex items-center justify-center mt-1 shadow-md select-none ${
          isUser
            ? "bg-slate-700 dark:bg-slate-800 ring-2 ring-indigo-500/20"
            : "bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 ring-2 ring-indigo-500/20"
        }`}
      >
        {isUser ? (
          <User className="w-4 h-4 text-slate-200" />
        ) : (
          <Bot className="w-4.5 h-4.5 text-white" />
        )}
      </div>

      <div
        className={`flex flex-col max-w-[85%] sm:max-w-[80%] ${isUser ? "items-end" : "items-start"}`}
      >
        <div
          className={`px-5 sm:px-6 py-3.5 sm:py-4.5 rounded-3xl transition-colors duration-200 shadow-[0_2px_12px_rgba(0,0,0,0.03)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.15)] text-[15px] ${
            isUser
              ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-tr-sm border border-blue-500/10"
              : "bg-bubble-bot-bg text-bubble-bot-text leading-relaxed border border-card-border rounded-tl-sm"
          }`}
        >
          {message.content === "" && isLoading ? (
            <div className="flex flex-col gap-2.5 px-1 py-1.5 min-w-[120px]">
              {isReasoningEnabled ? (
                <div className="flex items-center gap-2 text-purple-500/90 dark:text-purple-400/90">
                  <Brain className="w-4 h-4 animate-spin duration-3000 text-purple-500 shrink-0" />
                  <span className="text-xs font-bold animate-pulse font-mono uppercase tracking-widest leading-none">
                    Осмысление...
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 h-6">
                  <span
                    className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"
                    style={{ animationDelay: "0ms" }}
                  />
                  <span
                    className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"
                    style={{ animationDelay: "150ms" }}
                  />
                  <span
                    className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"
                    style={{ animationDelay: "300ms" }}
                  />
                </div>
              )}
            </div>
          ) : (
            <FormatText
              content={message.content}
              role={message.role}
              isStreaming={isStreaming}
              isReasoning={isReasoningEnabled}
            />
          )}
        </div>
        {message.role === "model" && message.content !== "" && (
          <div className="flex items-center gap-3 mt-1.5 px-2 self-start select-none">
            <CopyButton text={message.content} />
            <span className="text-[10px] text-app-text-muted/60 font-semibold flex items-center gap-1 leading-none font-mono">
              <span>{stats.chars.toLocaleString()} симв.</span>
              <span className="opacity-40">•</span>
              <span>≈{stats.tokens.toLocaleString()} токенов</span>
            </span>
          </div>
        )}
        {isUser && message.content !== "" && (
          <div className="flex items-center gap-1.5 mt-1.5 px-2 self-end text-[10px] text-app-text-muted/60 font-semibold select-none leading-none font-mono">
            <span>{stats.chars.toLocaleString()} симв.</span>
            <span className="opacity-40">•</span>
            <span>≈{stats.tokens.toLocaleString()} токенов</span>
          </div>
        )}
      </div>
    </motion.div>
  );
});

function getCleanedContent(content: string): string {
  const thinkStartMatch = content.match(/<think\s*>/i);
  const thinkEndMatches = Array.from(content.matchAll(/<\/\s*think\s*>/gi));
  const thinkEndMatch = thinkEndMatches.length > 0 ? thinkEndMatches[thinkEndMatches.length - 1] : null;

  if (thinkStartMatch && thinkEndMatch) {
    const thinkStartIndex = thinkStartMatch.index!;
    const thinkEndIndex = thinkEndMatch.index!;
    const thinkEndLength = thinkEndMatch[0].length;

    return (
      content.substring(0, thinkStartIndex) +
      content.substring(thinkEndIndex + thinkEndLength)
    ).trim();
  } else if (thinkStartMatch) {
    const thinkStartIndex = thinkStartMatch.index!;
    return content.substring(0, thinkStartIndex).trim();
  } else if (thinkEndMatch) {
    const thinkEndIndex = thinkEndMatch.index!;
    const thinkEndLength = thinkEndMatch[0].length;
    return content.substring(thinkEndIndex + thinkEndLength).trim();
  }
  return content;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      const cleaned = getCleanedContent(text) || text;
      await navigator.clipboard.writeText(cleaned);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy text: ", err);
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="p-1.5 rounded-lg text-app-text-muted hover:text-app-text hover:bg-hover-chat-bg transition-all duration-200 cursor-pointer flex items-center gap-1.5 text-xs font-medium"
      title="Копировать ответ"
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-green-500" />
          <span className="text-[11px] text-green-500 font-bold whitespace-nowrap">Скопировано!</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5 opacity-80" />
          <span className="text-[11px] font-bold opacity-85 whitespace-nowrap">Копировать</span>
        </>
      )}
    </button>
  );
}

function getMessageStats(content: string) {
  const chars = content.length;
  // Estimate tokens: Cyrillic ~2 chars per token, other ~4 chars per token.
  const cyrillicMatches = content.match(/[\u0400-\u04FF]/g) || [];
  const cyrillicCount = cyrillicMatches.length;
  const otherCount = chars - cyrillicCount;
  
  const cyrillicTokens = Math.ceil(cyrillicCount / 2);
  const otherTokens = Math.ceil(otherCount / 4);
  const estimatedTokens = Math.max(1, cyrillicTokens + otherTokens);
  
  return { chars, tokens: estimatedTokens };
}

function getMessagesWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return "сообщение";
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return "сообщения";
  }
  return "сообщений";
}

type ChatInputProps = {
  isLoading: boolean;
  onSend: (text: string) => void;
  isReasoningEnabled: boolean;
  setIsReasoningEnabled: (val: boolean) => void;
};

const ChatInput = memo(function ChatInput({
  isLoading,
  onSend,
  isReasoningEnabled,
  setIsReasoningEnabled,
}: ChatInputProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!value.trim() || isLoading) return;
    onSend(value);
    setValue("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  return (
    <form onSubmit={handleSubmit} className="relative flex flex-col">
      <div className="absolute top-2.5 left-5 z-20">
        <button
          type="button"
          onClick={() => setIsReasoningEnabled(!isReasoningEnabled)}
          className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[10px] font-bold tracking-wider transition-all duration-300 cursor-pointer ${
            isReasoningEnabled
              ? "bg-purple-500/20 text-purple-500 dark:text-purple-400 ring-1 ring-purple-500/35 shadow-[0_0_12px_rgba(168,85,247,0.25)]"
              : "bg-card-bg text-app-text-muted hover:bg-hover-chat-bg hover:text-app-text border border-card-border"
          }`}
          title={
            isReasoningEnabled
              ? "Режим рассуждения включен"
              : "Включить глубокое рассуждение"
          }
        >
          <Brain
            className={`w-3.5 h-3.5 ${isReasoningEnabled ? "animate-pulse" : ""}`}
          />
          <span className="uppercase tracking-widest font-mono">Рассуждение</span>
        </button>
      </div>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          e.target.style.height = "auto";
          e.target.style.height = `${e.target.scrollHeight}px`;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSubmit();
          }
        }}
        rows={1}
        placeholder="Задайте мне любой вопрос..."
        className="w-full bg-input-bg border border-input-border relative z-10 text-app-text rounded-3xl pl-6 pt-[2.8rem] pr-14 pb-4 min-h-[60px] max-h-44 resize-none focus:outline-none focus:border-indigo-500/50 focus:ring-2 focus:ring-indigo-500/10 shadow-xl shadow-black/[0.03] dark:shadow-black/45 placeholder-app-text-muted/50 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-slate-600 [&::-webkit-scrollbar-thumb]:rounded-full block transition-all duration-250 text-[15px] font-medium leading-relaxed"
        disabled={isLoading}
      />
      <button
        type="submit"
        disabled={!value.trim() || isLoading}
        className="absolute right-3.5 bottom-3.5 z-20 w-9.5 h-9.5 bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:from-slate-700/50 disabled:to-slate-700/30 disabled:text-slate-500 text-white rounded-2xl flex items-center justify-center transition-all shadow-md shadow-indigo-500/10 active:scale-95 cursor-pointer"
      >
        <Send className="w-4 h-4 ml-0.5" />
      </button>
    </form>
  );
});


