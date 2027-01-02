/**
 * The admin sandbox asks the writer and the artist exactly what the Studio asks them, and shows the words.
 * The words can be changed for one test. The rules for real people and for children are added after that, so they always hold.
 */
import { isCartoonOnly, PublicPerson } from '../publicPeople';
import { ImageRequest, MINORS_RULE, TextRequest } from './index';
import { storyRequest, tidyStory } from './prose';
import { asDrawnPeople, realPeopleIn, withPeopleRules } from './realPeople';
import { bad, drawingRequest, storyboardRequest, tidyStoryboard, words } from './story';
import { AiError } from './core';

const LONGEST = { writing: 30000, drawing: 8000 };
/** What somebody typed instead of our words, or nothing. Too much is refused, because cutting it would test something else. */
const changedWords = (body: any, longest: number): string => {
    if (body.instructions === undefined) return '';
    if (typeof body.instructions !== 'string' || !body.instructions.trim()) throw bad('The instructions are empty. Write some, or go back to the ones the Studio uses.');
    if (body.instructions.length > longest) throw bad(`The instructions can have at most ${longest.toLocaleString('en-US')} characters.`);
    return body.instructions.trim();
};
/** What was put after the words that can be changed */
const addedTo = (own: string, whole: string) => whole.slice(own.length).trim();

export interface Asked { /** Can be changed for a test */ instructions: string; /** Always sent too */ added: string }
export interface WritingTest extends Asked { request: TextRequest & { schema: any }; people: PublicPerson[]; tidy: (answer: any) => any }

export const writingTest = (body: any): WritingTest => {
    const changed = changedWords(body, LONGEST.writing);
    const ask = (): Pick<WritingTest, 'request' | 'tidy'> => {
        if (body.format === 'comic') { const plan = storyboardRequest(body); return { request: plan.request, tidy: answer => tidyStoryboard(answer, plan) }; }
        if (body.format !== 'story' && body.format !== 'picture-book') throw bad('format must be one of: story, picture-book, comic.');
        const plan = storyRequest({ ...body, pictureBook: body.format === 'picture-book' });
        return { request: plan.request, tidy: answer => tidyStory(answer, plan) };
    };
    const { request, tidy } = ask(), instructions = changed || request.prompt;
    const people = realPeopleIn({ ...body, text: changed });
    const whole = withPeopleRules({ ...request, prompt: instructions }, people);
    return { instructions, added: addedTo(instructions, whole.prompt), request: whole, people, tidy };
};

export interface DrawingTest extends Asked { request: ImageRequest; people: PublicPerson[]; containsMinors: boolean; /** What the check for real people reads */ described: any }

export const drawingTest = (body: any): DrawingTest => {
    const changed = changedWords(body, LONGEST.drawing);
    const { request, containsMinors } = drawingRequest(body);
    const people = realPeopleIn({ ...body, text: changed });
    // They need the label and the one style the Studio puts on them
    if (people.some(p => isCartoonOnly(p.id))) throw new AiError('blocked', 'This person can only be drawn in the Studio, as a satire cartoon.');
    const instructions = changed || request.prompt;
    // The line that keeps children safe is part of the Studio's words, so it goes back in when it was taken out
    const safety = words(body.prompt, 4000);
    const kept = safety && !instructions.includes(safety) ? `${instructions}\n${safety}` : instructions;
    const whole = asDrawnPeople({ ...request, prompt: kept }, people);
    return {
        instructions, people, containsMinors, request: whole,
        added: [addedTo(instructions, whole.prompt), containsMinors && MINORS_RULE].filter(Boolean).join('\n\n'),
        described: changed ? { text: changed } : body,
    };
};
