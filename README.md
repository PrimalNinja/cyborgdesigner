# CyborgDesigner v20260512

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

# Cyborg App Builder v20260512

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
