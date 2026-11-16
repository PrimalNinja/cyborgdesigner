// js/frmTextEditor.js
// Generic code editor form (JS or any language) backed by the OS load/save layer
// (c) 2026 Cyborg Unicorn Pty Ltd.

function frmTextEditor(strFormID_a, objOS_a, objParameters_a)
{
	var m_objThis       = this;
	var m_strFormID     = strFormID_a;
	var api             = objOS_a;
	var m_objParameters = objParameters_a || {};

	var m_strEntity   = m_objParameters.entity   || '';
	var m_strHookPoint = m_objParameters.hookpoint || 'CUSTOM';   // e.g. CUSTOM | BEFOREADD | AFTERADD | BEFOREDELETE | AFTERDELETE
	var m_strLanguage = m_objParameters.language || 'javascript';
	var m_strMode     = m_objParameters.mode     || 'edit';       // edit | view
	var m_cbOnSave    = m_objParameters.onSave   || null;

	var m_strType     = m_objParameters.type     || 'code';       // OS storage type (folder)
	var m_strTitle    = m_objParameters.title    || '';           // shown instead of "Code: entity \ hookpoint"
	var m_strTemplate = m_objParameters.template || '';           // what a new, empty file starts as

	var m_objEditor   = null;
	var m_strSource   = '';
	var m_blnDirty    = false;

	// ============================================================
	// PRIVATE
	// ============================================================

	function getTargetClass()
	{
		return 'ge-frmTextEditor-' + m_strFormID.replace(/[^a-zA-Z0-9]/g, '');
	}

	// storage code is '<entity>--<hookpoint>' honouring the '--' prefix convention
	function getStorageCode()
	{
		var strEntityUC   = (m_strEntity   || '').toUpperCase();
		var strHookUC     = (m_strHookPoint || '').toUpperCase();
		var strResult     = '';

		if (strEntityUC.length > 0)
		{
			strResult = strEntityUC + '--' + strHookUC;
		}
		else
		{
			strResult = strHookUC;
		}

		return strResult;
	}

	function fetchSource(cb_a)
	{
		var strStorageCode = getStorageCode();

		api.loadFile(m_strType, strStorageCode, function(objResponse_a)
		{
			if (objResponse_a.error && objResponse_a.error.length > 0)
			{
				// not found is normal for a new hook - start with the template, if any
				m_strSource = m_strTemplate;
			}
			else
			{
				var objData = objResponse_a.data || {};

				m_strSource = objData.source || '';

				// honour a stored language if present, so the editor opens in the right mode
				if (objData.language && objData.language.length > 0)
				{
					m_strLanguage = objData.language;
				}
			}

			if (api.isFunction(cb_a))
			{
				cb_a();
			}
		});
	}

	function renderEditor()
	{
		var strTargetClass = getTargetClass();
		var objBody        = api.element('#' + m_strFormID, '.ge-formbody');
		var blnReadOnly    = (m_strMode === 'view');

		var strHTML = '<div class="gs-form-root">';
		strHTML    += '<div class="gs-form-toolbar">';
		strHTML    += '<button type="button" class="gs-toolbar-btn" data-operation="CLOSE">Close</button>';

		if (!blnReadOnly)
		{
			strHTML += '<button type="button" class="gs-toolbar-btn" data-operation="SAVE">Save</button>';
		}

		strHTML += '</div>';
		strHTML += '<div class="gs-form-content" style="padding:10px;">';
		strHTML += '<div class="' + strTargetClass + '"></div>';
		strHTML += '</div>';
		strHTML += '</div>';

		objBody.html(strHTML);

		api.element('#' + m_strFormID, '.gs-toolbar-btn').on('click', function()
		{
			var strOperation = api.element(this).attr('data-operation');
			onToolbarOperation(strOperation);
		});

		m_objEditor = new textEditor(api, m_strFormID,
		{
			target:          strTargetClass,
			mode:            'CODE',
			language:        m_strLanguage,
			readonly:        blnReadOnly,
			rows:            20,
			showlinenumbers: true,
			showstatus:      true,
			allowload:       false,   // persistence is owned by this form's Save, not the editor's file buttons
			allowsave:       false,
			initialvalue:    m_strSource,
			placeholder:     'Enter ' + m_strLanguage + ' code...',
			cbOnChange: function(strValue_a)
			{
				m_blnDirty = true;
			}
		});
	}

	function onToolbarOperation(strOperation_a)
	{
		if (strOperation_a === 'CLOSE')
		{
			doClose();
		}
		else if (strOperation_a === 'SAVE')
		{
			doSave();
		}
	}

	function doClose()
	{
		api.closeForm(m_strFormID);
	}

	function doSave()
	{
		var strStorageCode = getStorageCode();
		var strSource      = m_objEditor ? m_objEditor.getValue() : '';

		if (m_strEntity.length === 0)
		{
			api.dialogAlert('Entity is required.');
		}
		else
		{
			var objSaveData =
			{
				code:      strStorageCode,
				entity:    m_strEntity.toUpperCase(),
				hookpoint: m_strHookPoint.toUpperCase(),
				language:  m_strLanguage,
				source:    strSource
			};

			api.saveFile(m_strType, strStorageCode, objSaveData, function(objResponse_a)
			{
				if (objResponse_a.error && objResponse_a.error.length > 0)
				{
					api.dialogAlert('Save failed: ' + objResponse_a.error);
				}
				else
				{
					m_blnDirty = false;

					if (api.isFunction(m_cbOnSave))
					{
						m_cbOnSave(objSaveData);
					}

					api.closeForm(m_strFormID);
				}
			});
		}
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
		var blnCanClose = true;

		if (m_blnDirty)
		{
			// the host closes only on a yes: ask, and close again with the dirty flag cleared
			blnCanClose = false;
			api.dialogConfirm('Code changes are unsaved, are you sure you want to close the form and discard changes?', function(blnYes_a)
			{
				if (blnYes_a)
				{
					m_blnDirty = false;
					api.closeForm(m_strFormID);
				}
			});
		}

		return blnCanClose;
	};

	this.Form_isDirty = function()
	{
		return m_blnDirty;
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
	};

	// how big a window this form wants (the host sizes and places it)
	this.Form_getWindowSize = function()
	{
		var intScreenWidth = api.element(window).width();
		var intScreenHeight = api.element(window).height();

		return { width: Math.min(820, Math.floor(intScreenWidth * 0.6)), height: Math.min(680, Math.floor(intScreenHeight * 0.8)) };
	};

	this.Form_onLoad = function()
	{
		var strModeLabel = (m_strMode === 'view') ? 'View' : 'Edit';
		api.setFormTitle(m_strFormID, (m_strTitle.length > 0) ? strModeLabel + ' ' + m_strTitle : strModeLabel + ' Code: ' + m_strEntity + ' \\ ' + m_strHookPoint);

		console.log('frmTextEditor Form_onLoad mode=' + m_strMode + ' entity=' + m_strEntity + ' hookpoint=' + m_strHookPoint + ' language=' + m_strLanguage);

		fetchSource(function()
		{
			api.setFormTitle(m_strFormID, (m_strTitle.length > 0) ? strModeLabel + ' ' + m_strTitle : strModeLabel + ' Code: ' + m_strEntity + ' \\ ' + m_strHookPoint + ' (' + m_strLanguage + ')');
			renderEditor();
		});
	};

	this.Form_onResize = function(intWidth_a, intHeight_a)
	{
		console.log('Form_onResize');
	};

	this.FormTitle_onClick = function()
	{
	};
}