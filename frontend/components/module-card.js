// Module Card Component for Hub & Spoke Model
// Responsive card for displaying modules with status badges

function createModuleCard(module) {
    const {
        name,
        description,
        icon = 'fa-cube',
        url = '#',
        status = 'active',
        monetizationEnabled = false,
        price = null,
        isLocked = false,
        badge = null,
        badgeColor = 'bg-purple-600 text-white',
        tooltipKey = null,
        showTooltip = false
    } = module;

    const statusConfig = {
        active: {
            label: 'Active',
            badgeClass: 'bg-green-500/30 backdrop-blur-sm text-white border border-green-300/30',
            cardClass: 'bg-gradient-to-br from-purple-500 to-purple-700 text-white',
            iconBg: 'bg-white/20 backdrop-blur-sm',
            iconColor: 'text-white',
            textColor: 'text-white',
            descriptionColor: 'text-purple-100',
            borderColor: 'border-white/20',
            icon: 'fa-check-circle'
        },
        coming_soon: {
            label: 'Coming Soon',
            badgeClass: 'bg-yellow-100 text-yellow-700',
            cardClass: 'bg-white border-2 border-gray-200 opacity-60',
            iconBg: 'bg-gray-100',
            iconColor: 'text-gray-400',
            textColor: 'text-gray-900',
            descriptionColor: 'text-gray-600',
            borderColor: 'border-gray-100',
            icon: 'fa-clock'
        },
        locked: {
            label: 'Locked',
            badgeClass: 'bg-red-100 text-red-700',
            cardClass: 'bg-white border-2 border-gray-200 opacity-60',
            iconBg: 'bg-gray-100',
            iconColor: 'text-gray-400',
            textColor: 'text-gray-900',
            descriptionColor: 'text-gray-600',
            borderColor: 'border-gray-100',
            icon: 'fa-lock'
        },
        beta: {
            label: 'Beta',
            badgeClass: 'bg-blue-500/30 backdrop-blur-sm text-white border border-blue-300/30',
            cardClass: 'bg-gradient-to-br from-blue-500 to-blue-700 text-white',
            iconBg: 'bg-white/20 backdrop-blur-sm',
            iconColor: 'text-white',
            textColor: 'text-white',
            descriptionColor: 'text-blue-100',
            borderColor: 'border-white/20',
            icon: 'fa-flask'
        }
    };

    const currentStatus = isLocked ? 'locked' : status;
    const config = statusConfig[currentStatus] || statusConfig.active;
    const isClickable = currentStatus === 'active' || currentStatus === 'beta';

    const monetizationBadge = monetizationEnabled && price ? `
        <div class="mt-2">
            <span class="text-xs font-semibold px-2 py-1 bg-yellow-400/20 backdrop-blur-sm rounded border border-yellow-400/30">
                <i class="fas fa-dollar-sign mr-1"></i>${price}
            </span>
        </div>
    ` : '';

    // Custom badge support (NEW badge, etc.)
    const customBadge = badge ? `
        <span class="text-xs font-bold px-3 py-1 ${badgeColor} rounded-full ml-2 animate-pulse">
            ${badge}
        </span>
    ` : '';

    // Tooltip info button - shows ONLY on cards with tooltips
    const tooltipButton = showTooltip && tooltipKey ? `
        <button type="button"
                class="absolute top-3 right-3 z-10 w-7 h-7 bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-full flex items-center justify-center transition-all"
                onmouseenter="showModuleTooltip(event, '${tooltipKey}')"
                onmouseleave="hideModuleTooltip()"
                onclick="event.preventDefault(); event.stopPropagation();">
            <i class="fas fa-info text-white text-xs"></i>
        </button>
    ` : '';

    const cardContent = `
        <div class="${config.cardClass} rounded-xl shadow-lg hover:shadow-xl transition-all duration-200 p-6 h-full relative ${isClickable ? 'transform hover:scale-105 cursor-pointer' : 'cursor-not-allowed'}">
            ${tooltipButton}
            <div class="flex items-start justify-between mb-4">
                <div class="w-14 h-14 ${config.iconBg} rounded-xl flex items-center justify-center">
                    <i class="fas ${icon} ${config.iconColor} text-2xl"></i>
                </div>
                <div class="flex items-center gap-2">
                    <span class="text-xs font-semibold px-3 py-1 ${config.badgeClass} rounded-full">
                        <i class="fas ${config.icon} mr-1"></i>${config.label}
                    </span>
                    ${customBadge}
                </div>
            </div>

            <h3 class="text-2xl font-bold mb-2 ${config.textColor}">${name}</h3>
            <p class="${config.descriptionColor} text-sm mb-4">${description}</p>

            ${monetizationBadge}

            <div class="flex items-center justify-between pt-4 border-t ${config.borderColor}">
                ${isClickable ? `
                    <span class="text-sm font-medium ${config.textColor}">Open module →</span>
                    <i class="fas fa-arrow-right opacity-70 group-hover:opacity-100 group-hover:translate-x-1 transition-all ${config.iconColor}"></i>
                ` : `
                    <span class="text-sm ${config.descriptionColor}">
                        ${currentStatus === 'locked' ? 'Upgrade to unlock' : 'In development'}
                    </span>
                `}
            </div>
        </div>
    `;

    // Wrap in anchor only if clickable
    if (isClickable) {
        return `<a href="${url}" class="group block h-full">${cardContent}</a>`;
    } else {
        return `<div class="block h-full">${cardContent}</div>`;
    }
}

function createModuleGrid(modules, containerClass = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6') {
    const moduleCards = modules.map(module => createModuleCard(module)).join('');

    return `
        <div class="${containerClass}">
            ${moduleCards}
        </div>
    `;
}

function createModuleCardSkeleton() {
    return `
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6 h-full animate-pulse">
            <div class="flex items-start justify-between mb-4">
                <div class="w-14 h-14 bg-gray-200 rounded-xl"></div>
                <div class="h-6 w-20 bg-gray-200 rounded-full"></div>
            </div>
            <div class="h-8 bg-gray-200 rounded mb-2 w-3/4"></div>
            <div class="h-4 bg-gray-200 rounded mb-4 w-full"></div>
            <div class="h-px bg-gray-200 mb-4"></div>
            <div class="h-4 bg-gray-200 rounded w-1/2"></div>
        </div>
    `;
}
