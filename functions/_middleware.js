// Translated link previews.
//
// Messengers (WhatsApp, Telegram, ...) build link previews by
// fetching the shared URL and reading the Open Graph tags from the
// HTML — the site's JavaScript never runs for them. So the preview
// title/description are rewritten here, at the edge, from the
// ?lang= in the shared link (see TranslationContext: copying a link
// carries the sender's language, e.g. ?lang=ru, ?lang=Che for
// Chechen, ?lang=Ing for Ingush, standard abbreviations otherwise).
// A link without ?lang= keeps the English preview in index.html.
//
// Preview text is interface copy, not scripture, so it follows the
// site's rule for interface text. Languages without an entry below
// (or an unknown code) fall back to English.

const ALIASES = { che: 'ce', ing: 'inh' };

const PREVIEWS = {
  sq: ['Lofi Kurani', 'Lexo dhe dëgjo Kuranin e Shenjtë dhe hadithet në një mjedis të rehatshëm!'],
  bs: ['Lofi Kur’an', 'Čitaj i slušaj Časni Kur’an i hadise u ugodnom okruženju!'],
  bg: ['Lofi Коран', 'Четете и слушайте Свещения Коран и хадисите в уютна обстановка!'],
  cs: ['Lofi Korán', 'Čtěte a poslouchejte Svatý Korán a hadísy v pohodlném prostředí!'],
  nl: ['Lofi Koran', 'Lees en luister naar de Heilige Koran en hadiths in een comfortabele omgeving!'],
  en: ['Lofi Quran', 'Read and listen to the Holy Quran and Hadiths in a comfortable environment!'],
  fi: ['Lofi Koraani', 'Lue ja kuuntele Pyhää Koraania ja haditheja viihtyisässä ympäristössä!'],
  fr: ['Lofi Coran', 'Lisez et écoutez le Saint Coran et les hadiths dans un environnement confortable !'],
  de: ['Lofi Koran', 'Lies und höre den Heiligen Koran und Hadithe in einer gemütlichen Umgebung!'],
  it: ['Lofi Corano', 'Leggi e ascolta il Sacro Corano e gli hadith in un ambiente confortevole!'],
  no: ['Lofi Koranen', 'Les og lytt til den hellige Koranen og hadither i et behagelig miljø!'],
  pl: ['Lofi Koran', 'Czytaj i słuchaj Świętego Koranu i hadisów w przyjemnym otoczeniu!'],
  pt: ['Lofi Alcorão', 'Leia e ouça o Sagrado Alcorão e os hadiths em um ambiente confortável!'],
  ro: ['Lofi Coran', 'Citește și ascultă Sfântul Coran și hadisurile într-un mediu confortabil!'],
  ru: ['Lofi Коран', 'Читайте и слушайте Священный Коран и хадисы в уютной обстановке!'],
  es: ['Lofi Corán', '¡Lee y escucha el Sagrado Corán y los hadices en un ambiente cómodo!'],
  sv: ['Lofi Koranen', 'Läs och lyssna på den heliga Koranen och hadither i en bekväm miljö!'],
  tr: ['Lofi Kur’an', 'Kutsal Kur’an’ı ve hadisleri rahat bir ortamda okuyun ve dinleyin!'],
  uk: ['Lofi Коран', 'Читайте та слухайте Священний Коран і хадиси в затишній обстановці!'],
  ce: ['Lofi Къуръан', 'Деша а ладогӀа а Сийлахьчу Къуръане а хьадисашка а паргӀатчу хьолехь!'],
  tt: ['Lofi Коръән', 'Изге Коръәнне һәм хәдисләрне уңайлы мохиттә укыгыз һәм тыңлагыз!'],
  inh: ['Lofi КъорӀа', 'Деша а ладувгӀа а Сийлахьча КъорӀаеи хьадисеи паргӀатача хьале!'],
  az: ['Lofi Quran', 'Müqəddəs Quranı və hədisləri rahat mühitdə oxuyun və dinləyin!'],
  bn: ['লোফি কুরআন', 'আরামদায়ক পরিবেশে পবিত্র কুরআন ও হাদিস পড়ুন এবং শুনুন!'],
  zh: ['Lofi 古兰经', '在舒适的环境中阅读和聆听神圣的古兰经和圣训！'],
  he: ['לופי קוראן', 'קראו והאזינו לקוראן הקדוש ולחדית׳ים בסביבה נוחה!'],
  hi: ['लोफ़ी क़ुरआन', 'आरामदायक माहौल में पवित्र क़ुरआन और हदीस पढ़ें और सुनें!'],
  id: ['Lofi Quran', 'Baca dan dengarkan Al-Quran Suci dan hadis dalam suasana yang nyaman!'],
  ja: ['Lofi クルアーン', '快適な環境で聖なるクルアーンとハディースを読み、聞きましょう！'],
  kk: ['Lofi Құран', 'Қасиетті Құран мен хадистерді жайлы ортада оқыңыз және тыңдаңыз!'],
  km: ['Lofi គម្ពីរកូរ៉ាន', 'អាន និងស្ដាប់គម្ពីរកូរ៉ានដ៏បរិសុទ្ធ និងហាឌីស ក្នុងបរិយាកាសដ៏មានផាសុកភាព!'],
  ko: ['Lofi 꾸란', '편안한 환경에서 성스러운 꾸란과 하디스를 읽고 들어보세요!'],
  ku: ['Lofi قورئان', 'قورئانی پیرۆز و فەرموودەکان لە ژینگەیەکی ئاسوودەدا بخوێنەرەوە و گوێیان لێ بگرە!'],
  ms: ['Lofi Quran', 'Baca dan dengar Al-Quran Suci dan hadis dalam suasana yang selesa!'],
  ne: ['लोफी कुरआन', 'आरामदायी वातावरणमा पवित्र कुरआन र हदीस पढ्नुहोस् र सुन्नुहोस्!'],
  ps: ['لوفي قرآن', 'سپېڅلی قرآن او حدیثونه په آرام چاپېریال کې ولولئ او واورئ!'],
  fa: ['لوفی قرآن', 'قرآن کریم و احادیث را در محیطی آرام بخوانید و گوش کنید!'],
  si: ['ලෝෆි කුර්ආනය', 'සුවපහසු පරිසරයක ශුද්ධ වූ කුර්ආනය සහ හදීස් කියවන්න සහ අසන්න!'],
  tl: ['Lofi Quran', 'Basahin at pakinggan ang Banal na Quran at mga Hadith sa isang komportableng kapaligiran!'],
  tg: ['Lofi Қуръон', 'Қуръони муқаддас ва ҳадисҳоро дар муҳити роҳат хонед ва гӯш кунед!'],
  ta: ['லோஃபி குர்ஆன்', 'வசதியான சூழலில் புனித குர்ஆனையும் ஹதீஸ்களையும் படித்து கேளுங்கள்!'],
  th: ['โลไฟ อัลกุรอาน', 'อ่านและฟังอัลกุรอานอันศักดิ์สิทธิ์และหะดีษในบรรยากาศที่สบาย!'],
  ur: ['لوفی قرآن', 'پرسکون ماحول میں قرآن پاک اور احادیث پڑھیں اور سنیں!'],
  ug: ['لوفى قۇرئان', 'مۇقەددەس قۇرئان ۋە ھەدىسلەرنى راھەت مۇھىتتا ئوقۇڭ ۋە ئاڭلاڭ!'],
  uz: ['Lofi Qur’on', 'Muqaddas Qur’on va hadislarni qulay muhitda o‘qing va tinglang!'],
  vi: ['Lofi Quran', 'Đọc và nghe Kinh Quran thiêng liêng và các Hadith trong một môi trường thoải mái!'],
  as: ['ল’ফি কোৰআন', 'আৰামদায়ক পৰিৱেশত পবিত্ৰ কোৰআন আৰু হাদিছ পঢ়ক আৰু শুনক!'],
  prs: ['لوفی قرآن', 'قرآن کریم و احادیث را در محیطی آرام بخوانید و گوش کنید!'],
  dv: ['ލޯފީ ޤުރުއާން', 'ފަސޭހަ މާހައުލެއްގައި މުޤައްދަސް ޤުރުއާނާއި ޙަދީޘްތައް ކިޔައި އަހާލާށެވެ!'],
  gu: ['લોફી કુરઆન', 'આરામદાયક વાતાવરણમાં પવિત્ર કુરઆન અને હદીસ વાંચો અને સાંભળો!'],
  kn: ['ಲೋಫಿ ಕುರಾನ್', 'ಆರಾಮದಾಯಕ ವಾತಾವರಣದಲ್ಲಿ ಪವಿತ್ರ ಕುರಾನ್ ಮತ್ತು ಹದೀಸ್‌ಗಳನ್ನು ಓದಿ ಮತ್ತು ಕೇಳಿ!'],
  ml: ['ലോഫി ഖുർആൻ', 'സുഖകരമായ അന്തരീക്ഷത്തിൽ വിശുദ്ധ ഖുർആനും ഹദീസുകളും വായിക്കുകയും കേൾക്കുകയും ചെയ്യുക!'],
  mrw: ['Lofi Qur’an', 'Batiya ago pamakin’ga ka ko Qur’an ago manga Hadith ko mapiya a darpa!'],
  mr: ['लोफी कुरआन', 'आरामदायी वातावरणात पवित्र कुरआन आणि हदीस वाचा आणि ऐका!'],
  sd: ['لوفي قرآن', 'آرامده ماحول ۾ قرآن پاڪ ۽ حديثون پڙهو ۽ ٻڌو!'],
  te: ['లోఫీ ఖురాన్', 'సౌకర్యవంతమైన వాతావరణంలో పవిత్ర ఖురాన్ మరియు హదీసులను చదవండి మరియు వినండి!'],
  am: ['ሎፊ ቁርአን', 'ቅዱስ ቁርአንን እና ሐዲሶችን በሚያምር አካባቢ ያንብቡ እና ያዳምጡ!'],
  zgh: ['Lofi ⵍⵇⵓⵔⴰⵏ', 'ⵖⵔ ⴷ ⵙⴼⵍⴷ ⵉ ⵍⵇⵓⵔⴰⵏ ⴷ ⵍⵃⴰⴷⵉⵜ ⴳ ⵓⵙⴰⵏⴰⵎ ⵉⵀⴰⵏⵏⴰⵏ!'],
  bm: ['Lofi Kurana', 'Kalan ani ka lamɛn Kurana senuma ani Hadisiw la yɔrɔ ɲuman na!'],
  lg: ['Lofi Quran', 'Soma era owulirize Quran Entukuvu n’Obuhadiisi mu mbeera ennungi!'],
  ha: ['Lofi Kur’ani', 'Karanta kuma ka saurari Kur’ani Mai Tsarki da Hadisai a cikin yanayi mai dadi!'],
  rw: ['Lofi Quran', 'Soma kandi wumve Quran Yera n’ama Hadith mu bidukikije byiza!'],
  om: ['Lofi Qur’aana', 'Qur’aana Qulqulluu fi Hadiisa naannoo mijataa keessatti dubbisiitii dhaggeeffadhu!'],
  so: ['Lofi Qur’aan', 'Akhri oo dhegeyso Qur’aanka Quduuska ah iyo Xadiisyada jawi raaxo leh!'],
  sw: ['Lofi Quran', 'Soma na usikilize Quran Tukufu na Hadithi katika mazingira mazuri!'],
  yo: ['Lofi Quran', 'Ka ki o si gbọ Quran Mimọ ati awọn Hadith ni agbegbe itura!'],
  // yuw (Yau): no reliable wording known — English preview kept.
};

export async function onRequest(context) {
  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return response;

  const url = new URL(context.request.url);
  const raw = (url.searchParams.get('lang') ?? url.searchParams.get('language') ?? '')
    .trim()
    .toLowerCase();
  const code = ALIASES[raw] ?? raw;
  const preview = PREVIEWS[code];
  if (!preview) return response;
  const [title, description] = preview;

  const setContent = (value) => ({
    element(el) {
      el.setAttribute('content', value);
    },
  });

  const rewritten = new HTMLRewriter()
    .on('html', {
      element(el) {
        el.setAttribute('lang', code);
      },
    })
    .on('title', {
      element(el) {
        el.setInnerContent(title);
      },
    })
    .on('meta[name="description"]', setContent(description))
    .on('meta[name="author"]', setContent(title))
    .on('meta[property="og:title"]', setContent(title))
    .on('meta[property="og:description"]', setContent(description))
    .on('meta[name="twitter:title"]', setContent(title))
    .on('meta[name="twitter:description"]', setContent(description))
    .transform(response);

  const headers = new Headers(rewritten.headers);
  headers.set('Content-Language', code);
  // The preview depends on ?lang=, so a cached copy must never be
  // reused for a different language.
  headers.append('Vary', 'Accept-Language');
  return new Response(rewritten.body, {
    status: rewritten.status,
    statusText: rewritten.statusText,
    headers,
  });
}
