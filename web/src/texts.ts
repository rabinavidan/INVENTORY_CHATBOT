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
  limit: "Today's questions are used up. Try again tomorrow.",
  password: 'Family password',
  signIn: 'Sign in',
  wrongPassword: 'Wrong password.',
  locked: 'Too many wrong passwords. Try again in an hour.',
  unreachable: "I can't reach the closet right now.",
  update: 'Update list',
  back: 'Back',
  updateHelp: 'Choose the CSV file. It replaces the whole list.',
  file: 'CSV file',
  replace: 'Replace the list',
  replacing: 'Replacing…',
  replaced: (count: number) => `Done. The list now has ${count} items.`,
  notReplaced: 'Nothing was changed.',
};

export type Texts = typeof en;

const he: Texts = {
  title: 'הארון של הילדים',
  newChat: 'שיחה חדשה',
  welcome: 'אפשר לשאול אותי מה יש בארון של הילדים.',
  examples: ['מה יש לנו לגשם?', 'איפה המעילים לחורף?', 'אילו נעליים יש לנו?'],
  question: 'השאלה שלך',
  send: 'שליחה',
  thinking: 'מחפש…',
  failed: 'לא הצלחתי לענות.',
  retry: 'לנסות שוב',
  limit: 'השאלות להיום נגמרו. אפשר לנסות שוב מחר.',
  password: 'סיסמה משפחתית',
  signIn: 'כניסה',
  wrongPassword: 'סיסמה שגויה.',
  locked: 'יותר מדי סיסמאות שגויות. אפשר לנסות שוב בעוד שעה.',
  unreachable: 'אין כרגע חיבור לארון.',
  update: 'עדכון הרשימה',
  back: 'חזרה',
  updateHelp: 'צריך לבחור קובץ CSV. הוא מחליף את כל הרשימה.',
  file: 'קובץ CSV',
  replace: 'החלפת הרשימה',
  replacing: 'מחליף…',
  replaced: (count: number) => `הרשימה עודכנה. מספר הפריטים: ${count}.`,
  notReplaced: 'שום דבר לא השתנה.',
};

/** Hebrew when the phone is in Hebrew, English otherwise. */
export function textsFor(language: string) {
  return language.startsWith('he')
    ? { lang: 'he', dir: 'rtl' as const, texts: he }
    : { lang: 'en', dir: 'ltr' as const, texts: en };
}
