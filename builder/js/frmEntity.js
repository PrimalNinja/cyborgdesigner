// js/frmEntity.js
// Generic metadata-driven entity form
// (c) 2025 Cyborg Unicorn Pty Ltd.

function frmEntity(strFormID_a, objOS_a, objParameters_a)
{
	var m_objThis       = this;
	var m_strFormID     = strFormID_a;
	var api             = objOS_a;
	var m_objParameters = objParameters_a || {};

	var m_strEntity = m_objParameters.entity || '';
	var m_strCode   = m_objParameters.code   || '';
	var m_strMode   = m_objParameters.mode   || 'edit';   // add | edit | view
	var m_cbOnSave  = m_objParameters.onSave || null;

	var m_objFormLayout   = null;   // loaded from form/<entity>.json
	var m_objFormRenderer = null;
	var m_blnDirty        = false;

	// ============================================================
	// PRIVATE
	// ============================================================

	function getTargetClass()
	{
		return 'ge-frmEntity-' + m_strFormID.replace(/[^a-zA-Z0-9]/g, '');
	}

	// code-behind: code/<ENTITY>--FORM, run once per form instance; what it defines on `this` is merged into this
	// form (hooks onLoad, onFieldChange, onBeforeSave, onAfterSave, onOperation, and any Form_* override)
	var m_objCodeBehind = null;
	var m_objFormAPI = null;

	function loadCodeBehind(cb_a)
	{
		api.loadFile('code', m_strEntity + '--FORM', function(objResponse_a)
		{
			var strSource = '';
			var objCode = {};
			var strKey = '';

			if (objResponse_a && (!objResponse_a.error || objResponse_a.error.length === 0) && objResponse_a.data)
			{
				strSource = String(objResponse_a.data.source || '');
			}

			if (strSource.replace(/\s/g, '').length > 0)
			{
				try
				{
					// the code runs with `this` as its own object, `api` the host and `form` this form's helper
					(new Function('api', 'form', strSource)).call(objCode, api, getFormAPI());

					for (strKey in objCode)
					{
						if (objCode.hasOwnProperty(strKey) && api.isFunction(objCode[strKey]))
						{
							// a Form_ method replaces this form's; anything else is a hook
							if (strKey.indexOf('Form_') === 0)
							{
								m_objThis[strKey] = objCode[strKey];
							}
						}
					}

					m_objCodeBehind = objCode;
				}
				catch (objError_a)
				{
					api.print('frmEntity: code-behind for ' + m_strEntity + ' failed: ' + (objError_a && objError_a.message ? objError_a.message : String(objError_a)));
					m_objCodeBehind = null;
				}
			}

			if (api.isFunction(cb_a))
			{
				cb_a();
			}
		});
	}

	// calls a code-behind hook if there is one; returns what it returned (undefined when there is none)
	function callHook(strHook_a, arrArguments_a)
	{
		var varResult;

		if ((m_objCodeBehind !== null) && api.isFunction(m_objCodeBehind[strHook_a]))
		{
			try
			{
				varResult = m_objCodeBehind[strHook_a].apply(m_objCodeBehind, [getFormAPI()].concat(arrArguments_a || []));
			}
			catch (objError_a)
			{
				api.print('frmEntity: code-behind ' + strHook_a + ' for ' + m_strEntity + ' failed: ' + (objError_a && objError_a.message ? objError_a.message : String(objError_a)));
			}
		}

		return varResult;
	}

	// what code-behind works with: the form's values, its elements, its record and its host
	function getFormAPI()
	{
		if (m_objFormAPI === null)
		{
			m_objFormAPI = {
				api: api,
				formID: m_strFormID,
				entity: m_strEntity,
				code: m_strCode,
				mode: m_strMode,
				parameters: m_objParameters,
				// a field's value: getValue('FORMDATA', 'DESCRIPTION') or getValue('FORMDATA.DESCRIPTION')
				getValue: function(strContainer_a, strField_a)
				{
					var arrParts = splitName(strContainer_a, strField_a);

					return m_objFormRenderer ? m_objFormRenderer.getFieldValue(arrParts[0], arrParts[1]) : null;
				},
				// setValue('FORMDATA', 'DESCRIPTION', 'x') or setValue('FORMDATA.DESCRIPTION', 'x') or setValue('DESCRIPTION', 'x')
				setValue: function(strContainer_a, strField_a, varValue_a)
				{
					var blnDotted = (arguments.length === 2);
					var arrParts = blnDotted ? splitName(strContainer_a) : splitName(strContainer_a, strField_a);

					if (m_objFormRenderer)
					{
						m_objFormRenderer.setFieldValue(arrParts[0], arrParts[1], blnDotted ? strField_a : varValue_a);
					}
				},
				// the selector of a field's control, for binding the usual way: os.element('#' + m_strFormID, form.controlClass('X')).on(...)
				controlClass: function(strContainer_a, strField_a)
				{
					var arrParts = splitName(strContainer_a, strField_a);

					return '.ge-field-' + (arrParts[0] + '__' + arrParts[1]).replace(/[^A-Za-z0-9_]/g, '-');
				},
				// the field's input element (jQuery) for show / hide / enable / style
				field: function(strContainer_a, strField_a)
				{
					var arrParts = splitName(strContainer_a, strField_a);

					return m_objFormRenderer ? m_objFormRenderer.getFieldElement(arrParts[0], arrParts[1]) : api.element('#' + m_strFormID, '.ge-nothing');
				},
				// anything inside this form's window
				element: function(strSelector_a)
				{
					return api.element('#' + m_strFormID, strSelector_a);
				},
				getSections: function()
				{
					return m_objFormRenderer ? m_objFormRenderer.getFormJSON() : [];
				},
				setTitle: function(strTitle_a)
				{
					api.setFormTitle(m_strFormID, strTitle_a);
				},
				save: function()
				{
					doSave();
				},
				close: function()
				{
					api.closeForm(m_strFormID);
				},
				alert: function(strMessage_a, cb_a)
				{
					api.dialogAlert(strMessage_a, cb_a);
				},
				confirm: function(strMessage_a, cb_a)
				{
					api.dialogConfirm(strMessage_a, cb_a);
				}
			};
		}

		return m_objFormAPI;
	}

	// ('FORMDATA', 'CODE'), ('FORMDATA.CODE') or ('CODE', a bare name, taken as FORMDATA's) -> ['FORMDATA', 'CODE']
	function splitName(strContainer_a, strField_a)
	{
		var strContainer = String(strContainer_a || '');
		var strField = (strField_a === undefined) ? '' : String(strField_a);
		var intDot = strContainer.indexOf('.');

		if (strField_a === undefined)
		{
			if (intDot > 0)
			{
				strField = strContainer.substring(intDot + 1);
				strContainer = strContainer.substring(0, intDot);
			}
			else
			{
				strField = strContainer;
				strContainer = 'FORMDATA';
			}
		}

		return [strContainer.toUpperCase(), strField.toUpperCase()];
	}

	function fetchLayout(cb_a)
	{
		console.log('frmEntity fetchLayout loading form/' + m_strEntity);
		api.loadFile('formlayout', m_strEntity, function(objResponse_a)
		{
			console.log('frmEntity fetchLayout response error=' + (objResponse_a.error || '') + ' hasData=' + !!objResponse_a.data);
			if (objResponse_a.error && objResponse_a.error.length > 0)
			{
				api.print('frmEntity: layout not found for form/' + m_strEntity);
				m_objFormLayout = { title: m_strEntity, sections: [] };
			}
			else
			{
				m_objFormLayout = objResponse_a.data || { title: m_strEntity, sections: [] };
			}

			if (api.isFunction(cb_a))
			{
				cb_a();
			}
		});
	}

	function fetchRecord(cb_a)
	{
		api.loadFile(m_strEntity, m_strCode, function(objResponse_a)
		{
			if (api.isFunction(cb_a))
			{
				cb_a(objResponse_a);
			}
		});
	}

	function renderForm()
	{
		var strTargetClass = getTargetClass();
		var objBody        = api.element('#' + m_strFormID, '.ge-formbody');
		var blnReadOnly    = (m_strMode === 'view');
		var arrSections    = JSON.parse(JSON.stringify(m_objFormLayout.sections || []));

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

		m_objFormRenderer = new formRenderer(api, m_strFormID,
		{
			layoutSections: arrSections,
			readonly:       blnReadOnly,
			target:         strTargetClass,
			onChange: function(blnDirty_a)
			{
				m_blnDirty = blnDirty_a;
			},
			onFieldChange: function(strContainerName_a, strFieldName_a, varValue_a)
			{
				callHook('onFieldChange', [strContainerName_a, strFieldName_a, varValue_a]);
			},
			onOperation: function(strOperation_a)
			{
				onToolbarOperation(strOperation_a);
			}
		});

		bindCodeBehindEvents();
		callHook('onLoad');
	}

	// the convention: a code-behind method <FIELD>_on<Event> (or <CONTAINER>__<FIELD>_on<Event>) is bound to that
	// field's control, scoped to this form, and called as (objThis_a, objElement_a, objEvent_a) - objThis_a the element
	// that raised it, objElement_a the bound element(s), objEvent_a the jQuery event. Nothing outside the form is reached.
	function bindCodeBehindEvents()
	{
		var strKey = '';
		var arrMatch = null;
		var arrParts = null;
		var strEvent = '';
		var objElement = null;

		if (m_objCodeBehind !== null)
		{
			for (strKey in m_objCodeBehind)
			{
				if (m_objCodeBehind.hasOwnProperty(strKey) && api.isFunction(m_objCodeBehind[strKey]))
				{
					arrMatch = /^([A-Za-z0-9_]+?)_on([A-Za-z]+)$/.exec(strKey);

					if ((arrMatch !== null) && (arrMatch[1] !== 'Form') && (arrMatch[1].toLowerCase() !== 'form'))
					{
						arrParts = splitName(arrMatch[1].replace('__', '.'));
						strEvent = arrMatch[2].toLowerCase();
						objElement = m_objFormRenderer.getFieldElement(arrParts[0], arrParts[1]);

						if (objElement.length > 0)
						{
							bindOne(objElement, strEvent, m_objCodeBehind[strKey]);
						}
						else
						{
							api.print('frmEntity: code-behind ' + strKey + ' names a field the ' + m_strEntity + ' form does not have');
						}
					}
				}
			}
		}
	}

	function bindOne(objElement_a, strEvent_a, fnHandler_a)
	{
		objElement_a.on(strEvent_a, function(objEvent_a)
		{
			var varResult;

			try
			{
				varResult = fnHandler_a.call(m_objCodeBehind, this, objElement_a, objEvent_a);
			}
			catch (objError_a)
			{
				api.print('frmEntity: code-behind handler failed: ' + (objError_a && objError_a.message ? objError_a.message : String(objError_a)));
			}

			return varResult;
		});
	}

	function onToolbarOperation(strOperation_a)
	{
		// code-behind may take an operation over by returning true
		if (callHook('onOperation', [strOperation_a]) === true)
		{
			doNothing();
		}
		else if (strOperation_a === 'CLOSE')
		{
			doClose();
		}
		else if (strOperation_a === 'SAVE')
		{
			doSave();
		}
	}

	function doNothing()
	{
	}

	function doClose()
	{
		api.closeForm(m_strFormID);
	}

	function doSave()
	{
		var arrErrors = m_objFormRenderer.validate();

		if (arrErrors.length > 0)
		{
			api.dialogAlert('Please fix the following:\n\n' + arrErrors.join('\n'));
		}
		else
		{
			var arrSections    = m_objFormRenderer.getFormJSON();
			var strCode   = (getFieldValueByContainerNameAndFieldName(arrSections, 'FORMDATA', 'CODE') || '').replace(/[^a-zA-Z0-9_\-]/g, '');
			var strPrefix = (m_objParameters.prefix || '').replace(/[^a-zA-Z0-9_\-]/g, '');			var strFullCode    = strPrefix.length > 0 ? strPrefix + '--' + strCode : strCode;
			var intDataVersion = parseInt(getFieldValueByContainerNameAndFieldName(arrSections, 'DATAHEADER', 'DATAVERSION') || '1', 10);

			setFieldValueByContainerNameAndFieldName(arrSections, 'DATAHEADER', 'DATAVERSION', String(intDataVersion + 1));

			if (strCode.length === 0)
			{
				api.dialogAlert('Code is required.');
			}
			else if (callHook('onBeforeSave', [arrSections]) === false)
			{
				// code-behind stopped the save (it says why itself)
				doNothing();
			}
			else
			{
				//var objSaveData = { code: strFullCode, sections: arrSections };
				var objSaveData = { code: strCode, sections: arrSections };

				api.saveFile(m_strEntity, strFullCode, objSaveData, function(objResponse_a)
				{
					if (objResponse_a.error && objResponse_a.error.length > 0)
					{
						api.dialogAlert('Save failed: ' + objResponse_a.error);
					}
					else
					{
						m_blnDirty = false;
						callHook('onAfterSave', [objSaveData]);

						if (api.isFunction(m_cbOnSave))
						{
							m_cbOnSave(objSaveData);
						}

						// every lister of this entity redraws, whoever opened this form
						if (api.isFunction(api.notify))
						{
							api.notify('entitychanged', { entity: m_strEntity, code: strFullCode });
						}

						api.closeForm(m_strFormID);
					}
				});
			}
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
			api.dialogConfirm('Data changes are unsaved, are you sure you want to close the form and discard changes?', function(blnYes_a)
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

		return { width: Math.min(620, Math.floor(intScreenWidth * 0.5)), height: Math.min(640, Math.floor(intScreenHeight * 0.8)) };
	};

	this.Form_onLoad = function()
	{
		var strModeLabel = m_strMode === 'add' ? 'New' : m_strMode === 'view' ? 'View' : 'Edit';
		api.setFormTitle(m_strFormID, strModeLabel + ' ' + m_strEntity);

		console.log('frmEntity Form_onLoad mode=' + m_strMode + ' entity=' + m_strEntity + ' code=' + m_strCode);

		// the code-behind (if any) first, so its Form_ overrides and hooks are in place before anything renders
		loadCodeBehind(function()
		{
			startForm();
		});
	};

	function startForm()
	{
		if (m_strMode === 'view')
		{
			// View: load entity record directly, render readonly - no layout needed
			fetchRecord(function(objResponse_a)
			{
				var objRecord = {};

				if (objResponse_a.error && objResponse_a.error.length > 0)
				{
					api.print('frmEntity: record not found for ' + m_strEntity + '/' + m_strCode);
					m_objFormLayout = { title: m_strEntity, sections: [] };
				}
				else
				{
					objRecord       = objResponse_a.data || {};
					m_objFormLayout = objRecord;
					api.setFormTitle(m_strFormID, 'View ' + (m_objFormLayout.title || m_strEntity) + ': ' + m_strCode);
				}

				renderForm();
			});
		}
		else if (m_strMode === 'add')
		{
			fetchLayout(function()
			{
				// setFieldValueByContainerNameAndFieldName(m_objFormLayout.sections, 'FORMHEADER', 'ENTITYNAME',  '');
				// setFieldValueByContainerNameAndFieldName(m_objFormLayout.sections, 'FORMHEADER', 'CODE',        '');
				// setFieldValueByContainerNameAndFieldName(m_objFormLayout.sections, 'FORMHEADER', 'DESCRIPTION', '');
				// setFieldValueByContainerNameAndFieldName(m_objFormLayout.sections, 'FORMDATA',   'CODE',        '');
				// setFieldValueByContainerNameAndFieldName(m_objFormLayout.sections, 'FORMDATA',   'DESCRIPTION', '');
				// setFieldValueByContainerNameAndFieldName(m_objFormLayout.sections, 'DATAHEADER', 'DATAVERSION', '0');

				api.setFormTitle(m_strFormID, 'New ' + (m_objFormLayout.title || m_strEntity));
				renderForm();
			});
		}
		else
		{
			// Edit: load layout then record, transfer data if version is newer
			fetchLayout(function()
			{
				api.setFormTitle(m_strFormID, 'Edit ' + (m_objFormLayout.title || m_strEntity) + ': ' + m_strCode);

				fetchRecord(function(objResponse_a)
				{
					var arrSections = JSON.parse(JSON.stringify(m_objFormLayout.sections || []));

					if (objResponse_a.error.length === 0 && objResponse_a.data)
					{
						var arrOldSections = objResponse_a.data.sections || [];

						if (isLayoutVersionNewer(arrSections, arrOldSections))
						{
							var strNewVersion = getFieldValueByContainerNameAndFieldName(arrSections, 'FORMHEADER', 'FORMVERSION');
							arrSections = transferFieldValues(arrSections, arrOldSections);
							setFieldValueByContainerNameAndFieldName(arrSections, 'FORMHEADER', 'FORMVERSION', strNewVersion);
						}
						else
						{
							arrSections = arrOldSections;
						}
					}

					m_objFormLayout.sections = arrSections;
					renderForm();
				});
			});
		}
	}

	this.Form_onResize = function(intWidth_a, intHeight_a)
	{
	};

	this.FormTitle_onClick = function()
	{
	};
}