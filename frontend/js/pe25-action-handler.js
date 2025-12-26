/**
 * PE2.5 AI Action Handler
 * Processes and applies AI-suggested actions to the tool builder
 * Enables AI-assisted tool building where the AI can directly modify the tool
 *
 * @version 1.0.0
 */

class PE25ActionHandler {
    constructor(projectDataRef, renderCallbacks = {}) {
        this.projectData = projectDataRef;
        this.callbacks = renderCallbacks;
        this.actionHistory = [];
        this.redoStack = [];
        this.maxHistorySize = 50;
    }

    // ========================================
    // CORE ACTION PROCESSING
    // ========================================

    /**
     * Process actions from AI response
     * @param {Array} actions - Array of action objects from AI
     * @returns {Object} Processed actions with previews and validation
     */
    processActions(actions) {
        if (!actions || !Array.isArray(actions) || actions.length === 0) {
            return { hasActions: false, actions: [] };
        }

        // Enrich actions with previews and validation
        const enrichedActions = actions.map(action => ({
            ...action,
            preview: this.generatePreview(action),
            canApply: this.validateAction(action)
        }));

        return {
            hasActions: true,
            actions: enrichedActions,
            totalCount: enrichedActions.length,
            validCount: enrichedActions.filter(a => a.canApply.valid).length
        };
    }

    /**
     * Generate a preview of what an action will change
     */
    generatePreview(action) {
        const preview = {
            description: action.action || 'Unknown action',
            changes: [],
            impact: {}
        };

        switch (action.type) {
            case 'add_field':
                preview.changes.push({
                    type: 'add',
                    target: 'fields',
                    description: `Add field "${action.data.label || action.data.name}"`,
                    details: `Type: ${action.data.type || 'text'}, Required: ${action.data.required || false}`
                });
                preview.impact = {
                    fieldCount: {
                        before: this.projectData.fields?.length || 0,
                        after: (this.projectData.fields?.length || 0) + 1
                    }
                };
                break;

            case 'modify_field':
                const fieldToModify = this.findField(action.data.name || action.data.id);
                if (fieldToModify) {
                    const changes = Object.keys(action.data).filter(k => k !== 'name' && k !== 'id');
                    preview.changes.push({
                        type: 'modify',
                        target: 'fields',
                        description: `Modify field "${fieldToModify.label}"`,
                        details: `Changing: ${changes.join(', ')}`
                    });
                }
                break;

            case 'remove_field':
                const fieldToRemove = this.findField(action.data.name || action.data.id);
                if (fieldToRemove) {
                    preview.changes.push({
                        type: 'remove',
                        target: 'fields',
                        description: `Remove field "${fieldToRemove.label}"`
                    });
                    preview.impact = {
                        fieldCount: {
                            before: this.projectData.fields?.length || 0,
                            after: Math.max(0, (this.projectData.fields?.length || 0) - 1)
                        }
                    };
                }
                break;

            case 'update_system_prompt':
                preview.changes.push({
                    type: 'modify',
                    target: 'systemPrompt',
                    description: 'Update system prompt',
                    details: action.data.prompt?.substring(0, 100) + '...'
                });
                break;

            case 'update_execution_prompt':
                preview.changes.push({
                    type: 'modify',
                    target: 'executionPrompt',
                    description: 'Update execution prompt',
                    details: action.data.prompt?.substring(0, 100) + '...'
                });
                break;

            case 'add_layer':
                preview.changes.push({
                    type: 'add',
                    target: 'layers',
                    description: `Add ${action.data.layer_type || 'specialist'} layer: "${action.data.name}"`
                });
                break;

            case 'modify_layer':
                preview.changes.push({
                    type: 'modify',
                    target: 'layers',
                    description: `Modify layer "${action.data.name}"`
                });
                break;

            case 'remove_layer':
                preview.changes.push({
                    type: 'remove',
                    target: 'layers',
                    description: `Remove layer "${action.data.name}"`
                });
                break;

            case 'update_config':
                const configChanges = [];
                if (action.data.name) configChanges.push(`name: "${action.data.name}"`);
                if (action.data.description) configChanges.push(`description updated`);
                if (action.data.category) configChanges.push(`category: "${action.data.category}"`);
                preview.changes.push({
                    type: 'modify',
                    target: 'config',
                    description: `Update config: ${configChanges.join(', ') || 'various settings'}`
                });
                break;

            case 'enable_feature':
                preview.changes.push({
                    type: 'enable',
                    target: 'feature',
                    description: `Enable ${action.data.feature}`
                });
                break;

            case 'disable_feature':
                preview.changes.push({
                    type: 'disable',
                    target: 'feature',
                    description: `Disable ${action.data.feature}`
                });
                break;

            case 'add_wizard_step':
                preview.changes.push({
                    type: 'add',
                    target: 'wizard',
                    description: `Add wizard step "${action.data.name}"`,
                    details: `Fields: ${action.data.field_names?.join(', ') || 'none specified'}`
                });
                break;

            case 'set_field_premium':
                preview.changes.push({
                    type: 'modify',
                    target: 'fields',
                    description: `Set "${action.data.field_name}" as ${action.data.is_premium ? 'premium' : 'free'}`
                });
                break;

            // Step 1 - Concept/Navigation actions
            case 'set_tool_name':
                preview.changes.push({
                    type: 'modify',
                    target: 'concept',
                    description: `Set tool name to "${action.data.name || action.data.value}"`,
                    details: 'Updates the tool name in Step 1'
                });
                break;

            case 'set_tool_description':
                const desc = action.data.description || action.data.value || '';
                preview.changes.push({
                    type: 'modify',
                    target: 'concept',
                    description: 'Update tool description',
                    details: desc.length > 60 ? desc.substring(0, 60) + '...' : desc
                });
                break;

            case 'set_tool_category':
                preview.changes.push({
                    type: 'modify',
                    target: 'concept',
                    description: `Set category to "${action.data.category || action.data.value}"`,
                    details: 'Updates the tool category'
                });
                break;

            case 'navigate_to_step':
                const stepNames = { 1: 'Concept', 2: 'Prompts', 3: 'Fields', 4: 'Deploy' };
                const stepNum = action.data.step || action.data.target_step;
                preview.changes.push({
                    type: 'navigate',
                    target: 'workflow',
                    description: `Navigate to Step ${stepNum} (${stepNames[stepNum] || 'Unknown'})`,
                    details: 'Moves to the next phase of tool building'
                });
                break;

            case 'query_capabilities':
                preview.changes.push({
                    type: 'query',
                    target: 'system',
                    description: `Query available capabilities: ${action.data.category || 'all'}`,
                    details: 'Returns information about available server-side features'
                });
                break;

            case 'request_capability':
                preview.changes.push({
                    type: 'request',
                    target: 'capability',
                    description: `Request capability: ${action.data.capability || 'unknown'}`,
                    details: action.data.justification || 'Requesting server-side capability for tool'
                });
                break;

            default:
                preview.changes.push({
                    type: 'unknown',
                    description: `Action: ${action.type}`
                });
        }

        return preview;
    }

    /**
     * Validate if an action can be applied
     */
    validateAction(action) {
        if (!action.type) return { valid: false, error: 'Missing action type' };
        if (!action.data) return { valid: false, error: 'Missing action data' };

        switch (action.type) {
            case 'add_field':
                if (!action.data.name) {
                    return { valid: false, error: 'Field requires a name' };
                }
                if (!action.data.label) {
                    // Auto-generate label from name
                    action.data.label = action.data.name
                        .replace(/_/g, ' ')
                        .replace(/\b\w/g, l => l.toUpperCase());
                }
                // Check for duplicate field names
                if (this.findField(action.data.name)) {
                    return { valid: false, error: `Field "${action.data.name}" already exists` };
                }
                return { valid: true };

            case 'modify_field':
            case 'remove_field':
                const fieldName = action.data.name || action.data.id;
                if (!fieldName) {
                    return { valid: false, error: 'Field name/id is required' };
                }
                if (!this.findField(fieldName)) {
                    return { valid: false, error: `Field "${fieldName}" not found` };
                }
                return { valid: true };

            case 'update_system_prompt':
            case 'update_execution_prompt':
                if (!action.data.prompt || action.data.prompt.trim().length === 0) {
                    return { valid: false, error: 'Prompt content is required' };
                }
                return { valid: true };

            case 'add_layer':
                if (!action.data.name) {
                    return { valid: false, error: 'Layer name is required' };
                }
                if (!action.data.prompt_content && !action.data.promptContent) {
                    return { valid: false, error: 'Layer prompt content is required' };
                }
                return { valid: true };

            case 'modify_layer':
            case 'remove_layer':
                if (!action.data.name && !action.data.id) {
                    return { valid: false, error: 'Layer name/id is required' };
                }
                return { valid: true };

            case 'enable_feature':
            case 'disable_feature':
                const validFeatures = ['wizard', 'monetization', 'assessment', 'pdf', 'images', 'gallery', 'self_optimization'];
                if (!action.data.feature || !validFeatures.includes(action.data.feature)) {
                    return { valid: false, error: `Invalid feature. Valid: ${validFeatures.join(', ')}` };
                }
                return { valid: true };

            case 'update_config':
                return { valid: true };

            case 'add_wizard_step':
                if (!action.data.name) {
                    return { valid: false, error: 'Wizard step name is required' };
                }
                return { valid: true };

            case 'set_field_premium':
                if (!action.data.field_name) {
                    return { valid: false, error: 'Field name is required' };
                }
                return { valid: true };

            // Step 1 - Concept/Navigation actions
            case 'set_tool_name':
                if (!action.data.name && !action.data.value) {
                    return { valid: false, error: 'Tool name is required' };
                }
                return { valid: true };

            case 'set_tool_description':
                if (!action.data.description && !action.data.value) {
                    return { valid: false, error: 'Tool description is required' };
                }
                return { valid: true };

            case 'set_tool_category':
                if (!action.data.category && !action.data.value) {
                    return { valid: false, error: 'Category is required' };
                }
                return { valid: true };

            case 'navigate_to_step':
                const step = action.data.step || action.data.target_step;
                if (!step || step < 1 || step > 4) {
                    return { valid: false, error: 'Invalid step number (must be 1-4)' };
                }
                return { valid: true };

            case 'query_capabilities':
                // Query actions are always valid - they're read-only
                return { valid: true };

            case 'request_capability':
                if (!action.data.capability) {
                    return { valid: false, error: 'Capability name is required' };
                }
                return { valid: true };

            default:
                return { valid: false, error: `Unknown action type: ${action.type}` };
        }
    }

    // ========================================
    // ACTION APPLICATION
    // ========================================

    /**
     * Apply a single action with undo support
     */
    applyAction(action) {
        // Validate first
        const validation = this.validateAction(action);
        if (!validation.valid) {
            return { success: false, error: validation.error };
        }

        // Save state for undo
        const undoState = this.captureState();

        try {
            const result = this.executeAction(action);

            if (result.success) {
                // Add to history for undo
                this.actionHistory.push({
                    action,
                    previousState: undoState,
                    timestamp: Date.now()
                });

                // Trim history if needed
                if (this.actionHistory.length > this.maxHistorySize) {
                    this.actionHistory.shift();
                }

                // Clear redo stack
                this.redoStack = [];

                // Trigger UI updates
                this.triggerCallbacks(action.type);
            }

            return result;
        } catch (error) {
            // Restore state on error
            this.restoreState(undoState);
            return { success: false, error: error.message };
        }
    }

    /**
     * Apply multiple actions as a batch
     */
    applyActions(actions) {
        if (!actions || actions.length === 0) {
            return { success: false, error: 'No actions to apply' };
        }

        const undoState = this.captureState();
        const results = [];

        try {
            for (const action of actions) {
                // Validate
                const validation = this.validateAction(action);
                if (!validation.valid) {
                    // Rollback all changes
                    this.restoreState(undoState);
                    return {
                        success: false,
                        error: `Action "${action.action || action.type}" failed: ${validation.error}`,
                        results
                    };
                }

                const result = this.executeAction(action);
                results.push({ action, ...result });

                if (!result.success) {
                    // Rollback all changes
                    this.restoreState(undoState);
                    return {
                        success: false,
                        error: `Action "${action.action || action.type}" failed: ${result.error}`,
                        results
                    };
                }
            }

            // Save batch undo state
            this.actionHistory.push({
                action: { type: 'batch_actions', data: { actions, count: actions.length } },
                previousState: undoState,
                timestamp: Date.now()
            });

            this.redoStack = [];
            this.triggerCallbacks('batch');

            return { success: true, results, appliedCount: actions.length };
        } catch (error) {
            this.restoreState(undoState);
            return { success: false, error: error.message, results };
        }
    }

    /**
     * Execute a single action (internal)
     */
    executeAction(action) {
        switch (action.type) {
            case 'add_field':
                return this.addField(action.data);
            case 'modify_field':
                return this.modifyField(action.data);
            case 'remove_field':
                return this.removeField(action.data);
            case 'update_system_prompt':
                return this.updateSystemPrompt(action.data);
            case 'update_execution_prompt':
                return this.updateExecutionPrompt(action.data);
            case 'add_layer':
                return this.addLayer(action.data);
            case 'modify_layer':
                return this.modifyLayer(action.data);
            case 'remove_layer':
                return this.removeLayer(action.data);
            case 'update_config':
                return this.updateConfig(action.data);
            case 'enable_feature':
                return this.enableFeature(action.data);
            case 'disable_feature':
                return this.disableFeature(action.data);
            case 'add_wizard_step':
                return this.addWizardStep(action.data);
            case 'set_field_premium':
                return this.setFieldPremium(action.data);
            case 'navigate_to_step':
                return this.navigateToStep(action.data);
            case 'set_tool_name':
                return this.setToolName(action.data);
            case 'set_tool_description':
                return this.setToolDescription(action.data);
            case 'set_tool_category':
                return this.setToolCategory(action.data);
            case 'query_capabilities':
                return this.queryCapabilities(action.data);
            case 'request_capability':
                return this.requestCapability(action.data);
            default:
                return { success: false, error: `Unknown action type: ${action.type}` };
        }
    }

    // ========================================
    // NAVIGATION & CONCEPT ACTIONS
    // ========================================

    navigateToStep(data) {
        const step = data.step || data.target_step;
        if (!step || step < 1 || step > 4) {
            return { success: false, error: 'Invalid step number (must be 1-4)' };
        }
        // Call the navigation callback if provided
        if (this.callbacks.onNavigate) {
            this.callbacks.onNavigate(step);
        }
        return { success: true, navigatedTo: step };
    }

    setToolName(data) {
        const name = data.name || data.value;
        if (!name) {
            return { success: false, error: 'Tool name is required' };
        }
        this.projectData.name = name;
        if (this.callbacks.onConceptChange) {
            this.callbacks.onConceptChange();
        }
        return { success: true, name };
    }

    setToolDescription(data) {
        const description = data.description || data.value;
        if (!description) {
            return { success: false, error: 'Tool description is required' };
        }
        this.projectData.description = description;
        if (this.callbacks.onConceptChange) {
            this.callbacks.onConceptChange();
        }
        return { success: true, description };
    }

    setToolCategory(data) {
        const category = data.category || data.value;
        if (!category) {
            return { success: false, error: 'Category is required' };
        }
        this.projectData.category = category;
        if (this.callbacks.onConceptChange) {
            this.callbacks.onConceptChange();
        }
        return { success: true, category };
    }

    /**
     * Query available server-side capabilities
     * This is a read-only action that returns information about what the system can do
     */
    queryCapabilities(data) {
        const category = data?.category || 'all';

        // Define available capabilities by category
        const allCapabilities = {
            email: {
                name: 'Email Services',
                available: true,
                capabilities: [
                    { name: 'send_email', description: 'Send emails via configured SMTP' },
                    { name: 'email_templates', description: 'Use predefined email templates' },
                    { name: 'bulk_email', description: 'Send bulk emails (requires upgrade)' }
                ]
            },
            ai: {
                name: 'AI Services',
                available: true,
                capabilities: [
                    { name: 'text_generation', description: 'Generate text using AI models' },
                    { name: 'image_generation', description: 'Generate images (requires API key)' },
                    { name: 'multi_layer_prompts', description: 'Use specialist AI layers' },
                    { name: 'self_optimization', description: 'AI self-improvement for prompts' }
                ]
            },
            deployment: {
                name: 'Deployment',
                available: true,
                capabilities: [
                    { name: 'subdomain_deploy', description: 'Deploy to custom subdomain' },
                    { name: 'custom_domain', description: 'Use custom domain (premium)' },
                    { name: 'ssl_certificate', description: 'Automatic SSL certificates' }
                ]
            },
            monetization: {
                name: 'Monetization',
                available: true,
                capabilities: [
                    { name: 'premium_fields', description: 'Gate fields behind paywall' },
                    { name: 'subscription_tiers', description: 'Multiple subscription levels' },
                    { name: 'usage_tracking', description: 'Track tool usage analytics' },
                    { name: 'advertising', description: 'Display ads on deployed tools' }
                ]
            },
            storage: {
                name: 'Storage & Files',
                available: true,
                capabilities: [
                    { name: 'file_upload', description: 'Accept file uploads from users' },
                    { name: 'pdf_generation', description: 'Generate PDF outputs' },
                    { name: 'image_storage', description: 'Store generated images' },
                    { name: 'gallery', description: 'Public output gallery' }
                ]
            },
            integrations: {
                name: 'Integrations',
                available: true,
                capabilities: [
                    { name: 'webhooks', description: 'Send data to external services' },
                    { name: 'api_access', description: 'Access tools via API' },
                    { name: 'zapier', description: 'Zapier integration (coming soon)' }
                ]
            }
        };

        // Filter by category if specified
        let result;
        if (category === 'all') {
            result = allCapabilities;
        } else if (allCapabilities[category]) {
            result = { [category]: allCapabilities[category] };
        } else {
            return {
                success: false,
                error: `Unknown capability category: ${category}. Available: ${Object.keys(allCapabilities).join(', ')}`
            };
        }

        return {
            success: true,
            capabilities: result,
            message: `Available capabilities for category: ${category}`
        };
    }

    /**
     * Request a server-side capability for the current tool
     * Queues the capability request - will be processed when tool is saved/deployed
     */
    requestCapability(data) {
        const capability = data.capability;
        const justification = data.justification || 'Requested by AI during tool building';

        if (!capability) {
            return { success: false, error: 'Capability name is required' };
        }

        // Initialize pending capabilities array if needed
        if (!this.projectData.pendingCapabilities) {
            this.projectData.pendingCapabilities = [];
        }

        // Check if already requested
        const alreadyRequested = this.projectData.pendingCapabilities.some(
            c => c.capability === capability
        );

        if (alreadyRequested) {
            return {
                success: true,
                message: `Capability "${capability}" was already requested`,
                capability,
                status: 'already_requested'
            };
        }

        // Queue the capability request
        this.projectData.pendingCapabilities.push({
            capability,
            justification,
            requestedAt: new Date().toISOString(),
            status: 'pending'
        });

        // Also enable the corresponding feature flag if applicable
        const capabilityFeatureMap = {
            'smtp.test': 'email_testing',
            'smtp.send': 'email_sending',
            'dns.validate': 'dns_validation',
            'dns.mx': 'dns_validation',
            'dns.spf': 'dns_validation',
            'dns.dkim': 'dns_validation',
            'dns.dmarc': 'dns_validation',
            'reputation.check': 'reputation_checking',
            'storage.files': 'file_storage',
            'ai.generate': 'ai_generation',
            'pdf.generate': 'pdf_generation',
            'webhook.send': 'webhooks'
        };

        const featureFlag = capabilityFeatureMap[capability];
        if (featureFlag) {
            if (!this.projectData.enabledFeatures) {
                this.projectData.enabledFeatures = [];
            }
            if (!this.projectData.enabledFeatures.includes(featureFlag)) {
                this.projectData.enabledFeatures.push(featureFlag);
            }
        }

        return {
            success: true,
            message: `Capability "${capability}" queued. Will be activated when tool is saved.`,
            capability,
            justification,
            status: 'queued'
        };
    }

    // ========================================
    // ACTION IMPLEMENTATIONS
    // ========================================

    addField(data) {
        if (!this.projectData.fields) {
            this.projectData.fields = [];
        }

        const newField = {
            id: Date.now(),
            name: data.name,
            label: data.label || data.name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
            type: data.type || 'text',
            placeholder: data.placeholder || '',
            help_text: data.help_text || data.helpText || '',
            required: data.required || false,
            is_premium: data.is_premium || data.isPremium || false,
            premium_message: data.premium_message || 'Upgrade to access this feature',
            weight: data.weight || 0,
            options: data.options || [],
            validation: data.validation || {},
            wizard_step: data.wizard_step || 0,
            display_order: this.projectData.fields.length,
            display_width: data.display_width || 'full'
        };

        // Handle slider-specific properties
        if (data.type === 'slider') {
            newField.slider_min = data.slider_min || data.validation?.min || 0;
            newField.slider_max = data.slider_max || data.validation?.max || 100;
            newField.slider_step = data.slider_step || 1;
            newField.slider_unit = data.slider_unit || '';
        }

        this.projectData.fields.push(newField);
        return { success: true, field: newField };
    }

    modifyField(data) {
        if (!this.projectData.fields) {
            return { success: false, error: 'No fields exist' };
        }

        const fieldIndex = this.projectData.fields.findIndex(
            f => f.name === data.name || f.id === data.id
        );

        if (fieldIndex === -1) {
            return { success: false, error: 'Field not found' };
        }

        // Merge changes, preserving id and name
        const fieldId = this.projectData.fields[fieldIndex].id;
        const fieldName = this.projectData.fields[fieldIndex].name;

        this.projectData.fields[fieldIndex] = {
            ...this.projectData.fields[fieldIndex],
            ...data,
            id: fieldId,
            name: data.new_name || fieldName // Allow renaming via new_name
        };

        return { success: true };
    }

    removeField(data) {
        if (!this.projectData.fields) {
            return { success: false, error: 'No fields exist' };
        }

        const fieldIndex = this.projectData.fields.findIndex(
            f => f.name === data.name || f.id === data.id
        );

        if (fieldIndex === -1) {
            return { success: false, error: 'Field not found' };
        }

        this.projectData.fields.splice(fieldIndex, 1);

        // Update display_order for remaining fields
        this.projectData.fields.forEach((f, i) => {
            f.display_order = i;
        });

        return { success: true };
    }

    updateSystemPrompt(data) {
        console.log('updateSystemPrompt called with:', data);
        console.log('projectData before:', this.projectData.system_prompt?.substring(0, 50));
        this.projectData.system_prompt = data.prompt;
        console.log('projectData after:', this.projectData.system_prompt?.substring(0, 50));
        // Trigger callback
        if (this.callbacks.onPromptsChange) {
            console.log('Calling onPromptsChange callback');
            this.callbacks.onPromptsChange();
        }
        return { success: true };
    }

    updateExecutionPrompt(data) {
        console.log('updateExecutionPrompt called with:', data);
        console.log('projectData before:', this.projectData.execution_prompt?.substring(0, 50));
        this.projectData.execution_prompt = data.prompt;
        console.log('projectData after:', this.projectData.execution_prompt?.substring(0, 50));
        // Trigger callback
        if (this.callbacks.onPromptsChange) {
            console.log('Calling onPromptsChange callback');
            this.callbacks.onPromptsChange();
        }
        return { success: true };
    }

    addLayer(data) {
        if (!this.projectData.prompt_layers) {
            this.projectData.prompt_layers = [];
        }

        const newLayer = {
            id: Date.now(),
            layer_type: data.layer_type || 'specialist',
            name: data.name,
            description: data.description || '',
            prompt_content: data.prompt_content || data.promptContent,
            specialist_domain: data.specialist_domain || data.specialistDomain || null,
            specialist_expertise: data.specialist_expertise || null,
            execution_order: this.projectData.prompt_layers.length,
            is_enabled: data.is_enabled !== false,
            config: data.config || {}
        };

        this.projectData.prompt_layers.push(newLayer);

        // Update prompt architecture type
        if (!this.projectData.prompt_architecture || this.projectData.prompt_architecture.type === 'single') {
            this.projectData.prompt_architecture = { type: 'multi-layer' };
        }

        return { success: true, layer: newLayer };
    }

    modifyLayer(data) {
        if (!this.projectData.prompt_layers || this.projectData.prompt_layers.length === 0) {
            return { success: false, error: 'No layers exist' };
        }

        const layerIndex = this.projectData.prompt_layers.findIndex(
            l => l.name === data.name || l.id === data.id
        );

        if (layerIndex === -1) {
            return { success: false, error: 'Layer not found' };
        }

        this.projectData.prompt_layers[layerIndex] = {
            ...this.projectData.prompt_layers[layerIndex],
            ...data
        };

        return { success: true };
    }

    removeLayer(data) {
        if (!this.projectData.prompt_layers || this.projectData.prompt_layers.length === 0) {
            return { success: false, error: 'No layers exist' };
        }

        const layerIndex = this.projectData.prompt_layers.findIndex(
            l => l.name === data.name || l.id === data.id
        );

        if (layerIndex === -1) {
            return { success: false, error: 'Layer not found' };
        }

        this.projectData.prompt_layers.splice(layerIndex, 1);

        // If no layers left, revert to single layer mode
        if (this.projectData.prompt_layers.length === 0) {
            this.projectData.prompt_architecture = { type: 'single' };
        }

        return { success: true };
    }

    updateConfig(data) {
        if (data.name !== undefined) this.projectData.name = data.name;
        if (data.description !== undefined) this.projectData.description = data.description;
        if (data.category !== undefined) this.projectData.category = data.category;
        if (data.complexity_level !== undefined) this.projectData.complexity_level = data.complexity_level;
        if (data.target_audience !== undefined) this.projectData.target_audience = data.target_audience;
        if (data.output_style !== undefined) this.projectData.output_style = data.output_style;

        return { success: true };
    }

    enableFeature(data) {
        const featureMap = {
            'wizard': 'wizard_enabled',
            'monetization': 'monetization_enabled',
            'assessment': 'is_assessment_tool',
            'pdf': 'enable_pdf_generation',
            'images': 'enable_image_generation',
            'gallery': 'enable_public_gallery',
            'self_optimization': 'self_optimization_enabled'
        };

        const propName = featureMap[data.feature];
        if (propName) {
            this.projectData[propName] = true;
            return { success: true };
        }

        return { success: false, error: `Unknown feature: ${data.feature}` };
    }

    disableFeature(data) {
        const featureMap = {
            'wizard': 'wizard_enabled',
            'monetization': 'monetization_enabled',
            'assessment': 'is_assessment_tool',
            'pdf': 'enable_pdf_generation',
            'images': 'enable_image_generation',
            'gallery': 'enable_public_gallery',
            'self_optimization': 'self_optimization_enabled'
        };

        const propName = featureMap[data.feature];
        if (propName) {
            this.projectData[propName] = false;
            return { success: true };
        }

        return { success: false, error: `Unknown feature: ${data.feature}` };
    }

    addWizardStep(data) {
        if (!this.projectData.wizard_steps) {
            this.projectData.wizard_steps = [];
        }

        this.projectData.wizard_steps.push({
            name: data.name,
            description: data.description || '',
            field_names: data.field_names || []
        });

        // Auto-enable wizard mode
        this.projectData.wizard_enabled = true;

        return { success: true };
    }

    setFieldPremium(data) {
        if (!this.projectData.fields) {
            return { success: false, error: 'No fields exist' };
        }

        const fieldIndex = this.projectData.fields.findIndex(
            f => f.name === data.field_name
        );

        if (fieldIndex === -1) {
            return { success: false, error: 'Field not found' };
        }

        this.projectData.fields[fieldIndex].is_premium = data.is_premium;
        if (data.premium_message) {
            this.projectData.fields[fieldIndex].premium_message = data.premium_message;
        }

        // Auto-enable monetization
        if (data.is_premium) {
            this.projectData.monetization_enabled = true;
        }

        return { success: true };
    }

    // ========================================
    // UNDO / REDO
    // ========================================

    undo() {
        if (this.actionHistory.length === 0) {
            return { success: false, error: 'Nothing to undo' };
        }

        const lastAction = this.actionHistory.pop();
        const currentState = this.captureState();

        this.restoreState(lastAction.previousState);

        this.redoStack.push({
            action: lastAction.action,
            previousState: currentState,
            timestamp: Date.now()
        });

        this.triggerCallbacks('undo');

        return { success: true, undoneAction: lastAction.action };
    }

    redo() {
        if (this.redoStack.length === 0) {
            return { success: false, error: 'Nothing to redo' };
        }

        const redoItem = this.redoStack.pop();
        const currentState = this.captureState();

        this.restoreState(redoItem.previousState);

        this.actionHistory.push({
            action: redoItem.action,
            previousState: currentState,
            timestamp: Date.now()
        });

        this.triggerCallbacks('redo');

        return { success: true, redoneAction: redoItem.action };
    }

    canUndo() {
        return this.actionHistory.length > 0;
    }

    canRedo() {
        return this.redoStack.length > 0;
    }

    getUndoCount() {
        return this.actionHistory.length;
    }

    getRedoCount() {
        return this.redoStack.length;
    }

    // ========================================
    // STATE MANAGEMENT
    // ========================================

    captureState() {
        return JSON.parse(JSON.stringify(this.projectData));
    }

    restoreState(state) {
        // Clear current projectData and restore from state
        Object.keys(this.projectData).forEach(key => {
            delete this.projectData[key];
        });
        Object.keys(state).forEach(key => {
            this.projectData[key] = state[key];
        });
    }

    // ========================================
    // UTILITIES
    // ========================================

    findField(nameOrId) {
        if (!this.projectData.fields) return null;
        return this.projectData.fields.find(
            f => f.name === nameOrId || f.id === nameOrId
        );
    }

    findLayer(nameOrId) {
        if (!this.projectData.prompt_layers) return null;
        return this.projectData.prompt_layers.find(
            l => l.name === nameOrId || l.id === nameOrId
        );
    }

    triggerCallbacks(actionType) {
        const conceptActions = ['set_tool_name', 'set_tool_description', 'set_tool_category', 'batch', 'undo', 'redo'];
        const fieldActions = ['add_field', 'modify_field', 'remove_field', 'set_field_premium', 'batch', 'undo', 'redo'];
        const promptActions = ['update_system_prompt', 'update_execution_prompt', 'add_layer', 'modify_layer', 'remove_layer', 'batch', 'undo', 'redo'];
        const configActions = ['update_config', 'enable_feature', 'disable_feature', 'add_wizard_step', 'batch', 'undo', 'redo'];
        const navActions = ['navigate_to_step'];

        if (this.callbacks.onConceptChange && conceptActions.includes(actionType)) {
            this.callbacks.onConceptChange();
        }

        if (this.callbacks.onFieldsChange && fieldActions.includes(actionType)) {
            this.callbacks.onFieldsChange();
        }

        if (this.callbacks.onPromptsChange && promptActions.includes(actionType)) {
            this.callbacks.onPromptsChange();
        }

        if (this.callbacks.onConfigChange && configActions.includes(actionType)) {
            this.callbacks.onConfigChange();
        }

        // Navigation is handled directly in navigateToStep, but trigger callback for logging
        if (this.callbacks.onNavigate && navActions.includes(actionType)) {
            // Already handled in navigateToStep
        }

        if (this.callbacks.onAnyChange) {
            this.callbacks.onAnyChange(actionType);
        }
    }

    /**
     * Get statistics about applied actions
     */
    getStats() {
        return {
            historySize: this.actionHistory.length,
            redoStackSize: this.redoStack.length,
            canUndo: this.canUndo(),
            canRedo: this.canRedo()
        };
    }

    /**
     * Clear all history
     */
    clearHistory() {
        this.actionHistory = [];
        this.redoStack = [];
    }
}

// Export for use in builder
if (typeof window !== 'undefined') {
    window.PE25ActionHandler = PE25ActionHandler;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = PE25ActionHandler;
}
