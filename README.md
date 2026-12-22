# XEV 9e Stiluxe reveal

An interactive 3D car launch in the browser: pull the cloth off, then change the colour, the time of day and the lamps.
Static files only. No build step, no server code, no calls to other websites.

## Turn on GitHub Pages
Settings > Pages > Build and deployment > Source: **Deploy from a branch** > Branch: **main**, folder: **/ (root)** > Save.
The page then appears at `https://<owner>.github.io/<repo>/`.

## Run it locally
    python3 -m http.server 8000     # then open http://localhost:8000
Opening index.html by double-click does not work, because browsers block ES modules from disk.

## Where things are
| File | What it holds |
|---|---|
| `config.js` | Colours, scenes, camera shots and captions: the per-car settings |
| `app.js` | Loading, the reveal, controls, the draw loop |
| `materials.js`, `pipeline.js` | Paint, glass, ground, sky, final picture and automatic quality |
| `cloth.js` | Cloth simulation |
| `audio.js`, `*.mp3` | Score and effects |
| `car*.glb` | The car at different levels of detail |
| `plaza*`, `day_*`, `dusk_*`, `night_*`, `dawn_high.webp` | Scenery |
| `lib/`, `fonts/` | Third-party code and fonts |

`<meta name="robots" content="noindex,nofollow">` in `index.html` asks search engines to stay away. Remove it when the page goes public.

## Third-party parts
three.js r180 and its meshopt decoder (MIT), Michroma and Saira fonts (SIL Open Font License), scenery photographs from Poly Haven (CC0).
