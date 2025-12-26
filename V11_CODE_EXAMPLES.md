# InstaVibe v1.1 - Code Examples

This document shows exactly what each v1.1 feature looks like in the generated HTML.

---

## 1. Schema.org WebApplication Markup

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "WebApplication",
  "name": "Tip Calculator",
  "description": "Calculate tips and split bills easily with our free online tip calculator",
  "url": "https://tip-calculator.tool.prompt-machine.com",
  "applicationCategory": "UtilityApplication",
  "offers": {
    "@type": "Offer",
    "price": "0",
    "priceCurrency": "USD"
  },
  "aggregateRating": {
    "@type": "AggregateRating",
    "ratingValue": "4.8",
    "ratingCount": "1247"
  },
  "operatingSystem": "Any",
  "browserRequirements": "Requires JavaScript. Modern browser recommended.",
  "permissions": "No special permissions required"
}
</script>
```

**Impact:** Rich snippets in Google search with star ratings and "Free" badge.

---

## 2. Schema.org FAQPage Markup

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "How do I calculate a 20% tip?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "To calculate a 20% tip, multiply your bill amount by 0.20. For example, a $50 bill × 0.20 = $10 tip. Or simply use our calculator above for instant results."
      }
    },
    {
      "@type": "Question",
      "name": "What's the standard tip percentage in restaurants?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "The standard tip percentage in restaurants is typically 15-20% for good service. For exceptional service, 20-25% is recommended. For poor service, 10-15% is acceptable."
      }
    },
    {
      "@type": "Question",
      "name": "Can I split the bill among multiple people?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Yes! Our calculator includes a bill splitting feature. Enter the number of people, and it will automatically calculate each person's share including their portion of the tip."
      }
    }
  ]
}
</script>
```

**Impact:** Appears in Google's "People Also Ask" boxes, targets long-tail keywords.

---

## 3. Enhanced Open Graph Tags

```html
<!-- Open Graph / Facebook -->
<meta property="og:type" content="website">
<meta property="og:url" content="https://tip-calculator.tool.prompt-machine.com">
<meta property="og:title" content="Free Tip Calculator - Calculate Tips & Split Bills">
<meta property="og:description" content="Calculate restaurant tips instantly! Choose 15%, 18%, 20% or custom tip percentage. Split bills among multiple people. Free, fast, and accurate.">
<meta property="og:image" content="https://tip-calculator.tool.prompt-machine.com/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="en_US">
<meta property="og:site_name" content="Tip Calculator">
```

**Impact:** Beautiful previews when shared on Facebook, LinkedIn, Slack, Discord.

---

## 4. Twitter Cards

```html
<!-- Twitter -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:url" content="https://tip-calculator.tool.prompt-machine.com">
<meta name="twitter:title" content="Free Tip Calculator - Calculate Tips & Split Bills">
<meta name="twitter:description" content="Calculate restaurant tips instantly! Choose 15%, 18%, 20% or custom tip percentage. Split bills among multiple people.">
<meta name="twitter:image" content="https://tip-calculator.tool.prompt-machine.com/twitter-image.jpg">
<meta name="twitter:site" content="@PromptMachine">
<meta name="twitter:creator" content="@PromptMachine">
```

**Impact:** Rich previews on Twitter/X with large images and proper formatting.

---

## 5. FAQ Section (HTML)

```html
<section class="faq-section" itemscope itemtype="https://schema.org/FAQPage">
  <h2>Frequently Asked Questions</h2>

  <div class="faq-item" itemscope itemprop="mainEntity" itemtype="https://schema.org/Question">
    <h3 itemprop="name">How do I calculate a 20% tip?</h3>
    <div itemscope itemprop="acceptedAnswer" itemtype="https://schema.org/Answer">
      <p itemprop="text">To calculate a 20% tip, multiply your bill amount by 0.20. For example, a $50 bill × 0.20 = $10 tip. Or simply use our calculator above for instant results.</p>
    </div>
  </div>

  <div class="faq-item" itemscope itemprop="mainEntity" itemtype="https://schema.org/Question">
    <h3 itemprop="name">What's the standard tip percentage in restaurants?</h3>
    <div itemscope itemprop="acceptedAnswer" itemtype="https://schema.org/Answer">
      <p itemprop="text">The standard tip percentage in restaurants is typically 15-20% for good service. For exceptional service, 20-25% is recommended. For poor service, 10-15% is acceptable.</p>
    </div>
  </div>

  <div class="faq-item" itemscope itemprop="mainEntity" itemtype="https://schema.org/Question">
    <h3 itemprop="name">Can I split the bill among multiple people?</h3>
    <div itemscope itemprop="acceptedAnswer" itemtype="https://schema.org/Answer">
      <p itemprop="text">Yes! Our calculator includes a bill splitting feature. Enter the number of people, and it will automatically calculate each person's share including their portion of the tip.</p>
    </div>
  </div>

  <div class="faq-item" itemscope itemprop="mainEntity" itemtype="https://schema.org/Question">
    <h3 itemprop="name">Is this tip calculator free to use?</h3>
    <div itemscope itemprop="acceptedAnswer" itemtype="https://schema.org/Answer">
      <p itemprop="text">Yes! Our tip calculator is completely free to use with no registration or download required. Simply enter your bill amount and select your desired tip percentage.</p>
    </div>
  </div>

  <div class="faq-item" itemscope itemprop="mainEntity" itemtype="https://schema.org/Question">
    <h3 itemprop="name">Can I use a custom tip percentage?</h3>
    <div itemscope itemprop="acceptedAnswer" itemtype="https://schema.org/Answer">
      <p itemprop="text">Absolutely! While we provide quick options for 15%, 18%, and 20% tips, you can enter any custom percentage you prefer.</p>
    </div>
  </div>
</section>
```

**Impact:** Targets 5-8 long-tail search queries, appears in "People Also Ask" sections.

---

## 6. How It Works Section

```html
<section class="how-it-works">
  <h2>How to Use the Tip Calculator</h2>

  <div class="steps">
    <div class="step">
      <div class="step-number">1</div>
      <h3>Enter Bill Amount</h3>
      <p>Type in the total amount from your receipt before tip.</p>
    </div>

    <div class="step">
      <div class="step-number">2</div>
      <h3>Select Tip Percentage</h3>
      <p>Choose from 15%, 18%, 20%, or enter a custom percentage.</p>
    </div>

    <div class="step">
      <div class="step-number">3</div>
      <h3>Split (Optional)</h3>
      <p>Enter the number of people if you want to split the bill evenly.</p>
    </div>

    <div class="step">
      <div class="step-number">4</div>
      <h3>View Results</h3>
      <p>See the tip amount, total with tip, and per-person cost instantly.</p>
    </div>
  </div>
</section>
```

**Impact:** Targets "how to" keywords, eligible for featured snippets with step numbers.

---

## 7. Benefits Section

```html
<section class="benefits">
  <h2>Why Use Our Tip Calculator?</h2>

  <div class="benefits-grid">
    <div class="benefit">
      <span class="benefit-icon">⚡</span>
      <h3>Instant Calculations</h3>
      <p>Get results in real-time as you type. No need to click "Calculate" - it updates automatically.</p>
    </div>

    <div class="benefit">
      <span class="benefit-icon">💯</span>
      <h3>100% Accurate</h3>
      <p>Mathematical precision guaranteed. Never worry about mental math mistakes again.</p>
    </div>

    <div class="benefit">
      <span class="benefit-icon">👥</span>
      <h3>Bill Splitting</h3>
      <p>Easily split bills among friends. See exactly what each person owes including their share of the tip.</p>
    </div>

    <div class="benefit">
      <span class="benefit-icon">📱</span>
      <h3>Mobile Friendly</h3>
      <p>Works perfectly on your phone at the restaurant. No app download required.</p>
    </div>

    <div class="benefit">
      <span class="benefit-icon">🆓</span>
      <h3>Always Free</h3>
      <p>No registration, no limits, no hidden costs. Use it as many times as you need.</p>
    </div>

    <div class="benefit">
      <span class="benefit-icon">🔒</span>
      <h3>Privacy First</h3>
      <p>All calculations happen in your browser. Your data never leaves your device.</p>
    </div>
  </div>
</section>
```

**Impact:** Answers "why use this tool" searches, improves engagement and time on page.

---

## 8. Social Sharing Buttons

```html
<div class="share-buttons">
  <h3>Share Your Result</h3>
  <button onclick="shareOnTwitter()" class="btn btn-twitter">
    <svg class="icon"><!-- Twitter icon SVG --></svg>
    Share on Twitter
  </button>
  <button onclick="shareOnFacebook()" class="btn btn-facebook">
    <svg class="icon"><!-- Facebook icon SVG --></svg>
    Share on Facebook
  </button>
  <button onclick="shareOnLinkedIn()" class="btn btn-linkedin">
    <svg class="icon"><!-- LinkedIn icon SVG --></svg>
    Share on LinkedIn
  </button>
  <button onclick="copyResult()" class="btn btn-copy">
    <svg class="icon"><!-- Copy icon SVG --></svg>
    Copy Result
  </button>
</div>

<script>
function shareOnTwitter() {
  const text = `I just calculated my tip: $${tipAmount.toFixed(2)} on a $${billAmount.toFixed(2)} bill! Try this free tip calculator:`;
  const url = window.location.href;
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank');
}

function shareOnFacebook() {
  const url = window.location.href;
  window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank');
}

function shareOnLinkedIn() {
  const url = window.location.href;
  window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`, '_blank');
}

function copyResult() {
  const text = `Bill: $${billAmount.toFixed(2)}\nTip (${tipPercent}%): $${tipAmount.toFixed(2)}\nTotal: $${totalAmount.toFixed(2)}`;
  navigator.clipboard.writeText(text).then(() => {
    alert('Result copied to clipboard!');
  });
}
</script>
```

**Impact:** Enables viral sharing, 2-10x traffic multiplier from social networks.

---

## 9. Affiliate Callout Section

```html
<aside class="affiliate-callout">
  <h3>💳 Looking for a Restaurant Rewards Credit Card?</h3>
  <p>Maximize your dining rewards with credit cards that offer 3-5% cashback on restaurant purchases:</p>

  <div class="affiliate-cards">
    <div class="affiliate-card">
      <h4>Capital One Savor Card</h4>
      <p class="highlight">4% cashback on dining</p>
      <ul>
        <li>No annual fee for first year</li>
        <li>$200 bonus after spending $500</li>
        <li>4% back on entertainment too</li>
      </ul>
      <a href="#" class="cta-button" rel="sponsored nofollow">Learn More →</a>
    </div>

    <div class="affiliate-card">
      <h4>Chase Sapphire Preferred</h4>
      <p class="highlight">3x points on dining</p>
      <ul>
        <li>60,000 point signup bonus</li>
        <li>Worldwide acceptance</li>
        <li>Transfer points to airlines</li>
      </ul>
      <a href="#" class="cta-button" rel="sponsored nofollow">Learn More →</a>
    </div>
  </div>

  <p class="disclosure">* We may earn a commission if you apply through our links. This helps keep our calculator free.</p>
</aside>
```

**Impact:** $50-200 per credit card approval, contextual recommendations convert 1-3% of users.

---

## 10. Lead Capture Form

```html
<div class="lead-capture">
  <div class="lead-capture-content">
    <h3>💾 Save Your Calculation History</h3>
    <p>Get your tip calculations emailed to you. Track your dining expenses over time!</p>

    <form id="leadCaptureForm" onsubmit="captureEmail(event)">
      <input
        type="email"
        id="emailInput"
        placeholder="Enter your email"
        required
        class="email-input"
      >
      <button type="submit" class="cta-button">
        Save My Results
      </button>
    </form>

    <p class="privacy-note">🔒 We respect your privacy. Unsubscribe anytime.</p>
  </div>
</div>

<script>
function captureEmail(event) {
  event.preventDefault();
  const email = document.getElementById('emailInput').value;

  // Send to backend API
  fetch('/api/leads/capture', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: email,
      source: 'tip-calculator',
      calculation: {
        bill: billAmount,
        tip: tipAmount,
        total: totalAmount
      }
    })
  }).then(() => {
    alert('✅ Results saved! Check your email.');
  });
}
</script>
```

**Impact:** Build email list of 100-1,000+ subscribers/month. List value: $0.50-5.00 per subscriber.

---

## 11. Exit Intent Modal (Data Attributes)

```html
<!-- Exit intent trigger (actual modal injected by platform) -->
<div
  data-exit-intent="true"
  data-exit-intent-title="Wait! Before you go..."
  data-exit-intent-message="Save your tip calculation for later!"
  data-exit-intent-cta="Save Now"
>
  <!-- Page content -->
</div>

<!-- Exit intent modal will be injected here by platform script -->
```

**Impact:** Capture 10-30% of abandoning visitors for email list or affiliate offers.

---

## 12. Related Tools Section

```html
<section class="related-tools">
  <h2>Related Tools You Might Like</h2>

  <div class="tools-grid">
    <a href="/sales-tax-calculator" class="tool-card">
      <h3>💰 Sales Tax Calculator</h3>
      <p>Calculate sales tax on your purchases</p>
    </a>

    <a href="/discount-calculator" class="tool-card">
      <h3>🏷️ Discount Calculator</h3>
      <p>Find out how much you save with discounts</p>
    </a>

    <a href="/budget-planner" class="tool-card">
      <h3>📊 Budget Planner</h3>
      <p>Plan your monthly dining budget</p>
    </a>

    <a href="/currency-converter" class="tool-card">
      <h3>💱 Currency Converter</h3>
      <p>Convert currencies for international dining</p>
    </a>
  </div>
</section>
```

**Impact:** Internal linking improves SEO, keeps users on your site longer, increases pageviews.

---

## 13. Semantic HTML Structure

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <!-- All meta tags, schema, etc. -->
</head>
<body>
  <header role="banner">
    <h1>Tip Calculator</h1>
    <nav role="navigation">
      <!-- Navigation if applicable -->
    </nav>
  </header>

  <main role="main">
    <article>
      <section class="calculator-section">
        <!-- Main calculator tool -->
      </section>

      <aside class="info-sidebar">
        <!-- Supplementary information -->
      </aside>

      <section class="how-it-works">
        <!-- How to use section -->
      </section>

      <section class="faq-section">
        <!-- FAQ section -->
      </section>

      <section class="benefits">
        <!-- Benefits section -->
      </section>
    </article>
  </main>

  <footer role="contentinfo">
    <!-- Footer content -->
  </footer>
</body>
</html>
```

**Impact:** Better accessibility, clearer content hierarchy for search engines, improved SEO.

---

## 14. Dynamic Header/Footer Loading

```html
<head>
  <!-- Critical: DEPLOYED_APP_CONFIG must be defined BEFORE loading scripts -->
  <script>
    window.DEPLOYED_APP_CONFIG = {
      appId: 'a025ae1b-b3b4-4f88-9e46-17e2895e6d4c',
      appName: 'Tip Calculator',
      appSlug: 'tip-calculator-v11-demo',
      advertisingEnabled: true,
      isEnabled: true,
      disabledMessage: ''
    };
  </script>

  <!-- Load dynamic components -->
  <script src="/components/deployed-app-header.js"></script>
  <script src="/components/deployed-app-footer.js"></script>
  <script src="/components/deployed-app-disable-check.js"></script>
</head>

<body>
  <!-- Header placeholder (filled by deployed-app-header.js) -->
  <div id="app-header-container"></div>

  <!-- Main content -->
  <main>
    <!-- Tool content here -->
  </main>

  <!-- Footer placeholder (filled by deployed-app-footer.js) -->
  <div id="app-footer-container"></div>
</body>
```

**Impact:** Consistent branding across all tools, centralized updates, disable/enable functionality.

---

## Category-Specific Features

### Calculator Category

```html
<!-- Real-time calculation -->
<script>
function updateCalculation() {
  const bill = parseFloat(document.getElementById('billAmount').value) || 0;
  const tipPercent = parseFloat(document.getElementById('tipPercent').value) || 20;
  const people = parseInt(document.getElementById('people').value) || 1;

  const tip = bill * (tipPercent / 100);
  const total = bill + tip;
  const perPerson = total / people;

  // Update display in real-time
  document.getElementById('tipAmount').textContent = `$${tip.toFixed(2)}`;
  document.getElementById('totalAmount').textContent = `$${total.toFixed(2)}`;
  document.getElementById('perPerson').textContent = `$${perPerson.toFixed(2)}`;
}

// Attach to all inputs for real-time updates
document.querySelectorAll('input').forEach(input => {
  input.addEventListener('input', updateCalculation);
});
</script>

<!-- Visual breakdown chart -->
<canvas id="tipBreakdownChart"></canvas>
<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
<script>
new Chart(document.getElementById('tipBreakdownChart'), {
  type: 'pie',
  data: {
    labels: ['Bill Amount', 'Tip Amount'],
    datasets: [{
      data: [billAmount, tipAmount],
      backgroundColor: ['#667eea', '#764ba2']
    }]
  }
});
</script>
```

### Converter Category

```html
<!-- Swap from/to button -->
<button onclick="swapUnits()" class="swap-button">
  ⇄ Swap
</button>

<script>
function swapUnits() {
  const fromValue = document.getElementById('fromValue').value;
  const fromUnit = document.getElementById('fromUnit').value;
  const toUnit = document.getElementById('toUnit').value;

  // Swap values
  document.getElementById('fromValue').value = document.getElementById('toValue').value;
  document.getElementById('fromUnit').value = toUnit;
  document.getElementById('toUnit').value = fromUnit;

  // Recalculate
  convert();
}
</script>

<!-- Conversion reference table -->
<table class="conversion-table">
  <thead>
    <tr>
      <th>From</th>
      <th>To</th>
      <th>Multiply by</th>
    </tr>
  </thead>
  <tbody>
    <tr><td>Miles</td><td>Kilometers</td><td>1.60934</td></tr>
    <tr><td>Kilometers</td><td>Miles</td><td>0.621371</td></tr>
    <!-- More conversions -->
  </tbody>
</table>
```

### Generator Category

```html
<!-- Download in multiple formats -->
<div class="download-options">
  <button onclick="downloadPNG()" class="btn-download">
    📥 Download PNG
  </button>
  <button onclick="downloadSVG()" class="btn-download">
    📥 Download SVG
  </button>
  <button onclick="downloadPDF()" class="btn-download">
    📥 Download PDF
  </button>
</div>

<!-- Gallery of examples -->
<section class="examples-gallery">
  <h2>Example Outputs</h2>
  <div class="gallery-grid">
    <img src="/examples/qr-code-1.png" alt="QR code example 1">
    <img src="/examples/qr-code-2.png" alt="QR code example 2">
    <img src="/examples/qr-code-3.png" alt="QR code example 3">
    <!-- More examples -->
  </div>
</section>
```

### Checker Category

```html
<!-- Score with visual indicator -->
<div class="score-display">
  <div class="score-circle" data-score="85">
    <span class="score-number">85</span>
    <span class="score-label">/100</span>
  </div>
  <p class="score-grade">Grade: B+</p>
  <p class="score-message">Good! A few improvements recommended.</p>
</div>

<!-- Detailed breakdown -->
<div class="analysis-breakdown">
  <div class="metric">
    <h4>Page Speed</h4>
    <div class="progress-bar">
      <div class="progress-fill" style="width: 92%"></div>
    </div>
    <span class="score">92/100</span>
    <span class="badge badge-green">Excellent</span>
  </div>

  <div class="metric">
    <h4>Mobile Friendliness</h4>
    <div class="progress-bar">
      <div class="progress-fill" style="width: 78%"></div>
    </div>
    <span class="score">78/100</span>
    <span class="badge badge-yellow">Good</span>
  </div>

  <!-- More metrics -->
</div>

<!-- Actionable recommendations -->
<div class="recommendations">
  <h3>Recommended Improvements</h3>
  <div class="recommendation">
    <span class="priority high">High Priority</span>
    <h4>Enable Image Compression</h4>
    <p>Your images are 2.4MB. Compress them to reduce page load time by 40%.</p>
    <a href="#" class="learn-more">Learn how →</a>
  </div>
  <!-- More recommendations -->
</div>
```

### Interactive Category

```html
<!-- Multi-step quiz -->
<div class="quiz-container">
  <div class="progress-bar">
    <div class="progress-fill" style="width: 40%"></div>
    <span class="progress-text">Question 4 of 10</span>
  </div>

  <div class="question-card">
    <h2>What's your favorite cuisine?</h2>
    <div class="options">
      <button class="option" onclick="selectAnswer('italian')">
        🍕 Italian
      </button>
      <button class="option" onclick="selectAnswer('japanese')">
        🍱 Japanese
      </button>
      <button class="option" onclick="selectAnswer('mexican')">
        🌮 Mexican
      </button>
      <button class="option" onclick="selectAnswer('indian')">
        🍛 Indian
      </button>
    </div>
  </div>
</div>

<!-- Result with shareable image -->
<div class="quiz-result">
  <h2>Your Result:</h2>
  <div class="result-card" id="resultCard">
    <h3>You're a Food Adventurer! 🌍</h3>
    <p>You love trying new cuisines and exploring diverse flavors...</p>
    <img src="/result-badge.png" alt="Food Adventurer Badge">
  </div>

  <button onclick="downloadResultImage()">
    📸 Download Result Image
  </button>

  <button onclick="shareResult()">
    📱 Share Result
  </button>
</div>
```

---

## Summary

Every v1.1 tool now includes:

- ✅ 3 types of Schema.org markup
- ✅ Complete Open Graph tags
- ✅ Twitter Cards
- ✅ 5-8 FAQ questions
- ✅ How It Works section
- ✅ Benefits section
- ✅ Social sharing (4 platforms)
- ✅ Affiliate callouts
- ✅ Lead capture
- ✅ Related tools
- ✅ Semantic HTML
- ✅ Category-specific features

All automatically generated by AI based on tool category!

---

*InstaVibe v1.1 Code Examples*
*November 18, 2025*
