import { AlertTriangle, ArrowRight, Globe, PhoneCall, Send } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { apiFetch } from '../lib/api.ts';
import { useNavigate } from '../lib/router.ts';
import type { AssistantLanguage, AssistantMessage } from '../types.ts';

const LANG_OPTIONS: Array<{ code: AssistantLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
];

const QUICK_PROMPTS: Record<AssistantLanguage, string[]> = {
  en: [
    'What should I do if someone is following me?',
    'How does Silent SOS and escalation work?',
    'How do I use the Fake Call generator?',
    'How are Safe Routes evaluated?',
    'How does the Evidence Vault protect my privacy?',
    'Official emergency helpline numbers',
  ],
  kn: [
    'ಯಾರಾದರೂ ನನ್ನನ್ನು ಹಿಂಬಾಲಿಸುತ್ತಿದ್ದರೆ ನಾನು ಏನು ಮಾಡಬೇಕು?',
    'SafeHer SOS ಮತ್ತು ತುರ್ತು ಸಂಪರ್ಕಗಳನ್ನು ಹೇಗೆ ಬಳಸುವುದು?',
    'ಒಂಟಿಯಾಗಿ ಪ್ರಯಾಣಿಸುವಾಗ ಸುರಕ್ಷತಾ ಸಲಹೆಗಳು',
    'ಭಾರತದ ತುರ್ತು ಸಹಾಯವಾಣಿ ಸಂಖ್ಯೆಗಳು ಯಾವುವು?',
  ],
  hi: [
    'अगर कोई मेरा पीछा कर रहा हो तो मुझे क्या करना चाहिए?',
    'SafeHer में Silent SOS कैसे काम करता है?',
    'अकेले यात्रा करते समय सुरक्षा के टिप्स क्या हैं?',
    'भारत के आपातकालीन हेल्पलाइन नंबर क्या हैं?',
  ],
};

const WELCOME_COPY: Record<AssistantLanguage, string> = {
  en: 'Hello, I am the SafeHer Safety Assistant. Choose English, Kannada, or Hindi above for safety guidance and feature instructions. In immediate danger, press SOS or dial 112 right away.',
  kn: 'ನಮಸ್ಕಾರ, ನಾನು SafeHer ಸುರಕ್ಷತಾ ಸಹಾಯಕಿ. ಕನ್ನಡ, ಇಂಗ್ಲಿಷ್ ಅಥವಾ ಹಿಂದಿಯಲ್ಲಿ ಸುರಕ್ಷತಾ ಮಾರ್ಗದರ್ಶನ ಪಡೆಯಿರಿ. ತಕ್ಷಣದ ಅಪಾಯದಲ್ಲಿದ್ದರೆ SOS ಒತ್ತಿರಿ ಅಥವಾ 112 ಗೆ ಕರೆ ಮಾಡಿ.',
  hi: 'नमस्ते, मैं SafeHer सुरक्षा सहायक हूँ। हिंदी, अंग्रेज़ी या कन्नड़ में सुरक्षा मार्गदर्शन पाएँ। तत्काल खतरे में तुरंत SOS दबाएँ या 112 पर कॉल करें।',
};

export function AssistantPage() {
  const nav = useNavigate();
  const [language, setLanguage] = useState<AssistantLanguage>('en');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      language: 'en',
      content: WELCOME_COPY.en,
      urgency: 'normal',
      suggestedPage: { label: 'Open SOS Emergency', route: '/app/sos' },
      source: 'rule_based',
      createdAt: new Date().toISOString(),
    },
  ]);

  function changeLanguage(next: AssistantLanguage) {
    setLanguage(next);
    setMessages((prev) => [
      ...prev,
      {
        id: `lang_${Date.now()}`,
        role: 'assistant',
        language: next,
        content: WELCOME_COPY[next],
        urgency: 'normal',
        suggestedPage: { label: 'Open SOS Emergency', route: '/app/sos' },
        source: 'rule_based',
        createdAt: new Date().toISOString(),
      },
    ]);
  }

  async function sendQuestion(text: string) {
    const cleaned = text.trim();
    if (!cleaned || loading) return;
    setError('');
    setInput('');
    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      language,
      content: cleaned,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const res = await apiFetch<{
        reply: {
          content: string;
          language: AssistantLanguage;
          urgency: 'normal' | 'high';
          intent: string;
          suggestedPage: { label: string; route: string } | null;
          source: 'rule_based' | 'gemini_ai';
        };
      }>('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message: cleaned, language }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          language: res.reply.language,
          content: res.reply.content,
          urgency: res.reply.urgency,
          intent: res.reply.intent,
          suggestedPage: res.reply.suggestedPage,
          source: res.reply.source,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch guidance right now.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendQuestion(input);
  }

  return (
    <AppShell title="AI Safety Assistant" breadcrumb="SafeHer / Multilingual Guidance">
      {/* Persistent Emergency Shortcut */}
      <div className="mb-5 bg-[#17152B] text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs sm:text-sm text-white/85">
          <strong>Emergency Disclaimer:</strong> This assistant cannot contact police or dispatch rescue services. For urgent danger, act immediately:
        </p>
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href="tel:112"
            className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <PhoneCall size={14} /> Dial 112
          </a>
          <button
            type="button"
            onClick={() => nav('/app/sos')}
            className="px-3.5 py-2 rounded-lg bg-[#E53935] hover:bg-[#C62828] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <AlertTriangle size={14} /> Open SOS
          </button>
        </div>
      </div>

      {/* Language Selector */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E5E2F0] rounded-lg">
          <span className="px-2 text-[#645E80]">
            <Globe size={15} />
          </span>
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => changeLanguage(opt.code)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                language === opt.code ? 'bg-[#6C3CE9] text-white' : 'text-[#4A4665] hover:text-[#17152B]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-[#645E80]">Multilingual danger triage active</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-[#E5E2F0] rounded-xl flex flex-col h-[540px]">
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-[#6C3CE9] text-white'
                      : m.urgency === 'high'
                        ? 'bg-red-50 border border-red-200 text-[#7F1D1D]'
                        : 'bg-[#F7F5FC] border border-[#E5E2F0] text-[#17152B]'
                  }`}
                >
                  {m.content}
                  {m.role === 'assistant' && m.suggestedPage && (
                    <div className="mt-3 pt-2.5 border-t border-black/10 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => nav(m.suggestedPage!.route)}
                        className="text-xs font-semibold text-[#6C3CE9] inline-flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        {m.suggestedPage.label}
                        <ArrowRight size={12} />
                      </button>
                      <span className="text-[11px] text-[#645E80]">
                        {m.source === 'gemini_ai' ? 'AI guidance' : 'Reviewed safety rule'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && <div className="text-xs text-[#645E80]">Preparing safety guidance...</div>}
          </div>

          {error && (
            <div className="mx-6 mb-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-4 border-t border-[#E5E2F0] flex items-center gap-2.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === 'kn'
                  ? 'ನಿಮ್ಮ ಸುರಕ್ಷತಾ ಪ್ರಶ್ನೆಯನ್ನು ಟೈಪ್ ಮಾಡಿ...'
                  : language === 'hi'
                    ? 'अपना सुरक्षा प्रश्न यहाँ लिखें...'
                    : 'Ask a personal safety or SafeHer question...'
              }
              className="flex-1 rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm focus:border-[#6C3CE9] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-4 py-2.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send size={15} />
              Send
            </button>
          </form>
        </div>

        <aside className="lg:col-span-4 bg-white border border-[#E5E2F0] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#17152B]">Quick Questions</h3>
          <div className="space-y-2">
            {QUICK_PROMPTS[language].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendQuestion(q)}
                className="w-full text-left px-3.5 py-2.5 rounded-lg border border-[#E5E2F0] hover:border-[#6C3CE9] hover:bg-[#F7F5FC] text-xs font-medium text-[#17152B] transition-colors cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
