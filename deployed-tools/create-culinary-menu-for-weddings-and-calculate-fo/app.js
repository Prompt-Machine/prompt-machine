/**
 * Wedding Culinary Planner - Main Application JavaScript
 * A comprehensive event catering management tool
 * @version 1.0.0
 */

// ============================================================================
// STATE MANAGEMENT
// ============================================================================

const AppState = {
  currentEventId: null,
  events: [],
  dishes: [],
  ingredients: [],
  currentView: 'dashboard',
  unsavedChanges: false
};

// ============================================================================
// DATA MODELS & DEFAULT DATA
// ============================================================================

/**
 * Default ingredient database with trim loss percentages
 */
const DEFAULT_INGREDIENTS = [
  { id: 'ing-1', name: 'Chicken Breast', unit: 'lb', trimLoss: 15, costPerUnit: 4.99 },
  { id: 'ing-2', name: 'Beef Tenderloin', unit: 'lb', trimLoss: 20, costPerUnit: 18.99 },
  { id: 'ing-3', name: 'Salmon Fillet', unit: 'lb', trimLoss: 10, costPerUnit: 12.99 },
  { id: 'ing-4', name: 'Shrimp', unit: 'lb', trimLoss: 25, costPerUnit: 14.99 },
  { id: 'ing-5', name: 'Potatoes', unit: 'lb', trimLoss: 20, costPerUnit: 1.49 },
  { id: 'ing-6', name: 'Carrots', unit: 'lb', trimLoss: 25, costPerUnit: 1.29 },
  { id: 'ing-7', name: 'Broccoli', unit: 'lb', trimLoss: 30, costPerUnit: 2.49 },
  { id: 'ing-8', name: 'Green Beans', unit: 'lb', trimLoss: 15, costPerUnit: 2.99 },
  { id: 'ing-9', name: 'Lettuce', unit: 'head', trimLoss: 35, costPerUnit: 2.49 },
  { id: 'ing-10', name: 'Tomatoes', unit: 'lb', trimLoss: 10, costPerUnit: 2.99 },
  { id: 'ing-11', name: 'Onions', unit: 'lb', trimLoss: 15, costPerUnit: 1.49 },
  { id: 'ing-12', name: 'Garlic', unit: 'lb', trimLoss: 10, costPerUnit: 3.99 },
  { id: 'ing-13', name: 'Butter', unit: 'lb', trimLoss: 0, costPerUnit: 4.99 },
  { id: 'ing-14', name: 'Olive Oil', unit: 'qt', trimLoss: 0, costPerUnit: 12.99 },
  { id: 'ing-15', name: 'Heavy Cream', unit: 'qt', trimLoss: 0, costPerUnit: 5.99 },
  { id: 'ing-16', name: 'Flour', unit: 'lb', trimLoss: 0, costPerUnit: 2.49 },
  { id: 'ing-17', name: 'Sugar', unit: 'lb', trimLoss: 0, costPerUnit: 2.99 },
  { id: 'ing-18', name: 'Rice', unit: 'lb', trimLoss: 5, costPerUnit: 1.99 },
  { id: 'ing-19', name: 'Pasta', unit: 'lb', trimLoss: 0, costPerUnit: 2.49 },
  { id: 'ing-20', name: 'Cheese (Parmesan)', unit: 'lb', trimLoss: 5, costPerUnit: 9.99 },
  { id: 'ing-21', name: 'Mozzarella', unit: 'lb', trimLoss: 5, costPerUnit: 5.99 },
  { id: 'ing-22', name: 'Bread Rolls', unit: 'dozen', trimLoss: 0, costPerUnit: 3.99 },
  { id: 'ing-23', name: 'Eggs', unit: 'dozen', trimLoss: 5, costPerUnit: 3.49 },
  { id: 'ing-24', name: 'Bacon', unit: 'lb', trimLoss: 20, costPerUnit: 6.99 },
  { id: 'ing-25', name: 'Mushrooms', unit: 'lb', trimLoss: 20, costPerUnit: 4.99 }
];

/**
 * Default dish library with ingredients and portions
 */
const DEFAULT_DISHES = [
  // Cocktail Hour
  {
    id: 'dish-1',
    name: 'Bruschetta',
    category: 'cocktail',
    portionSize: 2,
    portionUnit: 'pieces',
    ingredients: [
      { ingredientId: 'ing-10', quantity: 0.15 },
      { ingredientId: 'ing-11', quantity: 0.05 },
      { ingredientId: 'ing-12', quantity: 0.01 },
      { ingredientId: 'ing-14', quantity: 0.02 }
    ]
  },
  {
    id: 'dish-2',
    name: 'Shrimp Cocktail',
    category: 'cocktail',
    portionSize: 3,
    portionUnit: 'pieces',
    ingredients: [
      { ingredientId: 'ing-4', quantity: 0.25 }
    ]
  },
  {
    id: 'dish-3',
    name: 'Cheese & Crackers',
    category: 'cocktail',
    portionSize: 2,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-21', quantity: 0.125 }
    ]
  },
  // Soups
  {
    id: 'dish-4',
    name: 'French Onion Soup',
    category: 'soup',
    portionSize: 8,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-11', quantity: 0.3 },
      { ingredientId: 'ing-13', quantity: 0.05 },
      { ingredientId: 'ing-20', quantity: 0.05 }
    ]
  },
  {
    id: 'dish-5',
    name: 'Tomato Bisque',
    category: 'soup',
    portionSize: 8,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-10', quantity: 0.4 },
      { ingredientId: 'ing-15', quantity: 0.1 }
    ]
  },
  // Salads
  {
    id: 'dish-6',
    name: 'Caesar Salad',
    category: 'salad',
    portionSize: 6,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-9', quantity: 0.2 },
      { ingredientId: 'ing-20', quantity: 0.05 }
    ]
  },
  {
    id: 'dish-7',
    name: 'Garden Salad',
    category: 'salad',
    portionSize: 6,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-9', quantity: 0.15 },
      { ingredientId: 'ing-10', quantity: 0.1 },
      { ingredientId: 'ing-6', quantity: 0.08 }
    ]
  },
  // Mains
  {
    id: 'dish-8',
    name: 'Grilled Chicken Breast',
    category: 'main',
    portionSize: 6,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-1', quantity: 0.45 }
    ]
  },
  {
    id: 'dish-9',
    name: 'Beef Tenderloin',
    category: 'main',
    portionSize: 8,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-2', quantity: 0.6 }
    ]
  },
  {
    id: 'dish-10',
    name: 'Grilled Salmon',
    category: 'main',
    portionSize: 6,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-3', quantity: 0.45 }
    ]
  },
  // Sides
  {
    id: 'dish-11',
    name: 'Roasted Vegetables',
    category: 'side',
    portionSize: 4,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-6', quantity: 0.15 },
      { ingredientId: 'ing-7', quantity: 0.15 },
      { ingredientId: 'ing-11', quantity: 0.1 }
    ]
  },
  {
    id: 'dish-12',
    name: 'Green Beans Almondine',
    category: 'side',
    portionSize: 4,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-8', quantity: 0.3 },
      { ingredientId: 'ing-13', quantity: 0.02 }
    ]
  },
  // Starches
  {
    id: 'dish-13',
    name: 'Garlic Mashed Potatoes',
    category: 'starch',
    portionSize: 6,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-5', quantity: 0.45 },
      { ingredientId: 'ing-13', quantity: 0.05 },
      { ingredientId: 'ing-12', quantity: 0.01 }
    ]
  },
  {
    id: 'dish-14',
    name: 'Wild Rice Pilaf',
    category: 'starch',
    portionSize: 6,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-18', quantity: 0.25 },
      { ingredientId: 'ing-13', quantity: 0.02 }
    ]
  },
  // Desserts
  {
    id: 'dish-15',
    name: 'Chocolate Mousse',
    category: 'dessert',
    portionSize: 4,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-15', quantity: 0.15 },
      { ingredientId: 'ing-17', quantity: 0.05 },
      { ingredientId: 'ing-23', quantity: 0.08 }
    ]
  },
  {
    id: 'dish-16',
    name: 'Tiramisu',
    category: 'dessert',
    portionSize: 5,
    portionUnit: 'oz',
    ingredients: [
      { ingredientId: 'ing-15', quantity: 0.1 },
      { ingredientId: 'ing-23', quantity: 0.1 },
      { ingredientId: 'ing-17', quantity: 0.05 }
    ]
  },
  // Night Snacks
  {
    id: 'dish-17',
    name: 'Mini Sliders',
    category: 'nightsnack',
    portionSize: 2,
    portionUnit: 'pieces',
    ingredients: [
      { ingredientId: 'ing-2', quantity: 0.2 },
      { ingredientId: 'ing-22', quantity: 0.17 }
    ]
  },
  {
    id: 'dish-18',
    name: 'Pizza Bites',
    category: 'nightsnack',
    portionSize: 3,
    portionUnit: 'pieces',
    ingredients: [
      { ingredientId: 'ing-16', quantity: 0.1 },
      { ingredientId: 'ing-21', quantity: 0.1 }
    ]
  }
];

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Generate unique ID
 */
const generateId = (prefix = 'id') => {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Deep clone object
 */
const deepClone = (obj) => {
  return JSON.parse(JSON.stringify(obj));
};

/**
 * Debounce function for performance optimization
 */
const debounce = (func, wait = 300) => {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

/**
 * Format number to 2 decimal places
 */
const formatNumber = (num) => {
  return parseFloat(num).toFixed(2);
};

/**
 * Format currency
 */
const formatCurrency = (amount) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(amount);
};

/**
 * Format date
 */
const formatDate = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

/**
 * Validate email
 */
const isValidEmail = (email) => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
};

/**
 * Show notification
 */
const showNotification = (message, type = 'success') => {
  const notification = document.createElement('div');
  notification.className = `notification notification-${type}`;
  notification.innerHTML = `
    <span>${message}</span>
    <button class="notification-close" aria-label="Close notification">&times;</button>
  `;
  
  document.body.appendChild(notification);
  
  // Trigger animation
  setTimeout(() => notification.classList.add('show'), 10);
  
  // Auto remove after 5 seconds
  const timeout = setTimeout(() => {
    removeNotification(notification);
  }, 5000);
  
  // Close button handler
  notification.querySelector('.notification-close').addEventListener('click', () => {
    clearTimeout(timeout);
    removeNotification(notification);
  });
};

/**
 * Remove notification
 */
const removeNotification = (notification) => {
  notification.classList.remove('show');
  setTimeout(() => notification.remove(), 300);
};

/**
 * Show loading overlay
 */
const showLoading = (message = 'Loading...') => {
  const overlay = document.getElementById('loadingOverlay');
  const text = overlay.querySelector('.loading-text');
  text.textContent = message;
  overlay.classList.add('show');
};

/**
 * Hide loading overlay
 */
const hideLoading = () => {
  const overlay = document.getElementById('loadingOverlay');
  overlay.classList.remove('show');
};

/**
 * Show modal
 */
const showModal = (modalId) => {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('show');
    document.body.style.overflow = 'hidden';
    
    // Focus first input
    const firstInput = modal.querySelector('input, textarea, select');
    if (firstInput) {
      setTimeout(() => firstInput.focus(), 100);
    }
  }
};

/**
 * Hide modal
 */
const hideModal = (modalId) => {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('show');
    document.body.style.overflow = '';
  }
};

// ============================================================================
// LOCAL STORAGE FUNCTIONS
// ============================================================================

/**
 * Storage keys
 */
const STORAGE_KEYS = {
  EVENTS: 'wcp_events',
  DISHES: 'wcp_dishes',
  INGREDIENTS: 'wcp_ingredients',
  CURRENT_EVENT: 'wcp_current_event'
};

/**
 * Save to localStorage
 */
const saveToStorage = (key, data) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error('Error saving to localStorage:', error);
    showNotification('Failed to save data', 'error');
    return false;
  }
};

/**
 * Load from localStorage
 */
const loadFromStorage = (key, defaultValue = null) => {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : defaultValue;
  } catch (error) {
    console.error('Error loading from localStorage:', error);
    return defaultValue;
  }
};

/**
 * Remove from localStorage
 */
const removeFromStorage = (key) => {
  try {
    localStorage.removeItem(key);
    return true;
  } catch (error) {
    console.error('Error removing from localStorage:', error);
    return false;
  }
};

/**
 * Clear all app data
 */
const clearAllData = () => {
  if (confirm('Are you sure you want to clear all data? This cannot be undone.')) {
    Object.values(STORAGE_KEYS).forEach(key => removeFromStorage(key));
    AppState.events = [];
    AppState.dishes = [];
    AppState.ingredients = [];
    AppState.currentEventId = null;
    initializeDefaultData();
    renderDashboard();
    showNotification('All data cleared successfully');
  }
};

// ============================================================================
// DATA MANAGEMENT FUNCTIONS
// ============================================================================

/**
 * Initialize default data if not exists
 */
const initializeDefaultData = () => {
  // Load or initialize ingredients
  let ingredients = loadFromStorage(STORAGE_KEYS.INGREDIENTS);
  if (!ingredients || ingredients.length === 0) {
    ingredients = deepClone(DEFAULT_INGREDIENTS);
    saveToStorage(STORAGE_KEYS.INGREDIENTS, ingredients);
  }
  AppState.ingredients = ingredients;
  
  // Load or initialize dishes
  let dishes = loadFromStorage(STORAGE_KEYS.DISHES);
  if (!dishes || dishes.length === 0) {
    dishes = deepClone(DEFAULT_DISHES);
    saveToStorage(STORAGE_KEYS.DISHES, dishes);
  }
  AppState.dishes = dishes;
  
  // Load events
  const events = loadFromStorage(STORAGE_KEYS.EVENTS, []);
  AppState.events = events;
  
  // Load current event ID
  const currentEventId = loadFromStorage(STORAGE_KEYS.CURRENT_EVENT);
  AppState.currentEventId = currentEventId;
};

/**
 * Save all app state
 */
const saveAppState = () => {
  saveToStorage(STORAGE_KEYS.EVENTS, AppState.events);
  saveToStorage(STORAGE_KEYS.DISHES, AppState.dishes);
  saveToStorage(STORAGE_KEYS.INGREDIENTS, AppState.ingredients);
  saveToStorage(STORAGE_KEYS.CURRENT_EVENT, AppState.currentEventId);
  AppState.unsavedChanges = false;
};

/**
 * Get current event
 */
const getCurrentEvent = () => {
  return AppState.events.find(e => e.id === AppState.currentEventId) || null;
};

/**
 * Create new event
 */
const createEvent = (eventData) => {
  const newEvent = {
    id: generateId('event'),
    clientName: eventData.clientName,
    date: eventData.date,
    venue: eventData.venue || '',
    email: eventData.email || '',
    phone: eventData.phone || '',
    guestCounts: {
      cocktail: parseInt(eventData.cocktailGuests) || 0,
      dinner: parseInt(eventData.dinnerGuests) || 0,
      nightsnack: parseInt(eventData.nightsnackGuests) || 0
    },
    menus: {
      cocktail: [],
      dinner: {
        soups: [],
        salads: [],
        mains: [],
        sides: [],
        starches: [],
        desserts: []
      },
      nightsnack: []
    },
    buffetTables: [],
    notes: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  AppState.events.push(newEvent);
  AppState.currentEventId = newEvent.id;
  saveAppState();
  
  return newEvent;
};

/**
 * Update event
 */
const updateEvent = (eventId, updates) => {
  const eventIndex = AppState.events.findIndex(e => e.id === eventId);
  if (eventIndex !== -1) {
    AppState.events[eventIndex] = {
      ...AppState.events[eventIndex],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    saveAppState();
    return AppState.events[eventIndex];
  }
  return null;
};

/**
 * Delete event
 */
const deleteEvent = (eventId) => {
  const eventIndex = AppState.events.findIndex(e => e.id === eventId);
  if (eventIndex !== -1) {
    AppState.events.splice(eventIndex, 1);
    if (AppState.currentEventId === eventId) {
      AppState.currentEventId = AppState.events.length > 0 ? AppState.events[0].id : null;
    }
    saveAppState();
    return true;
  }
  return false;
};

/**
 * Add dish to event menu
 */
const addDishToMenu = (dishId, category, subcategory = null) => {
  const currentEvent = getCurrentEvent();
  if (!currentEvent) return false;
  
  const dish = AppState.dishes.find(d => d.id === dishId);
  if (!dish) return false;
  
  const menuItem = {
    dishId: dishId,
    addedAt: new Date().toISOString()
  };
  
  if (category === 'dinner' && subcategory) {
    if (!currentEvent.menus.dinner[subcategory]) {
      currentEvent.menus.dinner[subcategory] = [];
    }
    // Check if dish already exists
    if (!currentEvent.menus.dinner[subcategory].find(item => item.dishId === dishId)) {
      currentEvent.menus.dinner[subcategory].push(menuItem);
    }
  } else {
    if (!currentEvent.menus[category].find(item => item.dishId === dishId)) {
      currentEvent.menus[category].push(menuItem);
    }
  }
  
  updateEvent(currentEvent.id, currentEvent);
  AppState.unsavedChanges = true;
  return true;
};

/**
 * Remove dish from event menu
 */
const removeDishFromMenu = (dishId, category, subcategory = null) => {
  const currentEvent = getCurrentEvent();
  if (!currentEvent) return false;
  
  if (category === 'dinner' && subcategory) {
    currentEvent.menus.dinner[subcategory] = currentEvent.menus.dinner[subcategory].filter(
      item => item.dishId !== dishId
    );
  } else {
    currentEvent.menus[category] = currentEvent.menus[category].filter(
      item => item.dishId !== dishId
    );
  }
  
  updateEvent(currentEvent.id, currentEvent);
  AppState.unsavedChanges = true;
  return true;
};

/**
 * Create custom dish
 */
const createCustomDish = (dishData) => {
  const newDish = {
    id: generateId('dish'),
    name: dishData.name,
    category: dishData.category,
    portionSize: parseFloat(dishData.portionSize),
    portionUnit: dishData.portionUnit,
    ingredients: dishData.ingredients.map(ing => ({
      ingredientId: ing.ingredientId,
      quantity: parseFloat(ing.quantity)
    })),
    isCustom: true,
    createdAt: new Date().toISOString()
  };
  
  AppState.dishes.push(newDish);
  saveAppState();
  return newDish;
};

/**
 * Update custom dish
 */
const updateCustomDish = (dishId, updates) => {
  const dishIndex = AppState.dishes.findIndex(d => d.id === dishId);
  if (dishIndex !== -1 && AppState.dishes[dishIndex].isCustom) {
    AppState.dishes[dishIndex] = {
      ...AppState.dishes[dishIndex],
      ...updates
    };
    saveAppState();
    return AppState.dishes[dishIndex];
  }
  return null;
};

/**
 * Delete custom dish
 */
const deleteCustomDish = (dishId) => {
  const dishIndex = AppState.dishes.findIndex(d => d.id === dishId);
  if (dishIndex !== -1 && AppState.dishes[dishIndex].isCustom) {
    AppState.dishes.splice(dishIndex, 1);
    saveAppState();
    return true;
  }
  return false;
};

/**
 * Create custom ingredient
 */
const createCustomIngredient = (ingredientData) => {
  const newIngredient = {
    id: generateId('ing'),
    name: ingredientData.name,
    unit: ingredientData.unit,
    trimLoss: parseFloat(ingredientData.trimLoss) || 0,
    costPerUnit: parseFloat(ingredientData.costPerUnit) || 0,
    isCustom: true,
    createdAt: new Date().toISOString()
  };
  
  AppState.ingredients.push(newIngredient);
  saveAppState();
  return newIngredient;
};

/**
 * Update ingredient
 */
const updateIngredient = (ingredientId, updates) => {
  const ingredientIndex = AppState.ingredients.findIndex(i => i.id === ingredientId);
  if (ingredientIndex !== -1) {
    AppState.ingredients[ingredientIndex] = {
      ...AppState.ingredients[ingredientIndex],
      ...updates
    };
    saveAppState();
    return AppState.ingredients[ingredientIndex];
  }
  return null;
};

// ============================================================================
// CALCULATION FUNCTIONS
// ============================================================================

/**
 * Calculate total quantity needed for a dish with trim loss
 */
const calculateQuantityWithTrimLoss = (baseQuantity, trimLossPercent) => {
  const trimLossMultiplier = 1 + (trimLossPercent / 100);
  return baseQuantity * trimLossMultiplier;
};

/**
 * Calculate grocery list for current event
 */
const calculateGroceryList = () => {
  const currentEvent = getCurrentEvent();
  if (!currentEvent) return [];
  
  const groceryMap = new Map();
  
  // Helper function to process dishes
  const processDishes = (dishes, guestCount) => {
    dishes.forEach(menuItem => {
      const dish = AppState.dishes.find(d => d.id === menuItem.dishId);
      if (!dish) return;
      
      dish.ingredients.forEach(dishIng => {
        const ingredient = AppState.ingredients.find(i => i.id === dishIng.ingredientId);
        if (!ingredient) return;
        
        // Calculate base quantity needed (per guest * number of guests)
        const baseQuantity = dishIng.quantity * guestCount;
        
        // Apply trim loss
        const quantityWithTrimLoss = calculateQuantityWithTrimLoss(
          baseQuantity,
          ingredient.trimLoss
        );
        
        // Add to grocery map
        if (groceryMap.has(ingredient.id)) {
          const existing = groceryMap.get(ingredient.id);
          existing.totalQuantity += quantityWithTrimLoss;
          existing.baseQuantity += baseQuantity;
        } else {
          groceryMap.set(ingredient.id, {
            ingredient: ingredient,
            totalQuantity: quantityWithTrimLoss,
            baseQuantity: baseQuantity,
            trimLoss: ingredient.trimLoss,
            unit: ingredient.unit,
            costPerUnit: ingredient.costPerUnit
          });
        }
      });
    });
  };
  
  // Process cocktail hour
  if (currentEvent.menus.cocktail.length > 0) {
    processDishes(currentEvent.menus.cocktail, currentEvent.guestCounts.cocktail);
  }
  
  // Process dinner - all subcategories
  if (currentEvent.menus.dinner) {
    Object.keys(currentEvent.menus.dinner).forEach(subcategory => {
      if (currentEvent.menus.dinner[subcategory].length > 0) {
        processDishes(currentEvent.menus.dinner[subcategory], currentEvent.guestCounts.dinner);
      }
    });
  }
  
  // Process night snack
  if (currentEvent.menus.nightsnack.length > 0) {
    processDishes(currentEvent.menus.nightsnack, currentEvent.guestCounts.nightsnack);
  }
  
  // Convert map to array and calculate costs
  const groceryList = Array.from(groceryMap.values()).map(item => ({
    ...item,
    totalCost: item.totalQuantity * item.costPerUnit,
    trimLossAmount: item.totalQuantity - item.baseQuantity
  }));
  
  // Sort by ingredient name
  groceryList.sort((a, b) => a.ingredient.name.localeCompare(b.ingredient.name));
  
  return groceryList;
};

/**
 * Calculate total cost estimate
 */
const calculateTotalCost = (groceryList) => {
  return groceryList.reduce((total, item) => total + item.totalCost, 0);
};

/**
 * Get menu statistics
 */
const getMenuStatistics = () => {
  const currentEvent = getCurrentEvent();
  if (!currentEvent) return null;
  
  const stats = {
    cocktail: {
      dishCount: currentEvent.menus.cocktail.length,
      guestCount: currentEvent.guestCounts.cocktail
    },
    dinner: {
      dishCount: 0,
      guestCount: currentEvent.guestCounts.dinner,
      byCategory: {}
    },
    nightsnack: {
      dishCount: currentEvent.menus.nightsnack.length,
      guestCount: currentEvent.guestCounts.nightsnack
    }
  };
  
  // Count dinner dishes by category
  Object.keys(currentEvent.menus.dinner).forEach(category => {
    const count = currentEvent.menus.dinner[category].length;
    stats.dinner.byCategory[category] = count;
    stats.dinner.dishCount += count;
  });
  
  return stats;
};

// ============================================================================
// UI RENDERING FUNCTIONS
// ============================================================================

/**
 * Render dashboard
 */
const renderDashboard = () =>