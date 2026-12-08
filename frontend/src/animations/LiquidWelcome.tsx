import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  Shield,
  Sparkles,
  Terminal,
} from "lucide-react";
import { t } from "../i18n/translations";
import type { GraphicsPreset } from "../types/ipc";

interface LiquidWelcomeProps {
  language: string;
  preset: GraphicsPreset;
  onSelectLanguage: (lang: string) => void;
  onSelectPreset: (preset: GraphicsPreset) => void;
  onFinish: () => void;
}

export function LiquidWelcome({
  language,
  preset,
  onSelectLanguage,
  onSelectPreset,
  onFinish,
}: LiquidWelcomeProps) {
  const [step, setStep] = useState(0);
  const [waveActive, setWaveActive] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setWaveActive(true), 220);
    return () => clearTimeout(id);
  }, []);

  const totalSteps = 4;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(6, 6, 10, 0.9)",
        backdropFilter: "blur(30px)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(115deg, transparent 25%, rgba(229,229,245,0.13) 48%, rgba(76,141,255,0.18) 52%, transparent 75%)",
          transform: waveActive ? "translateX(120%)" : "translateX(-120%)",
          transition: "transform 1.7s cubic-bezier(0.22, 1, 0.36, 1)",
          pointerEvents: "none",
        }}
      />

      <div
        className="glass-panel"
        style={{
          width: "min(680px, 92vw)",
          borderRadius: 24,
          padding: 32,
          display: "flex",
          flexDirection: "column",
          gap: 22,
          animation: "slideFadeUp 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {/* Stepper dots */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 6 }}>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                style={{
                  width: i === step ? 28 : 8,
                  height: 8,
                  borderRadius: 999,
                  background: i <= step ? "#4c8dff" : "rgba(200,200,220,0.2)",
                  transition: "all 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
            ))}
          </div>
          <button
            className="liquid-btn"
            onClick={onFinish}
            style={{ fontSize: 12, opacity: 0.75 }}
          >
            {t(language, "skipIntro")}
          </button>
        </div>

        {step === 0 && (
          <div style={{ textAlign: "center", padding: "12px 0", animation: "slideFadeUp 0.28s ease" }}>
            <div
              style={{
                width: 72,
                height: 72,
                margin: "0 auto 20px",
                borderRadius: 20,
                border: "1px solid rgba(229, 229, 245, 0.35)",
                background: "rgba(30, 32, 46, 0.75)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 30,
                fontWeight: 700,
                color: "#fff",
                boxShadow: "0 16px 40px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.2)",
              }}
            >
              &gt;_
            </div>
            <h1 style={{ fontSize: 24, letterSpacing: "0.14em", fontWeight: 700, color: "#fff" }}>
              {t(language, "welcomeTitle")}
            </h1>
            <p style={{ marginTop: 10, fontSize: 13.5, color: "var(--secondary-text)" }}>
              {t(language, "welcomeSubtitle")}
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 22 }}>
              <button
                className={`liquid-btn ${language === "ru" ? "active-nav" : ""}`}
                onClick={() => onSelectLanguage("ru")}
              >
                Русский
              </button>
              <button
                className={`liquid-btn ${language === "en" ? "active-nav" : ""}`}
                onClick={() => onSelectLanguage("en")}
              >
                English
              </button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, animation: "slideFadeUp 0.28s ease" }}>
            <h2 style={{ fontSize: 18, fontWeight: 600 }}>Архитектура и возможности</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {[
                {
                  icon: <Terminal size={18} color="#4c8dff" />,
                  title: "Rust ConPTY + CodeMirror 6",
                  desc: "Нативный Windows ConPTY, многострочный Smart Editor и Command Blocks.",
                },
                {
                  icon: <Bot size={18} color="#9d8cff" />,
                  title: "Obsidian AI Agent",
                  desc: "Совместимость с OpenAI API, Anthropic API, OpenRouter и локальной Ollama.",
                },
                {
                  icon: <Sparkles size={18} color="#5cd6c9" />,
                  title: "Liquid Glass Engine",
                  desc: "WebGL 2 GLSL Aurora Flow, рефракция, хроматическая аберрация и 6 профилей.",
                },
                {
                  icon: <Shield size={18} color="#7be3a8" />,
                  title: "Obsidian Security",
                  desc: "Политика Custom по умолчанию, границы workspace и редактирование секретов.",
                },
              ].map((card) => (
                <div
                  key={card.title}
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    background: "rgba(16,16,24,0.75)",
                    border: "1px solid var(--glass-border)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  {card.icon}
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{card.title}</div>
                  <div style={{ fontSize: 12, color: "var(--secondary-text)" }}>{card.desc}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, animation: "slideFadeUp 0.28s ease" }}>
            <h2 style={{ fontSize: 18, fontWeight: 600 }}>Выберите профиль графики</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {(
                [
                  ["obsidian_ultra", "Obsidian Ultra", "Максимум Liquid Glass и Aurora Flow"],
                  ["balanced", "Balanced", "Баланс качества и нагрузки"],
                  ["gaming_mode", "Gaming Mode", "Минимум нагрузки на GPU во время игр"],
                  ["eco_mode", "Eco Mode", "Максимальная экономия батареи"],
                ] as [GraphicsPreset, string, string][]
              ).map(([id, title, desc]) => (
                <button
                  key={id}
                  className={`liquid-btn ${preset === id ? "active-nav" : ""}`}
                  onClick={() => onSelectPreset(id)}
                  style={{ flexDirection: "column", alignItems: "flex-start", padding: 14, textAlign: "left" }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                    <Cpu size={14} /> {title}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--secondary-text)" }}>{desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ textAlign: "center", padding: "14px 0", animation: "slideFadeUp 0.28s ease" }}>
            <CheckCircle2 size={46} color="#7be3a8" style={{ marginBottom: 12 }} />
            <h2 style={{ fontSize: 20, fontWeight: 600 }}>Всё готово к запуску</h2>
            <p style={{ marginTop: 8, fontSize: 13.5, color: "var(--secondary-text)" }}>
              Все параметры можно изменить в любое время через окно настроек.
            </p>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
          <button
            className="liquid-btn"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            style={{ opacity: step === 0 ? 0.35 : 1 }}
          >
            <ArrowLeft size={14} /> Назад
          </button>

          {step < totalSteps - 1 ? (
            <button
              className="liquid-btn active-nav"
              onClick={() => setStep((s) => s + 1)}
              style={{ padding: "8px 18px" }}
            >
              Далее <ArrowRight size={14} />
            </button>
          ) : (
            <button
              className="liquid-btn active-nav"
              onClick={onFinish}
              style={{ padding: "8px 20px" }}
            >
              {t(language, "enterWorkspace")} <ArrowRight size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
