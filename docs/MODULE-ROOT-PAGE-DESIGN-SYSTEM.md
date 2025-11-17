# Module Root Page Design System

**Version**: 1.0.0
**Created**: October 2025
**Purpose**: Standardized design system for all Prompt Machine module root pages

---

## Overview

This design system ensures consistency across all module root pages (landing/dashboard pages for InstaVibe, AI Prompt Engineer, PE2, and future modules). Each module maintains its unique identity while following a unified structure and design language.

---

## Page Structure

Every module root page MUST follow this 7-section structure:

### 1. Hero Section
**Purpose**: Immediate impact, module branding, primary CTAs

**Required Elements**:
- Module name (large, bold, gradient text)
- Version badge (top-left, styled with bg color)
- Tagline/description (1-2 sentences)
- Primary action buttons (2-3 max)
- Optional background decoration (icon, pattern)

**Layout**:
```html
<div class="gradient-bg rounded-3xl shadow-2xl p-8 md:p-12 mb-12 text-white">
    <span class="badge">Version Badge</span>
    <h1 class="text-4xl md:text-5xl font-bold">Module Name</h1>
    <p class="text-xl">Tagline</p>
    <p class="text-lg">Description paragraph</p>
    <div class="flex gap-4">
        <a href="#" class="btn-primary">Primary Action</a>
        <a href="#" class="btn-secondary">Secondary Action</a>
    </div>
</div>
```

---

### 2. Statistics Dashboard
**Purpose**: Show user's engagement and achievements

**Required Elements**:
- 4 stat cards in grid layout
- Each card has: icon, number (large), label
- Data fetched from API
- Graceful loading state (show "..." while loading)

**Layout**:
```html
<section class="mb-12">
    <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div class="stat-card rounded-xl p-6 text-center">
            <i class="fas fa-icon text-4xl text-color mb-3"></i>
            <p id="stat-value" class="text-3xl font-bold">...</p>
            <p class="text-sm text-gray-600">Label</p>
        </div>
        <!-- Repeat 3 more times -->
    </div>
</section>
```

---

### 3. Getting Started / How It Works
**Purpose**: Guide new users through the workflow

**Required Elements**:
- Section title ("How It Works" or "Getting Started")
- 3-5 step cards in horizontal grid
- Each step: numbered icon, title, description
- Visual flow (step 1 → 2 → 3)

**Layout**:
```html
<section class="mb-12">
    <h2 class="text-3xl font-bold text-center mb-8">How It Works</h2>
    <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div class="text-center">
            <div class="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <i class="fas fa-icon text-purple-600 text-2xl"></i>
            </div>
            <h3 class="font-semibold text-lg mb-2">1. Step Title</h3>
            <p class="text-gray-600 text-sm">Description</p>
        </div>
        <!-- Repeat for each step -->
    </div>
</section>
```

---

### 4. Action Cards / Quick Actions
**Purpose**: Primary module actions in card format

**Required Elements**:
- 3 large action cards in grid
- Each card: icon, title, bulleted benefits, CTA button
- Hover effects (translateY, border color)
- Different gradient colors per card

**Layout**:
```html
<section class="mb-12">
    <h2 class="text-3xl font-bold text-center mb-8">Get Started</h2>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div class="card-hover bg-white rounded-2xl shadow-lg p-8 border-2 border-transparent hover:border-purple-400">
            <div class="text-center mb-6">
                <div class="w-20 h-20 mx-auto mb-4 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-full flex items-center justify-center">
                    <i class="fas fa-icon text-3xl text-white"></i>
                </div>
                <h3 class="text-2xl font-bold mb-2">Action Title</h3>
                <p class="text-sm text-gray-600">Description</p>
            </div>
            <ul class="space-y-3 mb-6">
                <li class="flex items-start text-sm">
                    <i class="fas fa-check-circle text-green-500 mt-1 mr-3"></i>
                    <span>Benefit 1</span>
                </li>
                <!-- More benefits -->
            </ul>
            <a href="#" class="btn-gradient">CTA Text</a>
        </div>
        <!-- Repeat 2 more times with different colors -->
    </div>
</section>
```

---

### 5. Feature Highlights
**Purpose**: Showcase module's unique capabilities

**Required Elements**:
- Section title ("Key Features" or "Advanced Capabilities")
- 6 feature cards in responsive grid (2 cols mobile, 3 cols desktop)
- Each card: colored border-left, icon, title, description
- Different accent colors per card

**Layout**:
```html
<section class="mb-12">
    <h2 class="text-3xl font-bold text-center mb-8">Key Features</h2>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div class="bg-white rounded-xl p-6 shadow-md border-l-4 border-purple-500">
            <div class="flex items-start">
                <div class="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mr-4 flex-shrink-0">
                    <i class="fas fa-icon text-purple-600 text-xl"></i>
                </div>
                <div>
                    <h4 class="font-bold text-gray-900 mb-2">Feature Name</h4>
                    <p class="text-sm text-gray-600">Description</p>
                </div>
            </div>
        </div>
        <!-- Repeat 5 more times with different colors -->
    </div>
</section>
```

---

### 6. Module-Specific Content
**Purpose**: Unique content relevant to the module

**Examples**:
- InstaVibe: "What You Can Build" grid with categories
- AI Prompt Engineer: Capabilities vs Limitations comparison
- PE2: Template showcase, recent tools

**Layout**: Flexible, but must maintain design consistency

---

### 7. Help Section / Final CTA
**Purpose**: Guide users or drive action

**Required Elements**:
- Colored background (blue-50 or gradient)
- Border-left accent
- Icon + content
- Optional nested CTA button

**Layout**:
```html
<section class="bg-gradient-to-r from-blue-50 to-indigo-50 border-l-4 border-blue-500 p-6 rounded-r-xl">
    <div class="flex items-start">
        <i class="fas fa-info-circle text-blue-500 text-3xl mt-1 mr-4"></i>
        <div>
            <h4 class="font-bold text-blue-900 mb-3">Section Title</h4>
            <div class="space-y-2 text-sm text-blue-800">
                <!-- Content here -->
            </div>
        </div>
    </div>
</section>
```

---

## Design System Standards

### Color Palette

**Primary Gradient**:
- Purple to Indigo: `from-purple-600 to-indigo-600`
- Used for: Hero backgrounds, primary buttons

**Background**:
- Page: `bg-gradient-to-br from-purple-50 to-indigo-100`
- Cards: `bg-white`

**Status/Version Badges**:
- Beta: `bg-yellow-100 text-yellow-800` or `bg-yellow-400 text-purple-900`
- Production: `bg-green-400 text-green-900`
- Advanced: `bg-yellow-400 text-purple-900` with `glow-badge` animation

**Accent Colors** (for feature cards):
- Purple: `border-purple-500`, `bg-purple-100`, `text-purple-600`
- Blue: `border-blue-500`, `bg-blue-100`, `text-blue-600`
- Green: `border-green-500`, `bg-green-100`, `text-green-600`
- Yellow: `border-yellow-500`, `bg-yellow-100`, `text-yellow-600`
- Indigo: `border-indigo-500`, `bg-indigo-100`, `text-indigo-600`
- Red: `border-red-500`, `bg-red-100`, `text-red-600`

**Action Card Gradients**:
- Card 1: `from-purple-600 to-indigo-600`
- Card 2: `from-blue-500 to-cyan-500`
- Card 3: `from-green-500 to-emerald-500`

---

### Typography

**Headings**:
- H1 (Hero): `text-4xl md:text-5xl font-bold`
- H2 (Section): `text-3xl font-bold text-center mb-8`
- H3 (Card Title): `text-2xl font-bold`
- H4 (Feature): `font-bold text-gray-900 mb-2`

**Body Text**:
- Large: `text-xl` or `text-lg`
- Medium: `text-base`
- Small: `text-sm`

**Colors**:
- Primary: `text-gray-900`
- Secondary: `text-gray-600`
- Muted: `text-gray-500`
- On dark bg: `text-white`, `text-purple-50`, `text-purple-100`

**Font Weights**:
- Bold: `font-bold` (700)
- Semibold: `font-semibold` (600)
- Normal: No class (400)

---

### Spacing Scale

**Padding**:
- Page container: `px-4 py-8` (mobile), `px-6 py-8` (desktop)
- Cards: `p-6` (small), `p-8` (medium), `p-12` (large)
- Hero: `p-8 md:p-12`

**Margins**:
- Section spacing: `mb-8` or `mb-12`
- Element spacing: `mb-2`, `mb-4`, `mb-6`

**Gaps**:
- Grid gaps: `gap-4`, `gap-6`, `gap-8`
- Flex gaps: `gap-3`, `gap-4`

---

### Component Patterns

#### Buttons

**Primary Button** (filled gradient):
```html
<a href="#" class="bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-8 py-3 rounded-lg font-semibold hover:from-purple-700 hover:to-indigo-700 transition shadow-lg inline-flex items-center">
    <i class="fas fa-icon mr-2"></i>Button Text
</a>
```

**Secondary Button** (outlined):
```html
<a href="#" class="bg-white border-2 border-purple-600 text-purple-600 px-8 py-4 rounded-lg font-semibold hover:bg-purple-50 transition inline-flex items-center">
    <i class="fas fa-icon mr-2"></i>Button Text
</a>
```

**Ghost Button** (on colored background):
```html
<a href="#" class="bg-purple-800 bg-opacity-50 text-white px-8 py-3 rounded-lg font-semibold hover:bg-opacity-70 transition border-2 border-white border-opacity-50 inline-flex items-center">
    <i class="fas fa-icon mr-2"></i>Button Text
</a>
```

#### Cards

**Stat Card**:
```html
<div class="stat-card rounded-xl p-6 text-center">
    <i class="fas fa-icon text-4xl text-color mb-3"></i>
    <p class="text-3xl font-bold text-gray-900">Value</p>
    <p class="text-sm text-gray-600 mt-1">Label</p>
</div>
```

**Feature Card** (hover effect):
```html
<div class="card-hover bg-white rounded-2xl shadow-lg p-8 border-2 border-transparent hover:border-purple-400">
    <!-- Content -->
</div>
```

**Info Card** (with left border):
```html
<div class="bg-white rounded-xl p-6 shadow-md border-l-4 border-color">
    <!-- Content -->
</div>
```

#### Icons

**Font Awesome 6.4.0** (CDN loaded in head):
- Size classes: `text-xl` (icons in cards), `text-2xl` (step icons), `text-3xl` (stat icons), `text-4xl` (large icons)
- Always include semantic meaning with icons
- Use consistent icon families (fas for solid, far for regular)

#### Badges

**Version Badge**:
```html
<span class="bg-yellow-100 text-yellow-800 px-4 py-1 rounded-full text-sm font-semibold">
    <i class="fas fa-flask mr-2"></i>v1.0.0-beta
</span>
```

**Status Badge**:
```html
<span class="bg-green-400 text-green-900 px-3 py-1 rounded-full text-xs font-semibold">
    Production
</span>
```

---

### Animations & Transitions

**Hover Effects**:
```css
.card-hover {
    transition: all 0.3s ease;
}
.card-hover:hover {
    transform: translateY(-8px);
    box-shadow: 0 20px 40px rgba(0,0,0,0.15);
}
```

**Feature Card Hover**:
```css
.feature-card {
    transition: transform 0.3s ease, box-shadow 0.3s ease;
}
.feature-card:hover {
    transform: translateY(-5px);
    box-shadow: 0 20px 40px rgba(147, 51, 234, 0.2);
}
```

**Glow Animation** (for special badges):
```css
@keyframes pulse-glow {
    0%, 100% { box-shadow: 0 0 20px rgba(102, 126, 234, 0.5); }
    50% { box-shadow: 0 0 30px rgba(102, 126, 234, 0.8); }
}
.glow-badge {
    animation: pulse-glow 2s ease-in-out infinite;
}
```

**Button Transitions**:
```css
transition: opacity 0.2s ease;  /* For opacity changes */
transition: all 0.3s ease;      /* For background/transform */
```

---

### Responsive Design

**Breakpoints** (Tailwind defaults):
- Mobile: < 640px (default, no prefix)
- Tablet: sm: 640px
- Desktop: md: 768px
- Large: lg: 1024px
- XL: xl: 1280px

**Grid Patterns**:
```html
<!-- Statistics: Stack on mobile, 4 cols on desktop -->
<div class="grid grid-cols-1 md:grid-cols-4 gap-6">

<!-- Action Cards: Stack on mobile, 3 cols on desktop -->
<div class="grid grid-cols-1 md:grid-cols-3 gap-8">

<!-- Features: 1 col mobile, 2 tablet, 3 desktop -->
<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
```

**Text Scaling**:
```html
<!-- Hero title -->
<h1 class="text-4xl md:text-5xl font-bold">

<!-- Section title -->
<h2 class="text-3xl font-bold">

<!-- Button/CTA group -->
<div class="flex flex-col sm:flex-row gap-4">
```

**Padding Adjustments**:
```html
<!-- Hero section -->
<div class="p-8 md:p-12">

<!-- Page container -->
<main class="px-4 sm:px-6 lg:px-8 py-8">
```

---

## Technical Requirements

### Required Scripts (in order)

**In `<head>`**:
```html
<!-- Tailwind CSS -->
<script src="https://cdn.tailwindcss.com"></script>

<!-- Font Awesome -->
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

<!-- Component Scripts -->
<script src="/components/header.js"></script>
<script src="/components/breadcrumb.js"></script>
<script src="/components/router.js"></script>
<script src="/frontend-config.js"></script>
```

**Before closing `</body>`** (if page has mutations):
```html
<!-- CSRF Protection -->
<script src="/js/csrf-helper.js"></script>
```

### Required Meta Tags

```html
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">

<!-- Favicon -->
<link rel="icon" type="image/svg+xml" href="/public/images/favicon.svg">
<link rel="alternate icon" href="/public/images/favicon.svg">

<!-- SEO -->
<title>[Module Name] - Prompt Machine</title>
<meta name="description" content="[150-160 char description]">

<!-- Optional: Open Graph for social sharing -->
<meta property="og:title" content="[Page Title]">
<meta property="og:description" content="[Description]">
<meta property="og:type" content="website">
```

### Body Attributes

```html
<body class="bg-gradient-to-br from-purple-50 to-indigo-100 min-h-screen" data-page-type="[module-slug]">
```

### Container Structure

```html
<body>
    <!-- Header Container -->
    <div id="headerContainer"></div>

    <!-- Breadcrumb Container -->
    <div id="breadcrumbContainer" class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4"></div>

    <!-- Main Content -->
    <main class="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        <!-- Page sections -->
    </main>
</body>
```

---

## API Integration Patterns

### Loading Statistics

```javascript
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const response = await fetch(`${getApiUrl()}/api/[module]/stats`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            credentials: 'include'
        });

        if (!response.ok) throw new Error('Failed to load stats');

        const data = await response.json();
        const stats = data.data || {};

        // Update DOM with stats
        document.getElementById('stat-1').textContent = stats.value1 || '0';
        document.getElementById('stat-2').textContent = stats.value2 || '0';
        // etc...

    } catch (error) {
        console.error('Error loading statistics:', error);
        // Show default values
        document.getElementById('stat-1').textContent = '0';
    }
});
```

### Animated Number Counting

```javascript
function animateNumber(elementId, target) {
    const element = document.getElementById(elementId);
    const duration = 2000;
    const start = 0;
    const increment = target / (duration / 16);
    let current = start;

    const timer = setInterval(() => {
        current += increment;
        if (current >= target) {
            element.textContent = target.toLocaleString();
            clearInterval(timer);
        } else {
            element.textContent = Math.floor(current).toLocaleString();
        }
    }, 16);
}
```

---

## Module-Specific Customizations

### InstaVibe
- **Hero Color**: Yellow badge `bg-yellow-100 text-yellow-800`
- **Icon Theme**: Emoji icons for categories (📝, 🔧, 🎮, etc.)
- **Unique Section**: "What You Can Build" with category cards
- **Monetization**: AdSense integration highlight

### AI Prompt Engineer
- **Hero Color**: Green badge `bg-green-400 text-green-900` + yellow glow badge
- **Version**: v3.8.0rc
- **Icon Theme**: Font Awesome icons throughout
- **Unique Section**: Capabilities vs Limitations comparison grid
- **Hero Decoration**: Large brain icon in background

### PE2 (Prompt Engineer v2)
- **Hero Color**: Blue badge `bg-blue-100 text-blue-800`
- **Version**: v1.0.0-beta.1
- **Icon Theme**: Modern, tech-focused icons
- **Unique Section**: Template showcase, calculation engine highlight
- **Emphasis**: Universal generator, self-optimization, field permissions

---

## Accessibility Requirements

1. **Semantic HTML**: Use proper heading hierarchy (h1 → h2 → h3)
2. **Alt Text**: All decorative images should have empty alt="" or be CSS backgrounds
3. **Focus Indicators**: All interactive elements must have visible focus states
4. **Color Contrast**: WCAG AA minimum (4.5:1 for normal text)
5. **ARIA Labels**: Use for icon-only buttons and interactive elements
6. **Keyboard Navigation**: All functionality accessible via keyboard

---

## Performance Considerations

1. **Lazy Loading**: Not needed for above-fold content
2. **CDN Resources**: Use CDN for Tailwind and Font Awesome
3. **Image Optimization**: SVG icons preferred over PNGs
4. **Minimal JavaScript**: Keep page load fast, defer non-critical scripts
5. **Caching**: Static assets should be cacheable

---

## Quality Checklist

Before deploying any module root page, verify:

**Design**:
- [ ] All 7 sections present and properly structured
- [ ] Purple gradient color scheme applied consistently
- [ ] Proper spacing (mb-8, mb-12 between sections)
- [ ] Hover effects working on cards and buttons
- [ ] Icons from Font Awesome 6.4.0
- [ ] Version badge displayed with correct styling

**Content**:
- [ ] Module name and tagline clear and prominent
- [ ] Statistics load from API with error handling
- [ ] "How It Works" has 3-5 logical steps
- [ ] Action cards have 3-4 bullet points each
- [ ] Feature highlights showcase 6 key capabilities
- [ ] Help section provides clear guidance

**Technical**:
- [ ] All required scripts loaded in correct order
- [ ] Header and breadcrumb components render
- [ ] CSRF helper included (if page has forms/mutations)
- [ ] Favicon displays correctly
- [ ] Meta tags complete and accurate
- [ ] API integration working with error handling

**Responsive**:
- [ ] Mobile view (< 640px): All sections stack vertically
- [ ] Tablet view (640-768px): Cards start to grid
- [ ] Desktop view (768px+): Full grid layout
- [ ] Text scales appropriately at all sizes
- [ ] No horizontal scrolling on mobile

**Performance**:
- [ ] Page loads in < 2 seconds
- [ ] No console errors
- [ ] Images optimized
- [ ] Scripts don't block rendering

---

## Version History

- **1.0.0** (October 2025): Initial design system created based on InstaVibe and AI Prompt Engineer analysis

---

## Related Documentation

- [CLAUDE.md](/opt/prompt-machine/CLAUDE.md) - Project instructions and guidelines
- [Frontend Component Library](/opt/prompt-machine/frontend/components/) - Reusable components
- [API Documentation](/opt/prompt-machine/api/README.md) - Backend API reference

---

## Support

For questions or suggestions about this design system:
- Refer to existing implementations in `/frontend/instavibe/` and `/frontend/ai-prompt-engineer/`
- Check CLAUDE.md for development guidelines
- Test changes in development before deploying to production
