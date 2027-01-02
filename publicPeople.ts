/**
 * The library of public people: real people, from history and today, who can be put in a story.
 *
 * To add someone: put one line in PEOPLE, then draw their portrait with scripts/draw-people.cjs.
 * - Only adults. Somebody who became known young is drawn as the adult they were.
 * - `role` is read for years, so write what stays true ("44th US president", not "former president").
 * - `look` is for the artist: age, build, hair, face, and one set of clothes with colors. Keep it dignified.
 * - `also` are other names that mean this person and nobody else. They count in the safety rules, even as one word.
 */
export const GROUPS = ['Long ago', '20th century', 'Recent times', 'Today'] as const;
export type Group = typeof GROUPS[number];
export interface PublicPerson { id: string; name: string; group: Group; /** When they lived. Left out for the living. */ years?: string; role: string; look: string; also?: string[] }

const person = (group: Group) => (id: string, name: string, years: string, role: string, look: string, also: string[] = []): PublicPerson =>
    ({ id, name, group, ...(years && { years }), role, look, also });
const [past, century, recent, today] = GROUPS.map(person);

export const PEOPLE: PublicPerson[] = [
    past('george-washington', 'George Washington', '1732–1799', 'First US president', 'A tall, sturdy man of 57 with a long face, strong nose, firm closed mouth and white powdered hair tied back. Dark blue coat with a cream waistcoat, brass buttons and a white neckcloth.', ['President Washington', 'General Washington']),
    past('benjamin-franklin', 'Benjamin Franklin', '1706–1790', 'Inventor and statesman', 'A stout man of 70 with a high bald forehead, long gray hair to his shoulders, a round kind face and small round spectacles. Plain brown coat, brown waistcoat and a white neckcloth.', ['Ben Franklin']),
    past('thomas-jefferson', 'Thomas Jefferson', '1743–1826', 'Third US president', 'A tall, slim man of 58 with reddish gray hair swept back, a long face, pointed nose and hazel eyes. Black coat with a red waistcoat and a white ruffled neckcloth.'),
    past('abraham-lincoln', 'Abraham Lincoln', '1809–1865', '16th US president', 'A very tall, lean man of 54 with a long, lined face, deep-set eyes, dark untidy hair and a dark beard along the jaw with no mustache. Black frock coat, black bow tie, white shirt.', ['Abe Lincoln', 'President Lincoln']),
    past('frederick-douglass', 'Frederick Douglass', 'about 1818–1895', 'Writer and abolitionist', 'A broad-shouldered Black man of 55 with a great swept-back mane of graying hair, a full gray beard, strong brow and steady eyes. Dark gray suit, white shirt, black cravat.'),
    past('sojourner-truth', 'Sojourner Truth', 'about 1797–1883', 'Abolitionist and speaker', 'A tall, upright Black woman of 66 with a strong, lined face and round wire spectacles. White cap, white shawl over a dark plain dress.'),
    past('harriet-tubman', 'Harriet Tubman', 'about 1822–1913', 'Led people out of slavery', 'A small, strong Black woman of 45 with dark hair parted in the middle and pulled back, a broad calm face and a direct gaze. Dark bodice with a white lace collar and a full checked skirt.'),
    past('susan-b-anthony', 'Susan B. Anthony', '1820–1906', 'Fought for women’s vote', 'A slim white woman of 65 with gray hair parted in the middle and drawn into a low bun, a square jaw and small oval spectacles. Black silk dress with a white lace collar and a red shawl.', ['Susan Anthony']),
    past('theodore-roosevelt', 'Theodore Roosevelt', '1858–1919', '26th US president', 'A stocky, energetic man of 45 with short brown hair, a thick brown mustache, a wide toothy grin and small round pince-nez glasses. Gray three-piece suit with a watch chain and a dark tie.', ['Teddy Roosevelt']),
    past('simon-bolivar', 'Simón Bolívar', '1783–1830', 'Liberator of South America', 'A slight, wiry man of 38 with a narrow tanned face, high forehead, dark curly hair, long sideburns and intense dark eyes. Dark blue military coat with a red collar and gold embroidery.'),
    past('jose-de-san-martin', 'José de San Martín', '1778–1850', 'Liberator of Argentina, Chile and Peru', 'A tall, straight-backed man of 40 with black hair brushed forward, thick black sideburns, large dark eyes and an aquiline nose. Dark blue military coat with red facings, gold epaulettes and a white sash.'),
    past('benito-juarez', 'Benito Juárez', '1806–1872', 'President of Mexico', 'A short, solid Zapotec man of 55 with brown skin, straight black hair combed to the side, a broad clean-shaven face and a calm gaze. Black frock coat, white shirt, black bow tie.'),
    past('jose-marti', 'José Martí', '1853–1895', 'Cuban poet and patriot', 'A slender man of 40 with a broad, high forehead, receding dark wavy hair, a full dark mustache and gentle dark eyes. Black suit, white shirt, black bow tie.'),
    past('toussaint-louverture', 'Toussaint Louverture', 'about 1743–1803', 'Leader of the Haitian Revolution', 'A lean Black man of 55 with a strong jaw, sharp eyes and graying hair tied back. Dark blue general’s coat with gold braid and red cuffs, white neckcloth, and a large black hat with a feather.'),
    past('cleopatra', 'Cleopatra', '69–30 BC', 'Queen of Egypt', 'A woman of 32 with olive skin, a strong curved nose, dark eyes lined with kohl and dark curled hair held in a bun by a royal band. Long white linen dress, wide gold and lapis collar.', ['Cleopatra VII', 'Queen Cleopatra']),
    past('julius-caesar', 'Julius Caesar', '100–44 BC', 'Roman general and ruler', 'A lean man of 52 with a thin, lined face, high cheekbones, keen dark eyes and short receding gray hair under a laurel wreath. White toga with a broad purple border.'),
    past('genghis-khan', 'Genghis Khan', 'about 1162–1227', 'Founder of the Mongol Empire', 'A powerful Mongol man of 50 with a broad weathered face, narrow watchful eyes, a long thin gray beard and mustache. Fur-trimmed hat and a heavy deep red robe with a leather belt.', ['Chinggis Khan']),
    past('mansa-musa', 'Mansa Musa', 'about 1280–1337', 'Emperor of Mali', 'A stately Black man of 45 with dark brown skin, a full face, a short black beard and calm, wise eyes. White turban under a tall gold crown, flowing white robe with wide gold borders and a gold necklace.', ['Musa I of Mali', 'Kanga Musa']),
    past('saladin', 'Saladin', '1137–1193', 'Sultan of Egypt and Syria', 'A slim Kurdish man of 50 with light olive skin, a thoughtful face, dark eyes and a neat dark beard touched with gray. White turban, long dark green robe with gold trim and a wide sash.', ['Saladin', 'Salah ad-Din al-Ayyubi']),
    past('joan-of-arc', 'Joan of Arc', 'about 1412–1431', 'French heroine and saint', 'A young adult woman of 19 with short dark hair cut in a bob, a clear open face and a determined gaze. Full suit of polished steel armor over a red tunic.', ['Jeanne d’Arc', 'Juana de Arco']),
    past('elizabeth-i', 'Elizabeth I', '1533–1603', 'Queen of England', 'A slim woman of 45 with very pale skin, a high forehead, thin curved nose and tightly curled red hair set with pearls. Black and gold gown with huge sleeves and a wide white lace ruff.', ['Queen Elizabeth I', 'Elizabeth the First']),
    past('catherine-the-great', 'Catherine the Great', '1729–1796', 'Empress of Russia', 'A stately woman of 50 with a round face, rosy cheeks, blue eyes and powdered gray hair piled high under a small diamond crown. Silver silk gown with a blue sash and an ermine cape.'),
    past('napoleon', 'Napoleon', '1769–1821', 'Emperor of the French', 'A man of 38, compact and upright, with a pale, smooth face, gray eyes, straight nose and short brown hair combed forward. Black two-cornered hat, dark green uniform coat with white lapels, white waistcoat.', ['Napoleon Bonaparte', 'Emperor Napoleon']),
    past('queen-victoria', 'Queen Victoria', '1819–1901', 'Queen of the United Kingdom', 'A short, round woman of 65 with a full face, heavy-lidded blue eyes and gray hair parted in the middle. Black silk dress, white lace veil, small diamond crown and a blue sash.'),

    century('mahatma-gandhi', 'Mahatma Gandhi', '1869–1948', 'Led India to independence', 'A thin Indian man of 62 with brown skin, a shaved head, large ears, a gray mustache, round wire glasses and a warm smile. Plain white homespun cloth wrapped as a dhoti with a white shawl over his shoulders.', ['Mohandas Gandhi', 'Gandhi']),
    century('indira-gandhi', 'Indira Gandhi', '1917–1984', 'Prime minister of India', 'A slender Indian woman of 60 with light brown skin, a long curved nose, dark eyes and short wavy black hair with one broad white streak swept back from the forehead. Deep red silk sari with a gold border and a plain watch.'),
    century('ataturk', 'Mustafa Kemal Atatürk', '1881–1938', 'Founder and first president of Turkey', 'A trim man of 50 with fair skin, piercing light blue eyes, strong slanted eyebrows, high cheekbones and thin blond hair combed straight back. Black tailcoat, white waistcoat, white shirt with a wing collar and a white bow tie.', ['Atatürk', 'Kemal Atatürk']),
    century('haile-selassie', 'Haile Selassie', '1892–1975', 'Emperor of Ethiopia', 'A small, slight Ethiopian man of 55 with brown skin, a narrow fine-boned face, large solemn dark eyes, a curved nose, wavy dark hair and a full dark beard. Khaki dress uniform with rows of ribbons, a leather belt and a short dark cape.', ['Emperor Haile Selassie', 'Ras Tafari Makonnen']),
    century('mao-zedong', 'Mao Zedong', '1893–1976', 'Founder of the People’s Republic of China', 'A tall, heavy Chinese man of 60 with a broad round face, a high forehead, black hair receding and combed back, and a mole on his chin below the lower lip. Plain gray buttoned tunic suit with four pockets and a turned-down collar.', ['Mao Tse-tung', 'Chairman Mao']),
    century('charles-de-gaulle', 'Charles de Gaulle', '1890–1970', 'French general and president', 'A very tall, upright man of 68 with a long face, a large long nose, big ears, heavy-lidded eyes, a small gray mustache and a small chin. Khaki French general’s uniform and a round flat-topped cap with gold braid.', ['General de Gaulle', 'De Gaulle']),
    century('kwame-nkrumah', 'Kwame Nkrumah', '1909–1972', 'First president of Ghana', 'A Black man of 48 with dark brown skin, a high broad forehead, receding short black hair, bright wide-set eyes and a clean-shaven face. Large toga-like cloth of kente in gold, green and red over one shoulder, white undershirt.'),
    century('anwar-sadat', 'Anwar Sadat', '1918–1981', 'President of Egypt', 'A tall, slim Egyptian man of 59 with dark brown skin, a bald head with short dark hair at the sides, a trim gray-black mustache and warm dark eyes. Well-cut light gray suit, white shirt and dark striped tie.', ['Anwar el-Sadat']),
    century('che-guevara', 'Che Guevara', '1928–1967', 'Argentine revolutionary', 'A lean man of 32 with fair olive skin, long wavy dark brown hair, a thin scruffy mustache and beard and intense brown eyes. Black beret with a small star and an olive green zipped jacket.', ['Ernesto Guevara', 'Ernesto Che Guevara']),
    century('franklin-d-roosevelt', 'Franklin D. Roosevelt', '1882–1945', '32nd US president', 'A broad-shouldered man of 55 with a strong chin, thinning gray hair combed back, rimless pince-nez glasses and a confident smile. Dark blue double-breasted suit with a bow tie, seated.', ['Franklin Roosevelt', 'Franklin Delano Roosevelt', 'FDR']),
    century('eleanor-roosevelt', 'Eleanor Roosevelt', '1884–1962', 'Diplomat and US first lady', 'A tall woman of 60 with soft waved gray hair pinned up, kind blue eyes, a wide smile with prominent teeth. Navy dress, pearl necklace and a fur-collared coat.'),
    century('winston-churchill', 'Winston Churchill', '1874–1965', 'British prime minister', 'A stout man of 66 with a round, heavy face, a bulldog frown and very little white hair. Black three-piece suit, white shirt, navy bow tie with white dots, a watch chain and a black homburg hat.'),
    century('harry-s-truman', 'Harry S. Truman', '1884–1972', '33rd US president', 'A trim man of 63 with neatly parted short gray hair, thick round glasses, thin lips and a brisk look. Light gray double-breasted suit, patterned bow tie and a pocket handkerchief.', ['Harry Truman']),
    century('john-f-kennedy', 'John F. Kennedy', '1917–1963', '35th US president', 'A handsome man of 44 with thick reddish brown hair swept to the side, a tanned square face, gray eyes and a wide smile. Slim navy two-button suit, white shirt, narrow dark tie.', ['John Kennedy', 'JFK']),
    century('eva-peron', 'Eva Perón', '1919–1952', 'First lady of Argentina', 'A slender woman of 30 with blond hair pulled back into a braided bun, fair skin, brown eyes and red lipstick. Tailored gray suit with a velvet collar and a jeweled brooch.', ['Evita Perón', 'Evita']),
    century('golda-meir', 'Golda Meir', '1898–1978', 'Prime minister of Israel', 'A solid woman of 72 with a broad, lined face, a large nose, thick eyebrows and wavy gray hair drawn back into a bun. Plain dark blue dress with a string of pearls and a black handbag.'),
    century('martin-luther-king-jr', 'Martin Luther King Jr.', '1929–1968', 'Civil rights leader', 'A Black man of 34 with a round face, close-cropped black hair, a neat thin mustache and thoughtful eyes. Black suit, white shirt, narrow black tie.', ['Martin Luther King', 'MLK']),

    recent('ronald-reagan', 'Ronald Reagan', '1911–2004', '40th US president', 'A tall man of 72 with thick, glossy brown hair combed back, a ruddy creased face and a friendly half smile. Brown suit, white shirt, red tie and a white pocket handkerchief.'),
    recent('margaret-thatcher', 'Margaret Thatcher', '1925–2013', 'British prime minister', 'A woman of 58 with large, stiffly set golden blond hair, blue eyes, a pointed nose and a firm look. Royal blue skirt suit, white blouse with a bow at the neck, pearls and a black handbag.'),
    recent('nelson-mandela', 'Nelson Mandela', '1918–2013', 'President of South Africa', 'A tall Black man of 76 with short gray hair, high cheekbones, narrow smiling eyes and a broad warm smile. Loose silk shirt patterned in gold, brown and black, buttoned to the neck.'),
    recent('fidel-castro', 'Fidel Castro', '1926–2016', 'Leader of Cuba', 'A tall, heavy-set man of 50 with a long nose, dark eyes and a full, untidy dark beard streaked with gray. Olive green military fatigues and a matching cap.'),
    recent('mikhail-gorbachev', 'Mikhail Gorbachev', '1931–2022', 'Last leader of the Soviet Union', 'A stocky man of 56 with a round face, lively brown eyes, a bald head with gray hair at the sides and a dark red birthmark on the top of his forehead. Dark gray suit, white shirt, burgundy tie.'),
    recent('ruth-bader-ginsburg', 'Ruth Bader Ginsburg', '1933–2020', 'US Supreme Court justice', 'A very small, slight woman of 80 with dark hair pulled back tightly into a low ponytail, and large glasses. Black judge’s robe with a white lace collar.'),
    recent('elizabeth-ii', 'Queen Elizabeth II', '1926–2022', 'Queen of the United Kingdom', 'A small woman of 80 with curled white hair, blue eyes and a gentle smile. Bright turquoise coat with a matching brimmed hat, three strings of pearls, a diamond brooch, white gloves and a black handbag.', ['Elizabeth II']),
    recent('jimmy-carter', 'Jimmy Carter', '1924–2024', '39th US president', 'A slim man of 54 with thick sandy gray hair parted on the side, blue eyes and a very wide, toothy smile. Light blue shirt, tan cardigan and a dark striped tie.'),

    today('donald-trump', 'Donald Trump', '', '45th and 47th US president', 'A tall, large man of 78 with swept-over golden blond hair, a tanned face, pale eyebrows and narrowed blue eyes. Navy suit, white shirt, long bright red tie and a small flag pin.', ['President Trump', 'Trump']),
    today('barack-obama', 'Barack Obama', '', '44th US president', 'A tall, slim Black man of 60 with close-cropped gray hair, prominent ears, a long face and a broad smile. Charcoal suit, white shirt with an open collar and no tie.', ['Obama']),
    today('george-w-bush', 'George W. Bush', '', '43rd US president', 'A fit man of 62 with short gray hair, close-set blue eyes, a lined tanned face and a crooked grin. Dark suit, white shirt, light blue tie.', ['George Bush']),
    today('bill-clinton', 'Bill Clinton', '', '42nd US president', 'A tall man of 70 with thick white hair, a rounded pink nose, blue eyes and a soft smile. Navy suit, white shirt, sky blue tie.', ['President Clinton']),
    today('hillary-clinton', 'Hillary Clinton', '', 'US secretary of state, 2009 to 2013', 'A woman of 70 with chin-length blond hair, blue eyes, full cheeks and a bright smile. Cobalt blue pantsuit with a gold necklace.', ['Hillary Rodham Clinton']),
    today('joe-biden', 'Joe Biden', '', '46th US president', 'A slim man of 80 with thin white hair combed back, pale blue eyes, a high forehead and a bright wide smile. Navy suit, white shirt, blue striped tie and aviator sunglasses in his hand.', ['Biden']),
    today('kamala-harris', 'Kamala Harris', '', '49th US vice president', 'A woman of 59 with brown skin, shoulder-length dark brown hair in soft waves, brown eyes and a wide smile. Plum pantsuit, cream blouse and a string of pearls.'),
    today('volodymyr-zelenskyy', 'Volodymyr Zelenskyy', '', 'President of Ukraine since 2019', 'A compact man of 46 with short dark hair, a short dark beard, brown eyes and a tired, determined look. Olive green military-style sweatshirt and trousers.', ['Volodymyr Zelensky', 'Zelenskyy', 'Zelensky', 'Zelenskiy']),
    today('emmanuel-macron', 'Emmanuel Macron', '', 'President of France since 2017', 'A slim man of 47 with short brown hair thinning at the temples, sideburns, blue eyes and a straight pointed nose. Slim dark navy suit, white shirt, narrow navy tie.', ['Macron']),
    today('giorgia-meloni', 'Giorgia Meloni', '', 'Prime minister of Italy since 2022', 'A petite woman of 47 with straight shoulder-length blond hair, large blue-green eyes and an expressive smile. Cream trouser suit with a silk top.', ['Meloni']),
    today('claudia-sheinbaum', 'Claudia Sheinbaum', '', 'President of Mexico since 2024', 'A slender woman of 62 with dark brown hair pulled straight back into a ponytail, light olive skin, brown eyes and a calm smile. Purple dress with colorful embroidered flowers.', ['Sheinbaum']),
    today('lula-da-silva', 'Lula da Silva', '', 'President of Brazil since 2023, and 2003 to 2010', 'A stocky man of 78 with white hair, a full white beard, tanned skin and lively brown eyes. Dark blue suit, white shirt, red and blue striped tie.', ['Luiz Inácio Lula da Silva']),
    today('javier-milei', 'Javier Milei', '', 'President of Argentina since 2023', 'A man of 53 with a thick, tousled mop of dark brown hair, long wide sideburns, light blue eyes and a broad face. Black leather jacket over a dark shirt.', ['Milei']),
    today('nayib-bukele', 'Nayib Bukele', '', 'President of El Salvador since 2019', 'A man of 43 with slicked-back black hair, a neatly trimmed dark beard, olive skin and brown eyes. Dark navy high-collared jacket with gold embroidery on the collar.', ['Bukele']),
    today('narendra-modi', 'Narendra Modi', '', 'Prime minister of India since 2014', 'A sturdy Indian man of 73 with white hair combed back, a trimmed white beard, and rimless glasses. Cream kurta with an orange sleeveless Nehru jacket.', ['Modi']),
    today('vladimir-putin', 'Vladimir Putin', '', 'President of Russia, 2000 to 2008 and since 2012', 'A compact man of 74 with thin, fine light gray-blond hair, a smooth pale face, a high forehead, narrow pale blue eyes and thin lips. Dark navy suit, white shirt and dark red tie.', ['Putin']),
    today('xi-jinping', 'Xi Jinping', '', 'President of China since 2013', 'A tall, solid Chinese man of 73 with a broad, full face, thick black hair combed back from a side part, small dark eyes and a slight, calm smile. Dark navy suit, white shirt and plain burgundy tie.'),
    today('kim-jong-un', 'Kim Jong Un', '', 'Leader of North Korea since 2011', 'A heavyset Korean man of 42 with a round face, full cheeks, black hair swept up and back and shaved high at the sides, short thin eyebrows and dark-rimmed glasses. Black buttoned tunic suit with a closed collar and wide trousers.'),
    today('recep-tayyip-erdogan', 'Recep Tayyip Erdoğan', '', 'President of Turkey since 2014', 'A tall man of 72 with a long face, thin short gray hair, heavy-lidded brown eyes with bags beneath them and a clipped gray mustache. Navy checked suit jacket, white shirt and blue patterned tie.', ['Erdoğan', 'Tayyip Erdoğan']),
    today('mohammed-bin-salman', 'Mohammed bin Salman', '', 'Crown prince of Saudi Arabia since 2017', 'A tall, broad man of 41 with olive skin, dark eyes, a strong nose and a full, neatly shaped black beard. Red and white checked headdress with a black cord, white robe and a dark brown cloak with gold edging.', ['Mohammad bin Salman', 'Muhammad bin Salman']),
    today('mark-carney', 'Mark Carney', '', 'Prime minister of Canada since 2025', 'A fit man of 61 with short, neat silver-gray hair parted at the side, a tanned oval face, blue-gray eyes, dark eyebrows and a composed half smile. Well-cut dark navy suit, white shirt and dark tie.'),
    today('andy-burnham', 'Andy Burnham', '', 'British prime minister since 2026', 'A slim man of 56 with thick, dark brown hair graying at the sides and brushed forward, dark heavy eyebrows, large brown eyes and a boyish face. Dark casual jacket over a plain black T-shirt.'),
    today('friedrich-merz', 'Friedrich Merz', '', 'Chancellor of Germany since 2025', 'A very tall, thin man of 71 with a long narrow face, a high bald forehead with a small tuft of gray hair, rimless glasses and thin lips. Dark gray suit, white shirt and blue tie.', ['Chancellor Merz']),
    today('pedro-sanchez', 'Pedro Sánchez', '', 'Prime minister of Spain since 2018', 'A tall, athletic man of 54 with short, thick dark hair graying at the temples, a long lean face, a strong square jaw, dark eyebrows and brown eyes. Slim navy suit, white shirt and narrow burgundy tie.'),
    today('sanae-takaichi', 'Sanae Takaichi', '', 'Prime minister of Japan since 2025', 'A slim Japanese woman of 65 with short, layered dark brown hair, arched eyebrows, dark eyes and a bright determined smile. Royal blue jacket, white top and a pearl necklace.', ['Takaichi Sanae']),
    today('abelardo-de-la-espriella', 'Abelardo de la Espriella', '', 'President of Colombia since 2026', 'A stocky man of 48 with olive skin, dark hair combed back with plenty of shine, a full, carefully trimmed dark beard with some gray and brown eyes. Elegant three-piece navy suit, white shirt, silk tie and a pocket handkerchief.', ['De la Espriella']),
    today('jose-antonio-kast', 'José Antonio Kast', '', 'President of Chile since 2026', 'A tall, slim man of 60 with fair skin, neatly combed short gray-blond hair parted at the side, blue eyes, a long face and a polite smile. Navy suit, light blue shirt and plain blue tie.'),
    today('miguel-diaz-canel', 'Miguel Díaz-Canel', '', 'President of Cuba since 2018', 'A tall, broad man of 66 with thick silver-gray hair combed back, a square fleshy face, dark eyebrows and brown eyes. White guayabera shirt with pleats and dark trousers.', ['Díaz-Canel']),
    today('benjamin-netanyahu', 'Benjamin Netanyahu', '', 'Prime minister of Israel, 1996 to 1999, 2009 to 2021 and 2022 to 2026', 'A heavyset man of 77 with silver-white hair swept across his head, a broad jowly face, gray-blue eyes, dark eyebrows and a firm mouth. Dark navy suit, white shirt and light blue tie.', ['Netanyahu']),
    today('charles-iii', 'King Charles III', '', 'King of the United Kingdom since 2022', 'A man of 75 with neatly parted silver hair, large ears, a long ruddy face and blue eyes. Gray double-breasted suit, blue shirt, patterned tie and a pocket handkerchief.', ['Charles III', 'Prince Charles']),
    today('leo-xiv', 'Pope Leo XIV', '', 'Pope since 2025', 'A man of 69 with short, neat dark gray hair parted at the side, a long oval face, dark eyebrows, deep smile lines, brown eyes and a mild, reserved smile. White cassock, red shoulder cape, white skullcap and a gold cross on a cord.', ['Leo XIV', 'Robert Prevost']),
];

/** What the library shows: everyone as a cartoon, in one look */
export const portraitOf = (id: string): string => `/studio/people/${id}.webp`;
/** The style of the other portrait, which everyone who can be in a story of any style has too. It has natural proportions, so stories start from it. */
export const PORTRAIT_STYLE = 'Modern editorial';
export const editorialPortraitOf = (id: string): string => `/studio/people/editorial/${id}.webp`;
/** Living politicians. The app only has Google draw them, as satire cartoons with a label on every picture. FLUX refused the first 15 (checked 2027-01-01) and was not asked for the rest. */
const CARTOON_ONLY = [
    'barack-obama', 'bill-clinton', 'claudia-sheinbaum', 'donald-trump', 'emmanuel-macron',
    'george-w-bush', 'giorgia-meloni', 'hillary-clinton', 'javier-milei', 'joe-biden',
    'kamala-harris', 'lula-da-silva', 'narendra-modi', 'nayib-bukele', 'volodymyr-zelenskyy',
    'abelardo-de-la-espriella', 'andy-burnham', 'benjamin-netanyahu', 'friedrich-merz', 'jose-antonio-kast',
    'kim-jong-un', 'mark-carney', 'miguel-diaz-canel', 'mohammed-bin-salman', 'pedro-sanchez',
    'recep-tayyip-erdogan', 'sanae-takaichi', 'vladimir-putin', 'xi-jinping',
];
export const isCartoonOnly = (id: string | undefined): boolean => !!id && CARTOON_ONLY.includes(id);
/** The one style they are drawn in, and what the artist is told for it. It can never pass for a photograph. */
export const SATIRE_STYLE = 'Satire cartoon';
export const SATIRE_LOOK = 'obvious hand-drawn newspaper cartoon, bold ink outlines, flat watercolor washes, a large head on a small body, warm cream paper, never like a photograph';
/** The portrait someone goes into a story with, and the style it is in. `cartoon` is for a story that is a satire cartoon already. */
export const portraitFor = (id: string, cartoon = false): { url: string; artStyle: string } =>
    cartoon || isCartoonOnly(id) ? { url: portraitOf(id), artStyle: SATIRE_STYLE } : { url: editorialPortraitOf(id), artStyle: PORTRAIT_STYLE };
/** Everyone who can be picked. The people who are only drawn as cartoons are there when Google is set up. */
export const libraryWith = (cartoons: boolean): PublicPerson[] => PEOPLE.filter(p => cartoons || !isCartoonOnly(p.id));

export const personById = (id: unknown): PublicPerson | undefined => PEOPLE.find(p => p.id === id);

/** Letters only, so accents, capitals and curly marks make no difference */
export const plainly = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** A first name alone, like Cleopatra, could be anybody's cat, so it takes one of the other names to be sure */
const NAMES = PEOPLE.map(person => ({ person, names: [...(person.name.includes(' ') ? [person.name] : []), ...person.also || []].map(plainly) }));
export const personNamed = (name: string): PublicPerson | undefined => {
    const plain = plainly(name);
    return NAMES.find(({ names }) => names.includes(plain))?.person;
};
const LONGEST_FIRST = NAMES.flatMap(({ person, names }) => names.map(name => ({ person, name }))).sort((a, b) => b.name.length - a.name.length);
/** Everyone in the library who is named in a text. Longer names count first, so Indira Gandhi is not also Mahatma Gandhi. */
export const peopleNamedIn = (text: string): PublicPerson[] => {
    let plain = ` ${plainly(text)} `;
    const found = new Set<PublicPerson>();
    for (const { person, name } of LONGEST_FIRST) if (plain.includes(` ${name} `)) {
        found.add(person);
        plain = plain.replaceAll(` ${name} `, ' | ');
    }
    return PEOPLE.filter(p => found.has(p));
};
export const findPeople = (search: string, group?: Group, cartoons = false): PublicPerson[] => {
    const wanted = plainly(search);
    return libraryWith(cartoons).filter(p => (!group || p.group === group) && (!wanted || plainly([p.name, p.role, p.years, ...p.also || []].join(' ')).includes(wanted)));
};
