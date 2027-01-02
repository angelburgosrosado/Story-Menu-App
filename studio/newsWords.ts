/** The words the app itself puts on news cards and under them, in the language of the cards */
interface NewsWords { made: string; from: string; checked: string; ai: string }
const WORDS: Record<string, NewsWords> = {
    en: { made: 'Made with Story.Menu', from: 'Where the facts come from', checked: 'Facts checked', ai: 'Drawing made with AI' },
    es: { made: 'Hecho con Story.Menu', from: 'De dónde salen los datos', checked: 'Datos comprobados', ai: 'Dibujo hecho con IA' },
    fr: { made: 'Créé avec Story.Menu', from: 'D’où viennent les faits', checked: 'Faits vérifiés', ai: 'Dessin créé avec l’IA' },
    de: { made: 'Gemacht mit Story.Menu', from: 'Woher die Fakten kommen', checked: 'Fakten geprüft', ai: 'Zeichnung mit KI erstellt' },
    it: { made: 'Creato con Story.Menu', from: 'Da dove vengono i fatti', checked: 'Fatti verificati', ai: 'Disegno creato con l’IA' },
    pt: { made: 'Feito com Story.Menu', from: 'De onde vêm os fatos', checked: 'Fatos verificados', ai: 'Desenho feito com IA' },
    nl: { made: 'Gemaakt met Story.Menu', from: 'Waar de feiten vandaan komen', checked: 'Feiten gecontroleerd', ai: 'Tekening gemaakt met AI' },
    pl: { made: 'Zrobione w Story.Menu', from: 'Skąd pochodzą fakty', checked: 'Fakty sprawdzone', ai: 'Rysunek stworzony przez AI' },
    uk: { made: 'Зроблено у Story.Menu', from: 'Звідки ці факти', checked: 'Факти перевірено', ai: 'Малюнок створено ШІ' },
    tr: { made: 'Story.Menu ile yapıldı', from: 'Bilgilerin kaynağı', checked: 'Bilgiler kontrol edildi', ai: 'Çizim yapay zekâ ile yapıldı' },
    ar: { made: 'صُنع باستخدام Story.Menu', from: 'مصادر المعلومات', checked: 'تم التحقق من المعلومات', ai: 'رسم بالذكاء الاصطناعي' },
    he: { made: 'נוצר עם Story.Menu', from: 'מאיפה העובדות', checked: 'העובדות נבדקו', ai: 'הציור נוצר בבינה מלאכותית' },
    hi: { made: 'Story.Menu से बनाया गया', from: 'तथ्य कहाँ से आए', checked: 'तथ्यों की जाँच', ai: 'चित्र AI से बना है' },
    ja: { made: 'Story.Menuで作成', from: '情報の出典', checked: '事実確認日', ai: 'イラストはAIで作成' },
    ko: { made: 'Story.Menu로 제작', from: '정보 출처', checked: '사실 확인', ai: 'AI로 만든 그림' },
    zh: { made: '由 Story.Menu 制作', from: '事实来源', checked: '事实核查', ai: '图画由 AI 生成' },
};
export const newsWords = (language: string): NewsWords => WORDS[language.slice(0, 2)] || WORDS.en;
export const checkedOn = (language: string, at: string): string => `${newsWords(language).checked}: ${new Date(at).toLocaleDateString(language.slice(0, 2) in WORDS ? language : 'en-US', { dateStyle: 'long' })}`;
