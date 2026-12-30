// Translated link previews.
//
// Messengers (WhatsApp, Telegram, ...) build link previews by
// fetching the shared URL and reading the Open Graph tags from the
// HTML — the site's JavaScript never runs for them. So the preview
// description is rewritten here, at the edge, from the
// ?lang= in the shared link (see TranslationContext: copying a link
// carries the sender's language, e.g. ?lang=ru, ?lang=Che for
// Chechen, ?lang=Ing for Ingush, standard abbreviations otherwise).
// A link without ?lang= keeps the English preview in index.html.
//
// The preview title always stays "Lofi Qur'an" in every language;
// only the description under it is translated. Preview text is
// interface copy, not scripture, so it follows the site's rule for
// interface text. Languages without an entry below (or an unknown
// code) fall back to English.

const ALIASES = { che: 'ce', ing: 'inh' };

const TITLE = "Lofi Qur'an";

// Translated preview descriptions, by language code.
const DESCRIPTIONS = {
  sq: 'Lexo dhe dëgjo Kuranin e Shenjtë dhe hadithet në një mjedis të rehatshëm!',
  bs: 'Čitaj i slušaj Časni Kur’an i hadise u ugodnom okruženju!',
  bg: 'Четете и слушайте Свещения Коран и хадисите в уютна обстановка!',
  cs: 'Čtěte a poslouchejte Svatý Korán a hadísy v pohodlném prostředí!',
  nl: 'Lees en luister naar de Heilige Koran en hadiths in een comfortabele omgeving!',
  en: 'Read and listen to the Holy Quran and Hadiths in a comfortable environment!',
  fi: 'Lue ja kuuntele Pyhää Koraania ja haditheja viihtyisässä ympäristössä!',
  fr: 'Lisez et écoutez le Saint Coran et les hadiths dans un environnement confortable !',
  de: 'Lies und höre den Heiligen Koran und Hadithe in einer gemütlichen Umgebung!',
  it: 'Leggi e ascolta il Sacro Corano e gli hadith in un ambiente confortevole!',
  no: 'Les og lytt til den hellige Koranen og hadither i et behagelig miljø!',
  pl: 'Czytaj i słuchaj Świętego Koranu i hadisów w przyjemnym otoczeniu!',
  pt: 'Leia e ouça o Sagrado Alcorão e os hadiths em um ambiente confortável!',
  ro: 'Citește și ascultă Sfântul Coran și hadisurile într-un mediu confortabil!',
  ru: 'Читайте и слушайте Священный Коран и хадисы в уютной обстановке!',
  es: '¡Lee y escucha el Sagrado Corán y los hadices en un ambiente cómodo!',
  sv: 'Läs och lyssna på den heliga Koranen och hadither i en bekväm miljö!',
  tr: 'Kutsal Kur’an’ı ve hadisleri rahat bir ortamda okuyun ve dinleyin!',
  uk: 'Читайте та слухайте Священний Коран і хадиси в затишній обстановці!',
  ce: 'Деша а ладогӀа а Сийлахьчу Къуръане а хьадисашка а паргӀатчу хьолехь!',
  tt: 'Изге Коръәнне һәм хәдисләрне уңайлы мохиттә укыгыз һәм тыңлагыз!',
  inh: 'Деша а ладувгӀа а Сийлахьча КъорӀаеи хьадисеи паргӀатача хьале!',
  az: 'Müqəddəs Quranı və hədisləri rahat mühitdə oxuyun və dinləyin!',
  bn: 'আরামদায়ক পরিবেশে পবিত্র কুরআন ও হাদিস পড়ুন এবং শুনুন!',
  zh: '在舒适的环境中阅读和聆听神圣的古兰经和圣训！',
  he: 'קראו והאזינו לקוראן הקדוש ולחדית׳ים בסביבה נוחה!',
  hi: 'आरामदायक माहौल में पवित्र क़ुरआन और हदीस पढ़ें और सुनें!',
  id: 'Baca dan dengarkan Al-Quran Suci dan hadis dalam suasana yang nyaman!',
  ja: '快適な環境で聖なるクルアーンとハディースを読み、聞きましょう！',
  kk: 'Қасиетті Құран мен хадистерді жайлы ортада оқыңыз және тыңдаңыз!',
  km: 'អាន និងស្ដាប់គម្ពីរកូរ៉ានដ៏បរិសុទ្ធ និងហាឌីស ក្នុងបរិយាកាសដ៏មានផាសុកភាព!',
  ko: '편안한 환경에서 성스러운 꾸란과 하디스를 읽고 들어보세요!',
  ku: 'قورئانی پیرۆز و فەرموودەکان لە ژینگەیەکی ئاسوودەدا بخوێنەرەوە و گوێیان لێ بگرە!',
  ms: 'Baca dan dengar Al-Quran Suci dan hadis dalam suasana yang selesa!',
  ne: 'आरामदायी वातावरणमा पवित्र कुरआन र हदीस पढ्नुहोस् र सुन्नुहोस्!',
  ps: 'سپېڅلی قرآن او حدیثونه په آرام چاپېریال کې ولولئ او واورئ!',
  fa: 'قرآن کریم و احادیث را در محیطی آرام بخوانید و گوش کنید!',
  si: 'සුවපහසු පරිසරයක ශුද්ධ වූ කුර්ආනය සහ හදීස් කියවන්න සහ අසන්න!',
  tl: 'Basahin at pakinggan ang Banal na Quran at mga Hadith sa isang komportableng kapaligiran!',
  tg: 'Қуръони муқаддас ва ҳадисҳоро дар муҳити роҳат хонед ва гӯш кунед!',
  ta: 'வசதியான சூழலில் புனித குர்ஆனையும் ஹதீஸ்களையும் படித்து கேளுங்கள்!',
  th: 'อ่านและฟังอัลกุรอานอันศักดิ์สิทธิ์และหะดีษในบรรยากาศที่สบาย!',
  ur: 'پرسکون ماحول میں قرآن پاک اور احادیث پڑھیں اور سنیں!',
  ug: 'مۇقەددەس قۇرئان ۋە ھەدىسلەرنى راھەت مۇھىتتا ئوقۇڭ ۋە ئاڭلاڭ!',
  uz: 'Muqaddas Qur’on va hadislarni qulay muhitda o‘qing va tinglang!',
  vi: 'Đọc và nghe Kinh Quran thiêng liêng và các Hadith trong một môi trường thoải mái!',
  as: 'আৰামদায়ক পৰিৱেশত পবিত্ৰ কোৰআন আৰু হাদিছ পঢ়ক আৰু শুনক!',
  prs: 'قرآن کریم و احادیث را در محیطی آرام بخوانید و گوش کنید!',
  dv: 'ފަސޭހަ މާހައުލެއްގައި މުޤައްދަސް ޤުރުއާނާއި ޙަދީޘްތައް ކިޔައި އަހާލާށެވެ!',
  gu: 'આરામદાયક વાતાવરણમાં પવિત્ર કુરઆન અને હદીસ વાંચો અને સાંભળો!',
  kn: 'ಆರಾಮದಾಯಕ ವಾತಾವರಣದಲ್ಲಿ ಪವಿತ್ರ ಕುರಾನ್ ಮತ್ತು ಹದೀಸ್‌ಗಳನ್ನು ಓದಿ ಮತ್ತು ಕೇಳಿ!',
  ml: 'സുഖകരമായ അന്തരീക്ഷത്തിൽ വിശുദ്ധ ഖുർആനും ഹദീസുകളും വായിക്കുകയും കേൾക്കുകയും ചെയ്യുക!',
  mrw: 'Batiya ago pamakin’ga ka ko Qur’an ago manga Hadith ko mapiya a darpa!',
  mr: 'आरामदायी वातावरणात पवित्र कुरआन आणि हदीस वाचा आणि ऐका!',
  sd: 'آرامده ماحول ۾ قرآن پاڪ ۽ حديثون پڙهو ۽ ٻڌو!',
  te: 'సౌకర్యవంతమైన వాతావరణంలో పవిత్ర ఖురాన్ మరియు హదీసులను చదవండి మరియు వినండి!',
  am: 'ቅዱስ ቁርአንን እና ሐዲሶችን በሚያምር አካባቢ ያንብቡ እና ያዳምጡ!',
  zgh: 'ⵖⵔ ⴷ ⵙⴼⵍⴷ ⵉ ⵍⵇⵓⵔⴰⵏ ⴷ ⵍⵃⴰⴷⵉⵜ ⴳ ⵓⵙⴰⵏⴰⵎ ⵉⵀⴰⵏⵏⴰⵏ!',
  bm: 'Kalan ani ka lamɛn Kurana senuma ani Hadisiw la yɔrɔ ɲuman na!',
  lg: 'Soma era owulirize Quran Entukuvu n’Obuhadiisi mu mbeera ennungi!',
  ha: 'Karanta kuma ka saurari Kur’ani Mai Tsarki da Hadisai a cikin yanayi mai dadi!',
  rw: 'Soma kandi wumve Quran Yera n’ama Hadith mu bidukikije byiza!',
  om: 'Qur’aana Qulqulluu fi Hadiisa naannoo mijataa keessatti dubbisiitii dhaggeeffadhu!',
  so: 'Akhri oo dhegeyso Qur’aanka Quduuska ah iyo Xadiisyada jawi raaxo leh!',
  sw: 'Soma na usikilize Quran Tukufu na Hadithi katika mazingira mazuri!',
  yo: 'Ka ki o si gbọ Quran Mimọ ati awọn Hadith ni agbegbe itura!',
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
  const description = DESCRIPTIONS[code];
  if (!description) return response;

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
        el.setInnerContent(TITLE);
      },
    })
    .on('meta[name="description"]', setContent(description))
    .on('meta[name="author"]', setContent(TITLE))
    .on('meta[property="og:title"]', setContent(TITLE))
    .on('meta[property="og:description"]', setContent(description))
    .on('meta[name="twitter:title"]', setContent(TITLE))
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
