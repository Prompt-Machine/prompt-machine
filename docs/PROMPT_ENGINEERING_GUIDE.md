# Prompt Engineering Guide for Tool Creators

## Critical Concepts: Meta-Level vs Execution-Focused Prompts

### The Problem (Why This Guide Exists)

The Prompt Machine platform had a recurring issue where AI-generated tools would produce **meta-level responses** (explaining how to build the tool) instead of **execution responses** (actually performing the tool's function for end users).

### Understanding the Two Contexts

#### Context 1: Tool Creation (Meta-Level)
**What it is:** When YOU are building a tool using the Prompt Engineer
**Who the AI is helping:** YOU, the tool creator
**What the AI describes:** How the tool should work, what it should do

**Example Meta-Level Language (WRONG for deployed tools):**
```
"This tool creates pumpkin carving templates. The AI will ask for the
height and width of the working area. It will be printed onto 8.5x11 paper."
```
**Problem:** This describes the tool's DESIGN, not what it should DO.

#### Context 2: Tool Execution (What End Users See)
**What it is:** When a USER visits your deployed tool at its public URL
**Who the AI is helping:** The END USER
**What the AI does:** Generates OUTPUT based on user inputs

**Example Execution-Focused Language (CORRECT):**
```
Create a printable pumpkin carving template with these specifications:
Carving Area: {{pumpkin_height}} inches x {{pumpkin_width}} inches
Design Type: {{design_type}}

Generate detailed cutting instructions optimized for printing on 8.5x11 paper.
```
**Why it works:** This tells the AI exactly what to PRODUCE using the user's inputs.

---

## The Two Types of Prompts in Every Tool

### 1. System Prompt (prompt_system)
**Purpose:** Defines the AI's role and expertise
**Audience:** The AI executing the tool
**Should describe:** What the AI is specialized in and how it should behave

**❌ WRONG (Meta-Level):**
```
You are a Basic Pumpkin Carving Template Creator. Create Basic Pumpkin
Carving Templates which can be printed, then cut out, and used to trace
the design onto the pumpkin. The AI will ask for the height, and width...
```
**Why it's wrong:** Uses "The AI will..." - describing the tool, not instructing it.

**✅ CORRECT (Execution-Focused):**
```
You are an AI assistant specialized in creating printable pumpkin carving
templates. When a user provides pumpkin dimensions and design preferences,
generate a detailed, ready-to-use carving template with clear instructions.
The template should be optimized for printing on standard 8.5x11 inch paper.
```
**Why it works:** Tells the AI what to DO when users provide inputs.

### 2. Prompt Template (prompt_template)
**Purpose:** The actual instructions that run when a user submits the form
**Must include:** Placeholders for ALL form fields ({{field_name}})
**Should describe:** What output to generate using those specific inputs

**❌ WRONG (Generic Placeholder):**
```
Based on the input provided, generate appropriate output for: {{user_input}}
```
**Why it's wrong:**
- Uses generic `{{user_input}}` instead of actual field names
- Doesn't use the specific fields like `{{pumpkin_height}}`, `{{design_type}}`

**✅ CORRECT (Uses Actual Fields):**
```
Create a complete, printable pumpkin carving template with these specifications:

Carving Area Dimensions: {{pumpkin_height}} inches height x {{pumpkin_width}} inches width
Design Type: {{design_type}}
Design Details: {{custom_design_description}}

Generate a detailed carving template that includes:
1. Scaled design that fits within the specified dimensions
2. Clear cutting lines and shading instructions
3. Placement guidelines for centering on the pumpkin
4. Difficulty rating and estimated carving time
5. Step-by-step carving instructions
6. Safety tips

Output the template in a format ready for printing on 8.5x11 inch paper.
```
**Why it works:**
- Uses ALL actual field placeholders
- Execution-focused language (Create, Generate, Output)
- Clear instructions on what to produce

---

## Red Flags: Meta-Level Language to Avoid

When writing prompts, **NEVER use these patterns:**

| ❌ Meta-Level Pattern | Why It's Wrong | ✅ Use This Instead |
|---------------------|----------------|-------------------|
| "The AI will ask for..." | Describes tool design | "Generate X based on {{field_name}}" |
| "This tool creates..." | Explains what tool does | "Create X using {{field_name}}" |
| "Users can use this to..." | Documentation language | "Analyze {{field_name}} and provide..." |
| "The purpose of this tool is..." | Mission statement | "Process {{field_name}} to generate..." |
| "When building this..." | Tool creation context | "When generating output, include..." |
| "{{user_input}}" placeholder | Generic, doesn't reference actual fields | "{{specific_field_name}}" |

---

## Green Flags: Execution-Focused Language to Use

**Use these patterns in your prompts:**

| ✅ Execution Pattern | Example |
|-------------------|---------|
| "Generate..." | "Generate a comprehensive report based on {{field_name}}" |
| "Create..." | "Create a printable template using {{height}} and {{width}}" |
| "Analyze..." | "Analyze the {{input_data}} and provide recommendations" |
| "Process..." | "Process the {{user_input}} to calculate {{result}}" |
| "Based on {{field}}..." | "Based on {{budget}} and {{timeline}}, create a project plan" |
| "Using {{field}}..." | "Using {{dimensions}} and {{material}}, generate cutting instructions" |

---

## Field Placeholders: The Critical Rule

### The Rule
**EVERY field you create MUST be used in the prompt template**

If you create a field called `pumpkin_height`, your template MUST include `{{pumpkin_height}}`.

### Why This Matters
- The template is what runs when users submit the form
- If you use `{{user_input}}` instead of `{{pumpkin_height}}`, the user's input won't be used
- The AI won't know what the user entered

### How to Check
1. List all your field names: `pumpkin_height`, `pumpkin_width`, `design_type`
2. Search your template for each one: `{{pumpkin_height}}`, `{{pumpkin_width}}`, `{{design_type}}`
3. If ANY are missing → template is broken

---

## Tool Types and Template Examples

### Creative Tools (Story Generator, Content Creator)

**System Prompt:**
```
You are a creative writing assistant specialized in generating original content.
Produce engaging, well-structured output based on user specifications.
```

**Template:**
```
Create {{content_type}} with the following specifications:

Topic: {{topic}}
Target Audience: {{audience}}
Tone: {{tone}}
Length: {{length}}

Generate creative, engaging content that:
1. Matches the specified tone and audience
2. Stays on topic
3. Meets the length requirement
4. Is original and compelling
```

### Utility Tools (Calculator, Converter, Planner)

**System Prompt:**
```
You are a practical utility assistant. Process user inputs and provide
accurate, helpful calculations and conversions.
```

**Template:**
```
Process the following inputs:

Input Value: {{input_value}}
Input Unit: {{input_unit}}
Target Unit: {{target_unit}}

Provide:
1. Accurate conversion result
2. Conversion formula used
3. Verification calculation
4. Common use cases for this conversion
```

### Assessment Tools (Risk Calculator, Evaluation Tool)

**System Prompt:**
```
You are an analytical assistant specialized in assessments and evaluations.
Analyze user inputs and provide comprehensive, data-driven assessments.
```

**Template:**
```
Conduct a comprehensive assessment using these inputs:

Factor 1: {{factor_1}}
Factor 2: {{factor_2}}
Factor 3: {{factor_3}}
Risk Tolerance: {{risk_level}}

Generate an assessment that includes:
1. Overall evaluation score
2. Individual factor analysis
3. Risk assessment
4. Recommendations for improvement
5. Confidence level in assessment
```

### Business Tools (ROI Calculator, Market Analyzer)

**System Prompt:**
```
You are a business analysis expert. Provide professional, actionable
business insights based on user-provided data.
```

**Template:**
```
Analyze the following business parameters:

Revenue: {{revenue}}
Costs: {{costs}}
Market Size: {{market_size}}
Growth Rate: {{growth_rate}}

Provide a professional business analysis including:
1. ROI calculation
2. Break-even analysis
3. Market position assessment
4. Growth projections
5. Strategic recommendations
```

---

## Validation Checklist

Before deploying your tool, verify:

### System Prompt
- [ ] Describes what the AI should DO, not what the tool IS
- [ ] No phrases like "The AI will..." or "This tool creates..."
- [ ] Focused on execution, not documentation
- [ ] Defines AI's expertise and approach

### Prompt Template
- [ ] Uses ACTUAL field placeholders (no {{user_input}})
- [ ] Includes ALL fields created in the form
- [ ] Has execution verbs (Generate, Create, Analyze, Process)
- [ ] Clearly describes expected output format
- [ ] No meta-level language about tool design

### Test Before Deploy
1. Fill out the form with sample data
2. Submit and review the AI's response
3. Verify you get ACTUAL OUTPUT, not instructions on how to build a tool
4. If you get meta-level responses → prompts are wrong, fix them

---

## Automated Validation

The platform now includes automatic validation that checks for:

1. **Generic Placeholders:** Detects `{{user_input}}` and similar
2. **Meta-Level Language:** Pattern matching for problematic phrases
3. **Field Usage:** Ensures all fields are used in template
4. **Execution Focus:** Checks for action verbs and clear output instructions

**Validation Score:**
- **90-100:** Excellent, ready to deploy
- **70-89:** Good, minor improvements suggested
- **50-69:** Needs improvement, review recommendations
- **Below 50:** Critical issues, will use fallback template

---

## Common Mistakes and Fixes

### Mistake 1: Describing the Tool Instead of Using It

**❌ Wrong:**
```
System Prompt: "This tool helps users create meal plans by asking for
dietary restrictions and preferences."

Template: "Create a meal plan based on: {{user_input}}"
```

**✅ Fixed:**
```
System Prompt: "You are a nutritionist assistant. Generate personalized
meal plans based on user dietary requirements and preferences."

Template: "Generate a weekly meal plan with:
Dietary Restrictions: {{restrictions}}
Calorie Goal: {{calories}}
Cuisine Preferences: {{cuisine}}
Meals Per Day: {{meals_per_day}}

Provide daily meal suggestions with recipes and nutritional information."
```

### Mistake 2: Not Using Specific Field Names

**❌ Wrong:**
```
Template: "Based on the provided information {{user_input}}, generate
the requested output."
```

**✅ Fixed:**
```
Template: "Generate a business proposal with:
Company Name: {{company_name}}
Industry: {{industry}}
Budget: {{budget}}
Timeline: {{timeline}}

Create a detailed proposal including..."
```

### Mistake 3: Meta-Level System Prompt

**❌ Wrong:**
```
System Prompt: "You are a Resume Builder. The AI will ask users for
their work experience, education, and skills. It will then create a
professional resume that can be downloaded."
```

**✅ Fixed:**
```
System Prompt: "You are a professional resume writing assistant.
Generate well-formatted, ATS-friendly resumes based on user-provided
career information. Focus on highlighting achievements and skills
effectively."
```

---

## Running the Audit Tool

To check existing tools for prompt quality issues:

```bash
# Audit all published tools (report only)
cd /opt/prompt-machine
node api/src/jobs/auditToolPrompts.js

# Audit and automatically fix issues
node api/src/jobs/auditToolPrompts.js --fix --apply

# Audit all tools (including unpublished)
node api/src/jobs/auditToolPrompts.js --all
```

---

## Getting Help

If you're unsure whether your prompts are execution-focused:

1. **Ask yourself:** "Am I describing HOW TO BUILD this tool, or WHAT TO DO with user inputs?"
2. **Test it:** Submit the form - do you get actual output or explanations?
3. **Check the validation:** The system will warn you about meta-level language
4. **Use the audit tool:** Run the automated audit to catch issues

---

## Summary: The Golden Rule

**Your prompts should tell the AI what to PRODUCE for end users, not how the tool was DESIGNED.**

- ✅ Execution-focused: "Generate X using {{field1}} and {{field2}}"
- ❌ Meta-level: "This tool creates X. The AI will ask for field1 and field2."

**Remember:** When a user visits your deployed tool and fills out the form, the AI should generate OUTPUT, not explain how the tool works.

---

**Version:** 1.0
**Last Updated:** October 31, 2025
**Related Files:**
- `/opt/prompt-machine/api/src/services/promptValidator.js`
- `/opt/prompt-machine/api/src/services/universalGenerator.js`
- `/opt/prompt-machine/api/src/jobs/auditToolPrompts.js`
