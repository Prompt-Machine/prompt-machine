class FieldBuilderV2 {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.fields = [];
        this.draggedField = null;
        this.onFieldChange = null;
        this.editingFieldId = null;
    }

    init() {
        if (!this.container) {
            console.error('Field builder container not found');
            return;
        }
        
        this.render();
        this.initDragAndDrop();
    }

    setFields(fields) {
        this.fields = fields || [];
        this.render();
    }

    getFields() {
        return this.fields;
    }

    render() {
        if (!this.container) return;

        this.container.innerHTML = `
            <div class="space-y-3">
                <div class="flex items-center justify-between mb-4">
                    <h3 class="text-lg font-semibold text-gray-900">Fields</h3>
                    <button onclick="fieldBuilder.openFieldEditor()" class="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition">
                        <i class="fas fa-plus mr-2"></i>Add Field
                    </button>
                </div>
                
                ${this.fields.length === 0 ? `
                    <div class="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
                        <i class="fas fa-inbox text-4xl text-gray-400 mb-3"></i>
                        <p class="text-gray-600">No fields added yet</p>
                        <p class="text-sm text-gray-500 mt-1">Click "Add Field" to get started</p>
                    </div>
                ` : `
                    <div id="fieldsContainer" class="space-y-3">
                        ${this.fields.map(field => this.renderFieldCard(field)).join('')}
                    </div>
                `}
            </div>
        `;

        this.initDragAndDrop();
    }

    renderFieldCard(field) {
        return `
            <div class="field-card bg-white border border-gray-200 rounded-lg p-4 cursor-move hover:shadow-md transition" 
                 data-field-id="${field.id}" 
                 draggable="true">
                <div class="flex items-center justify-between">
                    <div class="flex items-center flex-1">
                        <i class="fas fa-grip-vertical text-gray-400 mr-3"></i>
                        <div class="flex-1">
                            <div class="flex items-center flex-wrap gap-2">
                                <span class="font-medium text-gray-900">${field.label}</span>
                                <span class="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">${field.type}</span>
                                ${field.required ? '<span class="text-xs bg-red-100 text-red-700 px-2 py-1 rounded">Required</span>' : ''}
                                ${field.isPremium ? '<span class="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">Premium</span>' : ''}
                                ${field.weight > 0 ? `<span class="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">Weight: ${field.weight}</span>` : ''}
                            </div>
                            ${field.helpText ? `<p class="text-sm text-gray-500 mt-1">${field.helpText}</p>` : ''}
                        </div>
                    </div>
                    <div class="flex items-center space-x-2 ml-4">
                        <button onclick="fieldBuilder.editField('${field.id}')" class="text-blue-600 hover:text-blue-800">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button onclick="fieldBuilder.duplicateField('${field.id}')" class="text-green-600 hover:text-green-800">
                            <i class="fas fa-copy"></i>
                        </button>
                        <button onclick="fieldBuilder.deleteField('${field.id}')" class="text-red-600 hover:text-red-800">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    initDragAndDrop() {
        const cards = this.container.querySelectorAll('.field-card');
        
        cards.forEach(card => {
            card.addEventListener('dragstart', (e) => {
                this.draggedField = e.currentTarget;
                e.currentTarget.style.opacity = '0.5';
            });

            card.addEventListener('dragend', (e) => {
                e.currentTarget.style.opacity = '1';
            });

            card.addEventListener('dragover', (e) => {
                e.preventDefault();
                const afterElement = this.getDragAfterElement(e.clientY);
                const draggable = this.draggedField;
                
                if (afterElement == null) {
                    document.getElementById('fieldsContainer')?.appendChild(draggable);
                } else {
                    document.getElementById('fieldsContainer')?.insertBefore(draggable, afterElement);
                }
            });

            card.addEventListener('drop', (e) => {
                e.preventDefault();
                this.updateFieldOrder();
            });
        });
    }

    getDragAfterElement(y) {
        const draggableElements = [...this.container.querySelectorAll('.field-card:not(.dragging)')];

        return draggableElements.reduce((closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;

            if (offset < 0 && offset > closest.offset) {
                return { offset: offset, element: child };
            } else {
                return closest;
            }
        }, { offset: Number.NEGATIVE_INFINITY }).element;
    }

    updateFieldOrder() {
        const cards = this.container.querySelectorAll('.field-card');
        const newOrder = [];
        
        cards.forEach((card, index) => {
            const fieldId = card.dataset.fieldId;
            const field = this.fields.find(f => f.id === fieldId);
            if (field) {
                field.sortOrder = index;
                newOrder.push(field);
            }
        });
        
        this.fields = newOrder;
        if (this.onFieldChange) {
            this.onFieldChange(this.fields);
        }
    }

    openFieldEditor(fieldId = null) {
        const field = fieldId ? this.fields.find(f => f.id === fieldId) : null;
        this.editingFieldId = fieldId;

        const modal = document.createElement('div');
        modal.id = 'fieldEditorModal';
        modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4';
        modal.innerHTML = `
            <div class="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                <div class="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between">
                    <h3 class="text-xl font-bold text-gray-900">${fieldId ? 'Edit Field' : 'Add New Field'}</h3>
                    <button onclick="document.getElementById('fieldEditorModal').remove()" class="text-gray-400 hover:text-gray-600">
                        <i class="fas fa-times text-xl"></i>
                    </button>
                </div>
                
                <div class="p-6 space-y-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Field Label <span class="text-red-500">*</span></label>
                        <input type="text" id="fieldLabel" value="${field?.label || ''}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" placeholder="Enter field label">
                    </div>

                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Field Name (Internal)</label>
                        <input type="text" id="fieldName" value="${field?.name || ''}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" placeholder="field_name">
                    </div>

                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Field Type</label>
                        <select id="fieldType" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" onchange="fieldBuilder.onFieldTypeChange()">
                            <option value="text" ${field?.type === 'text' ? 'selected' : ''}>Text Input</option>
                            <option value="textarea" ${field?.type === 'textarea' ? 'selected' : ''}>Text Area</option>
                            <option value="number" ${field?.type === 'number' ? 'selected' : ''}>Number</option>
                            <option value="select" ${field?.type === 'select' ? 'selected' : ''}>Dropdown Select</option>
                            <option value="multiselect" ${field?.type === 'multiselect' ? 'selected' : ''}>Multi-Select</option>
                            <option value="checkbox" ${field?.type === 'checkbox' ? 'selected' : ''}>Checkboxes</option>
                            <option value="radio" ${field?.type === 'radio' ? 'selected' : ''}>Radio Buttons</option>
                            <option value="date" ${field?.type === 'date' ? 'selected' : ''}>Date Picker</option>
                            <option value="scale" ${field?.type === 'scale' ? 'selected' : ''}>Rating Scale</option>
                        </select>
                    </div>

                    <div id="choicesContainer" class="hidden">
                        <label class="block text-sm font-medium text-gray-700 mb-2">Choices</label>
                        <div id="choicesList" class="space-y-2 mb-2"></div>
                        <button onclick="fieldBuilder.addChoice()" class="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200">
                            <i class="fas fa-plus mr-1"></i>Add Choice
                        </button>
                    </div>

                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Placeholder Text</label>
                        <input type="text" id="fieldPlaceholder" value="${field?.placeholder || ''}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" placeholder="Enter placeholder text">
                    </div>

                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Help Text</label>
                        <textarea id="fieldHelpText" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" placeholder="Helpful description for users">${field?.helpText || ''}</textarea>
                    </div>

                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-2">Weight (for calculations)</label>
                            <input type="number" id="fieldWeight" value="${field?.weight || 0}" min="0" max="100" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500">
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-2">Sort Order</label>
                            <input type="number" id="fieldOrder" value="${field?.sortOrder || 0}" min="0" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500">
                        </div>
                    </div>

                    <div class="flex items-center space-x-6">
                        <label class="flex items-center">
                            <input type="checkbox" id="fieldRequired" ${field?.required ? 'checked' : ''} class="mr-2">
                            <span class="text-sm text-gray-700">Required Field</span>
                        </label>
                        <label class="flex items-center">
                            <input type="checkbox" id="fieldPremium" ${field?.isPremium ? 'checked' : ''} class="mr-2">
                            <span class="text-sm text-gray-700">Premium Field</span>
                        </label>
                    </div>
                </div>

                <div class="sticky bottom-0 bg-gray-50 border-t px-6 py-4 flex justify-end space-x-3">
                    <button onclick="document.getElementById('fieldEditorModal').remove()" class="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
                    <button onclick="fieldBuilder.saveField()" class="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700">Save Field</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        
        if (field?.choices && field.choices.length > 0) {
            this.onFieldTypeChange();
            field.choices.forEach(choice => {
                this.addChoice(choice);
            });
        } else {
            this.onFieldTypeChange();
        }
    }

    onFieldTypeChange() {
        const fieldType = document.getElementById('fieldType')?.value;
        const choicesContainer = document.getElementById('choicesContainer');
        
        if (choicesContainer) {
            if (['select', 'multiselect', 'checkbox', 'radio'].includes(fieldType)) {
                choicesContainer.classList.remove('hidden');
            } else {
                choicesContainer.classList.add('hidden');
            }
        }
    }

    addChoice(choice = null) {
        const choicesList = document.getElementById('choicesList');
        if (!choicesList) return;

        const choiceDiv = document.createElement('div');
        choiceDiv.className = 'flex items-center space-x-2';
        choiceDiv.innerHTML = `
            <input type="text" class="choice-label flex-1 px-3 py-1 border border-gray-300 rounded" placeholder="Choice label" value="${choice?.label || choice?.text || ''}">
            <input type="text" class="choice-value flex-1 px-3 py-1 border border-gray-300 rounded" placeholder="Value" value="${choice?.value || ''}">
            <input type="number" class="choice-weight w-20 px-3 py-1 border border-gray-300 rounded" placeholder="Weight" min="0" max="100" value="${choice?.weight || 0}">
            <button onclick="this.parentElement.remove()" class="text-red-500 hover:text-red-700">
                <i class="fas fa-times"></i>
            </button>
        `;
        choicesList.appendChild(choiceDiv);
    }

    saveField() {
        const label = document.getElementById('fieldLabel')?.value;
        const name = document.getElementById('fieldName')?.value || label?.toLowerCase().replace(/[^a-z0-9]/g, '_');
        const type = document.getElementById('fieldType')?.value;

        if (!label) {
            alert('Please enter a field label');
            return;
        }

        const fieldData = {
            id: this.editingFieldId || `field_${Date.now()}`,
            name: name,
            label: label,
            type: type,
            placeholder: document.getElementById('fieldPlaceholder')?.value || '',
            helpText: document.getElementById('fieldHelpText')?.value || '',
            weight: parseInt(document.getElementById('fieldWeight')?.value) || 0,
            sortOrder: parseInt(document.getElementById('fieldOrder')?.value) || this.fields.length,
            required: document.getElementById('fieldRequired')?.checked || false,
            isPremium: document.getElementById('fieldPremium')?.checked || false,
            choices: this.getChoicesFromEditor()
        };

        if (this.editingFieldId) {
            const index = this.fields.findIndex(f => f.id === this.editingFieldId);
            if (index >= 0) {
                this.fields[index] = fieldData;
            }
        } else {
            this.fields.push(fieldData);
        }

        this.render();
        document.getElementById('fieldEditorModal')?.remove();

        if (this.onFieldChange) {
            this.onFieldChange(this.fields);
        }
    }

    getChoicesFromEditor() {
        const choices = [];
        const choiceElements = document.querySelectorAll('#choicesList > div');
        
        choiceElements.forEach(el => {
            const label = el.querySelector('.choice-label')?.value;
            const value = el.querySelector('.choice-value')?.value;
            const weight = parseInt(el.querySelector('.choice-weight')?.value) || 0;
            
            if (label) {
                choices.push({
                    label: label,
                    value: value || label.toLowerCase().replace(/[^a-z0-9]/g, '_'),
                    weight: weight
                });
            }
        });
        
        return choices;
    }

    editField(fieldId) {
        this.openFieldEditor(fieldId);
    }

    duplicateField(fieldId) {
        const field = this.fields.find(f => f.id === fieldId);
        if (field) {
            const duplicate = {
                ...field,
                id: `field_${Date.now()}`,
                name: `${field.name}_copy`,
                label: `${field.label} (Copy)`,
                sortOrder: this.fields.length
            };
            this.fields.push(duplicate);
            this.render();
            
            if (this.onFieldChange) {
                this.onFieldChange(this.fields);
            }
        }
    }

    deleteField(fieldId) {
        if (confirm('Are you sure you want to delete this field?')) {
            this.fields = this.fields.filter(f => f.id !== fieldId);
            this.render();
            
            if (this.onFieldChange) {
                this.onFieldChange(this.fields);
            }
        }
    }
}

if (typeof window !== 'undefined') {
    window.FieldBuilderV2 = FieldBuilderV2;
}
