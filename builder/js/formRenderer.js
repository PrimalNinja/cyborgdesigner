// Modern form renderer for Cyborg Designer forms v20260512
// (c) 2026 Cyborg Unicorn Pty Ltd.
// This software is released under MIT License.

function formRenderer(objOS_a, strFormID_a, objParameters_a)
{
    var m_objThis = this;
    var m_strFormID = strFormID_a;
    var os = objOS_a;
    var m_objParameters = objParameters_a || {};
    
    // Configuration
    var m_arrLayoutSections = m_objParameters.layoutSections || [];
    var m_blnReadOnly = m_objParameters.readonly || false;
    var m_strMode = m_objParameters.mode || 'edit'; // add, edit, view
	var m_strTarget = m_objParameters.target || '';
    var m_cbOnChange = m_objParameters.onChange || null;
    var m_cbOnFieldChange = m_objParameters.onFieldChange || null;	// (strContainerName, strFieldName, varValue) on every input change
    var m_cbOnValidate = m_objParameters.onValidate || null;
    var m_cbOnOperation = m_objParameters.onOperation || null;
    var m_cbOnBrowse = m_objParameters.cbOnBrowse || null;

    // State
    var m_objData = {};
    var m_blnDirty = false;
    var m_arrDataSources = [];
    
    // ====================================================================================
    // HELPERS ============================================================================
    
	// Helper to collect all data fields from layout sections
	function collectDataFields()
	{
		var arrFields = [];
		
		for (var intS = 0; intS < m_arrLayoutSections.length; intS++)
		{
			var objSection = m_arrLayoutSections[intS];
			if (objSection.containers)
			{
				for (var intC = 0; intC < objSection.containers.length; intC++)
				{
					var objContainer = objSection.containers[intC];
					if (objContainer.children)
					{
						for (var intF = 0; intF < objContainer.children.length; intF++)
						{
							var objField = objContainer.children[intF];
							// Only include data fields (not buttons, headings, etc.)
							if (objField.type !== 'button' && objField.type !== 'heading' && objField.type !== 'instructionaltext')
							{
								arrFields.push({
									containerName: objContainer.name,
									fieldName: objField.name,
									fieldType: objField.type,
									fieldClass: makeFieldClass(objContainer.name, objField.name),
									fullName: getFullName(objContainer.name, objField.name)
								});
							}
						}
					}
				}
			}
		}
		
		return arrFields;
	}

    function doNothing()
    {
    }
    
    function htmlEncode(strValue_a)
    {
        var strResult = strValue_a || '';
        strResult = String(strResult).replace(/&/g, '&amp;');
        strResult = strResult.replace(/</g, '&lt;');
        strResult = strResult.replace(/>/g, '&gt;');
        strResult = strResult.replace(/"/g, '&quot;');
        strResult = strResult.replace(/'/g, '&#39;');
        return strResult;
    }
	
	function toBoolean(strValue_a)
	{
		return (strValue_a === 'yes' || strValue_a === 'true' || strValue_a === '1' || strValue_a === true);
	}
    
    function makeFieldClass(strContainerName_a, strFieldName_a)
    {
		var strFullName = getFullName(strContainerName_a, strFieldName_a);
		
        // Create a consistent field class from field name
        return 'ge-field-' + strFullName.replace(/[^A-Za-z0-9_]/g, '-');
    }
    
    function getFullName(strContainerName_a, strFieldName_a)
    {
		return strContainerName_a.toUpperCase() + getNameSeparator() + strFieldName_a.toUpperCase();
    }
	
	function getNameSeparator()
	{
		return '__';
	}
    
    function setDirty(blnDirty_a)
    {
        m_blnDirty = blnDirty_a;
        
        if (m_cbOnChange && typeof m_cbOnChange === 'function')
        {
            m_cbOnChange(m_blnDirty);
        }
    }
    
    // ====================================================================================
    // FIELD RENDERERS ====================================================================
    
    function renderField_Textbox(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strValue = objField_a.value || '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var blnRequired = objField_a.required;
        var blnReadOnly = objField_a.readonly || m_blnReadOnly;
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <label class="gscr-form-label">';
        strHTML += htmlEncode(strLabel);
        if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
        strHTML += '  </label>';
        strHTML += '  <input type="text" ';
        strHTML += '    class="ge-input ge-textbox ' + strFieldClass + ' form-control ' + strClasses + '" ';
        strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '    value="' + htmlEncode(strValue) + '" ';
        strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnReadOnly) { strHTML += '    readonly '; }
        if (objField_a.length) { strHTML += '    maxlength="' + objField_a.length + '" '; }
        strHTML += '  />';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    function renderField_Number(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strValue = objField_a.value || '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var blnRequired = objField_a.required;
        var blnReadOnly = objField_a.readonly || m_blnReadOnly;
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <label class="gscr-form-label">';
        strHTML += htmlEncode(strLabel);
        if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
        strHTML += '  </label>';
        strHTML += '  <input type="number" ';
        strHTML += '    class="ge-input ge-number ' + strFieldClass + ' form-control ' + strClasses + '" ';
        strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '    value="' + htmlEncode(strValue) + '" ';
        strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnReadOnly) { strHTML += '    readonly '; }
        strHTML += '  />';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    function renderField_Date(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strValue = objField_a.value || '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var blnRequired = objField_a.required;
        var blnReadOnly = objField_a.readonly || m_blnReadOnly;
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <label class="gscr-form-label">';
        strHTML += htmlEncode(strLabel);
        if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
        strHTML += '  </label>';
        strHTML += '  <input type="date" ';
        strHTML += '    class="ge-input ge-date ' + strFieldClass + ' form-control ' + strClasses + '" ';
        strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '    value="' + htmlEncode(strValue) + '" ';
        strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnReadOnly) { strHTML += '    readonly '; }
        strHTML += '  />';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    function renderField_Checkbox(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strValue = objField_a.value || '';
        var blnChecked = toBoolean(strValue);
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var blnRequired = objField_a.required;
        var blnReadOnly = objField_a.readonly || m_blnReadOnly;
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group gscr-form-check">';
        strHTML += '  <input type="checkbox" ';
        strHTML += '    class="ge-input ge-checkbox ' + strFieldClass + ' form-check-input ' + strClasses + '" ';
        strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '    value="yes" ';
        strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnChecked) { strHTML += '    checked '; }
        if (blnReadOnly) { strHTML += '    disabled '; }
        strHTML += '  />';
        strHTML += '  <label class="gscr-form-label gscr-form-check-label">';
        strHTML += htmlEncode(strLabel);
        if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
        strHTML += '  </label>';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    function renderField_MultilineTextbox(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strValue = objField_a.value || '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var blnRequired = objField_a.required;
        var blnReadOnly = objField_a.readonly || m_blnReadOnly;
        var strClasses = objField_a.classes || '';
        var intRows = objField_a.lines || 4;
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <label class="gscr-form-label">';
        strHTML += htmlEncode(strLabel);
        if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
        strHTML += '  </label>';
        strHTML += '  <textarea ';
        strHTML += '    class="ge-input ge-textarea ' + strFieldClass + ' form-control ' + strClasses + '" ';
        strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '    rows="' + intRows + '" ';
        strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnReadOnly) { strHTML += '    readonly '; }
        if (objField_a.length) { strHTML += '    maxlength="' + objField_a.length + '" '; }
        strHTML += '  >';
        strHTML += htmlEncode(strValue);
        strHTML += '</textarea>';
        strHTML += '</div>';
        
        return strHTML;
    }
    
	function renderField_List(objField_a, strContainerName_a)
	{
		var strHTML = '';
		var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
		var strValue = objField_a.value || '';
		var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
		var blnRequired = objField_a.required;
		var blnReadOnly = objField_a.readonly || m_blnReadOnly;
		var strClasses = objField_a.classes || '';
		var arrOptions = objField_a.options || [];
		
		// If read-only, render as textbox instead of dropdown
		if (blnReadOnly)
		{
			strHTML += '<div class="gscr-form-group">';
			strHTML += '  <label class="gscr-form-label">';
			strHTML += htmlEncode(strLabel);
			if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
			strHTML += '  </label>';
			strHTML += '  <input type="text" ';
			strHTML += '    class="ge-input ge-textbox ' + strFieldClass + ' form-control ' + strClasses + '" ';
			strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
			strHTML += '    value="' + htmlEncode(strValue) + '" ';
			strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
			strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
			strHTML += '    readonly ';
			strHTML += '  />';
			strHTML += '</div>';
		}
		else
		{
			// Register datasource if provided
			if (objField_a.datasource)
			{
				m_arrDataSources.push({
					fieldName: objField_a.name,
					source: objField_a.datasource,
					filter: objField_a.datafilter || ''
				});
			}
			
			strHTML += '<div class="gscr-form-group">';
			strHTML += '  <label class="gscr-form-label">';
			strHTML += htmlEncode(strLabel);
			if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
			strHTML += '  </label>';
			strHTML += '  <select ';
			strHTML += '    class="ge-input ge-select ' + strFieldClass + ' form-control ' + strClasses + '" ';
			strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
			strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
			strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
			strHTML += '  >';
			
			// Add blank option
			strHTML += '<option value="">-- Select --</option>';
			
			// Add options
			for (var intI = 0; intI < arrOptions.length; intI++)
			{
				var objOption = arrOptions[intI];
				var strOptionValue = objOption.value || objOption.code || '';
				var strOptionText = objOption.description || objOption.value || '';
				var blnSelected = (strOptionValue === strValue);
				
				strHTML += '<option value="' + htmlEncode(strOptionValue) + '"';
				if (blnSelected) { strHTML += ' selected'; }
				strHTML += '>';
				strHTML += htmlEncode(strOptionText);
				strHTML += '</option>';
			}
			
			strHTML += '  </select>';
			strHTML += '</div>';
		}
		
		return strHTML;
	}
    
    function renderField_Button(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <button type="button" ';
        strHTML += '    class="btn btn-primary ' + strFieldClass + ' ' + strClasses + '" ';
        strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
        strHTML += '  >';
        strHTML += htmlEncode(strLabel);
        strHTML += '  </button>';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    // instructional text: a paragraph of guidance (the designer's "Instructional Text"); it carries no data
    function renderField_InstructionalText(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var strClasses = objField_a.classes || '';

        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <p class="gscr-instructionaltext ' + strClasses + '">';
        strHTML += htmlEncode(strLabel);
        strHTML += '  </p>';
        strHTML += '</div>';

        return strHTML;
    }

    function renderField_Heading(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <h4 class="gscr-heading ' + strClasses + '">';
        strHTML += htmlEncode(strLabel);
        strHTML += '  </h4>';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    function renderField_URL(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strValue = objField_a.value || '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var blnRequired = objField_a.required;
        var blnReadOnly = objField_a.readonly || m_blnReadOnly;
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <label class="gscr-form-label">';
        strHTML += htmlEncode(strLabel);
        if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
        strHTML += '  </label>';
        strHTML += '  <input type="url" ';
        strHTML += '    class="ge-input ge-url ' + strFieldClass + ' form-control ' + strClasses + '" ';
        strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '    value="' + htmlEncode(strValue) + '" ';
        strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnReadOnly) { strHTML += '    readonly '; }
        strHTML += '  />';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    function renderField_GPS(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strValue = objField_a.value || '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var blnRequired = objField_a.required;
        var blnReadOnly = objField_a.readonly || m_blnReadOnly;
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <label class="gscr-form-label">';
        strHTML += htmlEncode(strLabel);
        if (blnRequired) { strHTML += ' <span class="gscr-text-danger">*</span>'; }
        strHTML += '  </label>';
        strHTML += '  <div class="gscr-input-group">';
        strHTML += '    <input type="text" ';
        strHTML += '      class="ge-input ge-gps ' + strFieldClass + ' form-control ' + strClasses + '" ';
        strHTML += '      name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '      value="' + htmlEncode(strValue) + '" ';
        strHTML += '      placeholder="latitude,longitude" ';
        strHTML += '      data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '      data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnReadOnly) { strHTML += '      readonly '; }
        strHTML += '    />';
        strHTML += '    <div class="gscr-input-group-append">';
        strHTML += '      <button class="ge-gps-button btn btn-outline-secondary ' + strFieldClass + '-gps" type="button" data-fieldclass="' + strFieldClass + '">Get Location</button>';
        strHTML += '    </div>';
        strHTML += '  </div>';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    function renderField_Document(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strValue = objField_a.value || '';
        var strLabel = objField_a.label || objField_a.caption || '';	// plain: encoded once where it's written
        var blnRequired = objField_a.required;
        var blnReadOnly = objField_a.readonly || m_blnReadOnly;
        var strClasses = objField_a.classes || '';
        
        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <label class="gscr-form-label">';
        strHTML += htmlEncode(strLabel);
        if (blnRequired)
        {
            strHTML += ' <span class="gscr-text-danger">*</span>';
        }
        strHTML += '  </label>';
        strHTML += '  <div class="gscr-input-group">';
        strHTML += '    <input type="text" ';
        strHTML += '      class="ge-input ge-document ' + strFieldClass + ' form-control ' + strClasses + '" ';
        strHTML += '      name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '      value="' + htmlEncode(strValue) + '" ';
        strHTML += '      placeholder="File path..." ';
        strHTML += '      data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '      data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnReadOnly)
        {
            strHTML += '      readonly ';
        }
        strHTML += '    />';
        strHTML += '    <div class="gscr-input-group-append">';
        strHTML += '      <button class="ge-document-browse btn btn-outline-secondary" type="button" data-fieldclass="' + strFieldClass + '" data-classes="' + htmlEncode(strClasses) + '">Browse</button>';
        strHTML += '    </div>';
        strHTML += '    <input type="file" class="ge-document-fileinput ' + strFieldClass + '-fileinput" style="display:none;" data-fieldclass="' + strFieldClass + '">';
        strHTML += '  </div>';
        strHTML += '</div>';
        
        return strHTML;
    }

    function renderField_Folder(objField_a, strContainerName_a)
    {
        var strHTML       = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strClasses    = htmlEncode(objField_a.classes || '');
        var strValue      = htmlEncode(objField_a.value || '');
        var blnReadOnly   = objField_a.readonly || false;

        strHTML += '<div class="gscr-field-group">';
        strHTML += '  <label class="gscr-form-label">' + htmlEncode(objField_a.caption || objField_a.label || '') + '</label>';
        strHTML += '  <div class="gscr-input-group">';
        strHTML += '    <input type="text" ';
        strHTML += '      class="ge-input ge-folder ' + strFieldClass + ' form-control ' + strClasses + '" ';
        strHTML += '      name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '" ';
        strHTML += '      value="' + strValue + '" ';
        strHTML += '      placeholder="Folder path..." ';
        strHTML += '      data-fieldname="' + htmlEncode(objField_a.name) + '" ';
        strHTML += '      data-containername="' + htmlEncode(strContainerName_a) + '" ';
        if (blnReadOnly)
        {
            strHTML += '      readonly ';
        }
        strHTML += '    />';
        strHTML += '    <div class="gscr-input-group-append">';
        strHTML += '      <button class="ge-folder-browse btn btn-outline-secondary" type="button" data-fieldclass="' + strFieldClass + '" data-classes="' + htmlEncode(strClasses) + '">Browse</button>';
        strHTML += '    </div>';
        strHTML += '  </div>';
        strHTML += '</div>';

        return strHTML;
    }

    function renderField_ImagePicker(objField_a, strContainerName_a)
    {
        var strHTML       = '';
        var strFieldClass = makeFieldClass(strContainerName_a, objField_a.name);
        var strClasses    = htmlEncode(objField_a.classes || '');
        var strValue      = htmlEncode(objField_a.value || '');
        var strLabel      = htmlEncode(objField_a.caption || objField_a.label || '');

        strHTML += '<div class="gscr-form-group">';
        strHTML += '  <label class="gscr-form-label">' + strLabel + '</label>';
        strHTML += '  <input type="hidden"';
        strHTML += '    class="ge-input ge-imagepicker-value ' + strFieldClass + ' ' + strClasses + '"';
        strHTML += '    name="' + htmlEncode(getFullName(strContainerName_a, objField_a.name)) + '"';
        strHTML += '    value="' + strValue + '"';
        strHTML += '    data-fieldname="' + htmlEncode(objField_a.name) + '"';
        strHTML += '    data-containername="' + htmlEncode(strContainerName_a) + '"';
        strHTML += '  />';
        strHTML += '  <div class="gscr-imagepicker-row">';
        strHTML += '    <div class="ge-imagepicker-thumb gscr-imagepicker-thumb ' + strFieldClass + '-thumb">';
        strHTML += '      <span class="gscr-imagepicker-noimage">&#x25A1;</span>';
        strHTML += '    </div>';
        strHTML += '    <div class="gscr-imagepicker-info">';
        strHTML += '      <span class="ge-imagepicker-caption ' + strFieldClass + '-caption gscr-imagepicker-caption">(none)</span>';
        strHTML += '      <div class="gscr-imagepicker-buttons">';
        strHTML += '        <button class="ge-imagepicker-browse gscr-imagepicker-btn btn btn-outline-secondary" type="button"';
        strHTML += '          data-fieldclass="' + strFieldClass + '">&#x1F50D;</button>';
        strHTML += '        <button class="ge-imagepicker-clear gscr-imagepicker-btn btn btn-outline-secondary" type="button"';
        strHTML += '          data-fieldclass="' + strFieldClass + '">&#x2715;</button>';
        strHTML += '      </div>';
        strHTML += '    </div>';
        strHTML += '  </div>';
        strHTML += '</div>';

        return strHTML;
    }

    function renderField_ToolbarButton(objField_a)
    {
        var strHTML      = '';
        var strCaption   = htmlEncode(objField_a.caption || objField_a.label || '');
        var strOperation = objField_a.operation || '';
        var strClasses   = objField_a.classes || '';

        strHTML += '<button type="button" ';
        strHTML += '  class="ge-toolbar-btn btn btn-primary ' + strClasses + '" ';
        strHTML += '  data-operation="' + htmlEncode(strOperation) + '" ';
        strHTML += '>';
        strHTML += strCaption;
        strHTML += '</button>';

        return strHTML;
    }

    function renderField(objField_a, strContainerName_a)
    {
        var strHTML = '';
        var strType = objField_a.type || 'textbox';

        if (objField_a.visible === undefined || toBoolean(objField_a.visible))
        {
            switch (strType)
            {
                case 'textbox':
                    strHTML = renderField_Textbox(objField_a, strContainerName_a);
                    break;
                case 'number':
                    strHTML = renderField_Number(objField_a, strContainerName_a);
                    break;
                case 'date':
                    strHTML = renderField_Date(objField_a, strContainerName_a);
                    break;
                case 'checkbox':
                    strHTML = renderField_Checkbox(objField_a, strContainerName_a);
                    break;
                case 'multilinetextbox':
                    strHTML = renderField_MultilineTextbox(objField_a, strContainerName_a);
                    break;
                case 'list':
                    strHTML = renderField_List(objField_a, strContainerName_a);
                    break;
                case 'button':
                    strHTML = renderField_Button(objField_a, strContainerName_a);
                    break;
                case 'heading':
                    strHTML = renderField_Heading(objField_a, strContainerName_a);
                    break;
                case 'instructionaltext':
                    strHTML = renderField_InstructionalText(objField_a, strContainerName_a);
                    break;
                case 'url':
                    strHTML = renderField_URL(objField_a, strContainerName_a);
                    break;
                case 'gps':
                    strHTML = renderField_GPS(objField_a, strContainerName_a);
                    break;
                case 'document':
                    strHTML = renderField_Document(objField_a, strContainerName_a);
                    break;
                case 'toolbarbutton':
                    strHTML = renderField_ToolbarButton(objField_a);
                    break;
                case 'folder':
                    strHTML = renderField_Folder(objField_a, strContainerName_a);
                    break;
                case 'imagepicker':
                    strHTML = renderField_ImagePicker(objField_a, strContainerName_a);
                    break;
                case 'separator':
                    strHTML = '<hr class="gs-form-separator">';
                    break;
                default:
                    strHTML = renderField_Textbox(objField_a, strContainerName_a);
                    break;
            }
        }

        return strHTML;
    }
    
    // ====================================================================================
    // CONTAINER RENDERERS ================================================================
    
    function renderContainer(objContainer_a, blnShowCaption_a)
    {
        var strHTML = '';
        var strType = objContainer_a.type || 'verticalcontainer';
        var strCaption = htmlEncode(objContainer_a.caption || objContainer_a.label || '');
        var arrChildren = objContainer_a.children || [];
        var strContainerName = objContainer_a.name || '';

        if (objContainer_a.visible === undefined || toBoolean(objContainer_a.visible))
        {
            if (strType === 'horizontalcontainer')
            {
                strHTML += '<div class="gscr-container gscr-containerHorizontal">';

                if (blnShowCaption_a && strCaption.length > 0)
                {
                    strHTML += '<div class="gscr-container-caption">' + strCaption + '</div>';
                }

                strHTML += '<div class="gscr-row">';

                for (var intI = 0; intI < arrChildren.length; intI++)
                {
                    var objChild = arrChildren[intI];
                    strHTML += '<div class="gscr-col">';

                    if (objChild.children)
                    {
                        strHTML += renderContainer(objChild, true);
                    }
                    else
                    {
                        strHTML += renderField(objChild, strContainerName, blnShowCaption_a);
                    }

                    strHTML += '</div>';
                }

                strHTML += '</div>';
                strHTML += '</div>';
            }
            else
            {
                strHTML += '<div class="gscr-container gscr-containerVertical">';

                if (blnShowCaption_a && strCaption.length > 0)
                {
                    strHTML += '<div class="gscr-container-caption">' + strCaption + '</div>';
                }

                for (var intJ = 0; intJ < arrChildren.length; intJ++)
                {
                    var objChild2 = arrChildren[intJ];

                    if (objChild2.children)
                    {
                        strHTML += renderContainer(objChild2, true);
                    }
                    else
                    {
                        strHTML += renderField(objChild2, strContainerName);
                    }
                }

                strHTML += '</div>';
            }
        }

        return strHTML;
    }
    
    // ====================================================================================
    // SECTION RENDERERS ==================================================================

    function renderToolbar(objSection_a)
    {
        var strHTML      = '';
        var arrContainers = objSection_a.containers || [];

        strHTML += '<div class="gscr-toolbar">';

        for (var intI = 0; intI < arrContainers.length; intI++)
        {
            var arrChildren = arrContainers[intI].children || [];
            for (var intJ = 0; intJ < arrChildren.length; intJ++)
            {
                var objBtn = arrChildren[intJ];
                if (objBtn.type === 'toolbarbutton')
                {
                    strHTML += renderField_ToolbarButton(objBtn, true);
                }
            }
        }

        strHTML += '</div>';

        return strHTML;
    }

	function renderSection(objSection_a, blnShowCaption_a)
	{
		var strHTML       = '';
		var strCaption    = htmlEncode(objSection_a.caption || '');
		var arrContainers = objSection_a.containers || [];

		strHTML += '<div class="gscr-section gscr-card gscr-mb-3">';

		if (strCaption.length > 0)
		{
			strHTML += '<div class="gscr-section-header gscr-card-header">';
			strHTML += '  <h5 class="gsMb-0">' + strCaption + '</h5>';
			strHTML += '</div>';
		}

		strHTML += '<div class="gscr-section-content gscr-card-body">';

		for (var intI = 0; intI < arrContainers.length; intI++)
		{
			strHTML += renderContainer(arrContainers[intI], blnShowCaption_a);
		}

		strHTML += '</div>';
		strHTML += '</div>';

		return strHTML;
	}
    
    // ====================================================================================
    // MAIN RENDERER ======================================================================
    
    function renderForm()
    {
		var intI;
		var intVisibleCount = 0;
        var strBodyHTML    = '';
        var strHTML        = '';
        var strToolbarHTML = '';
	
		for (intI = 0; intI < m_arrLayoutSections.length; intI++)
		{
			if ((m_arrLayoutSections[intI].visible === undefined || toBoolean(m_arrLayoutSections[intI].visible)) && m_arrLayoutSections[intI].type !== 'toolbar')
			{ 
				intVisibleCount++; 
			}
		}

        for (intI = 0; intI < m_arrLayoutSections.length; intI++)
        {
            var objSection = m_arrLayoutSections[intI];
			if (objSection.visible === undefined || toBoolean(objSection.visible))
			{
				if (objSection.type === 'toolbar')
				{
					strToolbarHTML += renderToolbar(objSection);
				}
				else
				{
					strBodyHTML += renderSection(objSection, intVisibleCount > 1);
				}
			}
        }

        strHTML += '<div class="gscr-formrenderer">';
        if (strToolbarHTML.length > 0)
        {
            strHTML += strToolbarHTML;
        }
        strHTML += '<div class="gscr-formbody">';
        strHTML += strBodyHTML;
        strHTML += '</div>';
        strHTML += '</div>';
        
        return strHTML;
    }
    
    // ====================================================================================
    // EVENT HANDLERS =====================================================================
    
    function bindEvents()
    {
        // Bind change events to all inputs
        os.element('#' + m_strFormID, '.ge-input').on('change', function()
        {
            var objInput = os.element(this);

            setDirty(true);

            if (m_cbOnFieldChange && typeof m_cbOnFieldChange === 'function')
            {
                m_cbOnFieldChange(objInput.attr('data-containername') || '', objInput.attr('data-fieldname') || '', objInput.is(':checkbox') ? objInput.is(':checked') : objInput.val());
            }
        });

        // Bind toolbar button clicks
        os.element('#' + m_strFormID, '.ge-toolbar-btn').on('click', function()
        {
            var strOperation = os.element(this).attr('data-operation');
            if (m_cbOnOperation && typeof m_cbOnOperation === 'function')
            {
                m_cbOnOperation(strOperation);
            }
        });
        
        // Bind GPS button clicks
        os.element('#' + m_strFormID, '.ge-gps-button').on('click', function()
        {
            var strFieldClass = os.element(this).attr('data-fieldclass');
            getGPSLocation(strFieldClass);
        });
        
        // Bind Folder browse button clicks
        os.element('#' + m_strFormID, '.ge-folder-browse').on('click', function()
        {
            var strFieldClass = os.element(this).attr('data-fieldclass');
            var strClasses = os.element(this).attr('data-classes') || '';

            if (m_cbOnBrowse && typeof m_cbOnBrowse === 'function')
            {
                var strPath = m_cbOnBrowse(strFieldClass, strClasses);
                if (strPath && strPath.length > 0)
                {
                    os.element('#' + m_strFormID, '.' + strFieldClass).val(strPath);
                    setDirty(true);
                }
            }
        });

        // Bind Document browse button clicks
        os.element('#' + m_strFormID, '.ge-document-browse').on('click', function()
        {
            var strFieldClass = os.element(this).attr('data-fieldclass');
            var strClasses = os.element(this).attr('data-classes') || '';
            
            if (m_cbOnBrowse && typeof m_cbOnBrowse === 'function')
            {
                var strPath = m_cbOnBrowse(strFieldClass, strClasses);
                if (strPath && strPath.length > 0)
                {
                    os.element('#' + m_strFormID, '.' + strFieldClass).val(strPath);
                    setDirty(true);
                }
            }
            else
            {
                var objFileInput = os.element('#' + m_strFormID, '.' + strFieldClass + '-fileinput');
                objFileInput.val('');
                objFileInput.trigger('click');
            }
        });
        
        // Bind Document file input change (fallback when no onBrowse callback)
        os.element('#' + m_strFormID, '.ge-document-fileinput').on('change', function()
        {
            var strFieldClass = os.element(this).attr('data-fieldclass');
            var arrFiles = this.files;
            if (arrFiles.length > 0)
            {
                os.element('#' + m_strFormID, '.' + strFieldClass).val(arrFiles[0].name);
                setDirty(true);
            }
        });

        // Bind ImagePicker browse buttons
        os.element('#' + m_strFormID, '.ge-imagepicker-browse').on('click', function()
        {
            var strFieldClass = os.element(this).attr('data-fieldclass');
            openImagePickerPopup(strFieldClass);
        });

        // Bind ImagePicker clear buttons
        os.element('#' + m_strFormID, '.ge-imagepicker-clear').on('click', function()
        {
            var strFieldClass = os.element(this).attr('data-fieldclass');
            setImagePickerValue(strFieldClass, '', '', '');
            setDirty(true);
        });
    }

    function setImagePickerValue(strFieldClass_a, strValue_a, strCaption_a, strImageURL_a)
    {
        // Update hidden input
        os.element('#' + m_strFormID, '.' + strFieldClass_a).val(strValue_a);

        // Update caption
        var objCaption = os.element('#' + m_strFormID, '.' + strFieldClass_a + '-caption');
        if (objCaption.length > 0)
        {
            objCaption.text(strCaption_a.length > 0 ? strCaption_a : '(none)');
        }

        // Update thumb
        var objThumb = os.element('#' + m_strFormID, '.' + strFieldClass_a + '-thumb');
        if (objThumb.length > 0)
        {
            if (strImageURL_a && strImageURL_a.length > 0)
            {
                objThumb.html('<img src="' + strImageURL_a + '" style="width:100%;height:100%;object-fit:contain;" />');
            }
            else
            {
                objThumb.html('<span class="gscr-imagepicker-noimage">&#x25A1;</span>');
            }
        }
    }

    function openImagePickerPopup(strFieldClass_a)
    {
        // Find the field definition to get cbLoadData
        var objFieldDef = null;
        var arrSections = m_arrLayoutSections;

        for (var intS = 0; intS < arrSections.length; intS++)
        {
            var objSection = arrSections[intS];
            if (objSection.containers)
            {
                for (var intC = 0; intC < objSection.containers.length; intC++)
                {
                    var objContainer = objSection.containers[intC];
                    if (objContainer.children)
                    {
                        for (var intF = 0; intF < objContainer.children.length; intF++)
                        {
                            var objField = objContainer.children[intF];
                            if (objField.type === 'imagepicker')
                            {
                                var strFC = makeFieldClass(objContainer.name, objField.name);
                                if (strFC === strFieldClass_a)
                                {
                                    objFieldDef = objField;
                                }
                            }
                        }
                    }
                }
            }
        }

        if (!objFieldDef || typeof objFieldDef.cbLoadData !== 'function')
        {
            return;
        }

        // Build popup HTML
        var strPopupID = 'imagepicker-popup-' + strFieldClass_a;
        var strListID  = 'imagepicker-list-' + strFieldClass_a;

        var strHTML = '';
        strHTML += '<div id="' + strPopupID + '" class="gscr-imagepicker-overlay">';
        strHTML += '  <div class="gscr-imagepicker-popup">';
        strHTML += '    <div class="gscr-imagepicker-popup-header">';
        strHTML += '      <span class="gscr-imagepicker-popup-title">Choose</span>';
        strHTML += '      <button class="ge-imagepicker-popupclose gscr-imagepicker-popupclose btn btn-outline-secondary" type="button">&#x2715;</button>';
        strHTML += '    </div>';
        strHTML += '    <div id="' + strListID + '" class="gscr-imagepicker-popup-body"></div>';
        strHTML += '  </div>';
        strHTML += '</div>';

        // Remove any existing popup
        var objExisting = document.getElementById(strPopupID);
        if (objExisting)
        {
            objExisting.parentNode.removeChild(objExisting);
        }

        // Inject into form
        var objFormEl = document.getElementById(m_strFormID);
        if (!objFormEl)
        {
            objFormEl = document.querySelector('#' + m_strFormID);
        }
        if (objFormEl)
        {
            objFormEl.insertAdjacentHTML('beforeend', strHTML);
        }
        else
        {
            document.body.insertAdjacentHTML('beforeend', strHTML);
        }

        // Close button
        os.element('#' + strPopupID, '.ge-imagepicker-popupclose').on('click', function()
        {
            var objPopup = document.getElementById(strPopupID);
            if (objPopup) { objPopup.parentNode.removeChild(objPopup); }
        });

        // Build gallery using listRenderer
        var objInitialData = null;
        objFieldDef.cbLoadData({ parameters: [] }, function(objResponse_a) { objInitialData = objResponse_a; });

        var objGallery = new listRenderer(os, strListID,
        {
            type: 'GALLERY',
            flow: 'CONTINUOUS',
            thumbsize: { X: 100, Y: 100 },
            imagefield: 'IMAGEURL',
            allowsearch: true,
            initialData: objInitialData,
            cbLoadData: function(objRequest_a, cb_a)
            {
                objFieldDef.cbLoadData(objRequest_a, cb_a);
            },
            cbGetDescription: function(arrRow_a)
            {
                return arrRow_a[0];
            },
            cbOnClick: function(arrRow_a)
            {
                var strValue    = arrRow_a[0] || '';
                var strImageURL = arrRow_a[1] || '';
                var strCaption  = arrRow_a[2] || arrRow_a[0] || '';
                setImagePickerValue(strFieldClass_a, strValue, strCaption, strImageURL);
                setDirty(true);
                var objPopup = document.getElementById(strPopupID);
                if (objPopup) { objPopup.parentNode.removeChild(objPopup); }
            }
        });

        setTimeout(function()
        {
            objGallery.render();
        }, 50);
    }

    function getGPSLocation(strFieldClass_a)
    {
        if (navigator.geolocation)
        {
            navigator.geolocation.getCurrentPosition(
                function(objPosition)
                {
                    var strCoords = objPosition.coords.latitude + ',' + objPosition.coords.longitude;
                    os.element('#' + m_strFormID, '.' + strFieldClass_a).val(strCoords);
                    setDirty(true);
                },
                function(objError)
                {
                    alert('Error getting location: ' + objError.message);
                }
            );
        }
        else
        {
            alert('Geolocation is not supported by this browser.');
        }
    }
    
    // ====================================================================================
    // PUBLIC API =========================================================================
    
    this.render = function()
    {
        var strHTML = renderForm();
		if (m_strTarget.length > 0)
		{
			os.element('#' + m_strFormID, '.' + m_strTarget).html(strHTML);
			bindEvents();
		}
    };
    
	this.getFormJSON = function()
	{
		var arrSections = JSON.parse(JSON.stringify(m_arrLayoutSections));

		for (var intS = 0; intS < arrSections.length; intS++)
		{
			var arrContainers = arrSections[intS].containers || [];

			for (var intC = 0; intC < arrContainers.length; intC++)
			{
				getFormJSON_container(arrContainers[intC]);
			}
		}

		return arrSections;
	};

	function getFormJSON_container(objContainer_a)
	{
		var arrChildren = objContainer_a.children || [];

		for (var intI = 0; intI < arrChildren.length; intI++)
		{
			var objChild = arrChildren[intI];

			if (objChild.children)
			{
				getFormJSON_container(objChild);
			}
			else
			{
				var strName    = getFullName(objContainer_a.name, objChild.name);
				var objElement = os.element('#' + m_strFormID, '[name="' + strName + '"]');

				if (objElement.length > 0)
				{
					if (objChild.type === 'checkbox')
					{
						objChild.value = objElement.is(':checked') ? true : false;
					}
					else
					{
						objChild.value = objElement.val();
					}
				}
				else if (objChild.type === 'checkbox')
				{
					objChild.value = toBoolean(objChild.value) ? true : false;
				}
			}
		}
	}

	this.setFormJSON = function(arrSections_a)
	{
		m_arrLayoutSections = JSON.parse(JSON.stringify(arrSections_a));
		m_objThis.render();
	};

	this.getData = function()
	{
		var objData = {};
		var arrFields = collectDataFields();
		
		for (var intI = 0; intI < arrFields.length; intI++)
		{
			var objField = arrFields[intI];
			var objElement = os.element('#' + m_strFormID, '.' + objField.fieldClass);
			
			if (objElement.length > 0)
			{
				var strValue = '';
				
				if (objField.fieldType === 'checkbox')
				{
					strValue = objElement.is(':checked');
				}
				else
				{
					strValue = objElement.val();
				}
				
				objData[objField.fullName] = strValue;
			}
		}
		
		return objData;
	};
    
	// one field's value, by container and field name (checkboxes as true/false)
	this.getFieldValue = function(strContainerName_a, strFieldName_a)
	{
		var objElement = os.element('#' + m_strFormID, '.' + makeFieldClass(strContainerName_a, strFieldName_a));
		var varResult = null;

		if (objElement.length > 0)
		{
			varResult = objElement.is(':checkbox') ? objElement.is(':checked') : objElement.val();
		}

		return varResult;
	};

	this.setFieldValue = function(strContainerName_a, strFieldName_a, varValue_a)
	{
		var objElement = os.element('#' + m_strFormID, '.' + makeFieldClass(strContainerName_a, strFieldName_a));

		if (objElement.length > 0)
		{
			if (objElement.is(':checkbox'))
			{
				objElement.prop('checked', toBoolean(varValue_a));
			}
			else
			{
				objElement.val(varValue_a);
			}

			setDirty(true);
		}
	};

	// the input element of a field, for anything else code-behind wants to do to it (show, hide, enable, style)
	this.getFieldElement = function(strContainerName_a, strFieldName_a)
	{
		return os.element('#' + m_strFormID, '.' + makeFieldClass(strContainerName_a, strFieldName_a));
	};

	this.setData = function(objData_a)
	{
		var arrFields = collectDataFields();
		
		for (var intI = 0; intI < arrFields.length; intI++)
		{
			var objField = arrFields[intI];
			
			if (objData_a.hasOwnProperty(objField.fullName))
			{
				var strValue = objData_a[objField.fullName];
				var objInput = os.element('#' + m_strFormID, '.' + objField.fieldClass);
				
				if (objInput.length > 0)
				{
					if (objField.fieldType === 'checkbox')
					{
						objInput.prop('checked', toBoolean(strValue));
						objInput.attr('checked', toBoolean(strValue) ? 'checked' : null);
					}
					else if (objField.fieldType === 'imagepicker')
					{
						objInput.val(strValue);
						objInput.attr('value', strValue);
						// Update caption - no image URL available from setData so just show filename
						var strCaption = strValue && strValue.length > 0 ? strValue : '(none)';
						os.element('#' + m_strFormID, '.' + objField.fieldClass + '-caption').text(strCaption);
					}
					else
					{
						objInput.val(strValue);
						objInput.attr('value', strValue);
					}
				}
			}
		}
		
		setDirty(false);
	};
    
	this.validate = function()
	{
		var arrErrors = [];
		var strLabel;
		
		function findFieldElement(strContainerName_a, strFieldName_a)
		{
			var strClass = makeFieldClass(strContainerName_a, strFieldName_a);
			return os.element('#' + m_strFormID, '.' + strClass);
		}

		function getFieldValue(objField_a, objElement_a)
		{
			var varResult = null;

			if (objField_a.type === 'checkbox')
			{
				varResult = objElement_a.is(':checked');
			}
			else
			{
				varResult = $.trim(objElement_a.val());
			}

			return varResult;
		}
		
		// Loop through all sections
		for (var intS = 0; intS < m_arrLayoutSections.length; intS++)
		{
			var objSection = m_arrLayoutSections[intS];

			if (objSection.containers)
			{
				for (var intC = 0; intC < objSection.containers.length; intC++)
				{
					var objContainer = objSection.containers[intC];

					if (objContainer.children)
					{
						traverseChildren(objContainer.children, objContainer.name);
					}
				}
			}
		}

		function traverseChildren(arrChildren_a, strContainerName_a)
		{
			for (var intF = 0; intF < arrChildren_a.length; intF++)
			{
				var objField = arrChildren_a[intF];

				if (objField.children)
				{
					traverseChildren(objField.children, strContainerName_a);
				}
				else if (objField.type !== 'button' && objField.type !== 'heading' && objField.type !== 'instructionaltext' && objField.type !== 'separator' && toBoolean(objField.required))
				{
					var objElement = findFieldElement(strContainerName_a, objField.name);

					if (objElement.length > 0)
					{
						var strValue = getFieldValue(objField, objElement);

						if (objField.type === 'checkbox')
						{
							if (!toBoolean(strValue))
							{
								strLabel = objField.label || objField.caption || objField.name;
								arrErrors.push(strLabel + ' must be checked.');
							}
						}
						else
						{
							if (strValue === null || strValue === undefined || strValue === '')
							{
								strLabel = objField.label || objField.caption || objField.name;
								arrErrors.push(strLabel + ' is required.');
							}
						}
					}
				}
			}
		}
		
		// Custom validation callback
		if (m_cbOnValidate && typeof m_cbOnValidate === 'function')
		{
			var arrCustomErrors = m_cbOnValidate(m_objThis.getData());
			if (arrCustomErrors && arrCustomErrors.length > 0)
			{
				arrErrors = arrErrors.concat(arrCustomErrors);
			}
		}
		
		return arrErrors;
	};
    
    this.isDirty = function()
    {
        return m_blnDirty;
    };
    
    this.clearDirty = function()
    {
        setDirty(false);
    };
    
    this.getDataSources = function()
    {
        return m_arrDataSources;
    };
    
    // ====================================================================================
    // INITIALISATION =====================================================================
    
    function initialise()
    {
        // Render form on load
        m_objThis.render();
    }
    
    initialise();
    return m_objThis;
}