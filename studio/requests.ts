/** What the writer and the artist are asked for a story. The Studio and the admin sandbox both use these, so a test there says what people get. */
import { artDirection, audienceFor, childNote, figuresIn, isCover, isNews, isShortStory, lengthId, ratioOf } from './story';
import type { CastMember, Panel, Story } from './types';

export const languageName = (code: string) => new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
export const safetyFor = (people: CastMember[]) => childNote(people.filter(p => p.under18).map(p => p.name || 'This person'));

const aboutStory = (story: Story) => ({
    premise: story.premise, figures: figuresIn(story.cast), language: languageName(story.language),
    cast: story.cast.map(({ id, name, description }) => ({ id, name, description })),
    places: story.places.map(({ id, name, description, landmarks }) => ({ id, name, description, landmarks })),
    genre: story.genre, tone: story.mood, audience: audienceFor(story),
});
export const storyboardBody = (story: Story) => ({ ...aboutStory(story), panelCount: story.panelCount });
export const storyBody = (story: Story) => ({ ...aboutStory(story), length: lengthId(story), pictureBook: !!story.pictureBook, toldByCharacter: !!story.toldByCharacter });
export const castBody = (story: Story) => ({
    cast: story.cast.map(({ name, description }) => ({ name, description })), premise: story.premise, genre: story.genre, tone: story.mood,
    language: languageName(story.language), figures: figuresIn(story.cast),
});

/** Pictures in a short story: wide ones span the page, the others stand beside the words */
const pictureShape = (story: Story, id: string) => isNews(story) ? '4:3' : !isShortStory(story) ? ratioOf(story.panels, id)
    : isCover(id) ? '2:3' : story.pictureBook ? '1:1' : story.prose?.find(b => b.panel === id)?.beside ? '3:4' : '3:2';

export const peopleIn = (story: Story, panel: Panel): CastMember[] => panel.characters.map(c => story.cast.find(m => m.id === c.id)).filter((m): m is CastMember => !!m);
/** One picture, without the reference pictures that go along */
export const pictureBody = (story: Story, panel: Panel) => {
    const { id } = panel, people = peopleIn(story, panel);
    return {
        type: isCover(id) ? `${id}-cover` : isShortStory(story) || isNews(story) ? 'illustration' : 'panel', artStyle: artDirection(story), aspectRatio: pictureShape(story, id), ...((isShortStory(story) || isNews(story)) && { shortStory: true, pictureBook: !!story.pictureBook }),
        panel: { placeId: panel.placeId, shot: panel.shot, time: panel.time, characters: panel.characters, action: panel.action },
        cast: people.map(({ id, name, description }) => ({ id, name, description })),
        places: story.places.filter(p => p.id === panel.placeId).map(({ id, name, description, landmarks }) => ({ id, name, description, landmarks })),
        prompt: safetyFor(people), figures: figuresIn(people),
    };
};
