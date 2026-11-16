// Cyborg Menu Designer demo
// (c) 2026 Cyborg Unicorn Pty Ltd.
// This software is released under MIT License.
//
// The App Builder's Menu Designer on its own: cyborgMenuDesigner (its own component) with the menu datatype set (the same option set
// frmMenuDesigner passes), and the Preview tab drawn by the builder's own menuRenderer from the layout as it is
// edited - so the preview is exactly the bar the builder would show. The layout IS the menu: the Top level
// container is the bar, every other container is a submenu, and an item with action SUBMENU and
// { submenu: 'NAME' } drops that container down. Clicking a preview item reports its action in the status line;
// the Data tab is the portable JSON (a menulayout document) the builder saves.

$(document).ready(function()
{
	var g_strTarget = '#gecd';
	var g_arrSections = sampleSections();
	var g_objPreviewMenu = null;
	var g_strStatus = '';

	// ============================================================
	// DATATYPES (as frmMenuDesigner)
	// ============================================================

	var g_arrActions = [
		{ code: 'ENTITYLISTER', value: 'ENTITYLISTER - list an entity: { entity: "CODE" }' },
		{ code: 'LAYOUTLISTER', value: 'LAYOUTLISTER - list layouts: { subtype: "formlayout", designer: "frmFormDesigner" }' },
		{ code: 'OPENENTITYFORM', value: 'OPENENTITYFORM - open a record: { entity: "CODE", code: "CODE", mode: "edit" }' },
		{ code: 'OPENFORM', value: 'OPENFORM - open a form by name: { form: "frmProject", parameters: {} }' },
		{ code: 'SUBMENU', value: 'SUBMENU - open a submenu: { submenu: "CONTAINERNAME" }' }
	];

	var g_arrNativeDatatypes = [
		{ type: 'nativetextbox', caption: 'Native Text', container: false, properties: [] },
		{ type: 'nativemultilinetextbox', caption: 'Native Multiline Text', container: false, properties: [] },
		{ type: 'nativeyesno', caption: 'Native Yes/No', container: false, properties: [] },
		{ type: 'nativeselect', caption: 'Native Select', container: false, properties: [] }
	];

	var g_arrDatatypes = [
		{ type: '--', caption: 'Items', container: false, properties: [] },
		{ type: 'menuitem', caption: 'Menu Item', container: false, properties: [
			{ name: 'name', label: 'Name', datatype: 'nativetextbox', showinbuilder: true },
			{ name: 'action', label: 'Action', datatype: 'nativeselect', options: g_arrActions, showinbuilder: true },
			{ name: 'actiondata', label: 'Action Data (JSON)', datatype: 'nativemultilinetextbox', lines: 5 },
			{ name: 'permissions', label: 'Permissions (comma separated)', datatype: 'nativetextbox' },
			{ name: 'icon', label: 'Icon', datatype: 'nativetextbox' },
			{ name: 'tip', label: 'Tool Tip', datatype: 'nativetextbox' },
			{ name: 'isenabled', label: 'Enabled', datatype: 'nativeyesno', value: true, showinbuilder: true },
			{ name: 'metadata', label: 'Meta Data', datatype: 'nativemultilinetextbox' }
		]},
		{ type: 'separator', caption: 'Separator', container: false, properties: [
			{ name: 'name', label: 'Name', datatype: 'nativetextbox' }
		]}
	];

	var g_arrContainers = [
		{ type: '--', caption: 'Submenus', container: false, properties: [] },
		{ type: 'verticalcontainer', caption: 'Submenu', container: true, properties: [
			{ name: 'name', label: 'Name (what SUBMENU items refer to)', datatype: 'nativetextbox', showinbuilder: true },
			{ name: 'label', label: 'Label', datatype: 'nativetextbox', showinbuilder: true },
			{ name: 'tooltip', label: 'Tool Tip', datatype: 'nativetextbox' },
			{ name: 'metadata', label: 'Meta Data', datatype: 'nativemultilinetextbox' }
		]}
	];

	// ============================================================
	// SAMPLE: File / Edit / Help bar, File > Export as a nested submenu
	// ============================================================

	function item(strName_a, strCaption_a, strAction_a, strActionData_a)
	{
		return { id: getGUID('field-'), type: 'menuitem', name: strName_a, caption: strCaption_a, action: strAction_a, actiondata: strActionData_a, permissions: '', icon: '', tip: '', isenabled: true, container: false, metadata: '' };
	}

	function separator(strName_a)
	{
		return { id: getGUID('field-'), type: 'separator', name: strName_a, caption: 'Separator', container: false };
	}

	function submenu(strName_a, strLabel_a, arrChildren_a)
	{
		return { id: getGUID('container-'), type: 'verticalcontainer', name: strName_a, label: strLabel_a, caption: strLabel_a, children: arrChildren_a };
	}

	function sampleSections()
	{
		return [
			{
				id: getGUID('section-'),
				caption: 'Menu Header',
				visible: false,
				containers: [
					{
						id: getGUID('container-'),
						type: 'verticalcontainer',
						name: 'MENUHEADER',
						label: 'Menu Header',
						caption: 'Menu Header',
						children: [
							{ id: getGUID('field-'), type: 'textbox', caption: 'Code', label: 'Code', name: 'CODE', value: 'MAIN', required: true, container: false, metadata: '' },
							{ id: getGUID('field-'), type: 'textbox', caption: 'Description', label: 'Description', name: 'DESCRIPTION', value: 'Application menu', container: false, metadata: '' },
							{ id: getGUID('field-'), type: 'checkbox', caption: 'Is Enabled?', label: 'Is Enabled?', name: 'ISENABLED', value: true, container: false, metadata: '' }
						]
					}
				]
			},
			{
				id: getGUID('section-'),
				caption: 'Menu',
				visible: true,
				containers: [
					{
						id: getGUID('container-'),
						type: 'verticalcontainer',
						name: 'MENUITEMS',
						label: 'Top level',
						caption: 'Top level',
						locked: true,
						children: [
							item('FILE', 'File', 'SUBMENU', "{ submenu: 'FILE' }"),
							item('EDIT', 'Edit', 'SUBMENU', "{ submenu: 'EDIT' }"),
							item('HELP', 'Help', 'SUBMENU', "{ submenu: 'HELP' }")
						]
					},
					submenu('FILE', 'File', [
						item('NEW', 'New', 'OPENENTITYFORM', "{ entity: 'DOCUMENT', code: '', mode: 'add' }"),
						item('OPEN', 'Open...', 'ENTITYLISTER', "{ entity: 'DOCUMENT' }"),
						item('SAVE', 'Save', 'OPENFORM', "{ form: 'frmSave' }"),
						item('SAVEAS', 'Save As...', 'OPENFORM', "{ form: 'frmSaveAs' }"),
						separator('SEP1'),
						item('EXPORT', 'Export', 'SUBMENU', "{ submenu: 'EXPORTMENU' }")
					]),
					submenu('EXPORTMENU', 'Export', [
						item('EXPORTPDF', 'As PDF...', 'OPENFORM', "{ form: 'frmExport', parameters: { format: 'pdf' } }"),
						item('EXPORTCSV', 'As CSV...', 'OPENFORM', "{ form: 'frmExport', parameters: { format: 'csv' } }")
					]),
					submenu('EDIT', 'Edit', [
						item('CUT', 'Cut', 'OPENFORM', "{ form: 'frmClipboard', parameters: { op: 'cut' } }"),
						item('COPY', 'Copy', 'OPENFORM', "{ form: 'frmClipboard', parameters: { op: 'copy' } }"),
						item('PASTE', 'Paste', 'OPENFORM', "{ form: 'frmClipboard', parameters: { op: 'paste' } }")
					]),
					submenu('HELP', 'Help', [
						item('ABOUT', 'About...', 'OPENFORM', "{ form: 'frmAbout' }")
					])
				]
			}
		];
	}

	// the forms the sample's OPENFORM items name (menuRenderer opens a form only when it exists on the page; here
	// they are stand-ins, so the click is reported instead of a window opening)
	window.frmSave = function() { };
	window.frmSaveAs = function() { };
	window.frmExport = function() { };
	window.frmClipboard = function() { };
	window.frmAbout = function() { };

	// ============================================================
	// PREVIEW: the builder's menuRenderer over a stand-in host that serves the layout being edited
	// ============================================================

	function previewHost()
	{
		var m_objThis = this;

		this.element = function(strScope_a, strElement_a)
		{
			var objResult = null;

			if (strElement_a === undefined)
			{
				objResult = $(strScope_a);
			}
			else
			{
				objResult = $(strElement_a, strScope_a);
			}

			return objResult;
		};

		this.isFunction = function(fn_a)
		{
			return typeof fn_a === 'function';
		};

		this.print = function(strMessage_a)
		{
			g_strStatus = strMessage_a;
			$('.gemd-status').text(strMessage_a);
		};

		// the builder would open the lister or form; the demo reports what the item asked for
		this.openForm = function(strFormName_a, objParameters_a, cb_a)
		{
			m_objThis.print('Clicked: opens ' + strFormName_a + ' with ' + JSON.stringify(objParameters_a || {}));
		};

		// menuRenderer asks for menulayout/<code>: the layout as it is in the designer right now
		this.loadFile = function(strType_a, strCode_a, cb_a)
		{
			cb_a({ error: '', data: { code: strCode_a, sections: g_arrSections } });
		};
	}

	function renderPreview(objRaw_a)
	{
		var strHTML = '';

		g_arrSections = objRaw_a.sections || objRaw_a || g_arrSections;
		strHTML += '<div class="gsmd-preview">';
		strHTML += '<div class="gsmd-note">The bar below is drawn by the App Builder\'s menuRenderer from the layout on the Layout tab. Click an item: a SUBMENU drops its container down, anything else reports the action it would run.</div>';
		strHTML += '<div class="gemd-previewbar gscd-maintabbar"></div>';
		strHTML += '<div class="gemd-status gsmd-status">' + escapeHTML(g_strStatus || 'Nothing clicked yet.') + '</div>';
		strHTML += '</div>';
		$(g_strTarget + ' .gemd-layoutpreview').html(strHTML);
		g_objPreviewMenu = new menuRenderer(new previewHost(), g_strTarget + ' .gemd-previewbar', 'main');
	}

	function renderData(objRaw_a)
	{
		g_arrSections = objRaw_a.sections || objRaw_a || g_arrSections;
		$(g_strTarget + ' .gemd-layoutdata').html('<div style="padding:8px;overflow:auto;"><pre>' + escapeHTML(JSON.stringify(objRaw_a, null, 4)) + '</pre></div>');
	}

	function escapeHTML(strText_a)
	{
		return String(strText_a).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	}

	// ============================================================
	// START
	// ============================================================

	function createMenuLayout()
	{
		new cyborgMenuDesigner(
		{
			cbElement: function(strScope_a, strElement_a)
			{
				return (strElement_a === undefined) ? $(strScope_a) : $(strElement_a, strScope_a);
			},
			cbDataRenderer:       renderData,
			cbPreviewRenderer:    renderPreview,
			target:               g_strTarget,
			datatypes:            g_arrDatatypes,
			containers:           g_arrContainers,
			allowNativeDatatypes: false,
			allowSections:        false,
			hideHiddenSections:   true,
			fieldsLabel:          'menu items',
			containersLabel:      'submenus',
			datatypesHeading:     'Menu items',
			containersHeading:    'Submenus',
			showContainerNames:   true,
			nativeDatatypes:      g_arrNativeDatatypes,
			layoutSections:       g_arrSections
		});
	}

	element('#gecd-maintabbar', '.gecd-menu').on('click', function()
	{
		element('#gecd-maintabbar', '.gecd-maintabbutton').removeClass('active');
		element('#gecd-maintabbar', '.gecd-menu').addClass('active');
		createMenuLayout();
	});

	createMenuLayout();
});
