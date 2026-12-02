# CyborgDesigner v20261116

CyborgDesigner is a JavaScript-based designer for layouts, currently including but not limited to:

- Application Layouts
- Dashboard Layouts
- Database Schemas
- Form Layouts
- Menu Layouts
- Report Layouts
- AI Orchestrations

Designed to be meta-data driven using JSON objects with callbacks for renderers. Very flexible. You can create your own layouts and your own datatypes. Then the only thing you really need to code for your application is a renderer.

Live demonstration at https://cyborgunicorn.com.au

# Cyborg App Builder v20261116

Cyborg App Builder is a JavaScript-based application builder, a work in progress demonstrating:

- CyborgDesigner
- Basic Windowing

Designed to be GUI/data driven with minimal code and infrastructure.

- Julian

## Menus (builder/)

Menus are `menulayout` documents (`ws/menulayout/<code>.json`), made in the Menu Designer (DEVELOPER → Menus → Add /
Edit): the MENUITEMS container is the bar, every other container is a submenu, and an item with action SUBMENU and
`{ submenu: 'NAME' }` drops that container down. `menuRenderer` draws the DEVELOPER and MAIN bars from them and
redraws when a menu is saved. Saving a menu also writes its items as records of the MENUOPERATION entity
(`ws/menuoperation/<MENU>--<ITEM>.json`: caption, menu, submenu, order, action, action data, permissions, icon,
tip, enabled) - operations that sit on a menu rather than an entity's toolbar, so hooks and permissions can cover
them as they do entity operations; stale ones are deleted on save. The Menu Designer is its own component
(`js/cyborgMenuDesigner.js`, `css/cyborgMenuDesigner.css`), forked from the form designer. The `menu` / `menuitem`
records of earlier versions are kept but no longer read. The JS under `builder/js/` is the same as CyborgShell's
Application Builder; `builder/js/os.js` is the PHP host (windows + `ws/server.php`).

## Tests (tests/)

`node tests/builder-smoke.js` drives the builder under `php -S` in a headless browser (needs node, playwright and php)
and checks what every form must keep: the Close / Save toolbar at the top, no yellow buttons and no button row at the
bottom, toolbar buttons dimmed (never hidden) when they cannot be used, the code editor filling its window, Code on
an entity loading `js/frmEntity.js` renamed `frmEntity_<ENTITY>`, Save writing `ws/formlayout/<entity>.js` beside the
layout, the lister then opening that form, Delete removing it. It cleans up after itself and exits non-zero on a
failure.
