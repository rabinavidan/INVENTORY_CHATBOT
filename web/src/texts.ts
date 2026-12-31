const en = {
  title: "Kids' closet",
  newChat: 'New chat',
  welcome: "Ask me what's in the kids' closet.",
  examples: ['What do we have for rain?', 'Where are the winter coats?', 'Which shoes do we have?'],
  question: 'Your question',
  send: 'Send',
  thinking: 'Looking…',
  failed: "I couldn't answer that.",
  retry: 'Try again',
};

const he: typeof en = {
  title: 'הארון של הילדים',
  newChat: 'שיחה חדשה',
  welcome: 'אפשר לשאול אותי מה יש בארון של הילדים.',
  examples: ['מה יש לנו לגשם?', 'איפה המעילים לחורף?', 'אילו נעליים יש לנו?'],
  question: 'השאלה שלך',
  send: 'שליחה',
  thinking: 'מחפש…',
  failed: 'לא הצלחתי לענות.',
  retry: 'לנסות שוב',
};

/** Hebrew when the phone is in Hebrew, English otherwise. */
export function textsFor(language: string) {
  return language.startsWith('he')
    ? { lang: 'he', dir: 'rtl' as const, texts: he }
    : { lang: 'en', dir: 'ltr' as const, texts: en };
}
