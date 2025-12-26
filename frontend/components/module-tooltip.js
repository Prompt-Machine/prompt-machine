// Module Tooltip Component
// Provides simple hover tooltips for core modules

const MODULE_TOOLTIPS = {
    'pe2': {
        title: 'Prompt Engineer v2 (PE2)',
        desc: 'The most advanced tool creation platform for building complex AI applications. Features multi-layered prompts, self-optimization, and calculation engines.',
        skill: 'Intermediate to Advanced',
        skillColor: 'orange'
    },
    'instavibe': {
        title: 'InstaVibe',
        desc: 'Conversational AI builder that turns your ideas into live web apps instantly. Perfect for games, calculators, and interactive tools.',
        skill: 'Beginner',
        skillColor: 'green'
    },
    'enhanced-demo': {
        title: 'Enhanced Demo',
        desc: 'Create sophisticated assessment tools with custom scoring algorithms, branching logic, and comprehensive reporting.',
        skill: 'Intermediate',
        skillColor: 'blue'
    },
    'marketplace': {
        title: 'Tool Marketplace',
        desc: 'Discover pre-built AI tools from the community or share your own creations to earn revenue.',
        skill: 'Beginner',
        skillColor: 'green'
    },
    'output-gallery': {
        title: 'Output Gallery',
        desc: 'Centralized hub for viewing, managing, and sharing all outputs from your AI tools.',
        skill: 'Beginner',
        skillColor: 'green'
    },
    'tool-manager': {
        title: 'My Tool Manager',
        desc: 'Complete control center for all your created tools. Deploy, optimize, monitor usage, and configure monetization.',
        skill: 'Intermediate',
        skillColor: 'blue'
    }
};

// Create and manage a single global tooltip element
let globalTooltip = null;

function initModuleTooltips() {
    if (globalTooltip) return;

    // Create global tooltip element
    globalTooltip = document.createElement('div');
    globalTooltip.id = 'module-global-tooltip';
    globalTooltip.className = 'fixed z-[9999] hidden';
    globalTooltip.innerHTML = `
        <div class="bg-gray-900 text-white rounded-lg shadow-xl p-4 max-w-xs">
            <div class="font-bold text-sm mb-1" id="tooltip-title"></div>
            <div class="text-xs text-gray-300 mb-2" id="tooltip-desc"></div>
            <div class="flex items-center gap-1 text-xs" id="tooltip-skill">
                <i class="fas fa-signal"></i>
                <span id="tooltip-skill-text"></span>
            </div>
        </div>
        <div class="absolute left-1/2 -translate-x-1/2 -top-2 w-0 h-0 border-l-8 border-r-8 border-b-8 border-transparent border-b-gray-900"></div>
    `;
    document.body.appendChild(globalTooltip);
}

function showModuleTooltip(event, key) {
    const data = MODULE_TOOLTIPS[key];
    if (!data || !globalTooltip) return;

    const trigger = event.currentTarget;
    const rect = trigger.getBoundingClientRect();

    // Update tooltip content
    document.getElementById('tooltip-title').textContent = data.title;
    document.getElementById('tooltip-desc').textContent = data.desc;
    document.getElementById('tooltip-skill-text').textContent = data.skill;

    const skillEl = document.getElementById('tooltip-skill');
    skillEl.className = `flex items-center gap-1 text-xs text-${data.skillColor}-400`;

    // Show and position tooltip
    globalTooltip.classList.remove('hidden');

    // Get tooltip dimensions after showing
    const tooltipRect = globalTooltip.getBoundingClientRect();

    // Position below the trigger, centered
    let left = rect.left + (rect.width / 2) - (tooltipRect.width / 2);
    let top = rect.bottom + 8;

    // Keep on screen
    if (left < 10) left = 10;
    if (left + tooltipRect.width > window.innerWidth - 10) {
        left = window.innerWidth - tooltipRect.width - 10;
    }
    if (top + tooltipRect.height > window.innerHeight - 10) {
        top = rect.top - tooltipRect.height - 8;
        // Flip arrow
        globalTooltip.querySelector('div:last-child').className =
            'absolute left-1/2 -translate-x-1/2 -bottom-2 w-0 h-0 border-l-8 border-r-8 border-t-8 border-transparent border-t-gray-900';
    } else {
        globalTooltip.querySelector('div:last-child').className =
            'absolute left-1/2 -translate-x-1/2 -top-2 w-0 h-0 border-l-8 border-r-8 border-b-8 border-transparent border-b-gray-900';
    }

    globalTooltip.style.left = `${left}px`;
    globalTooltip.style.top = `${top}px`;
}

function hideModuleTooltip() {
    if (globalTooltip) {
        globalTooltip.classList.add('hidden');
    }
}

// Initialize on page load
if (typeof window !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initModuleTooltips);
    } else {
        initModuleTooltips();
    }
}
