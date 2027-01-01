/** What the homepage shows. The app wrote and drew all of it from the one line in IDEA. Pictures are in public/site. */
export const IDEA = 'Elena inherits a rooftop where it is always summer, even in January. The deed has one condition: she can take one thing out of the garden, and only once. Then her downstairs neighbor, Mr. Okoro, stops leaving his flat.';

/** The short story The One Lemon, whole */
export type Block = string | { line: string } | { gap: true } | { picture: string; alt: string };
export const STORY: Block[] = [
    'The brass key stuck halfway in the rooftop door, and Elena had to lean her shoulder against it. What was on the other side that could make a lock resist? The door gave with a wooden sigh. Warm air touched her face. Beyond the threshold, a lemon tree shone with fruit, and giant coral flowers tilted above broad leaves. Down below, every neighboring roof wore a thick white cap of snow.',
    'Her aunt’s solicitor had explained the deed twice. The garden was Elena’s, along with its peculiar weather. But she could remove one thing from it, only once. Not a handful of lemons. Not a cutting. One thing. Elena had laughed, then signed. Now she stood with the key in her hand, looking at a place that seemed to have been waiting for her.',
    'A week later, the downstairs neighbor’s milk bottles began collecting outside his door. Mr. Okoro had once walked up to the roof every morning, carrying a blue watering can. Elena had seen him there from her kitchen window, steadying the lemon tree when the wind came. Since the funeral, he had stopped leaving his flat. She knocked. No answer. She knocked again, softer.',
    '“Mr. Okoro? It’s Elena. I’m upstairs now.”',
    'A chain slid into place. The door opened a hand’s width. Behind the round glasses, his eyes looked tired; his coral cardigan was buttoned wrong at the middle.',
    '“The roof’s still there,” Elena said.',
    '“I know.”',
    '“It’s warm.”',
    '“I know that, too.” He began to close the door. “I’m not coming up.”',
    { picture: 'story-1', alt: 'Elena stands at the open rooftop door, looking into the lush summer garden as snow-covered city roofs lie far below; she is wary and astonished.' },
    { gap: true },
    'Elena went back upstairs. She wanted to bring him something he couldn’t refuse, but the deed sat in her mind like a rule in a game whose other players had gone home. She could take one thing. She looked at the flowers, at the tree’s bright fruit, at a chipped blue watering can tucked beneath the bench. She picked one lemon, small and lopsided, and carried it down in her coat pocket.',
    'At his door, she held it out when he opened the chain.',
    '“I thought you might want this.”',
    'He looked at the lemon but didn’t take it. “Your aunt always picked them too early.”',
    '“This one practically fell into my hand.”',
    '“That’s what she used to say.”',
    'His fingers closed over the fruit. His thumb found a dark spot in its skin and rubbed it. Elena waited. He didn’t invite her in, and she didn’t ask.',
    { line: 'The lemon left a bright circle in his palm.' },
    'The next morning, the milk bottles were gone. She heard a door open below, then the slow bump of a cane against the stairwell wall. Elena kept her hands in her pockets. She didn’t go down to help; she had seen him carry the watering can up those stairs for years.',
    'When Mr. Okoro reached the roof, he stopped at the doorway. His eyes moved over the lemon tree, the coral flowers, the bench. The blue watering can waited where he had left it.',
    '“You haven’t been watering,” he said.',
    '“I didn’t know how much.”',
    '“They like less than you think.” He took the can and tested its weight. “The tree likes a little more.”',
    { picture: 'story-2', alt: 'Elena offers Mr. Okoro a single lemon outside the rooftop garden entrance; he studies it with guarded sadness before taking it.' },
    { gap: true },
    'Elena stepped aside. Mr. Okoro moved through the garden without hurrying, stopping once to touch a leaf. Then he set the can down. From his cardigan pocket he took the lemon and placed it on the bench.',
    '“You could make tea,” she said.',
    '“I could.”',
    '“Or we could eat it.”',
    '“That would be a waste.”',
    '“It’s just a lemon.”',
    '“Not this one.”',
    'He sat. After a moment Elena sat beside him. They watched a drop of water gather on a leaf and fall into the soil. The city below stayed white and still. Up on the roof, the lemon warmed in the sun, a small, bright thing they had both agreed to leave where it was.',
    { picture: 'story-3', alt: 'Elena and Mr. Okoro sit together beside the lemon tree, the lemon resting on the bench as he relaxes and she watches a drop fall from a leaf.' },
];

/** The picture book The Summer Roof. Page 1 has the picture book-1, and so on. */
export const BOOK: { alt: string; words: string }[] = [
    { alt: 'A wide view of the lush summer rooftop: Elena steps up from the stairwell holding a folded deed, while deep snow covers every visible neighboring roof.', words: 'In January, Elena got a rooftop garden in full summer. The deed said, “Take one thing from the garden. Only once.” She tucked it in her coat and climbed the stairs.' },
    { alt: 'Elena stands among lemon trees and giant coral flowers, peering over the roof edge toward a single closed window in the snowy building below.', words: 'She found lemon trees, green leaves, and flowers like bright red bells. Below, Mr. Okoro’s window stayed shut.' },
    { alt: 'At the rooftop stairwell, Elena leans close to its closed door, listening; a lemon tree bends above her, heavy with fruit.', words: 'Each morning, Elena listened by his door. No step. No hum. Just the hush of winter, down below.' },
    { alt: 'Elena knocks gently on the rooftop stairwell door, her ear turned toward it; bright flowers and broad leaves crowd around her.', words: 'She knocked. “Mr. Okoro, the garden is warm.” From behind the door came a small, “I know.”' },
    { alt: 'Elena stands beneath a lemon tree, one hand reaching toward a ripe lemon while the closed stairwell door looms behind her.', words: 'Elena read the deed again. One thing, only once. She looked from the ripe lemons to the shut door, and chose.' },
    { alt: 'Elena sits alone beside the stairwell door, holding one lemon in both hands; the huge summer garden stretches empty around her.', words: 'The door stayed shut. The roof felt very wide.' },
    { alt: 'The stairwell door swings open as Mr. Okoro steps onto the roof, one hand on the door and his eyes fixed on the lemon Elena offers.', words: 'Then the latch clicked. Mr. Okoro came up, slow as a seed, and saw the lemon in Elena’s hand.' },
    { alt: 'Elena and Mr. Okoro sit together beneath a lemon tree, sharing its cut fruit as coral flowers frame them and snowy roofs shine beyond.', words: 'They split the lemon and sat beneath the leaves. The deed was done. Mr. Okoro stayed for summer.' },
];
