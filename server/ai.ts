import { GoogleGenAI } from '@google/genai';
import type { AssistantLanguage } from '../src/types.ts';

export interface SafetyAssistantResult {
  content: string;
  urgency: 'normal' | 'high';
  intent: string;
  language: AssistantLanguage;
  suggestedPage: { label: string; route: string } | null;
  source: 'rule_based' | 'gemini_ai';
}

const IMMEDIATE_DANGER_REGEX =
  /\b(help me|follow(ing|ed)|stalk(ing|er)?|danger|unsafe now|scared|attack|threat|emergency|bachao|madad|kidnap|chasing|hurt me|right now|trapped|sos)\b|ಸಹಾಯ|ಕಾಪಾಡಿ|ಅಪಾಯ|ತುರ್ತು|ಹಿಂಬಾಲಿಸ|ಬಚಾವ್|मदद|बचाओ|खतरा|पीछा|आपातकाल|असुरक्षित/i;

const URGENT_REPLIES: Record<AssistantLanguage, string> = {
  en: 'If you are in immediate danger, do not wait for chat responses:\n\n1. Press the red SOS button immediately or dial 112 (India National Emergency Helpline).\n2. Move straight into a well-lit, populated venue such as an open shop, hospital, metro gate, or security booth.\n3. Share your active SafeHer SOS link with a trusted guardian.\n\nSafeHer cannot dispatch police directly—always call 112 or 1091 for urgent emergency response.',
  kn: 'ನೀವು ತಕ್ಷಣದ ಅಪಾಯದಲ್ಲಿದ್ದರೆ ಚಾಟ್ ಉತ್ತರಕ್ಕಾಗಿ ಕಾಯಬೇಡಿ:\n\n1. ತಕ್ಷಣ ಕೆಂಪು SOS ಬಟನ್ ಒತ್ತಿರಿ ಅಥವಾ 112 (ರಾಷ್ಟ್ರೀಯ ತುರ್ತು ಸಹಾಯವಾಣಿ) ಗೆ ಕರೆ ಮಾಡಿ.\n2. ತೆರೆದ ಅಂಗಡಿ, ಆಸ್ಪತ್ರೆ, ಮೆಟ್ರೋ ಗೇಟ್ ಅಥವಾ ಭದ್ರತಾ ಕೇಂದ್ರದಂತಹ ಬೆಳಕಿರುವ ಜನಸಂದಣಿಯ ಸ್ಥಳಕ್ಕೆ ತೆರಳಿ.\n3. ನಿಮ್ಮ SafeHer SOS ಲಿಂಕ್ ಅನ್ನು ನಂಬಿಕಸ್ತ ಕುಟುಂಬ ಸದಸ್ಯರೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಿ.\n\nSafeHer ನೇರವಾಗಿ ಪೊಲೀಸರನ್ನು ಕಳುಹಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ—ತುರ್ತು ಸಹಾಯಕ್ಕಾಗಿ 112 ಅಥವಾ 1091 ಗೆ ಕರೆ ಮಾಡಿ.',
  hi: 'यदि आप तत्काल खतरे में हैं, तो चैट के उत्तर का इंतजार न करें:\n\n1. तुरंत लाल SOS बटन दबाएँ या 112 (राष्ट्रीय आपातकालीन हेल्पलाइन) पर कॉल करें।\n2. खुली दुकान, अस्पताल, मेट्रो स्टेशन या सुरक्षा बूथ जैसे रोशनी वाले और भीड़ वाले स्थान पर जाएँ।\n3. अपना सक्रिय SafeHer SOS लिंक किसी विश्वसनीय अभिभावक के साथ साझा करें।\n\nSafeHer सीधे पुलिस नहीं भेज सकता—तुरंत सहायता के लिए 112 या 1091 पर कॉल करें।',
};

const QUICK_FALLBACK: Record<AssistantLanguage, string> = {
  en: 'I can help with personal safety guidance, Safe Routes, Fake Call, Journey Guardian, Evidence Vault, and SOS setup. For urgent danger, press SOS or dial 112 directly.',
  kn: 'ವೈಯಕ್ತಿಕ ಸುರಕ್ಷತೆ, ಸುರಕ್ಷಿತ ಮಾರ್ಗಗಳು (Safe Routes), ಫೇಕ್ ಕಾಲ್, ಜರ್ನಿ ಗಾರ್ಡಿಯನ್, ಸಾಕ್ಷ್ಯ ವಾಲ್ಟ್ ಮತ್ತು SOS ಬಳಕೆಯ ಬಗ್ಗೆ ನಾನು ಮಾರ್ಗದರ್ಶನ ನೀಡಬಲ್ಲೆ. ತುರ್ತು ಅಪಾಯದಲ್ಲಿ ತಕ್ಷಣ 112 ಗೆ ಕರೆ ಮಾಡಿ.',
  hi: 'मैं व्यक्तिगत सुरक्षा, सेफ रूट्स, फेक कॉल, जर्नी गार्जियन, एविडेंस वॉल्ट और SOS सेटअप में आपकी सहायता कर सकती हूँ। किसी भी तत्काल खतरे में सीधे 112 पर कॉल करें।',
};

const LANGUAGE_NAMES: Record<AssistantLanguage, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  hi: 'Hindi (हिन्दी)',
};

const ENGLISH_RULES: Array<{
  intent: string;
  patterns: RegExp[];
  content: string;
  suggestedPage: { label: string; route: string } | null;
}> = [
  {
    intent: 'how_to_sos',
    patterns: [/how.*sos/i, /activate sos/i, /silent.*sos/i, /discreet/i, /escalat/i],
    content:
      'To activate SOS in SafeHer:\n\n1. Open SOS Emergency (or use Silent / Discreet Mode if you need a calm everyday screen).\n2. SafeHer uses a cancelable countdown to avoid accidental triggers, with an instant activation button.\n3. Multi-level escalation notifies your Priority 1 guardian first, then lets you escalate to Tier 2 and all remaining contacts if unacknowledged.\n4. Always dial 112 directly for official emergency dispatch.',
    suggestedPage: { label: 'Open SOS Emergency', route: '/app/sos' },
  },
  {
    intent: 'fake_call',
    patterns: [/fake call/i, /pretend call/i, /excuse.*leave/i],
    content:
      'The Smart Fake Call Generator helps you create a polite excuse to step away from an uncomfortable situation. Choose a caller name (like Mom or Office Manager), set a delay (Instant to 60 seconds), and answer the simulated incoming call screen with live timer and offline ringtone.',
    suggestedPage: { label: 'Open Fake Call', route: '/app/fake-call' },
  },
  {
    intent: 'safe_routes',
    patterns: [/safe route/i, /route/i, /direction/i, /which way/i],
    content:
      'AI-Assisted Safe Routes compares available OpenStreetMap driving/walking routes by distance, travel time, nearby police/hospitals, and recent moderated community reports. Recommendations are based on incomplete data and never guarantee a route is safe—stay alert and share your journey.',
    suggestedPage: { label: 'Compare Safe Routes', route: '/app/safe-routes' },
  },
  {
    intent: 'vault',
    patterns: [/vault/i, /evidence/i, /record audio/i, /photo evidence/i],
    content:
      'The Emergency Evidence Vault lets you voluntarily save audio recordings (with explicit Start/Stop controls), photos, or documents with timestamps and optional GPS coordinates. Storage is strictly private to your account—no covert recording ever happens.',
    suggestedPage: { label: 'Open Evidence Vault', route: '/app/vault' },
  },
  {
    intent: 'share_location',
    patterns: [/share.*location/i, /gps/i, /live.*track/i, /heatmap/i],
    content:
      'SafeHer uses the Browser Geolocation API and OpenStreetMap (Leaflet) to show your coordinates and community danger heatmap. Remember that browsers pause background GPS when a tab is closed, and community reports show approximate areas rather than confirmed crime statistics.',
    suggestedPage: { label: 'Open Danger Heatmap', route: '/app/community-map' },
  },
  {
    intent: 'helplines',
    patterns: [/helpline/i, /police number/i, /112/i, /181/i, /1091/i, /ambulance/i],
    content:
      'Official India Emergency Numbers:\n\n• 112 — National Emergency Response (Police / Fire / Ambulance)\n• 181 — 24x7 Women Helpline\n• 1091 — Women Police Helpline\n• 108 / 102 — Emergency Ambulance\n• 1930 — Cyber Crime Helpline',
    suggestedPage: { label: 'Nearby Services', route: '/app/nearby' },
  },
];

export async function runSafetyAssistant(
  question: string,
  language: AssistantLanguage = 'en',
): Promise<SafetyAssistantResult> {
  const safeLang: AssistantLanguage = language === 'kn' || language === 'hi' ? language : 'en';

  // Always prioritise immediate danger across English, Kannada, and Hindi
  if (IMMEDIATE_DANGER_REGEX.test(question)) {
    return {
      content: URGENT_REPLIES[safeLang],
      urgency: 'high',
      intent: 'immediate_danger',
      language: safeLang,
      suggestedPage: { label: 'Open SOS Emergency', route: '/app/sos' },
      source: 'rule_based',
    };
  }

  // Exact high-confidence rule match for English workflow questions
  if (safeLang === 'en') {
    for (const rule of ENGLISH_RULES) {
      if (rule.patterns.some((p) => p.test(question))) {
        return {
          content: rule.content,
          urgency: 'normal',
          intent: rule.intent,
          language: 'en',
          suggestedPage: rule.suggestedPage,
          source: 'rule_based',
        };
      }
    }
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: question,
      system_instruction: `You are the SafeHer personal safety guidance assistant. Respond clearly and calmly in ${LANGUAGE_NAMES[safeLang]}. Keep responses concise (under 140 words) and practical for women commuters and students in India (helpline 112, women helpline 181, police women helpline 1091). Never claim you can dispatch police or guarantee complete safety. Mention relevant SafeHer features when helpful (Silent SOS, Smart Escalation, Fake Call, Journey Guardian, Safe Routes, Danger Heatmap, Evidence Vault, Nearby Emergency Services).`,
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      throw new Error('The AI service returned an empty response. Please try again.');
    }

    return {
      content: text,
      urgency: 'normal',
      intent: 'general_safety_ai',
      language: safeLang,
      suggestedPage: { label: 'Safety Guidelines', route: '/app/guidelines' },
      source: 'gemini_ai',
    };
  }

  return {
    content: QUICK_FALLBACK[safeLang],
    urgency: 'normal',
    intent: 'fallback_help',
    language: safeLang,
    suggestedPage: { label: 'Safety Guidelines', route: '/app/guidelines' },
    source: 'rule_based',
  };
}
