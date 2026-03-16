/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, Component, ErrorInfo, ReactNode } from 'react';
import { GoogleGenAI, GenerateContentResponse, ThinkingLevel } from "@google/genai";
import { Search, Send, Loader2, ExternalLink, Sparkles, History, Trash2, Globe, Settings, X, Cpu, Zap, Mic, MicOff, Copy, Check, LogOut, User as UserIcon, ThumbsUp, ThumbsDown, Palette, Sun, Moon, Eye, Download, Menu, Info, Mail, Paperclip, Image as ImageIcon } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { auth, db, googleProvider, OperationType, handleFirestoreError, FirebaseUser } from './firebase';
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { collection, doc, setDoc, onSnapshot, query, where, orderBy, addDoc, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { translations, Language } from './translations';
import { Tooltip } from './components/Tooltip';
import { cn } from './lib/utils';

// Error Boundary Component
class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean, error: any }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let message = "Something went wrong.";
      try {
        const errObj = JSON.parse(this.state.error.message);
        message = `Firestore Error: ${errObj.error} during ${errObj.operationType} at ${errObj.path}`;
      } catch (e) {
        message = this.state.error.message || message;
      }

      return (
        <div className="flex flex-col items-center justify-center h-screen p-6 text-center bg-red-50">
          <h1 className="text-2xl font-bold text-red-600 mb-4">Application Error</h1>
          <p className="text-slate-700 mb-6 max-w-md">{message}</p>
          <button 
            onClick={() => window.location.reload()}
            className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
          >
            Reload Application
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

// Message Interface
interface Message {
  role: 'user' | 'assistant';
  content: string;
  isThinking?: boolean;
  feedback?: 'up' | 'down' | null;
  groundingUrls?: { uri: string; title: string }[];
  files?: {
    name: string;
    type: string;
    data: string; // base64
  }[];
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  timestamp: number;
  model: string;
  thinkingLevel: ThinkingLevel;
}

function CodeCopyButton({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy code: ', err);
    }
  };

  return (
    <button
      onClick={handleCopy}
      className={cn(
        "p-2 rounded-lg backdrop-blur-sm border transition-all flex items-center gap-2 text-xs font-bold",
        copied 
          ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" 
          : "bg-slate-800/50 hover:bg-slate-700/50 text-slate-300 border-slate-700/50"
      )}
      title="Copy code"
      aria-label={copied ? "Code copied" : "Copy code to clipboard"}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied && <span>Copied!</span>}
    </button>
  );
}

export default function AppWrapper() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<{ name: string; type: string; data: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem('app-language');
    return (saved as Language) || 'en';
  });
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedMessageIdx, setCopiedMessageIdx] = useState<number | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState('gemini-3-flash-preview');
  const [theme, setTheme] = useState<'light' | 'dark' | 'high-contrast'>(() => {
    const saved = localStorage.getItem('app-theme');
    return (saved as any) || 'light';
  });
  const recognitionRef = useRef<any>(null);
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>(ThinkingLevel.HIGH);
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<Message[]>([]);
  const lastSavedMessagesRef = useRef<string>('');

  // Update messagesRef whenever messages change
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Auto-save feature
  useEffect(() => {
    if (!user || !currentSessionId) return;

    const interval = setInterval(async () => {
      const currentMessages = messagesRef.current;
      if (currentMessages.length === 0) return;

      const currentMessagesStr = JSON.stringify(currentMessages);
      if (currentMessagesStr === lastSavedMessagesRef.current) return;

      try {
        await updateDoc(doc(db, 'sessions', currentSessionId), {
          messages: currentMessages,
          timestamp: Date.now()
        });
        lastSavedMessagesRef.current = currentMessagesStr;
        console.log('Session auto-saved');
      } catch (err) {
        // Silent fail for auto-save to not disturb user
        console.warn('Auto-save failed:', err);
      }
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [user, currentSessionId]);

  // Initialize Gemini
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

  // Apply Theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('app-theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('app-language', language);
  }, [language]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthLoading(false);
      if (u) {
        // Sync user profile to Firestore
        const userRef = doc(db, 'users', u.uid);
        setDoc(userRef, {
          uid: u.uid,
          email: u.email,
          displayName: u.displayName,
          photoURL: u.photoURL,
          role: 'user'
        }, { merge: true }).catch(err => handleFirestoreError(err, OperationType.WRITE, `users/${u.uid}`));
      }
    });
    return () => unsubscribe();
  }, []);

  // Sync sessions from Firestore
  useEffect(() => {
    if (!user) {
      setSessions([]);
      return;
    }

    const q = query(
      collection(db, 'sessions'),
      where('userId', '==', user.uid),
      orderBy('timestamp', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ChatSession[];
      setSessions(docs);
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'sessions'));

    return () => unsubscribe();
  }, [user]);

  // Sync current session messages
  useEffect(() => {
    if (currentSessionId) {
      const session = sessions.find(s => s.id === currentSessionId);
      if (session) {
        setMessages(session.messages);
        setSelectedModel(session.model);
        setThinkingLevel(session.thinkingLevel);
      }
    }
  }, [currentSessionId, sessions]);

  const handleLogin = async () => {
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (error.code === 'auth/popup-closed-by-user') {
        // User closed the popup, not a critical error
        console.log("Login popup closed by user");
      } else if (error.code === 'auth/network-request-failed') {
        setLoginError(t.networkError);
      } else {
        console.error("Login failed", error);
        setLoginError(error.message || "An unexpected error occurred during login.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setCurrentSessionId(null);
      setMessages([]);
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const t = translations[language];

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const newFiles = await Promise.all(Array.from(files).map(async (file) => {
      return new Promise<{ name: string; type: string; data: string }>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve({
            name: file.name,
            type: file.type,
            data: base64
          });
        };
        reader.readAsDataURL(file);
      });
    }));

    setAttachedFiles(prev => [...prev, ...newFiles]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFile = (index: number) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && attachedFiles.length === 0) || isLoading || !user) return;

    let sessionId = currentSessionId;
    let currentMessages = [...messages];

    if (!sessionId) {
      try {
        const docRef = await addDoc(collection(db, 'sessions'), {
          userId: user.uid,
          title: 'New Conversation',
          messages: [],
          timestamp: Date.now(),
          model: selectedModel,
          thinkingLevel: thinkingLevel
        });
        sessionId = docRef.id;
        setCurrentSessionId(sessionId);
        generateTitle(input || 'File Analysis', sessionId);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'sessions');
        return;
      }
    }

    const userMessage: Message = { 
      role: 'user', 
      content: input,
      files: attachedFiles.length > 0 ? attachedFiles : undefined
    };
    const updatedMessages = [...currentMessages, userMessage];
    setMessages(updatedMessages);
    const currentInput = input;
    const currentFiles = [...attachedFiles];
    setInput('');
    setAttachedFiles([]);
    setIsLoading(true);

    // Placeholder for assistant response
    const assistantMessage: Message = { role: 'assistant', content: '', isThinking: true };
    const messagesWithThinking = [...updatedMessages, assistantMessage];
    setMessages(messagesWithThinking);

    // Update Firestore with user message
    try {
      await updateDoc(doc(db, 'sessions', sessionId!), {
        messages: updatedMessages,
        timestamp: Date.now()
      });
      lastSavedMessagesRef.current = JSON.stringify(updatedMessages);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sessions/${sessionId}`);
    }

    try {
      const parts: any[] = [];
      if (currentInput.trim()) {
        parts.push({ text: currentInput });
      }
      
      currentFiles.forEach(file => {
        parts.push({
          inlineData: {
            data: file.data,
            mimeType: file.type
          }
        });
      });

      const responseStream = await ai.models.generateContentStream({
        model: selectedModel,
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: thinkingLevel },
          tools: [{ googleSearch: {} }],
        },
      });

      let fullText = '';
      let groundingUrls: { uri: string; title: string }[] = [];

      for await (const chunk of responseStream) {
        const c = chunk as GenerateContentResponse;
        const text = c.text || '';
        fullText += text;

        // Extract grounding URLs if available
        const chunks = c.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (chunks) {
          const urls = chunks
            .filter(chunk => chunk.web)
            .map(chunk => ({
              uri: chunk.web!.uri,
              title: chunk.web!.title || chunk.web!.uri
            }));
          
          // Deduplicate URLs
          groundingUrls = Array.from(new Map([...groundingUrls, ...urls].map(item => [item.uri, item]))).map(item => item[1]);
        }

        setMessages(prev => {
          const last = prev[prev.length - 1];
          return [
            ...prev.slice(0, -1),
            { ...last, content: fullText, isThinking: false, groundingUrls }
          ];
        });
      }

      // Final update to Firestore with assistant response
      const finalAssistantMessage: Message = { role: 'assistant', content: fullText, groundingUrls };
      const finalMessages = [...updatedMessages, finalAssistantMessage];
      await updateDoc(doc(db, 'sessions', sessionId!), {
        messages: finalMessages,
        timestamp: Date.now()
      });
      lastSavedMessagesRef.current = JSON.stringify(finalMessages);

    } catch (error) {
      console.error('Error calling Gemini:', error);
      const errorMessage: Message = { role: 'assistant', content: 'Sorry, I encountered an error. Please check your API key and connection.' };
      setMessages(prev => [...prev.slice(0, -1), errorMessage]);
      
      const finalMessagesError = [...updatedMessages, errorMessage];
      await updateDoc(doc(db, 'sessions', sessionId!), {
        messages: finalMessagesError,
        timestamp: Date.now()
      }).catch(err => handleFirestoreError(err, OperationType.UPDATE, `sessions/${sessionId}`));
      lastSavedMessagesRef.current = JSON.stringify(finalMessagesError);
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([]);
    setCurrentSessionId(null);
    lastSavedMessagesRef.current = '';
  };

  const exportChat = () => {
    if (messages.length === 0) return;
    exportSession({ messages } as ChatSession);
  };

  const exportSession = (session: ChatSession) => {
    if (!session.messages || session.messages.length === 0) return;

    const chatText = session.messages.map(msg => {
      const role = msg.role === 'user' ? 'User' : 'Assistant';
      return `${role}:\n${msg.content}\n\n-------------------\n\n`;
    }).join('');

    const blob = new Blob([chatText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const title = session.title || 'chat-export';
    a.download = `${title.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const createNewChat = () => {
    setMessages([]);
    setCurrentSessionId(null);
    setIsHistoryOpen(false);
  };

  const loadSession = (session: ChatSession) => {
    setCurrentSessionId(session.id);
    setMessages(session.messages);
    setSelectedModel(session.model);
    setThinkingLevel(session.thinkingLevel);
    setIsHistoryOpen(false);
    lastSavedMessagesRef.current = JSON.stringify(session.messages);
  };

  const handleFeedback = async (messageIndex: number, feedback: 'up' | 'down') => {
    if (!currentSessionId || !user) return;

    const updatedMessages = [...messages];
    const currentFeedback = updatedMessages[messageIndex].feedback;
    
    // Toggle feedback
    updatedMessages[messageIndex].feedback = currentFeedback === feedback ? null : feedback;

    try {
      await updateDoc(doc(db, 'sessions', currentSessionId), {
        messages: updatedMessages
      });
      lastSavedMessagesRef.current = JSON.stringify(updatedMessages);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sessions/${currentSessionId}`);
    }
  };

  const deleteSession = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await deleteDoc(doc(db, 'sessions', id));
      if (currentSessionId === id) {
        clearChat();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `sessions/${id}`);
    }
  };

  const generateTitle = async (firstMessage: string, sessionId: string) => {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Generate a very short, descriptive title (max 6 words) for a chat that starts with this message: "${firstMessage}". Return only the title text, no quotes or punctuation.`,
      });
      
      const newTitle = response.text?.trim() || firstMessage.slice(0, 40);
      
      await updateDoc(doc(db, 'sessions', sessionId), {
        title: newTitle
      });
    } catch (error) {
      console.error('Failed to generate title:', error);
    }
  };

  const copySessionToClipboard = async (e: React.MouseEvent, session: ChatSession) => {
    e.stopPropagation();
    const text = session.messages
      .map(m => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n\n');
    
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(session.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  const copyMessageToClipboard = async (content: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessageIdx(idx);
      setTimeout(() => setCopiedMessageIdx(null), 2000);
    } catch (err) {
      console.error('Failed to copy message: ', err);
    }
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const startListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechError("Speech recognition is not supported in this browser.");
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error('Error stopping previous recognition:', e);
      }
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    
    recognition.continuous = true;
    recognition.interimResults = true;
    
    const langMap: Record<Language, string> = {
      en: 'en-US',
      am: 'am-ET',
      aa: 'aa-ET',
      om: 'om-ET'
    };
    recognition.lang = langMap[language] || 'en-US';

    // Capture the initial input state to append to it
    const initialInput = input.trim();

    recognition.onstart = () => {
      setIsListening(true);
      setSpeechError(null);
    };

    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      // We only want to update the input with the cumulative final results plus current interim
      // But SpeechRecognition event.results is cumulative for the session
      let fullSessionTranscript = '';
      for (let i = 0; i < event.results.length; ++i) {
        fullSessionTranscript += event.results[i][0].transcript;
      }

      const newText = initialInput 
        ? `${initialInput} ${fullSessionTranscript.trim()}`
        : fullSessionTranscript.trim();
      
      setInput(newText);
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      let message = 'An error occurred with voice input.';
      
      if (event.error === 'network') {
        message = 'Network error: Speech recognition requires an active internet connection.';
      } else if (event.error === 'not-allowed') {
        message = 'Microphone access denied. Please check your browser permissions.';
      } else if (event.error === 'no-speech') {
        message = 'No speech was detected.';
      }
      
      setSpeechError(message);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch (e) {
      console.error('Error starting recognition:', e);
      setSpeechError("Could not start speech recognition.");
      setIsListening(false);
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error('Error stopping recognition:', e);
      }
    }
    setIsListening(false);
  };

  if (isAuthLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-[#F9FAFB]">
        <Loader2 className="w-10 h-10 animate-spin text-indigo-600" />
        <p className="mt-4 text-slate-500 font-medium">Authenticating...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-[#F9FAFB] p-6 text-center">
        <div className="w-20 h-20 bg-indigo-600 rounded-3xl flex items-center justify-center shadow-indigo-200 shadow-2xl mb-8">
          <Sparkles className="text-white w-10 h-10" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2 tracking-tight">{t.signInTitle}</h1>
        <p className="text-slate-500 mb-8 max-w-sm">
          {t.signInDesc}
        </p>
        
        {loginError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl text-sm text-red-600 font-medium max-w-sm animate-in fade-in slide-in-from-top-2">
            {loginError}
          </div>
        )}

        <div className="flex flex-col gap-4 w-full max-w-sm">
          <Tooltip content={t.continueWithGoogle}>
            <button
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="w-full flex items-center justify-center gap-3 px-8 py-4 bg-white border border-slate-200 rounded-2xl font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoggingIn ? (
                <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
              ) : (
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-6 h-6" />
              )}
              {isLoggingIn ? t.openingPopup : t.continueWithGoogle}
            </button>
          </Tooltip>

          <div className="flex justify-center gap-2 mt-4">
            {(['en', 'am', 'aa', 'om'] as Language[]).map((lang) => (
              <Tooltip key={lang} content={lang === 'en' ? 'English' : lang === 'am' ? 'አማርኛ' : lang === 'aa' ? 'Qafár af' : 'Afaan Oromoo'}>
                <button
                  onClick={() => setLanguage(lang)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                    language === lang 
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-100" 
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  )}
                >
                  {lang === 'en' ? 'EN' : lang === 'am' ? 'አማ' : lang === 'aa' ? 'AA' : 'OM'}
                </button>
              </Tooltip>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-bg-primary text-text-primary font-sans transition-colors duration-300">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 bg-card border-b border-border-primary shadow-sm z-10">
        <div className="flex items-center gap-3">
          <Tooltip content={t.menu}>
            <button 
              onClick={() => setIsMenuOpen(true)}
              className="p-2 -ml-2 text-text-secondary hover:text-accent hover:bg-accent/10 rounded-lg transition-all"
              aria-label={t.menu}
            >
              <Menu size={24} aria-hidden="true" />
            </button>
          </Tooltip>
          <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center shadow-accent/20 shadow-lg">
            <Sparkles className="text-white w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">{t.appName}</h1>
            <p className="text-xs text-text-secondary font-medium uppercase tracking-wider">
              {selectedModel.replace('gemini-', '').replace('-preview', '')} • {ThinkingLevel[thinkingLevel]} Reasoning
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Tooltip content={t.historyTooltip}>
            <button 
              onClick={() => setIsHistoryOpen(true)}
              className="p-2 text-text-secondary hover:text-accent hover:bg-accent/10 rounded-lg transition-all"
              aria-label={t.history}
            >
              <History size={20} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip content={t.settingsTooltip}>
            <button 
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 text-text-secondary hover:text-accent hover:bg-accent/10 rounded-lg transition-all"
              aria-label={t.settings}
            >
              <Settings size={20} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip content={t.clearHistoryTooltip}>
            <button 
              onClick={clearChat}
              className="p-2 text-text-secondary hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
              aria-label={t.clearHistory}
            >
              <Trash2 size={20} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip content={t.exportTooltip}>
            <button 
              onClick={exportChat}
              disabled={messages.length === 0}
              className="p-2 text-text-secondary hover:text-accent hover:bg-accent/10 rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label={t.exportChat}
            >
              <Download size={20} aria-hidden="true" />
            </button>
          </Tooltip>
          <div className="h-6 w-[1px] bg-border-primary mx-1" />
          <div className="flex items-center gap-3 pl-1">
            {user.photoURL ? (
              <Tooltip content={user.displayName || t.user}>
                <img src={user.photoURL} alt={user.displayName || 'User'} className="w-8 h-8 rounded-full border border-border-primary" referrerPolicy="no-referrer" />
              </Tooltip>
            ) : (
              <div className="w-8 h-8 rounded-full bg-bg-secondary flex items-center justify-center border border-border-primary">
                <UserIcon size={16} className="text-text-secondary" />
              </div>
            )}
            <Tooltip content={t.logoutTooltip}>
              <button
                onClick={handleLogout}
                className="p-2 text-text-secondary hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
                aria-label={t.logout}
              >
                <LogOut size={20} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        </div>
      </header>

      {/* Menu Drawer */}
      {isMenuOpen && (
        <div 
          className="fixed inset-0 z-50 flex justify-start bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsMenuOpen(false)}
        >
          <div 
            className="bg-card w-full max-w-xs h-full shadow-2xl flex flex-col animate-in slide-in-from-left duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-border-primary flex items-center justify-between bg-bg-secondary/50">
              <div className="flex items-center gap-2">
                <Menu className="w-5 h-5 text-accent" aria-hidden="true" />
                <h2 className="text-lg font-bold text-text-primary">{t.menu}</h2>
              </div>
              <Tooltip content={t.close}>
                <button 
                  onClick={() => setIsMenuOpen(false)}
                  className="p-2 text-text-secondary hover:text-text-primary hover:bg-bg-secondary rounded-xl transition-all"
                  aria-label={t.close}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </Tooltip>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              <button
                onClick={() => {
                  createNewChat();
                  setIsMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl hover:bg-bg-secondary transition-all text-left group"
              >
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center text-accent group-hover:bg-accent group-hover:text-white transition-all">
                  <Sparkles size={20} />
                </div>
                <div>
                  <p className="font-bold text-sm text-text-primary">{t.newChat}</p>
                  <p className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">{t.newChatTooltip}</p>
                </div>
              </button>

              <button
                onClick={() => {
                  setIsHistoryOpen(true);
                  setIsMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl hover:bg-bg-secondary transition-all text-left group"
              >
                <div className="w-10 h-10 rounded-xl bg-bg-secondary flex items-center justify-center text-text-secondary group-hover:bg-accent group-hover:text-white transition-all">
                  <History size={20} />
                </div>
                <div>
                  <p className="font-bold text-sm text-text-primary">{t.history}</p>
                  <p className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">{t.historyTooltip}</p>
                </div>
              </button>

              <button
                onClick={() => {
                  setIsSettingsOpen(true);
                  setIsMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl hover:bg-bg-secondary transition-all text-left group"
              >
                <div className="w-10 h-10 rounded-xl bg-bg-secondary flex items-center justify-center text-text-secondary group-hover:bg-accent group-hover:text-white transition-all">
                  <Settings size={20} />
                </div>
                <div>
                  <p className="font-bold text-sm text-text-primary">{t.settings}</p>
                  <p className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">{t.settingsTooltip}</p>
                </div>
              </button>

              <button
                onClick={() => {
                  setIsAboutOpen(true);
                  setIsMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl hover:bg-bg-secondary transition-all text-left group"
              >
                <div className="w-10 h-10 rounded-xl bg-bg-secondary flex items-center justify-center text-text-secondary group-hover:bg-accent group-hover:text-white transition-all">
                  <Info size={20} />
                </div>
                <div>
                  <p className="font-bold text-sm text-text-primary">{t.aboutUs}</p>
                  <p className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">Learn more about us</p>
                </div>
              </button>

              <button
                onClick={() => {
                  setIsContactOpen(true);
                  setIsMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl hover:bg-bg-secondary transition-all text-left group"
              >
                <div className="w-10 h-10 rounded-xl bg-bg-secondary flex items-center justify-center text-text-secondary group-hover:bg-accent group-hover:text-white transition-all">
                  <Mail size={20} />
                </div>
                <div>
                  <p className="font-bold text-sm text-text-primary">{t.contacts}</p>
                  <p className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">Get in touch</p>
                </div>
              </button>

              <div className="h-[1px] bg-border-primary my-2" />

              <button
                onClick={() => {
                  exportChat();
                  setIsMenuOpen(false);
                }}
                disabled={messages.length === 0}
                className="w-full flex items-center gap-3 p-4 rounded-2xl hover:bg-bg-secondary transition-all text-left group disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <div className="w-10 h-10 rounded-xl bg-bg-secondary flex items-center justify-center text-text-secondary group-hover:bg-accent group-hover:text-white transition-all">
                  <Download size={20} />
                </div>
                <div>
                  <p className="font-bold text-sm text-text-primary">{t.exportChat}</p>
                  <p className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">{t.exportTooltip}</p>
                </div>
              </button>

              <button
                onClick={() => {
                  clearChat();
                  setIsMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-4 rounded-2xl hover:bg-red-500/10 transition-all text-left group"
              >
                <div className="w-10 h-10 rounded-xl bg-bg-secondary flex items-center justify-center text-text-secondary group-hover:bg-red-500 group-hover:text-white transition-all">
                  <Trash2 size={20} />
                </div>
                <div>
                  <p className="font-bold text-sm text-text-primary">{t.clearHistory}</p>
                  <p className="text-[10px] text-text-secondary uppercase font-bold tracking-wider">{t.clearHistoryTooltip}</p>
                </div>
              </button>
            </div>

            <div className="p-6 border-t border-border-primary bg-bg-secondary/30">
              <div className="flex items-center gap-4 mb-6">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || 'User'} className="w-12 h-12 rounded-2xl border-2 border-accent shadow-lg" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-accent flex items-center justify-center text-white shadow-lg">
                    <UserIcon size={24} />
                  </div>
                )}
                <div>
                  <p className="font-bold text-text-primary">{user?.displayName || t.user}</p>
                  <p className="text-xs text-text-secondary truncate max-w-[180px]">{user?.email}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full py-3 bg-bg-secondary text-text-primary font-bold rounded-xl hover:bg-red-500 hover:text-white transition-all flex items-center justify-center gap-2 border border-border-primary"
              >
                <LogOut size={18} />
                {t.logout}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Drawer */}
      {isHistoryOpen && (
        <div 
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-title"
        >
          <div className="bg-card w-full max-w-sm h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
            <div className="px-6 py-5 border-b border-border-primary flex items-center justify-between bg-bg-secondary/50">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-accent" aria-hidden="true" />
                <h2 id="history-title" className="text-lg font-bold text-text-primary">{t.history}</h2>
              </div>
              <Tooltip content={t.close}>
                <button 
                  onClick={() => setIsHistoryOpen(false)}
                  className="p-2 text-text-secondary hover:text-text-primary hover:bg-bg-secondary rounded-xl transition-all"
                  aria-label={t.close}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </Tooltip>
            </div>

            <div className="p-4 border-b border-border-primary">
              <Tooltip content={t.newChatTooltip}>
                <button
                  onClick={createNewChat}
                  className="w-full py-3 bg-accent text-white font-bold rounded-xl hover:bg-accent-hover shadow-md shadow-accent/10 transition-all flex items-center justify-center gap-2"
                >
                  <Sparkles size={18} aria-hidden="true" />
                  {t.newChat}
                </button>
              </Tooltip>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {sessions.length === 0 ? (
                <div className="text-center py-10 text-text-secondary">
                  <p className="text-sm">{t.noSessions}</p>
                </div>
              ) : (
                sessions.map((session) => (
                  <button
                    key={session.id}
                    onClick={() => loadSession(session)}
                    className={cn(
                      "group relative w-full p-4 rounded-2xl border-2 transition-all cursor-pointer text-left",
                      currentSessionId === session.id 
                        ? "border-accent bg-accent/5" 
                        : "border-transparent hover:bg-bg-secondary"
                    )}
                    aria-current={currentSessionId === session.id ? "true" : "false"}
                  >
                    <div className="pr-8">
                      <p className={cn("font-bold text-sm truncate", currentSessionId === session.id ? "text-accent" : "text-text-primary")}>
                        {session.title}
                      </p>
                      <p className="text-[10px] text-text-secondary mt-1 uppercase font-bold tracking-wider">
                        {new Date(session.timestamp).toLocaleDateString()} • {session.messages.length} messages
                      </p>
                    </div>
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                      <Tooltip content={t.copy}>
                        <button
                          onClick={(e) => copySessionToClipboard(e, session)}
                          className={cn(
                            "p-2 rounded-lg transition-all",
                            copiedId === session.id ? "text-emerald-500 bg-emerald-50" : "text-text-secondary hover:text-accent hover:bg-accent/10"
                          )}
                          aria-label={copiedId === session.id ? "Conversation copied" : "Copy entire conversation"}
                        >
                          {copiedId === session.id ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                        </button>
                      </Tooltip>
                      <Tooltip content={t.exportTooltip}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            exportSession(session);
                          }}
                          className="p-2 text-text-secondary hover:text-accent hover:bg-accent/10 rounded-lg transition-all"
                          aria-label={t.exportChat}
                        >
                          <Download size={16} aria-hidden="true" />
                        </button>
                      </Tooltip>
                      <Tooltip content={t.delete}>
                        <button
                          onClick={(e) => deleteSession(e, session.id)}
                          className="p-2 text-text-secondary hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
                          aria-label="Delete conversation"
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* About Us Modal */}
      {isAboutOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 border border-border-primary">
            <div className="px-8 py-6 border-b border-border-primary flex items-center justify-between bg-bg-secondary/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center text-accent">
                  <Info size={24} />
                </div>
                <h2 className="text-2xl font-black tracking-tight text-text-primary">{t.aboutUs}</h2>
              </div>
              <button onClick={() => setIsAboutOpen(false)} className="p-2 text-text-secondary hover:text-text-primary hover:bg-bg-secondary rounded-xl transition-all">
                <X size={24} />
              </button>
            </div>
            <div className="p-8 space-y-6 overflow-y-auto max-h-[70vh]">
              <div className="space-y-4">
                <p className="text-lg text-text-primary font-medium leading-relaxed">
                  Welcome to <span className="text-accent font-bold">{t.appName}</span>, your advanced AI companion powered by the latest Gemini 3 models.
                </p>
                <p className="text-text-secondary leading-relaxed">
                  Our mission is to provide a seamless, intelligent, and multilingual AI experience that helps you reason through complex problems, search the web in real-time, and boost your productivity.
                </p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-bg-secondary border border-border-primary">
                  <h3 className="font-bold text-accent mb-2 flex items-center gap-2">
                    <Zap size={18} />
                    Deep Reasoning
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    Leverage high-level thinking capabilities for complex analysis and creative problem solving.
                  </p>
                </div>
                <div className="p-5 rounded-2xl bg-bg-secondary border border-border-primary">
                  <h3 className="font-bold text-accent mb-2 flex items-center gap-2">
                    <Globe size={18} />
                    Real-time Search
                  </h3>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    Get up-to-date information directly from the web with integrated search grounding.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-border-primary">
                <p className="text-[10px] text-text-secondary uppercase font-bold tracking-widest text-center">
                  Version 2.5.0 • Built with Passion
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contacts Modal */}
      {isContactOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 border border-border-primary">
            <div className="px-8 py-6 border-b border-border-primary flex items-center justify-between bg-bg-secondary/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center text-accent">
                  <Mail size={24} />
                </div>
                <h2 className="text-2xl font-black tracking-tight text-text-primary">{t.contacts}</h2>
              </div>
              <button onClick={() => setIsContactOpen(false)} className="p-2 text-text-secondary hover:text-text-primary hover:bg-bg-secondary rounded-xl transition-all">
                <X size={24} />
              </button>
            </div>
            <div className="p-8 space-y-6">
              <p className="text-text-secondary text-center leading-relaxed">
                Have questions or feedback? We'd love to hear from you. Reach out through any of the channels below.
              </p>
              
              <div className="space-y-3">
                <a href="mailto:support@searchai.com" className="flex items-center gap-4 p-4 rounded-2xl bg-bg-secondary border border-border-primary hover:border-accent transition-all group">
                  <div className="w-10 h-10 rounded-xl bg-card flex items-center justify-center text-text-secondary group-hover:text-accent transition-colors">
                    <Mail size={20} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-text-secondary uppercase tracking-wider">Email Support</p>
                    <p className="font-bold text-text-primary">support@searchai.com</p>
                  </div>
                </a>
                
                <div className="flex items-center gap-4 p-4 rounded-2xl bg-bg-secondary border border-border-primary">
                  <div className="w-10 h-10 rounded-xl bg-card flex items-center justify-center text-text-secondary">
                    <Globe size={20} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-text-secondary uppercase tracking-wider">Website</p>
                    <p className="font-bold text-text-primary">www.searchai.com</p>
                  </div>
                </div>
              </div>

              <button 
                onClick={() => setIsContactOpen(false)}
                className="w-full py-4 bg-accent text-white font-bold rounded-2xl hover:bg-accent-hover shadow-lg shadow-accent/20 transition-all"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
        >
          <div className="bg-card w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="px-6 py-5 border-b border-border-primary flex items-center justify-between bg-bg-secondary/50">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-accent" aria-hidden="true" />
                <h2 id="settings-title" className="text-lg font-bold text-text-primary">{t.settings}</h2>
              </div>
              <button 
                onClick={() => setIsSettingsOpen(false)}
                className="p-2 text-text-secondary hover:text-text-primary hover:bg-bg-secondary rounded-xl transition-all"
                aria-label={t.close}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            
            <div className="p-6 space-y-8 overflow-y-auto max-h-[70vh]">
              {/* Language Selection */}
              <div className="space-y-3">
                <label className="text-xs font-bold text-text-secondary uppercase tracking-widest flex items-center gap-2">
                  <Globe size={14} aria-hidden="true" />
                  Language / ቋንቋ
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['en', 'am', 'aa', 'om'] as Language[]).map((lang) => (
                    <Tooltip key={lang} content={lang === 'en' ? 'English' : lang === 'am' ? 'አማርኛ' : lang === 'aa' ? 'Qafár af' : 'Afaan Oromoo'}>
                      <button
                        onClick={() => setLanguage(lang)}
                        className={cn(
                          "w-full px-4 py-2.5 rounded-xl text-sm font-bold transition-all border",
                          language === lang 
                            ? "bg-accent text-white border-accent shadow-md shadow-accent/10" 
                            : "bg-bg-primary text-text-secondary border-border-primary hover:border-text-secondary"
                        )}
                      >
                        {lang === 'en' ? 'English' : lang === 'am' ? 'አማርኛ' : lang === 'aa' ? 'Qafár af' : 'Afaan Oromoo'}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>

              {/* Theme Selection */}
              <div className="space-y-3">
                <label className="text-xs font-bold text-text-secondary uppercase tracking-widest flex items-center gap-2">
                  <Palette size={14} aria-hidden="true" />
                  {t.theme}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'light', label: t.light, icon: Sun },
                    { id: 'dark', label: t.dark, icon: Moon },
                    { id: 'high-contrast', label: t.highContrast, icon: Eye }
                  ].map((item) => (
                    <Tooltip key={item.id} content={item.label}>
                      <button
                        onClick={() => setTheme(item.id as any)}
                        className={cn(
                          "w-full flex flex-col items-center gap-2 p-3 rounded-xl text-xs font-bold transition-all border",
                          theme === item.id 
                            ? "bg-accent text-white border-accent shadow-md shadow-accent/10" 
                            : "bg-bg-primary text-text-secondary border-border-primary hover:border-text-secondary"
                        )}
                      >
                        <item.icon size={16} />
                        {item.label}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>

              {/* Model Selection */}
              <div className="space-y-3">
                <label id="model-label" className="text-xs font-bold text-text-secondary uppercase tracking-widest flex items-center gap-2">
                  <Cpu size={14} aria-hidden="true" />
                  {t.models}
                </label>
                <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-labelledby="model-label">
                  {[
                    { id: 'gemini-3-flash-preview', name: t.flashName, desc: t.flashDesc, strength: t.speed, color: 'text-emerald-500 bg-emerald-500/10' },
                    { id: 'gemini-3.1-pro-preview', name: t.proName, desc: t.proDesc, strength: t.intelligence, color: 'text-indigo-500 bg-indigo-500/10' },
                    { id: 'gemini-3.1-flash-lite-preview', name: t.liteName, desc: t.liteDesc, strength: t.efficiency, color: 'text-amber-500 bg-amber-500/10' }
                  ].map((model) => (
                    <Tooltip key={model.id} content={model.desc} position="right">
                      <button
                        onClick={() => setSelectedModel(model.id)}
                        role="radio"
                        aria-checked={selectedModel === model.id}
                        className={cn(
                          "w-full flex items-center justify-between p-4 rounded-2xl border-2 transition-all text-left group",
                          selectedModel === model.id 
                            ? "border-accent bg-accent/5 ring-4 ring-accent/10" 
                            : "border-border-primary hover:border-text-secondary bg-bg-primary"
                        )}
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <p className={cn("font-bold text-sm", selectedModel === model.id ? "text-accent" : "text-text-primary")}>
                              {model.name}
                            </p>
                            <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider", model.color)}>
                              {model.strength}
                            </span>
                          </div>
                          <p className="text-xs text-text-secondary line-clamp-1">{model.desc}</p>
                        </div>
                        {selectedModel === model.id ? (
                          <div className="w-5 h-5 bg-accent rounded-full flex items-center justify-center shrink-0 ml-4">
                            <div className="w-2 h-2 bg-white rounded-full" />
                          </div>
                        ) : (
                          <div className="w-5 h-5 border-2 border-border-primary rounded-full shrink-0 ml-4 group-hover:border-text-secondary transition-colors" />
                        )}
                      </button>
                    </Tooltip>
                  ))}
                </div>
              </div>

              {/* Thinking Level */}
              <div className="space-y-3">
                <label id="thinking-label" className="text-xs font-bold text-text-secondary uppercase tracking-widest flex items-center gap-2">
                  <Zap size={14} aria-hidden="true" />
                  {t.thinkingLevel}
                </label>
                <div className="flex p-1 bg-bg-secondary rounded-2xl" role="radiogroup" aria-labelledby="thinking-label">
                  {[
                    { level: ThinkingLevel.LOW, label: t.low },
                    { level: ThinkingLevel.MEDIUM, label: 'Medium' },
                    { level: ThinkingLevel.HIGH, label: t.high }
                  ].map((item) => (
                    <Tooltip key={item.level} content={`${item.label} Reasoning`} className="flex-1">
                      <button
                        onClick={() => setThinkingLevel(item.level)}
                        role="radio"
                        aria-checked={thinkingLevel === item.level}
                        className={cn(
                          "w-full py-2.5 text-sm font-bold rounded-xl transition-all",
                          thinkingLevel === item.level 
                            ? "bg-card text-accent shadow-sm" 
                            : "text-text-secondary hover:text-text-primary"
                        )}
                      >
                        {item.label}
                      </button>
                    </Tooltip>
                  ))}
                </div>
                <p className="text-[10px] text-text-secondary text-center px-4">
                  Higher levels provide deeper reasoning but may increase response time.
                </p>
              </div>
            </div>

            <div className="p-6 bg-bg-secondary border-t border-border-primary">
              <Tooltip content={t.close}>
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className="w-full py-4 bg-accent text-white font-bold rounded-2xl hover:bg-accent-hover shadow-lg shadow-accent/10 transition-all"
                >
                  {t.close}
                </button>
              </Tooltip>
            </div>
          </div>
        </div>
      )}

      {/* Chat Area */}
      <main className="flex-1 overflow-y-auto px-4 py-8" ref={scrollRef} aria-live="polite">
        <div className="max-w-3xl mx-auto space-y-8">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-20 text-center space-y-6">
              <div className="w-20 h-20 bg-accent/10 rounded-3xl flex items-center justify-center">
                <Globe className="text-accent w-10 h-10 animate-pulse" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-text-primary">{t.appName}</h2>
                <p className="text-text-secondary max-w-md">
                  {t.placeholder}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg mt-8">
                {[
                  "Explain quantum computing in simple terms",
                  "Write a poem about the Ethiopian highlands",
                  "How do I make traditional Doro Wat?",
                  "Give me a 3-day travel itinerary for Axum"
                ].map((suggestion, i) => (
                  <Tooltip key={i} content={`Try: "${suggestion}"`}>
                    <button
                      onClick={() => setInput(suggestion)}
                      className="w-full p-4 bg-card border border-border-primary rounded-2xl text-left text-sm font-medium hover:border-accent hover:bg-accent/5 transition-all group"
                    >
                      <span className="text-text-secondary group-hover:text-accent transition-colors">{suggestion}</span>
                    </button>
                  </Tooltip>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div 
                key={idx} 
                className={cn(
                  "flex flex-col gap-2 animate-in fade-in slide-in-from-bottom-2 duration-300",
                  msg.role === 'user' ? "items-end" : "items-start"
                )}
                role="log"
                aria-label={msg.role === 'user' ? "Your message" : "Assistant's response"}
              >
                <div className={cn(
                  "max-w-[90%] px-6 py-4 rounded-3xl shadow-sm",
                  msg.role === 'user' 
                    ? "bg-accent text-white rounded-tr-none" 
                    : "bg-card border border-border-primary text-text-primary rounded-tl-none"
                )}>
                  {msg.files && msg.files.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-3">
                      {msg.files.map((file, fIdx) => (
                        <div key={fIdx} className={cn(
                          "rounded-xl overflow-hidden border",
                          msg.role === 'user' ? "border-white/20 bg-white/10" : "border-border-primary bg-bg-secondary"
                        )}>
                          {file.type.startsWith('image/') ? (
                            <img 
                              src={`data:${file.type};base64,${file.data}`} 
                              alt={file.name} 
                              className="max-w-[200px] max-h-[200px] object-cover cursor-pointer hover:opacity-90 transition-opacity"
                              onClick={() => window.open(`data:${file.type};base64,${file.data}`)}
                            />
                          ) : (
                            <div className="px-4 py-3 flex items-center gap-3">
                              <Paperclip size={18} className={msg.role === 'user' ? "text-white/70" : "text-accent"} />
                              <div className="flex flex-col">
                                <span className="text-xs font-bold truncate max-w-[150px]">{file.name}</span>
                                <span className="text-[10px] opacity-70 uppercase tracking-widest">{file.type.split('/')[1]}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.isThinking ? (
                    <div className="flex items-center gap-2 py-1" aria-live="assertive">
                      <Loader2 className="w-4 h-4 animate-spin text-accent" aria-hidden="true" />
                      <span className="text-sm font-medium text-text-secondary italic">{t.thinking}</span>
                    </div>
                  ) : (
                    <div className="prose max-w-none dark:prose-invert">
                      <Markdown 
                        remarkPlugins={[remarkGfm, remarkBreaks]}
                        components={{
                          code({ node, inline, className, children, ...props }: any) {
                            const match = /language-(\w+)/.exec(className || '');
                            const content = String(children).replace(/\n$/, '');
                            
                            if (!inline && match) {
                              return (
                                <div className="relative group/code">
                                  <div className="absolute right-3 top-3 opacity-0 group-hover/code:opacity-100 transition-opacity z-10">
                                    <CodeCopyButton content={content} />
                                  </div>
                                  <pre className={className} {...props}>
                                    <code className={className}>{children}</code>
                                  </pre>
                                </div>
                              );
                            }
                            return <code className={className} {...props}>{children}</code>;
                          }
                        }}
                      >
                        {msg.content}
                      </Markdown>
                    </div>
                  )}
                </div>

                {/* Feedback and Actions */}
                {msg.role === 'assistant' && !msg.isThinking && (
                  <div className="flex items-center gap-2 mt-1 ml-1">
                    <Tooltip content={t.helpful}>
                      <button
                        onClick={() => handleFeedback(idx, 'up')}
                        className={cn(
                          "p-1.5 rounded-lg transition-all",
                          msg.feedback === 'up' ? "text-emerald-600 bg-emerald-50" : "text-text-secondary hover:text-emerald-600 hover:bg-bg-secondary"
                        )}
                        aria-label={t.helpful}
                      >
                        <ThumbsUp size={14} fill={msg.feedback === 'up' ? "currentColor" : "none"} />
                      </button>
                    </Tooltip>
                    <Tooltip content={t.notHelpful}>
                      <button
                        onClick={() => handleFeedback(idx, 'down')}
                        className={cn(
                          "p-1.5 rounded-lg transition-all",
                          msg.feedback === 'down' ? "text-red-600 bg-red-50" : "text-text-secondary hover:text-red-600 hover:bg-bg-secondary"
                        )}
                        aria-label={t.notHelpful}
                      >
                        <ThumbsDown size={14} fill={msg.feedback === 'down' ? "currentColor" : "none"} />
                      </button>
                    </Tooltip>
                    <div className="w-[1px] h-3 bg-border-primary mx-0.5" />
                    <Tooltip content={copiedMessageIdx === idx ? "Copied!" : t.copy}>
                      <button
                        onClick={() => copyMessageToClipboard(msg.content, idx)}
                        className={cn(
                          "p-1.5 rounded-lg transition-all",
                          copiedMessageIdx === idx ? "text-emerald-600 bg-emerald-50" : "text-text-secondary hover:text-accent hover:bg-bg-secondary"
                        )}
                        aria-label={t.copy}
                      >
                        {copiedMessageIdx === idx ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </Tooltip>
                  </div>
                )}
                
                {/* Grounding Sources */}
                {msg.groundingUrls && msg.groundingUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2 max-w-[85%]" aria-label="Sources used for this response">
                    {msg.groundingUrls.map((source, sIdx) => (
                      <Tooltip key={sIdx} content={source.uri}>
                        <a
                          href={source.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-bg-secondary hover:bg-border-primary text-[11px] font-semibold text-text-secondary rounded-full transition-colors border border-border-primary"
                        >
                          <Globe size={12} aria-hidden="true" />
                          <span className="truncate max-w-[150px]">{source.title}</span>
                          <ExternalLink size={10} aria-hidden="true" />
                        </a>
                      </Tooltip>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </main>

      {/* Input Area */}
      <footer className="bg-card border-t border-border-primary p-4 pb-8 sm:pb-4">
        <div className="max-w-3xl mx-auto space-y-3">
          {attachedFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 p-2 bg-bg-secondary rounded-2xl animate-in fade-in slide-in-from-bottom-2">
              {attachedFiles.map((file, idx) => (
                <div key={idx} className="relative group flex items-center gap-2 px-3 py-2 bg-card border border-border-primary rounded-xl shadow-sm">
                  {file.type.startsWith('image/') ? (
                    <img src={`data:${file.type};base64,${file.data}`} alt={file.name} className="w-8 h-8 rounded-lg object-cover" />
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-accent/10 flex items-center justify-center text-accent">
                      <Paperclip size={16} />
                    </div>
                  )}
                  <div className="flex flex-col">
                    <span className="text-[10px] font-bold text-text-primary truncate max-w-[100px]">{file.name}</span>
                    <span className="text-[8px] text-text-secondary uppercase tracking-wider">{file.type.split('/')[1]}</span>
                  </div>
                  <button 
                    type="button"
                    onClick={() => removeFile(idx)}
                    className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"
                    aria-label={t.removeFile}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {speechError && (
            <div className="flex items-center justify-between px-4 py-2 bg-red-500/10 border border-red-500/20 rounded-xl animate-in fade-in slide-in-from-top-1">
              <p className="text-xs text-red-500 font-medium">{speechError}</p>
              <button onClick={() => setSpeechError(null)} className="text-red-500/60 hover:text-red-500">
                <X size={14} />
              </button>
            </div>
          )}
          
          <form onSubmit={handleSubmit} className="relative group flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              multiple
              className="hidden"
              accept="image/*,application/pdf,text/*"
            />
            <Tooltip content={t.attachFiles}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
                className="h-[58px] px-4 rounded-2xl bg-bg-secondary text-text-secondary hover:text-accent hover:bg-accent/10 transition-all flex items-center justify-center"
                aria-label={t.attachFiles}
              >
                <Paperclip size={20} />
              </button>
            </Tooltip>
            <div className="relative flex-1">
              <label htmlFor="chat-input" className="sr-only">{t.placeholder}</label>
              <input
                id="chat-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={isListening ? t.thinking : t.placeholder}
                className={cn(
                  "w-full pl-5 pr-14 py-4 bg-bg-primary border border-border-primary rounded-2xl focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all shadow-inner text-text-primary placeholder:text-text-secondary",
                  isListening && "ring-2 ring-red-500/20 border-red-300"
                )}
                disabled={isLoading}
              />
              <Tooltip content={isListening ? "Stop Listening" : t.voiceInput}>
                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={isLoading}
                  className={cn(
                    "absolute right-2 top-2 bottom-2 px-3 rounded-xl flex items-center justify-center transition-all",
                    isListening 
                      ? "bg-red-500 text-white animate-pulse" 
                      : "text-text-secondary hover:text-accent hover:bg-accent/10"
                  )}
                  aria-label={isListening ? "Stop voice input" : "Start voice input"}
                >
                  {isListening ? <MicOff size={20} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
                </button>
              </Tooltip>
            </div>
            <Tooltip content={t.send}>
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                className={cn(
                  "h-[58px] px-6 rounded-2xl flex items-center justify-center transition-all",
                  isLoading || !input.trim() 
                    ? "bg-bg-secondary text-text-secondary cursor-not-allowed" 
                    : "bg-accent text-white hover:bg-accent-hover shadow-md shadow-accent/20"
                )}
                aria-label="Send message"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Send size={20} aria-hidden="true" />}
              </button>
            </Tooltip>
          </form>
          <p className="text-[10px] text-center text-text-secondary mt-3 font-medium uppercase tracking-widest">
            Powered by Gemini 3 Flash • Real-time Search Enabled
          </p>
        </div>
      </footer>
    </div>
  );
}
