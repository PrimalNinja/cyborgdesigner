// js/startup.js
// Cyborg App Builder startup (PHP host): the DEVELOPER and MAIN menu bars from ws/menulayout/developer and main,
// redrawn when a menu layout is saved in the Menu Designer
// (c) 2025-2026 Cyborg Unicorn Pty Ltd.

var g_objOS = new os();
var g_objDeveloperMenu = null;
var g_objMainMenu = null;

$(document).ready(function()
{
	g_objDeveloperMenu = new menuRenderer(g_objOS, '#ge-developermenu', 'developer');
	g_objMainMenu = new menuRenderer(g_objOS, '#ge-mainmenu', 'main');

	g_objOS.onProjectChanged(function()
	{
		g_objDeveloperMenu.refresh();
		g_objMainMenu.refresh();
	});
});
