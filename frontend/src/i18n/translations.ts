export type Lang = "ru" | "en";

export const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  ru: {
    welcomeTitle: "ДОБРО ПОЖАЛОВАТЬ В LIQUIDTERM",
    welcomeSubtitle: "OBSIDIAN EDITION — За гранью терминала",
    skipIntro: "Пропустить",
    enterWorkspace: "Войти в LiquidTerm",
    newTab: "Новая вкладка",
    files: "Файлы",
    agent: "AI Агент",
    dashboard: "Команды",
    system: "Система",
    network: "Сеть",
    settings: "Настройки",
    performancePreset: "Профиль производительности",
    language: "Язык интерфейса",
  },
  en: {
    welcomeTitle: "WELCOME TO LIQUIDTERM",
    welcomeSubtitle: "OBSIDIAN EDITION — Beyond the Terminal",
    skipIntro: "Skip",
    enterWorkspace: "Enter LiquidTerm",
    newTab: "New Tab",
    files: "Files",
    agent: "AI Agent",
    dashboard: "Commands",
    system: "System",
    network: "Network",
    settings: "Settings",
    performancePreset: "Performance Profile",
    language: "Interface Language",
  },
};

export function t(lang: string, key: string): string {
  const dict = lang === "en" ? TRANSLATIONS.en : TRANSLATIONS.ru;
  return dict[key] ?? key;
}
