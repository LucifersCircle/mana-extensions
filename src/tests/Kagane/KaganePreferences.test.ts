/* SPDX-License-Identifier: GPL-3.0-or-later */
import { CloudflareError } from '@mana-app/types'
import { Target } from '../../sources/Kagane'
import { KaganeApi } from '../../sources/Kagane/KaganeApi'
import { MIRRORS,
    Settings } from '../../sources/Kagane/KaganeModels'
import { editionSection } from '../../sources/Kagane/KaganeParsers'
import { browseDefaults,
    matchesPreferences,
    searchBody } from '../../sources/Kagane/KaganeSearch'

const globals = globalThis as unknown as Record<string, unknown>
const previous = globals.ObjectStore
const saved = new Map<string, unknown>()
const id = '019c2c36-6664-78c4-b6e9-8f2b24559819'
const other = '4f078eb5-d8b5-5bb8-9163-f2cec710edff'
const row = { title: 'Test', series_id: other, cover_image_id: id, source_id: id, format: 'Manhwa', content_rating: 'Safe', translated_language: 'en', title_language: 'en', is_disturbing: false }
const tags = [{ id: 'a', tag_name: 'Adventure' }, { id: 'b', tag_name: 'Travel' }]
type Field = { id: string, didChange(value: unknown): Promise<void>, action(): Promise<void> }

function fixture() {
    const target = new Target()
    const { api } = target as unknown as { api: KaganeApi }
    api.sources = async () => [{ source_id: id, title: 'Group', source_type: 'Official' }]
    api.languages = async () => ['en', 'ko']
    api.genres = async () => [{ id: 'genre', genre_name: 'Drama' }]
    api.tags = async () => tags
    return { target, api, settings: () => (target as unknown as { settings(): Promise<Settings> }).settings() }
}

beforeEach(() => {
    saved.clear()
    globals.ObjectStore = {
        get: async (key: string) => saved.get(key),
        set: async (key: string, value: unknown) => saved.set(key, value),
        remove: async (key: string) => saved.delete(key)
    }
})
afterEach(() => { globals.ObjectStore = previous })

test('Kagane keeps browse choices across launches and resets filters separately', async () => {
    const { target, settings } = fixture()
    expect(MIRRORS).toEqual(['kagane.org', 'kagane.moe'])
    saved.set('Kagane.mirror', 'kagane.cx')
    expect((await settings()).mirror).toBe('kagane.org')
    const menu = await target.getPreferenceMenu() as unknown as { sections: { children: Field[] }[] }
    const fields = menu.sections.flatMap(section => section.children)
    const field = (key: string) => {
        const match = fields.find(entry => entry.id.startsWith(key))
        if (!match) throw new Error(`Missing field ${key}`)
        return match
    }
    await field('excludedGenres').didChange({ included: ['genre'], excluded: [] })
    await field('excludedSources').didChange({ included: [id], excluded: [] })
    await field('originalLanguages').didChange(['ko'])
    await field('translatedLanguages').didChange(['en'])
    await field('dataSaver').didChange(true)
    await field('excludedTags:').didChange({ included: ['a+b'], excluded: [] })
    const prefs = await fixture().settings()
    expect(searchBody({ page: 1 }, prefs, tags)).toMatchObject({
        source_id: [id], original_language: ['ko'], translated_language: ['en'],
        genres: { values: ['genre'], match_all: true }, tags: { values: ['a', 'b'] }
    })
    const sample = { ...row, genres: ['genre'], tags: ['b'] }
    expect(matchesPreferences(sample, prefs, browseDefaults(prefs))).toBe(true)
    expect(matchesPreferences({ ...sample, tags: [] }, prefs, browseDefaults(prefs))).toBe(false)
    await field('excludedSources').didChange({ included: [], excluded: [id] })
    const excluded = await settings()
    expect(matchesPreferences(sample, excluded, browseDefaults(excluded))).toBe(false)
    await field('resetContentFilters').action()
    expect(await settings()).toMatchObject({ includedTags: [], includedGenres: [], excludedSources: [], originalLanguages: [], translatedLanguages: [], dataSaver: true })
    await field('resetAll').action()
    expect((await settings()).dataSaver).toBe(false)
})

test('Kagane starts recommendations alongside details and shows both rows before staff', async () => {
    const { target, api } = fixture()
    const similar = jest.fn(async () => [row])
    api.similar = similar
    api.series = async () => {
        expect(similar).toHaveBeenCalledTimes(1)
        return { ...row, series_id: id, tracker_id: id, series_staff: [{ name: 'Example', role: 'Author' }] }
    }
    api.trackerSeries = async () => [{ ...row, id: other, source: { id, title: 'Group', source_type: 'Official' } }]
    const result = await target.getContent(id)
    expect(result.additionalInfo?.map(section => section.id)).toEqual(['other-editions', 'similar', 'staff'])
})

test('Other Editions keeps restrictions when tracker metadata is sparse', async () => {
    const prefs = await fixture().settings()
    const edition = { id: other, title: 'Example', cover_image_id: id, translated_language: 'en', content_rating: 'Safe' }
    const section = (fields = {}, overrides = {}) => editionSection([{ ...edition, ...fields }], id, { ...prefs, ...overrides })
    expect(section()?.title).toBe('Other Editions')
    expect(section({ content_rating: undefined })).toBeUndefined()
    expect(section({ content_rating: 'Pornographic' }, { contentRatings: ['Safe'] })).toBeUndefined()
    expect(section({ source_id: id }, { excludedSources: [id] })).toBeUndefined()
    expect(section({}, { excludedSources: [id] })).toBeUndefined()
    expect(section({}, { excludedGenres: ['genre'] })).toBeUndefined()
    expect(section({}, { hideDisturbing: true })).toBeUndefined()
    expect(section({ is_disturbing: true }, { hideDisturbing: true })).toBeUndefined()
    expect(section({ is_disturbing: false }, { hideDisturbing: true })).toBeDefined()
})

test('settings surface a genre challenge but tolerate an ordinary network error', async () => {
    const { api, target } = fixture()
    api.genres = async () => { throw new CloudflareError('https://kagane.org/') }
    await expect(target.getPreferenceMenu()).rejects.toBeInstanceOf(CloudflareError)
    api.genres = async () => { throw new Error('Offline') }
    await expect(target.getPreferenceMenu()).resolves.toBeDefined()
})
