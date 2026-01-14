/**
 * AI Smart Rules Service
 *
 * Provides industry-standard field intelligence rules that prevent the AI from
 * making common mistakes when generating tool fields. These rules ensure that
 * fields follow best practices for form design, data collection, and user experience.
 *
 * @module aiSmartRules
 */

const { logger } = require('../utils/logger');

/**
 * Comprehensive smart rules organized by category
 */
const SMART_RULES = {
    contactInformation: {
        name: 'Contact Information',
        rules: [
            { pattern: 'address', breakdown: ['street_address', 'street_address_2', 'city', 'state_province', 'postal_code', 'country'] },
            { pattern: 'full_name', breakdown: ['first_name', 'last_name'] },
            { pattern: 'name', breakdown: ['first_name', 'last_name'], context: 'formal' },
            { pattern: 'phone', type: 'tel', validation: true },
            { pattern: 'email', type: 'email', validation: true },
            { pattern: 'website', type: 'url', validation: true }
        ]
    },
    financial: {
        name: 'Financial/Currency',
        rules: [
            { pattern: 'price|cost|amount|fee|rate', requiresCurrency: true },
            { pattern: 'percentage|percent', type: 'slider', min: 0, max: 100 },
            { pattern: 'budget', breakdown: ['min_budget', 'max_budget'] },
            { pattern: 'salary|wage', breakdown: ['salary_amount', 'salary_period'] }
        ]
    },
    dateTime: {
        name: 'Date/Time',
        rules: [
            { pattern: 'date_range|period|duration', breakdown: ['start_date', 'end_date'] },
            { pattern: 'birth_date|dob|birthday', type: 'date', maxToday: true },
            { pattern: 'appointment|booking|schedule', type: 'date', minToday: true },
            { pattern: 'duration', breakdown: ['duration_value', 'duration_unit'] }
        ]
    },
    location: {
        name: 'Location/Geography',
        rules: [
            { pattern: 'country', type: 'select', useCountryList: true },
            { pattern: 'state|province', type: 'select', dynamicOptions: true },
            { pattern: 'coordinates', breakdown: ['latitude', 'longitude'] }
        ]
    },
    personal: {
        name: 'Personal Information',
        rules: [
            { pattern: 'age', type: 'number', min: 0, max: 120 },
            { pattern: 'gender', type: 'select', inclusiveOptions: ['Male', 'Female', 'Non-binary', 'Prefer not to say', 'Other'] },
            { pattern: 'marital_status', type: 'select', options: ['Single', 'Married', 'Divorced', 'Widowed', 'Partnered', 'Prefer not to say'] }
        ]
    },
    measurement: {
        name: 'Measurements/Units',
        rules: [
            { pattern: 'weight', breakdown: ['weight_value', 'weight_unit'] },
            { pattern: 'height', breakdown: ['height_value', 'height_unit'] },
            { pattern: 'distance', breakdown: ['distance_value', 'distance_unit'] },
            { pattern: 'temperature', breakdown: ['temperature_value', 'temperature_unit'] },
            { pattern: 'area', breakdown: ['area_value', 'area_unit'] }
        ]
    },
    security: {
        name: 'Security/Sensitive Data',
        rules: [
            { pattern: 'password', type: 'password' },
            { pattern: 'credit_card|card_number', breakdown: ['card_number', 'card_expiry', 'card_cvv'] },
            { pattern: 'ssn|sin|social_security', type: 'text', masked: true },
            { pattern: 'api_key|secret', type: 'password' }
        ]
    },
    scheduling: {
        name: 'Scheduling',
        rules: [
            { pattern: 'time_slot|availability', breakdown: ['start_time', 'end_time'] },
            { pattern: 'timezone', type: 'select', useTimezoneList: true },
            { pattern: 'recurring', breakdown: ['recurrence_frequency', 'recurrence_interval', 'recurrence_end'] }
        ]
    }
};

/**
 * Common field breakdowns for quick reference
 */
const FIELD_BREAKDOWNS = {
    address: [
        { name: 'street_address', label: 'Street Address', type: 'text', required: true, helpText: 'House/building number and street name' },
        { name: 'street_address_2', label: 'Address Line 2', type: 'text', required: false, helpText: 'Apartment, suite, unit, building, floor, etc. (optional)' },
        { name: 'city', label: 'City', type: 'text', required: true, helpText: 'City or town name' },
        { name: 'state_province', label: 'State/Province', type: 'text', required: true, helpText: 'State, province, or region' },
        { name: 'postal_code', label: 'Postal/ZIP Code', type: 'text', required: true, helpText: 'Postal code or ZIP code' },
        { name: 'country', label: 'Country', type: 'select', required: true, helpText: 'Select your country' }
    ],
    fullName: [
        { name: 'first_name', label: 'First Name', type: 'text', required: true, helpText: 'Your given/first name' },
        { name: 'last_name', label: 'Last Name', type: 'text', required: true, helpText: 'Your family/last name' }
    ],
    fullNameFormal: [
        { name: 'title', label: 'Title', type: 'select', required: false, options: ['Mr.', 'Mrs.', 'Ms.', 'Dr.', 'Prof.'], helpText: 'Optional title or honorific' },
        { name: 'first_name', label: 'First Name', type: 'text', required: true, helpText: 'Your given/first name' },
        { name: 'middle_name', label: 'Middle Name', type: 'text', required: false, helpText: 'Middle name or initial (optional)' },
        { name: 'last_name', label: 'Last Name', type: 'text', required: true, helpText: 'Your family/last name' }
    ],
    dateRange: [
        { name: 'start_date', label: 'Start Date', type: 'date', required: true, helpText: 'When does this begin?' },
        { name: 'end_date', label: 'End Date', type: 'date', required: true, helpText: 'When does this end?' }
    ],
    budgetRange: [
        { name: 'min_budget', label: 'Minimum Budget', type: 'number', required: true, helpText: 'Lowest amount you would consider' },
        { name: 'max_budget', label: 'Maximum Budget', type: 'number', required: true, helpText: 'Highest amount you would consider' }
    ],
    salary: [
        { name: 'salary_amount', label: 'Salary Amount', type: 'number', required: true, helpText: 'Enter the salary amount' },
        { name: 'salary_period', label: 'Pay Period', type: 'select', required: true, options: ['Hourly', 'Weekly', 'Bi-weekly', 'Monthly', 'Annually'], helpText: 'How often is this amount paid?' }
    ],
    timeSlot: [
        { name: 'start_time', label: 'Start Time', type: 'time', required: true, helpText: 'When does it start?' },
        { name: 'end_time', label: 'End Time', type: 'time', required: true, helpText: 'When does it end?' }
    ]
};

/**
 * Anti-patterns that the AI should never use
 */
const ANTI_PATTERNS = [
    { pattern: 'single address field', correction: 'Split into: street_address, city, state_province, postal_code, country' },
    { pattern: 'single name field for formal tools', correction: 'Split into: first_name, last_name' },
    { pattern: 'text type for email', correction: 'Use email type with built-in validation' },
    { pattern: 'text type for URL', correction: 'Use url type with built-in validation' },
    { pattern: 'text type for phone', correction: 'Use tel type' },
    { pattern: 'single date for date range', correction: 'Use start_date and end_date as separate fields' },
    { pattern: 'checkbox for yes/no', correction: 'Use radio buttons with Yes/No options' },
    { pattern: 'free text for country', correction: 'Use select dropdown with country list' },
    { pattern: 'missing help text', correction: 'Add clear help_text explaining what to enter' },
    { pattern: 'price without currency', correction: 'Include currency in label or add currency selector' }
];

/**
 * Builds the smart rules prompt text for injection into AI prompts
 * @returns {string} The formatted prompt text with all rules
 */
function buildSmartRulesPrompt() {
    return `
## MANDATORY FIELD INTELLIGENCE RULES

You MUST follow these industry-standard rules when suggesting fields. These are NON-NEGOTIABLE best practices:

### CONTACT INFORMATION - ALWAYS SPLIT:
- "Address" or "Full Address" → MUST be split into: street_address, street_address_2 (optional), city, state_province, postal_code, country
- "Name" or "Full Name" → MUST be split into: first_name, last_name (add middle_name, title/prefix only if formal/legal context)
- "Phone" or "Telephone" → Use tel type, consider adding country_code field for international tools
- "Email" → ALWAYS use email type (provides built-in validation)
- "Website" or "URL" → ALWAYS use url type

### FINANCIAL - PROPER FORMATTING:
- Any price/cost/amount/fee/rate → MUST include currency context (either in field label like "Price (USD)" or add separate currency selector field)
- Percentages → Use slider type with min:0, max:100 OR number type with same constraints
- Budget ranges → ALWAYS use two fields: min_budget + max_budget
- Salary/wage → Use salary_amount + salary_period (select: Hourly/Weekly/Monthly/Annually)

### DATES - LOGICAL PAIRING:
- Date ranges (rental period, event duration, etc.) → ALWAYS use start_date + end_date as TWO separate date fields
- Birth dates → Use date type with validation max:today (can't be born in future)
- Future appointments/bookings → Use date type with validation min:today
- Duration periods → Use duration_value (number) + duration_unit (select: minutes/hours/days/weeks/months)

### LOCATION - PROPER BREAKDOWN:
- Country → ALWAYS use select dropdown (never free text input)
- State/Province → Use select when country is fixed, or text for flexibility
- Full location → Split into proper address components (see Contact Information above)

### PERSONAL - INCLUSIVE OPTIONS:
- Gender → If included, MUST offer: Male, Female, Non-binary, Prefer not to say, Other (or make field optional)
- Marital status → Include modern options: Single, Married, Divorced, Widowed, Partnered, Prefer not to say

### DOCUMENTS/AGREEMENTS - COMPLETE INFORMATION:
- Contracts/Agreements → BOTH parties need: full name (first/last), complete address (split into components), contact info
- Rental/Lease agreements → Property address MUST be split into components, include landlord info, tenant info, rent amount with currency, security deposit, lease dates (start + end)
- Legal documents → ALL dates must be explicit separate fields (effective_date, end_date, signature_date)
- Invoices → Include: invoice_number, invoice_date, due_date, complete billing address, line items fields

### FORM UX BEST PRACTICES:
- Only mark truly essential fields as required (don't over-require)
- EVERY field needs clear help_text explaining what user should enter
- Use appropriate input types: email for emails, url for URLs, tel for phones, number for numeric values
- Set reasonable validation constraints (min/max for numbers, maxLength for text fields)
- Group related fields together (all address fields adjacent, all date fields adjacent)

### MEASUREMENTS - INCLUDE UNITS:
- Weight → weight_value (number) + weight_unit (select: kg/lbs/oz/g)
- Height → height_value (number) + height_unit (select: cm/inches/feet) OR separate feet_inches fields
- Distance → distance_value (number) + distance_unit (select: km/miles/meters)
- Temperature → temp_value (number) + temp_unit (select: Celsius/Fahrenheit)
- Area → area_value (number) + area_unit (select: sq ft/sq m/acres/hectares)

### SCHEDULING - PROPER TIME HANDLING:
- Time slots → ALWAYS use start_time + end_time as TWO separate time fields
- Availability → day_of_week (multi-select) + time_range fields
- Include timezone field (select) for tools used internationally
- Recurring events → frequency + interval + end_condition fields

### SECURITY - SENSITIVE DATA:
- Passwords → ALWAYS use password type (masked input)
- Credit cards → Split into: card_number, card_expiry (MM/YY format), card_cvv
- Government IDs (SSN/SIN) → Use masked text input
- API keys/secrets → Use password type, never pre-populate or show in output

### ANTI-PATTERNS - THINGS TO NEVER DO:
- NEVER create a single "address" or "full_address" field - ALWAYS split into street, city, state, postal, country
- NEVER create a single "name" or "full_name" field for formal/professional/legal tools - ALWAYS split into first_name, last_name
- NEVER use text type for email addresses - ALWAYS use email type
- NEVER use text type for URLs/websites - ALWAYS use url type
- NEVER use text type for phone numbers - ALWAYS use tel type
- NEVER create date ranges as a single field - ALWAYS use start_date + end_date
- NEVER use checkbox for yes/no questions - ALWAYS use radio buttons with Yes/No options
- NEVER use free text input for country selection - ALWAYS use select dropdown
- NEVER create a "full address" textarea - ALWAYS split into proper address components
- NEVER forget currency context on price/money fields - ALWAYS specify currency
- NEVER omit help_text on fields that aren't self-explanatory

### FIELD NAMING CONVENTIONS:
- Use snake_case for field names (e.g., first_name, street_address, start_date)
- Be descriptive but concise (e.g., monthly_rent not mr, landlord_email not le)
- Prefix related fields (landlord_first_name, landlord_last_name, tenant_first_name, tenant_last_name)
- For multiple instances, use numbered suffixes (party_a_name, party_b_name) or role prefixes (buyer_name, seller_name)
`;
}

/**
 * Detects what field pattern a field name matches
 * @param {string} fieldName - The field name to analyze
 * @param {string} context - Optional context about the tool
 * @returns {Object|null} The matched rule or null
 */
function detectFieldPattern(fieldName, context = '') {
    const normalizedName = fieldName.toLowerCase().replace(/[_\s-]+/g, '_');

    // Check for address pattern
    if (/^(full_)?address$|^mailing_address$|^billing_address$|^shipping_address$/.test(normalizedName)) {
        return { type: 'address', breakdown: FIELD_BREAKDOWNS.address };
    }

    // Check for name pattern
    if (/^(full_)?name$|^customer_name$|^client_name$/.test(normalizedName)) {
        const isFormal = /legal|contract|agreement|professional|business|formal/i.test(context);
        return {
            type: 'name',
            breakdown: isFormal ? FIELD_BREAKDOWNS.fullNameFormal : FIELD_BREAKDOWNS.fullName
        };
    }

    // Check for date range pattern
    if (/date_range|rental_period|lease_period|event_period|duration/.test(normalizedName)) {
        return { type: 'dateRange', breakdown: FIELD_BREAKDOWNS.dateRange };
    }

    // Check for budget/price range
    if (/budget|price_range|cost_range/.test(normalizedName)) {
        return { type: 'budgetRange', breakdown: FIELD_BREAKDOWNS.budgetRange };
    }

    // Check for salary
    if (/salary|wage|compensation/.test(normalizedName)) {
        return { type: 'salary', breakdown: FIELD_BREAKDOWNS.salary };
    }

    // Check for time slot
    if (/time_slot|availability|hours/.test(normalizedName)) {
        return { type: 'timeSlot', breakdown: FIELD_BREAKDOWNS.timeSlot };
    }

    return null;
}

/**
 * Gets the recommended field breakdown for a pattern
 * @param {string} pattern - The pattern type (address, name, dateRange, etc.)
 * @param {string} prefix - Optional prefix for field names
 * @returns {Array} Array of field definitions
 */
function getFieldBreakdown(pattern, prefix = '') {
    const breakdown = FIELD_BREAKDOWNS[pattern];
    if (!breakdown) return [];

    if (prefix) {
        return breakdown.map(field => ({
            ...field,
            name: `${prefix}_${field.name}`,
            label: `${prefix.charAt(0).toUpperCase() + prefix.slice(1).replace(/_/g, ' ')} ${field.label}`
        }));
    }

    return breakdown;
}

/**
 * Validates fields against smart rules and returns suggestions
 * @param {Array} fields - Array of field definitions to validate
 * @param {string} toolDescription - Description of the tool for context
 * @returns {Object} Validation results with issues and suggestions
 */
function validateFields(fields, toolDescription = '') {
    const issues = [];
    const suggestions = [];

    for (const field of fields) {
        const name = (field.name || '').toLowerCase();
        const type = field.type || 'text';

        // Check for address anti-pattern
        if (/^(full_)?address$/.test(name) && type !== 'hidden') {
            issues.push({
                field: field.name,
                issue: 'Single address field detected',
                suggestion: 'Split into street_address, city, state_province, postal_code, country'
            });
        }

        // Check for name anti-pattern in formal contexts
        if (/^(full_)?name$/.test(name) && /legal|contract|agreement|formal/i.test(toolDescription)) {
            issues.push({
                field: field.name,
                issue: 'Single name field in formal context',
                suggestion: 'Split into first_name and last_name for formal/legal documents'
            });
        }

        // Check for email type
        if (/email/.test(name) && type === 'text') {
            issues.push({
                field: field.name,
                issue: 'Email field using text type',
                suggestion: 'Use email type for built-in validation'
            });
        }

        // Check for URL type
        if (/url|website|link/.test(name) && type === 'text') {
            issues.push({
                field: field.name,
                issue: 'URL field using text type',
                suggestion: 'Use url type for built-in validation'
            });
        }

        // Check for phone type
        if (/phone|tel|mobile|cell/.test(name) && type === 'text') {
            issues.push({
                field: field.name,
                issue: 'Phone field using text type',
                suggestion: 'Use tel type for proper phone input'
            });
        }

        // Check for missing help text
        if (!field.helpText && !field.help_text) {
            suggestions.push({
                field: field.name,
                suggestion: 'Add help_text to explain what the user should enter'
            });
        }
    }

    return { issues, suggestions, isValid: issues.length === 0 };
}

module.exports = {
    SMART_RULES,
    FIELD_BREAKDOWNS,
    ANTI_PATTERNS,
    buildSmartRulesPrompt,
    detectFieldPattern,
    getFieldBreakdown,
    validateFields
};
