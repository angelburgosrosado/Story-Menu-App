/** Fills the choice lists (formats, styles, voices and so on) the first time a database is used. */
import * as defaults from '../admin-constants';

const LISTS: Record<string, any[]> = {
    content_categories: defaults.DEFAULT_CATEGORIES.map(({ id, created_at, ...category }: any) => category),
    starting_formats: defaults.DEFAULT_FORMATS,
    creator_flows: defaults.DEFAULT_FLOWS,
    story_goals: defaults.DEFAULT_GOALS,
    usage_modes: defaults.DEFAULT_USAGE_MODES,
    personas: defaults.DEFAULT_PERSONAS,
    styles: defaults.DEFAULT_STYLES,
    prompt_templates: defaults.DEFAULT_PROMPT_TEMPLATES,
    languages: defaults.DEFAULT_LANGUAGES,
    glossary_entries: defaults.DEFAULT_GLOSSARY,
    translation_workflows: defaults.DEFAULT_WORKFLOWS,
    voices: defaults.DEFAULT_VOICES,
    soundtrack_items: defaults.DEFAULT_SOUNDTRACKS,
    narration_workflows: defaults.DEFAULT_NARRATION_WORKFLOWS,
};

/** Only touches a list that is completely empty, so an admin's own edits are never overwritten. */
export async function seedDefaults(query: (sql: string, params?: any[]) => Promise<any>): Promise<void> {
    for (const [table, rows] of Object.entries(LISTS)) {
        const columns = Object.keys(rows[0]).join(', ');
        // Postgres stores unquoted names in lower case, and the JSON keys have to match
        const items = rows.map(row => Object.fromEntries(Object.entries(row).map(([name, value]) => [name.toLowerCase(), value])));
        await query(
            `INSERT INTO ${table} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)
             WHERE NOT EXISTS (SELECT 1 FROM ${table}) ON CONFLICT DO NOTHING`,
            [JSON.stringify(items)]
        );
    }
}
