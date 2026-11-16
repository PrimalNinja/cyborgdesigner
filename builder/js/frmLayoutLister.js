// js/frmLayoutLister.js
// Layout lister - opens designer for add/edit
// (c) 2025 Cyborg Unicorn Pty Ltd.

function frmLayoutLister(strFormID_a, objOS_a, objParameters_a)
{
	var m_objThis       = this;
	var m_strFormID     = strFormID_a;
	var api             = objOS_a;
	var m_objParameters = objParameters_a || {};

	var m_strType    = m_objParameters.type    || '';
	var m_strSubType = m_objParameters.subtype || '';

	var m_objLister = null;
	var m_objConfig = null;
	var m_arrData   = [];

	// ============================================================
	// PRIVATE
	// ============================================================

	function getTargetClass()
	{
		return 'ge-frmLayoutLister-' + m_strFormID.replace(/[^a-zA-Z0-9]/g, '');
	}

	function buildServerResponse(arrItems_a, intOffset_a, intLimit_a, strSearch_a, arrOrder_a)
	{
		var arrFields     = m_objConfig.fields     || [];
		var arrOperations = m_objConfig.operations || [];
		var arrRows       = [];

		for (var intI = 0; intI < arrItems_a.length; intI++)
		{
			var objItem = arrItems_a[intI];
			var arrRow  = [];

			arrRow.push(getFieldValueByContainerNameDotFieldName(objItem, m_objConfig.rowid || '') || '');

			for (var intJ = 0; intJ < arrFields.length; intJ++)
			{
				var strFieldCode = arrFields[intJ].code.toLowerCase();
				var varValue     = getFieldValueByContainerNameDotFieldName(objItem, strFieldCode);

				if (varValue === undefined || varValue === null)
				{
					varValue = '';
				}

				arrRow.push(varValue);
			}

			arrRows.push(arrRow);
		}

		var arrRendererFields = [];
		arrRendererFields.push({ code: 'ID', caption: 'ID', type: 'STRING', visible: false, sortable: false });

		for (var intK = 0; intK < arrFields.length; intK++)
		{
			arrRendererFields.push(arrFields[intK]);
		}

		var arrOrder_local = arrOrder_a || [];

		if (arrOrder_local.length > 0)
		{
			arrRows.sort(function(arrA_a, arrB_a)
			{
				var intResult = 0;

				for (var intO = 0; intO < arrOrder_local.length; intO++)
				{
					if (intResult === 0)
					{
						var strFieldName = arrOrder_local[intO].fieldname;
						var blnAscending = arrOrder_local[intO].ascending;
						var intColIndex  = -1;

						for (var intF = 0; intF < arrRendererFields.length; intF++)
						{
							if (arrRendererFields[intF].code === strFieldName)
							{
								intColIndex = intF;
							}
						}

						if (intColIndex >= 0)
						{
							var varA   = arrA_a[intColIndex];
							var varB   = arrB_a[intColIndex];
							var numA   = parseFloat(varA);
							var numB   = parseFloat(varB);
							var intCmp = 0;

							if (!isNaN(numA) && !isNaN(numB))
							{
								intCmp = numA - numB;
							}
							else
							{
								var strA = String(varA || '').toLowerCase();
								var strB = String(varB || '').toLowerCase();
								intCmp = strA < strB ? -1 : strA > strB ? 1 : 0;
							}

							if (intCmp !== 0)
							{
								intResult = blnAscending ? intCmp : -intCmp;
							}
						}
					}
				}

				return intResult;
			});
		}

		return {
			control:    { offset: 0, limit: 9999, more: false, total: arrRows.length },
			operations: arrOperations,
			fields:     arrRendererFields,
			data:       arrRows
		};
	}

	function fetchData(cb_a)
	{
		api.listFiles(m_strSubType, '', function(objResponse_a)
		{
			if (objResponse_a.error && objResponse_a.error.length > 0)
			{
				m_arrData = [];
			}
			else
			{
				m_arrData = objResponse_a.data || [];
			}

			if (api.isFunction(cb_a))
			{
				cb_a();
			}
		});
	}

	function renderLister()
	{
		var strTargetClass = getTargetClass();
		var objBody        = api.element('#' + m_strFormID, '.ge-formbody');

		var strHTML = '<div class="gs-form-root">';
		strHTML    += '<div class="' + strTargetClass + ' gs-form-content" style="overflow:hidden;"></div>';
		strHTML    += '</div>';

		objBody.html(strHTML);

		fetchData(function()
		{
			var objInitialData = buildServerResponse(m_arrData, 0, 9999, '', []);

			m_objLister = new listRenderer(api, m_strFormID,
			{
				type:        'LIST',
				flow:        'PAGED',
				target:      strTargetClass,
				allowsearch: true,
				initialData: objInitialData,
				cbLoadData: function(objRequest_a, cb_a)
				{
					var intOffset  = 0;
					var intLimit   = 9999;
					var strSearch  = '';
					var arrOrder   = [];
					var arrParams  = objRequest_a.parameters || [];

					for (var intP = 0; intP < arrParams.length; intP++)
					{
						var objParam = arrParams[intP];

						if (objParam.name === 'offset') { intOffset = parseInt(objParam.value, 10) || 0; }
						if (objParam.name === 'limit')  { intLimit  = parseInt(objParam.value, 10) || 9999; }
						if (objParam.name === 'search') { strSearch = objParam.value || ''; }
						if (objParam.name === 'order')
						{
							try { arrOrder = JSON.parse(objParam.value) || []; }
							catch (objE) { arrOrder = []; }
						}
					}

					fetchData(function()
					{
						cb_a(buildServerResponse(m_arrData, intOffset, intLimit, strSearch, arrOrder));
					});
				},
				cbOnOperation: function(strOperation_a, arrRow_a, strID_a)
				{
					console.log('frmLayoutLister cbOnOperation', strOperation_a, strID_a);
					onOperation(strOperation_a, strID_a);
				},
				cbOnDblClick: function(arrRow_a, strID_a)
				{
					console.log('frmLayoutLister cbOnDblClick', strID_a);
					if (strID_a)
					{
						setTimeout(function() { onOperation('EDIT', strID_a); }, 100);
					}
				}
			});
		});
	}

	function onOperation(strOperation_a, strCode_a)
	{
		var strCode      = strCode_a || '';
		var objOperation = null;

		for (var intI = 0; intI < (m_objConfig.operations || []).length; intI++)
		{
			if (m_objConfig.operations[intI].code === strOperation_a)
			{
				objOperation = m_objConfig.operations[intI];
			}
		}

		if (objOperation)
		{
			if (objOperation.command === 'ENTITYLISTER')
			{
				api.openForm('frmEntityLister',
				{
					type:   objOperation.parameters.type   || 'entitylister',
					entity: objOperation.parameters.entity || '',
					prefix: strCode
				},
				null);
			}
			else if (objOperation.command === 'LAYOUTLISTER')
			{
				api.openForm('frmLayoutLister',
				{
					type:     objOperation.parameters.type     || 'layoutlister',
					subtype:  objOperation.parameters.subtype  || '',
					designer: objOperation.parameters.designer || 'frmFormDesigner'
				},
				null);
			}
			else if (objOperation.command === 'DELETE')
			{
				api.dialogConfirm('Are you sure you want to delete ' + strCode + '?', function(blnYes_a)
				{
					if (blnYes_a)
					{
						api.deleteFile(m_strSubType, strCode, function(objResponse_a)
						{
							if (objResponse_a.error && objResponse_a.error.length > 0)
							{
								api.dialogAlert('Delete failed: ' + objResponse_a.error);
							}
							else if (m_objLister)
							{
								m_objLister.refresh();
							}

							// a deleted menu or layout may be drawn somewhere: redraw
							if (api.isFunction(api.projectChanged))
							{
								api.projectChanged();
							}
						});
					}
				});
			}
			else if (objOperation.command === 'CODE')
			{
				// the layout's code-behind: code/<LAYOUT>--FORM, shown as <layout>.js; merged into frmEntity when it opens
				api.openForm('frmTextEditor',
				{
					entity:    strCode,
					hookpoint: 'FORM',
					language:  'javascript',
					mode:      'edit',
					title:     strCode.toLowerCase() + '.js',
					template:  codeBehindTemplate(strCode)
				},
				null);
			}
			else if (objOperation.command === 'ADD' || objOperation.command === 'EDIT' || objOperation.command === 'VIEW')
			{
				var strDesigner = m_objParameters.designer || 'frmFormDesigner';

				api.openForm(strDesigner,
				{
					subtype: m_strSubType,
					code:    (objOperation.command === 'ADD') ? '' : strCode,
					mode:    objOperation.command.toLowerCase(),
					onSave: function()
					{
						if (m_objLister)
						{
							m_objLister.refresh();
						}
					}
				},
				null);
			}
			else
			{
				api.print('frmLayoutLister: unknown command: ' + objOperation.command);
			}
		}
	}

	// what a new code-behind file starts as: the hooks, documented, all empty
	function codeBehindTemplate(strCode_a)
	{
		var arrLines = [
			'// ' + strCode_a.toLowerCase() + '.js - code behind the ' + strCode_a + ' form.',
			'// Runs when the form opens, before it renders. `this` is this code\'s own object, `api` (os) is the host,',
			'// `form` is the form: form.getValue(\'FIELD\') / form.getValue(\'CONTAINER\', \'FIELD\'), form.setValue(\'FIELD\', value),',
			'// form.field(\'FIELD\') (its input, jQuery), form.element(selector), form.getSections(), form.setTitle(t),',
			'// form.save(), form.close(), form.alert(msg, cb), form.confirm(msg, cb), form.mode (add|edit|view), form.code.',
			'// Control events are bound by name, scoped to this form: a method <FIELD>_on<Event> (FORMDATA) or',
			'// <CONTAINER>__<FIELD>_on<Event> is bound to that control, called (objThis_a, objElement_a, objEvent_a) - the',
			'// element that raised it, the bound element(s), the event. Only the events you write are bound.',
			'// Define any of the hooks below; a this.Form_xxx function replaces the form\'s own.',
			'',
			'var os = api;',
			'var m_strFormID = form.formID;',
			'',
			'// this.DESCRIPTION_onChange = function(objThis_a, objElement_a, objEvent_a)',
			'// {',
			'// \tform.setValue(\'NOTES\', os.element(objThis_a).val());',
			'// };',
			'',
			'this.onLoad = function(form)',
			'{',
			'};',
			'',
			'this.onFieldChange = function(form, strContainer, strField, varValue)',
			'{',
			'};',
			'',
			'// return false to stop the save (say why with form.alert)',
			'this.onBeforeSave = function(form, arrSections)',
			'{',
			'\treturn true;',
			'};',
			'',
			'this.onAfterSave = function(form, objRecord)',
			'{',
			'};',
			'',
			'// return true when the operation (a toolbar button) is handled here',
			'this.onOperation = function(form, strOperation)',
			'{',
			'\treturn false;',
			'};',
			''
		];

		return arrLines.join('\n');
	}

	function fetchConfig(cb_a)
	{
		api.loadFile(m_strType, m_strSubType, function(objResponse_a)
		{
			if (objResponse_a.error && objResponse_a.error.length > 0)
			{
				api.print('frmLayoutLister: config not found for ' + m_strType + '/' + m_strSubType);
				m_objConfig = { fields: [], operations: [] };

				if (api.isFunction(cb_a))
				{
					cb_a();
				}
			}
			else
			{
				m_objConfig = objResponse_a.data || { fields: [], operations: [] };
				m_objConfig.operations = [];

				api.listFiles('entityoperation', m_strSubType, function(objListResponse_a)
				{
					var arrItems = objListResponse_a.data || [];

					for (var intI = 0; intI < arrItems.length; intI++)
					{
						var arrSections   = arrItems[intI].sections || [];
						var strCode       = getFieldValueByContainerNameAndFieldName(arrSections, 'FORMDATA', 'CODE');
						var strCaption    = getFieldValueByContainerNameAndFieldName(arrSections, 'FORMDATA', 'CAPTION');
						var strCommand    = getFieldValueByContainerNameAndFieldName(arrSections, 'FORMDATA', 'COMMAND');
						var strRequires   = getFieldValueByContainerNameAndFieldName(arrSections, 'FORMDATA', 'REQUIRESSELECTION');
						var strParameters = getFieldValueByContainerNameAndFieldName(arrSections, 'FORMDATA', 'PARAMETERS');
						var strOrder      = getFieldValueByContainerNameAndFieldName(arrSections, 'FORMDATA', 'ORDER');
						var objParameters = {};

						if (strParameters.length > 0)
						{
							try
							{
								objParameters = (new Function('return (' + strParameters + ')'))();
							}
							catch (objE)
							{
								api.print('frmLayoutLister: failed to parse parameters for ' + strCode);
							}
						}

						m_objConfig.operations.push(
						{
							code:              strCode,
							caption:           strCaption,
							command:           strCommand,
							requiresselection: toBoolean(strRequires),
							parameters:        objParameters,
							order:             parseInt(strOrder, 10) || 0
						});
					}

					m_objConfig.operations.sort(function(objA_a, objB_a)
					{
						return objA_a.order - objB_a.order;
					});

					if (api.isFunction(cb_a))
					{
						cb_a();
					}
				});
			}
		});
	}

	// ============================================================
	// FORM EVENTS
	// ============================================================

	this.Form_allowMultipleInstances = function()
	{
		return true;
	};

	this.Form_canClose = function()
	{
		return true;
	};

	this.Form_isDirty = function()
	{
		return false;
	};

	this.Form_onBeforeClose = function()
	{
	};

	this.Form_onBroadcast = function(strQueue_a, strMessage_a, objMessageData_a)
	{
	};

	this.Form_onClick = function()
	{
	};

	this.Form_onDblClick = function(objThis_a, objElement_a, objEvent_a)
	{
	};

	this.Form_onFocus = function(objParameters_a)
	{
		if (m_objLister)
		{
			m_objLister.refresh();
		}
	};

	// how big a window this form wants (the host sizes and places it)
	this.Form_getWindowSize = function()
	{
		var intScreenWidth = api.element(window).width();
		var intScreenHeight = api.element(window).height();

		return { width: Math.floor(intScreenWidth * 0.7), height: Math.floor(intScreenHeight * 0.7) };
	};

	this.Form_onLoad = function()
	{
		api.setFormTitle(m_strFormID, m_objConfig ? (m_objConfig.title || m_strSubType) : m_strSubType);

		fetchConfig(function()
		{
			api.setFormTitle(m_strFormID, m_objConfig.title || m_strSubType);
			renderLister();
		});
	};

	this.Form_onResize = function(intWidth_a, intHeight_a)
	{
	};

	this.FormTitle_onClick = function()
	{
	};
}