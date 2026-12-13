import {
    parseCollectionHighlights,
    parsePopularToday,
    parseVortexHome,
    selectPublishedCollections
} from '../../sources/VortexScans/VortexScansDiscover'

describe('VortexScans discovery', () => {
    test('recovers an empty monthly payload without inventing post identity', () => {
        const cover = 'https://storage.vortexscans.org/upload/series/featured/test.png'
        const card = (id: number, slug: string) => ({ id, slug, postTitle: slug, featuredImage: cover })
        const first = card(121, 'first')
        const second = card(245, 'second')
        const ambiguous = card(518, 'ambiguous')
        const wrongCover = card(872, 'wrong-cover')
        const rank = (id: number, slug: string) => ({ id, slug, title: slug, coverImage: cover })
        const page = (monthlyPosts: unknown[]) => `<script>$_TSR.router=($R=>$R[0]=${JSON.stringify({
            combinedSliderPosts: [first, ambiguous, wrongCover],
            latestMangaPosts: [second, card(519, 'ambiguous')],
            todayPosts: { data: { posts: [first] } },
            monthlyPosts,
            hasPinnedSeriesSection: false,
            latestReleaseFilters: ['latest', 'new'],
            perPage: 36,
            transformedTopSeries: [
                rank(1, 'unmatched'),
                { ...rank(2, 'second'), tags: [{ name: 'Gore' }] },
                rank(3, 'ambiguous'),
                rank(4, 'first'),
                { ...rank(5, 'wrong-cover'), coverImage: cover + '?different' }
            ]
        })})([])</script>`

        const home = parseVortexHome(page([]))
        expect(home.popular.map((post) => post.id)).toEqual([245, 121])
        expect(home.latest[0]?.ratingGenres).toContainEqual({ name: 'Gore' })
        expect(home.featured.map((post) => post.id)).toEqual([121, 518, 872])
        const ratingOnly = parseVortexHome(page([]), true)
        expect(ratingOnly.popular.map((post) => post.id)).toEqual([245, 121, 872])
        expect(ratingOnly.latest[0]?.ratingGenres).toContainEqual({ name: 'Gore' })
        expect(() => parseVortexHome(page([first]))).toThrow('conflicting canonical identity')
    })

    test('parses popular titles and resolves their serialized post IDs', () => {
        const html = `
            <script>window.data=[{id:42,slug:"the-series"}]</script>
            <section>
                <h2>Popular Today</h2>
                <a href="/series/the-series" title="The Series">
                    <img src="https://cdn.test/the-series.webp">
                    <img src="/theme/flags/manhwa.svg" alt="MANHWA">
                </a>
            </section>
        `

        expect(parsePopularToday(html)).toEqual([{
            id: '42:the-series',
            title: 'The Series',
            cover: 'https://cdn.test/the-series.webp',
            subtitle: 'Manhwa'
        }])
    })

    test('filters and orders collections, then orders their works', () => {
        const collections = selectPublishedCollections({
            collections: [
                { id: 2, slug: 'second', title: 'Second', displayOrder: 2 },
                { id: 3, slug: 'hidden', title: 'Hidden', isPublished: false },
                { id: 1, slug: 'first', title: 'First', displayOrder: 1 }
            ]
        })
        expect(collections.map((item) => item.title)).toEqual(['First', 'Second'])

        const results = parseCollectionHighlights({
            collection: {
                id: 1,
                slug: 'staff-picks',
                title: 'Staff Picks',
                works: [
                    {
                        id: 2,
                        position: 2,
                        post: {
                            id: 22,
                            slug: 'later',
                            postTitle: 'Later',
                            seriesType: 'MANHUA'
                        }
                    },
                    {
                        id: 1,
                        position: 1,
                        post: {
                            id: 11,
                            slug: 'first',
                            postTitle: 'First',
                            seriesType: 'MANHWA'
                        }
                    }
                ]
            }
        })
        expect(results.map((item) => item.id)).toEqual([
            '11:first',
            '22:later'
        ])
    })
})
