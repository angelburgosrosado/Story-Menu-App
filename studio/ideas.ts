/** Ready-made beginnings: a story, how it looks, and who and where, so drawing can start without photos. */
import { newMember, newPlace } from './story';
import type { Story } from './types';

interface Who { name: string; description: string; under18?: boolean }
interface Where { name: string; description: string; landmarks: string[] }
export interface Idea {
    id: string;
    title: string;
    art: string;
    /** What the picture shows, for people who cannot see it */
    alt: string;
    premise: string;
    artStyle: string;
    genre: string;
    mood: string;
    cast: Who[];
    places: Where[];
}

export const IDEAS: Idea[] = [
    {
        id: 'superhero', title: 'The last bus home', art: '/studio/ideas/superhero.webp', alt: 'A hero in a homemade blue and yellow suit lifts a bus out of the water at night',
        premise: 'Milo drives the night bus and is scared of nearly everything. When the river floods the road, he finds out he can lift the bus. Now he has to get everyone home without them learning who he is.',
        artStyle: 'Vintage superhero', genre: 'Superhero', mood: 'Action-packed',
        cast: [{ name: 'Milo', description: 'Thin man of about 30 with a nervous smile and messy black hair. Homemade blue suit, yellow cape, yellow gloves and a blue mask.' }, { name: 'Mrs. Okafor', description: 'Tiny woman of about 75 with round glasses and short white hair. Long red coat and a green shopping bag.' }],
        places: [{ name: 'Flooded street', description: 'A city street under water at night, yellow street lamps reflected in it.', landmarks: ['red and cream city bus', 'street lamp', 'stone bridge'] }],
    },
    {
        id: 'mystery', title: 'The missing saxophone', art: '/studio/ideas/mystery.webp', alt: 'A detective shines a flashlight on an empty saxophone case on a stage',
        premise: 'An hour before the show, the most famous saxophone in town is gone. Detective Ines Vale has one empty case, one nervous piano player and a trail of wet footprints that leads back to the stage.',
        artStyle: 'Noir ink', genre: 'Mystery', mood: 'Mysterious',
        cast: [{ name: 'Ines Vale', description: 'Tall woman of about 40 with sharp cheekbones and dark hair to her chin. Long dark coat and a wide-brimmed hat.' }, { name: 'Teddy', description: 'Round-faced man of about 50 with a thin mustache. White shirt, dark vest and a loose bow tie.' }],
        places: [{ name: 'Jazz club stage', description: 'A small, closed jazz club, one hard spotlight and deep shadows.', landmarks: ['piano', 'open saxophone case', 'red curtain', 'stage door'] }],
    },
    {
        id: 'space', title: 'Mail for the moon', art: '/studio/ideas/space.webp', alt: 'An astronaut stands beside a red mailbox on the moon with the Earth behind',
        premise: 'Juno delivers mail to the last house on the moon. Today there is a letter with no name on it, and it is addressed to whoever is reading it.',
        artStyle: 'Retro science fiction', genre: 'Science fiction', mood: 'Thoughtful',
        cast: [{ name: 'Juno', description: 'Woman of about 35 with short dark curls and freckles. Cream spacesuit with a round helmet and an orange mail satchel.' }, { name: 'Pip', description: 'Small round delivery robot, dented orange metal, one big lens for an eye and three thin legs.' }],
        places: [{ name: 'Moon mailbox', description: 'Gray, dusty moon plain under a black sky, with the Earth low on the horizon.', landmarks: ['small dome house', 'red mailbox', 'Earth rising'] }],
    },
    {
        id: 'fantasy', title: 'The dragon who was cold', art: '/studio/ideas/fantasy.webp', alt: 'A small dragon in an orange scarf shares tea with an old woman by a campfire in the snow',
        premise: 'Ember is a dragon who can’t keep warm. An old woman in the winter forest shares her fire and her tea, and together they find out where his flame went.',
        artStyle: 'Soft watercolor', genre: 'Fantasy', mood: 'Warm and wholesome',
        cast: [{ name: 'Ember', description: 'Small, round green dragon with short horns, tiny wings and big worried eyes. A huge knitted orange scarf.' }, { name: 'Maud', description: 'Old woman with a kind, wrinkled face and a gray braid. Long purple cloak with a hood.' }],
        places: [{ name: 'Snowy forest camp', description: 'A small clearing in a snowy pine forest, warm firelight on blue snow.', landmarks: ['fallen log', 'campfire', 'tall pine with a lantern'] }],
    },
    {
        id: 'spooky', title: 'The house with one light', art: '/studio/ideas/spooky.webp', alt: 'Two friends with a lantern look up at a dark house with one lit window',
        premise: 'Nobody has lived in the house on the hill for forty years, but every night one window is lit. Dev and Sam go up to switch it off, and somebody opens the door.',
        artStyle: 'Painted graphic novel', genre: 'Spooky', mood: 'Mysterious',
        cast: [{ name: 'Dev', description: 'Man of about 20, tall, short curly black hair. Dark jacket and jeans, carries an old lantern.' }, { name: 'Sam', description: 'Woman of about 20 with straight black hair to her shoulders. Red wool coat and gray scarf.' }],
        places: [{ name: 'House on the hill', description: 'A tall, crooked wooden house in the fog under a full moon, one window glowing yellow.', landmarks: ['bare tree', 'iron gate', 'crooked house', 'full moon'] }],
    },
    {
        id: 'comedy', title: 'The cat runs the café', art: '/studio/ideas/comedy.webp', alt: 'A serious orange cat in an apron serves coffee to a confused man in a suit',
        premise: 'The owner is on vacation and has left the café to Señor Beans, a very serious cat. A food critic walks in and orders something that isn’t fish.',
        artStyle: 'Classic newspaper strip', genre: 'Comedy', mood: 'Funny',
        cast: [{ name: 'Señor Beans', description: 'Plump orange tabby cat who stands on two legs, with a very serious face. White apron.' }, { name: 'Mr. Plum', description: 'Thin man of about 50, balding, with a long nose. Blue suit and red tie.' }],
        places: [{ name: 'Corner café', description: 'A small cream-colored café with hanging lamps.', landmarks: ['coffee machine', 'wooden counter', 'round tables', 'front door'] }],
    },
    {
        id: 'history', title: 'The door under the museum', art: '/studio/ideas/history.webp', alt: 'Two people with a lantern look into an ancient hall lit by torches',
        premise: 'The night guard finds a stone door that isn’t on any plan of the museum. Behind it the torches are still burning, and someone has set out two cups.',
        artStyle: 'Bold ink and flat color', genre: 'History', mood: 'Dramatic',
        cast: [{ name: 'Dr. Amal Reyes', description: 'Woman of about 45 with a sun-browned face and dark hair in a bun. Dusty hat, khaki shirt and trousers, leather satchel.' }, { name: 'Walt', description: 'Broad man of about 60 with a gray mustache. Navy guard uniform and cap, ring of keys.' }],
        places: [{ name: 'Hidden hall', description: 'An ancient stone hall with painted columns in blue, red and gold, lit by torches.', landmarks: ['stone doorway', 'row of painted columns', 'low table with two cups'] }],
    },
    {
        id: 'friends', title: 'The rooftop band', art: '/studio/ideas/friends.webp', alt: 'Four friends play music on a rooftop at sunset',
        premise: 'Four friends have one song, one rooftop and one evening before Kei moves away. The song still has no ending.',
        artStyle: 'Color anime', genre: 'Everyday life', mood: 'Warm and wholesome',
        cast: [{ name: 'Kei', description: 'Man of about 19 with messy black hair. Navy jacket, white T-shirt, red electric guitar.' }, { name: 'Mio', description: 'Woman of about 19 with long brown hair. Cream cardigan and dark skirt, plays a black keyboard.' }, { name: 'Tomo', description: 'Tall man of about 19 with short wavy hair. Olive jacket, yellow bass guitar.' }, { name: 'Rin', description: 'Woman of about 18 with short black hair. Red T-shirt, plays white drums.' }],
        places: [{ name: 'City rooftop', description: 'A flat rooftop at sunset, pink clouds and a wide city skyline.', landmarks: ['stairwell door', 'wire fence', 'water tank'] }],
    },
];

/** The comic people can read on the dashboard. It was made with the Studio. */
export const SAMPLE: Idea & { pages: { src: string; wide: boolean; alt: string }[] } = {
    id: 'sample', title: 'The map in the bottle', art: '/studio/sample/1.webp', alt: 'A girl in a red coat and her dog walk past a bottle on a beach',
    premise: 'Nora and her dog Biscuit find a bottle on the beach. There is a map inside.',
    artStyle: 'Bold ink and flat color', genre: 'Adventure', mood: 'Warm and wholesome',
    cast: [{ name: 'Nora', description: 'Girl of about 8 with a short brown bob and bangs. Red coat with black buttons, blue jeans, yellow rubber boots.', under18: true }, { name: 'Biscuit', description: 'Light brown puppy with darker ears, a brown patch on its side and a red collar.' }],
    places: [{ name: 'Lighthouse beach', description: 'A sandy beach with calm blue water on a sunny day.', landmarks: ['wooden pier', 'open sea', 'red and white lighthouse'] }],
    pages: [
        { src: '/studio/sample/1.webp', wide: true, alt: 'Nora and her dog walk along the beach toward a bottle. Caption: A beach walk turned into a curious discovery.' },
        { src: '/studio/sample/2.webp', wide: false, alt: 'Nora kneels and holds the bottle. She says: I think there’s something inside!' },
        { src: '/studio/sample/3.webp', wide: false, alt: 'Nora unfolds a map. Caption: Inside was a map, with a path leading toward the lighthouse. Biscuit says: Woof!' },
        { src: '/studio/sample/4.webp', wide: true, alt: 'Nora points at the lighthouse. Caption: With the map in hand, Nora and Biscuit set off on a new adventure.' },
    ],
};

/** Fills a new story with an idea. Photos, length and language stay as they were. */
export const applyIdea = (story: Story, { title, premise, artStyle, genre, mood, cast, places }: Idea): Story => ({
    ...story, title, premise, artStyle, genre, mood, colors: '',
    cast: cast.map(c => newMember(c)), places: places.map(p => newPlace(p)),
});
