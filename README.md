# ameursault.de

My personal website. Plain HTML, CSS and a little JavaScript: no framework, no build step.
Hosted on GitHub Pages from the `main` branch.

## Change things

| I want to…                  | Edit                                                     |
| --------------------------- | -------------------------------------------------------- |
| change a project            | `projects.json` (projects without a `group` show as small pills under "More projects"; title, `group`, one line, cover `image`, longer text, `gallery` pictures (`"photo": true` for a normal photo instead of a film strip), links) |
| change the About text       | `index.html`, the `<div class="about">` block            |
| change colours              | `css/style.css`, the `:root` block at the top            |
| connect my Substack         | `scripts/fetch_substack.py`, the `FEED_URL` line         |
| add a book to the reading list | `books.json`: `{ "title", "author", "cover": "img/books/….webp", "status": "read" or "reading", "review": "about 100 words" }`, covers 300×450 |
| add a paper or video        | `finds.json`: `{ "kind": "Paper" or "Video", "title", "by", "url", "note", "image": { "src": "img/finds/….webp", "width": 640, "height": 360, "alt" }, "credit", "links": [extra links] }`, shown on `papers.html` in the order listed; pictures 640×360 |

Then commit and push. The site updates within a minute or two.
After changing `css/style.css` or a file in `js/`, raise the `?v=` number where the HTML pages link it, so browsers fetch the new version instead of a cached one.

## See it locally (fish)

```fish
cd ~/Documents/01_Studium/04_Veranstaltungen/Website/ameursault.de
python3 -m http.server 8000
```

Open http://localhost:8000. (Opening `index.html` directly does not load the projects:
browsers block reading `projects.json` from a `file://` page.)

## Substack posts

`.github/workflows/substack.yml` runs `scripts/fetch_substack.py` every hour, because
Substack often turns GitHub's servers away. It writes the latest 5 articles (title, subtitle, date,
link) to `posts.json`, commits only if something changed, and then publishes the site.
While the feed is empty, `posts.json` stays `[]` and the Writing section looks as it always did.
If the feed cannot be read, the last list stays.

## Credits

Fonts (same as my LauzHack project), all SIL Open Font License 1.1, subset to Latin and
self-hosted: JetBrains Mono (all text), Newsreader, narrowed (the name).
Licences in `fonts/OFL-*.txt`. The oar dots come from my own linocut of a rowing boat.
The SO-101 picture is rendered from my MuJoCo simulation of TheRobotStudio's open-source
SO-ARM100 model (Apache 2.0).
