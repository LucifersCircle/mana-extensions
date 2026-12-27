# Pirate Vodka Extensions

Mana extensions maintained by Lucifers Circle.

## Installation

Add `https://mana.pirate.vodka` as a repository in Mana, then install the extensions you want.

## Available Extensions

| Extension                                | Website                                              | Language |
| ---------------------------------------- | ---------------------------------------------------- | -------- |
| [GenzToons](src/sources/GenzToons)       | [genztoons.org](https://genztoons.org)               | English  |
| [GourmetScans](src/sources/GourmetScans) | [gourmetsupremacy.com](https://gourmetsupremacy.com) | English  |
| [MangaStash](src/sources/MangaStash)     | [mangastash.org](https://mangastash.org)             | English  |
| [MangaSushi](src/sources/MangaSushi)     | [mangasushi.org](https://mangasushi.org)             | English  |
| [MangaTaro](src/sources/MangaTaro)       | [mangataro.org](https://mangataro.org)               | English  |
| [Marumaru](src/sources/Marumaru)         | [marumaru123.com](https://marumaru123.com)           | Korean   |
| [QiScans](src/sources/QiScans)           | [qimanhwa.com](https://qimanhwa.com)                 | English  |
| [VortexScans](src/sources/VortexScans)   | [vortexscans.org](https://vortexscans.org)           | English  |
| [VyManga](src/sources/VyManga)           | [mangavyvy.net](https://mangavyvy.net)               | English  |

## Development

Requires [Node.js](https://nodejs.org) v24 or later.

```sh
npm install
npm run conformance # Types, linting, and formatting
npm run bundle      # Build the extensions
npm run dev         # Try the extensions in the app
```

Code follows the [Inkdex Contributing Guidelines](https://github.com/inkdex/extensions/blob/master/.github/CONTRIBUTING.md), with the differences listed in [AGENTS.md](AGENTS.md).
