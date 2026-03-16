
export type Language = 'en' | 'am' | 'aa' | 'om';

export interface Translations {
  appName: string;
  signInTitle: string;
  signInDesc: string;
  continueWithGoogle: string;
  newChat: string;
  history: string;
  settings: string;
  logout: string;
  thinking: string;
  placeholder: string;
  models: string;
  thinkingLevel: string;
  helpful: string;
  notHelpful: string;
  clearHistory: string;
  close: string;
  delete: string;
  openingPopup: string;
  noSessions: string;
  low: string;
  high: string;
  networkError: string;
  theme: string;
  light: string;
  dark: string;
  highContrast: string;
  send: string;
  voiceInput: string;
  copy: string;
  menu: string;
  user: string;
  ai: string;
  newChatTooltip: string;
  historyTooltip: string;
  settingsTooltip: string;
  clearHistoryTooltip: string;
  logoutTooltip: string;
  flashName: string;
  flashDesc: string;
  proName: string;
  proDesc: string;
  liteName: string;
  liteDesc: string;
  speed: string;
  intelligence: string;
  efficiency: string;
  exportChat: string;
  exportTooltip: string;
  contacts: string;
  aboutUs: string;
  attachFiles: string;
  removeFile: string;
}

export const translations: Record<Language, Translations> = {
  en: {
    appName: "Search AI Assistant",
    signInTitle: "Search AI Assistant",
    signInDesc: "Sign in to save your conversations and access deep reasoning with real-time web search.",
    continueWithGoogle: "Continue with Google",
    newChat: "New Chat",
    history: "History",
    settings: "Settings",
    logout: "Log Out",
    thinking: "Thinking...",
    placeholder: "Ask anything...",
    models: "Models",
    thinkingLevel: "Thinking Level",
    helpful: "Helpful",
    notHelpful: "Not helpful",
    clearHistory: "Clear History",
    close: "Close",
    delete: "Delete",
    openingPopup: "Opening Popup...",
    noSessions: "No conversations yet",
    low: "Low",
    high: "High",
    networkError: "Network error. Please check your connection or ensure the domain is authorized in Firebase console.",
    theme: "Theme",
    light: "Light",
    dark: "Dark",
    highContrast: "High Contrast",
    send: "Send Message",
    voiceInput: "Voice Input",
    copy: "Copy",
    menu: "Menu",
    user: "User",
    ai: "AI",
    newChatTooltip: "Start a new conversation",
    historyTooltip: "View past conversations",
    settingsTooltip: "Customize your experience",
    clearHistoryTooltip: "Clear current chat",
    logoutTooltip: "Sign out of your account",
    flashName: "Gemini 3 Flash",
    flashDesc: "Fast & efficient for everyday tasks",
    proName: "Gemini 3.1 Pro",
    proDesc: "Best for complex reasoning and deep analysis",
    liteName: "Gemini 3.1 Flash Lite",
    liteDesc: "Quick responses with minimal latency",
    speed: "Speed",
    intelligence: "Intelligence",
    efficiency: "Efficiency",
    exportChat: "Export Chat",
    exportTooltip: "Download conversation as text",
    contacts: "Contacts",
    aboutUs: "About Us",
    attachFiles: "Attach Files",
    removeFile: "Remove File"
  },
  am: {
    appName: "የፍለጋ AI ረዳት",
    signInTitle: "የፍለጋ AI ረዳት",
    signInDesc: "ንግግሮችዎን ለማስቀመጥ እና በእውነተኛ ጊዜ የድር ፍለጋ ጥልቅ አስተሳሰብን ለማግኘት ይግቡ።",
    continueWithGoogle: "በGoogle ይቀጥሉ",
    newChat: "አዲስ ውይይት",
    history: "ታሪክ",
    settings: "ቅንብሮች",
    logout: "ውጣ",
    thinking: "በማሰብ ላይ...",
    placeholder: "ማንኛውንም ይጠይቁ...",
    models: "ሞዴሎች",
    thinkingLevel: "የአስተሳሰብ ደረጃ",
    helpful: "ጠቃሚ",
    notHelpful: "ጠቃሚ አይደለም",
    clearHistory: "ታሪክን አጽዳ",
    close: "ዝጋ",
    delete: "ሰርዝ",
    openingPopup: "መስኮት በመክፈት ላይ...",
    noSessions: "እስካሁን ምንም ውይይቶች የሉም",
    low: "ዝቅተኛ",
    high: "ከፍተኛ",
    networkError: "የአውታረ መረብ ስህተት። እባክዎ ግንኙነትዎን ያረጋግጡ ወይም ጎራው በFirebase ኮንሶል ውስጥ የተፈቀደ መሆኑን ያረጋግጡ።",
    theme: "ገጽታ",
    light: "ብርሃን",
    dark: "ጨለማ",
    highContrast: "ከፍተኛ ንጽጽር",
    send: "መልዕክት ላክ",
    voiceInput: "የድምፅ ግብዓት",
    copy: "ቅዳ",
    menu: "ሜኑ",
    user: "ተጠቃሚ",
    ai: "AI",
    newChatTooltip: "አዲስ ውይይት ጀምር",
    historyTooltip: "ያለፉ ውይይቶችን ተመልከት",
    settingsTooltip: "ልምድዎን ያብጁ",
    clearHistoryTooltip: "የአሁኑን ውይይት አጽዳ",
    logoutTooltip: "ከመለያዎ ይውጡ",
    flashName: "Gemini 3 Flash",
    flashDesc: "ለዕለት ተዕለት ተግባራት ፈጣን እና ቀልጣፋ",
    proName: "Gemini 3.1 Pro",
    proDesc: "ለጥልቅ አስተሳሰብ እና ትንተና ምርጥ",
    liteName: "Gemini 3.1 Flash Lite",
    liteDesc: "ፈጣን ምላሾች በትንሽ መዘግየት",
    speed: "ፍጥነት",
    intelligence: "ብልህነት",
    efficiency: "ውጤታማነት",
    exportChat: "ውይይት ላክ",
    exportTooltip: "ውይይቱን እንደ ጽሑፍ ያውርዱ",
    contacts: "እውቂያዎች",
    aboutUs: "ስለ እኛ",
    attachFiles: "ፋይሎችን አያይዝ",
    removeFile: "ፋይሉን አስወግድ"
  },
  aa: {
    appName: "Search AI Assistant",
    signInTitle: "Search AI Assistant",
    signInDesc: "Sini gabaatitte xabaatuh kee dumaa gabaatitte xabaatuh kee dumaa gabaatitte xabaatuh kee dumaa.",
    continueWithGoogle: "Google-luk gexis",
    newChat: "Cuyxa xaba",
    history: "Taarik",
    settings: "Mabloti",
    logout: "Yaw",
    thinking: "Milaadi...",
    placeholder: "Esser...",
    models: "Moodel",
    thinkingLevel: "Milaadi daraza",
    helpful: "Macu",
    notHelpful: "Uma",
    clearHistory: "Taarik fagey",
    close: "Fak",
    delete: "Fagey",
    openingPopup: "Fakak yan...",
    noSessions: "Xaba mayan",
    low: "Dagga",
    high: "Fayxa",
    networkError: "Network error. Please check your connection or ensure the domain is authorized in Firebase console.",
    theme: "Mabloti",
    light: "Ifa",
    dark: "Dumaa",
    highContrast: "High Contrast",
    send: "Send Message",
    voiceInput: "Voice Input",
    copy: "Copy",
    menu: "Menu",
    user: "User",
    ai: "AI",
    newChatTooltip: "Start a new conversation",
    historyTooltip: "View past conversations",
    settingsTooltip: "Customize your experience",
    clearHistoryTooltip: "Clear current chat",
    logoutTooltip: "Sign out of your account",
    flashName: "Gemini 3 Flash",
    flashDesc: "Fast & efficient for everyday tasks",
    proName: "Gemini 3.1 Pro",
    proDesc: "Best for complex reasoning and deep analysis",
    liteName: "Gemini 3.1 Flash Lite",
    liteDesc: "Quick responses with minimal latency",
    speed: "Speed",
    intelligence: "Intelligence",
    efficiency: "Efficiency",
    exportChat: "Export Chat",
    exportTooltip: "Download conversation as text",
    contacts: "Contacts",
    aboutUs: "About Us",
    attachFiles: "Attach Files",
    removeFile: "Remove File"
  },
  om: {
    appName: "Search AI Assistant",
    signInTitle: "Search AI Assistant",
    signInDesc: "Mari'annoo keessan olkaawuufi qorannoo gadi fageenyaa qabu argachuuf seenun galmaa'aa.",
    continueWithGoogle: "Google'n itti fufi",
    newChat: "Haasawa Haaraa",
    history: "Seenaa",
    settings: "Sajoo",
    logout: "Ba'i",
    thinking: "Yaadaa jira...",
    placeholder: "Waan barbaadde gaafadhu...",
    models: "Moodeloota",
    thinkingLevel: "Sadarkaa Yaadaa",
    helpful: "Gargaaraa",
    notHelpful: "Gargaaraa miti",
    clearHistory: "Seenaa Haqi",
    close: "Cufi",
    delete: "Haqi",
    openingPopup: "Banamaa jira...",
    noSessions: "Haasawaan hin jiru",
    low: "Gadi aanaa",
    high: "Olaanaa",
    networkError: "Network error. Please check your connection or ensure the domain is authorized in Firebase console.",
    theme: "Bifa",
    light: "Iftuu",
    dark: "Dukkana",
    highContrast: "High Contrast",
    send: "Send Message",
    voiceInput: "Voice Input",
    copy: "Copy",
    menu: "Menu",
    user: "User",
    ai: "AI",
    newChatTooltip: "Start a new conversation",
    historyTooltip: "View past conversations",
    settingsTooltip: "Customize your experience",
    clearHistoryTooltip: "Clear current chat",
    logoutTooltip: "Sign out of your account",
    flashName: "Gemini 3 Flash",
    flashDesc: "Hojiiwwan guyyaa guyyaaf saffisaa fi gahumsa qabu",
    proName: "Gemini 3.1 Pro",
    proDesc: "Yaada gadi fageenyaa fi xiinxalaaf hunda caala",
    liteName: "Gemini 3.1 Flash Lite",
    liteDesc: "Saffisaan deebii kennuuf kan filatamu",
    speed: "Saffisa",
    intelligence: "Hubannoo",
    efficiency: "Gahumsa",
    exportChat: "Mari'annoo Ergi",
    exportTooltip: "Mari'annoo akka barruutti buufadhu",
    contacts: "Quunnamtii",
    aboutUs: "Waa'ee Keenya",
    attachFiles: "Faayiloota Itti Aansaa",
    removeFile: "Faayila Haqaa"
  }
};
