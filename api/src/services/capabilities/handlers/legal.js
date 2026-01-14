/**
 * Legal & Compliance Capability Handler
 * Legal document utilities, compliance helpers, and policy generators
 *
 * Capabilities:
 * - legal.disclaimer.generate: Generate disclaimers
 * - legal.privacy.sections: Generate privacy policy sections
 * - legal.terms.sections: Generate terms of service sections
 * - legal.cookie.notice: Generate cookie notices
 * - legal.copyright.notice: Generate copyright notices
 * - legal.gdpr.rights: Generate GDPR rights text
 * - legal.age.gate: Generate age verification content
 * - legal.license.info: Get license information
 */

const { logger } = require('../../../utils/logger');

class LegalHandler {
  constructor() {
    this.capabilities = {
      'legal.disclaimer.generate': this.generateDisclaimer.bind(this),
      'legal.disclaimer.medical': this.medicalDisclaimer.bind(this),
      'legal.disclaimer.financial': this.financialDisclaimer.bind(this),
      'legal.disclaimer.affiliate': this.affiliateDisclaimer.bind(this),
      'legal.privacy.sections': this.privacySections.bind(this),
      'legal.terms.sections': this.termsSections.bind(this),
      'legal.cookie.notice': this.cookieNotice.bind(this),
      'legal.cookie.categories': this.cookieCategories.bind(this),
      'legal.copyright.notice': this.copyrightNotice.bind(this),
      'legal.gdpr.rights': this.gdprRights.bind(this),
      'legal.ccpa.rights': this.ccpaRights.bind(this),
      'legal.age.gate': this.ageGate.bind(this),
      'legal.license.info': this.licenseInfo.bind(this),
      'legal.accessibility.statement': this.accessibilityStatement.bind(this)
    };

    // License templates
    this.licenses = {
      MIT: {
        name: 'MIT License',
        permissions: ['commercial', 'modification', 'distribution', 'private'],
        conditions: ['include-copyright'],
        limitations: ['liability', 'warranty'],
        template: (year, holder) => `MIT License\n\nCopyright (c) ${year} ${holder}\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`
      },
      Apache2: {
        name: 'Apache License 2.0',
        permissions: ['commercial', 'modification', 'distribution', 'patent', 'private'],
        conditions: ['include-copyright', 'state-changes', 'include-license'],
        limitations: ['liability', 'warranty', 'trademark']
      },
      GPL3: {
        name: 'GNU General Public License v3.0',
        permissions: ['commercial', 'modification', 'distribution', 'patent', 'private'],
        conditions: ['include-copyright', 'state-changes', 'disclose-source', 'same-license'],
        limitations: ['liability', 'warranty']
      },
      BSD3: {
        name: 'BSD 3-Clause License',
        permissions: ['commercial', 'modification', 'distribution', 'private'],
        conditions: ['include-copyright'],
        limitations: ['liability', 'warranty']
      },
      CC0: {
        name: 'Creative Commons Zero v1.0',
        permissions: ['commercial', 'modification', 'distribution', 'private'],
        conditions: [],
        limitations: ['liability', 'warranty', 'patent', 'trademark']
      }
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown legal capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Legal capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Generate general disclaimer
   */
  async generateDisclaimer(params) {
    const { type = 'general', companyName, websiteUrl, industry } = params;

    const disclaimers = {
      general: `DISCLAIMER\n\nThe information provided on ${websiteUrl || 'this website'} is for general informational purposes only. ${companyName || 'We'} make no representations or warranties of any kind, express or implied, about the completeness, accuracy, reliability, suitability, or availability of the information, products, services, or related graphics contained on the website. Any reliance you place on such information is strictly at your own risk.`,

      views: `The views and opinions expressed on ${websiteUrl || 'this website'} are those of the authors and do not necessarily reflect the official policy or position of ${companyName || 'this organization'}. Any content provided is not intended to malign any religion, ethnic group, organization, company, or individual.`,

      accuracy: `While ${companyName || 'we'} strive to keep the information on ${websiteUrl || 'this website'} up to date and correct, we make no representations or warranties of any kind, express or implied, about the completeness, accuracy, reliability, suitability, or availability with respect to the website or the information, products, services, or related graphics contained on the website for any purpose.`,

      external: `This website may contain links to external websites that are not provided or maintained by or in any way affiliated with ${companyName || 'us'}. Please note that ${companyName || 'we'} do not guarantee the accuracy, relevance, timeliness, or completeness of any information on these external websites.`,

      professional: `The information on ${websiteUrl || 'this website'} is provided for general informational and educational purposes only and is not a substitute for professional advice. ${companyName || 'We'} recommend consulting with appropriate qualified professionals for advice concerning your specific situation.`
    };

    const text = disclaimers[type] || disclaimers.general;

    return {
      type,
      text,
      html: `<div class="disclaimer">\n  <h3>Disclaimer</h3>\n  <p>${text}</p>\n</div>`
    };
  }

  /**
   * Generate medical disclaimer
   */
  async medicalDisclaimer(params) {
    const { companyName, websiteUrl } = params;

    const text = `MEDICAL DISCLAIMER

The content on ${websiteUrl || 'this website'} is not intended to be a substitute for professional medical advice, diagnosis, or treatment. Always seek the advice of your physician or other qualified health provider with any questions you may have regarding a medical condition.

Never disregard professional medical advice or delay in seeking it because of something you have read on ${websiteUrl || 'this website'}. ${companyName || 'We'} do not recommend or endorse any specific tests, physicians, products, procedures, opinions, or other information that may be mentioned on the website.

If you think you may have a medical emergency, call your doctor, go to the emergency department, or call emergency services immediately. Reliance on any information provided by ${companyName || 'this website'} is solely at your own risk.`;

    return {
      type: 'medical',
      text,
      html: this.textToHtml(text, 'Medical Disclaimer')
    };
  }

  /**
   * Generate financial disclaimer
   */
  async financialDisclaimer(params) {
    const { companyName, websiteUrl } = params;

    const text = `FINANCIAL DISCLAIMER

The information provided on ${websiteUrl || 'this website'} is for general informational and educational purposes only. It is not intended as, and should not be construed as, financial, investment, legal, or tax advice.

${companyName || 'We'} are not licensed financial advisors or registered investment advisors. The content on this website should not be relied upon as a substitute for consultation with a qualified professional who can address your specific needs and circumstances.

Past performance is not indicative of future results. Any investment involves risk, including the possible loss of principal. Before making any investment decision, you should seek advice from independent financial advisors who are aware of the facts and circumstances of your individual situation.

${companyName || 'We'} make no representations or warranties regarding the accuracy, completeness, or timeliness of any content on this website. ${companyName || 'We'} shall not be held responsible for any trading decisions, damages, or other losses resulting from, or related to, the information or recommendations presented.`;

    return {
      type: 'financial',
      text,
      html: this.textToHtml(text, 'Financial Disclaimer')
    };
  }

  /**
   * Generate affiliate disclaimer
   */
  async affiliateDisclaimer(params) {
    const { companyName, websiteUrl } = params;

    const text = `AFFILIATE DISCLOSURE

${websiteUrl || 'This website'} may contain affiliate links, which means ${companyName || 'we'} may receive a commission if you click a link and purchase something that we have recommended. While clicking these links won't cost you any extra money, they will help us keep this site up and running.

Please note that ${companyName || 'we'} only recommend products or services that we use personally and believe will add value to our readers. ${companyName || 'We'} are disclosing this in accordance with the Federal Trade Commission's 16 CFR, Part 255: "Guides Concerning the Use of Endorsements and Testimonials in Advertising."`;

    return {
      type: 'affiliate',
      text,
      html: this.textToHtml(text, 'Affiliate Disclosure')
    };
  }

  /**
   * Generate privacy policy sections
   */
  async privacySections(params) {
    const { companyName, websiteUrl, email, collectsPersonalData = true, usesAnalytics = true, usesCookies = true, sellsData = false } = params;

    const sections = [
      {
        id: 'introduction',
        title: 'Introduction',
        content: `${companyName || 'We'} ("we", "our", or "us") operates ${websiteUrl || 'this website'}. This page informs you of our policies regarding the collection, use, and disclosure of personal information when you use our Service.`
      },
      {
        id: 'information-collection',
        title: 'Information Collection',
        content: collectsPersonalData
          ? `We collect several types of information for various purposes to provide and improve our Service to you. Types of data collected may include: Personal Data (such as email address, name, phone number), Usage Data (such as pages visited, time spent), and Cookies and Tracking Data.`
          : `We collect minimal information necessary to provide our Service. We do not collect personal information unless voluntarily provided by you.`
      },
      {
        id: 'use-of-data',
        title: 'Use of Data',
        content: `We use the collected data for various purposes including: to provide and maintain our Service, to notify you about changes to our Service, to provide customer support, to gather analysis or valuable information so that we can improve our Service, to monitor the usage of our Service, and to detect, prevent, and address technical issues.`
      },
      {
        id: 'data-sharing',
        title: 'Disclosure of Data',
        content: sellsData
          ? `We may share your personal information with third parties for marketing purposes. You have the right to opt out of such sharing.`
          : `We do not sell, trade, or otherwise transfer your personally identifiable information to outside parties. This does not include trusted third parties who assist us in operating our website or servicing you, so long as those parties agree to keep this information confidential.`
      }
    ];

    if (usesAnalytics) {
      sections.push({
        id: 'analytics',
        title: 'Analytics',
        content: `We may use third-party Service Providers to monitor and analyze the use of our Service. These services may collect information sent by your browser as part of a web page request, such as cookies or your IP address.`
      });
    }

    if (usesCookies) {
      sections.push({
        id: 'cookies',
        title: 'Cookies',
        content: `We use cookies and similar tracking technologies to track the activity on our Service and hold certain information. You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent.`
      });
    }

    sections.push({
      id: 'contact',
      title: 'Contact Us',
      content: `If you have any questions about this Privacy Policy, please contact us${email ? ` at ${email}` : ''}.`
    });

    return {
      sections,
      lastUpdated: new Date().toISOString().split('T')[0],
      html: sections.map(s => `<section id="${s.id}">\n  <h2>${s.title}</h2>\n  <p>${s.content}</p>\n</section>`).join('\n\n')
    };
  }

  /**
   * Generate terms of service sections
   */
  async termsSections(params) {
    const { companyName, websiteUrl, email, governingLaw = 'United States' } = params;

    const sections = [
      {
        id: 'acceptance',
        title: 'Acceptance of Terms',
        content: `By accessing or using ${websiteUrl || 'this website'} operated by ${companyName || 'us'}, you agree to be bound by these Terms of Service. If you disagree with any part of the terms, you may not access the Service.`
      },
      {
        id: 'use-license',
        title: 'Use License',
        content: `Permission is granted to temporarily access the materials on ${websiteUrl || 'this website'} for personal, non-commercial transitory viewing only. This is the grant of a license, not a transfer of title, and under this license you may not: modify or copy the materials; use the materials for any commercial purpose; attempt to decompile or reverse engineer any software; remove any copyright or other proprietary notations; or transfer the materials to another person.`
      },
      {
        id: 'user-content',
        title: 'User Content',
        content: `You retain ownership of any content you submit, post, or display on or through the Service. By submitting content, you grant ${companyName || 'us'} a worldwide, non-exclusive, royalty-free license to use, reproduce, modify, and distribute such content in connection with the Service.`
      },
      {
        id: 'prohibited-uses',
        title: 'Prohibited Uses',
        content: `You may not use the Service: for any unlawful purpose; to solicit others to perform unlawful acts; to violate any regulations; to infringe upon or violate our intellectual property rights; to harass, abuse, or harm another person; to submit false or misleading information; to upload malicious code; or to interfere with the security features of the Service.`
      },
      {
        id: 'disclaimer',
        title: 'Disclaimer',
        content: `The materials on ${websiteUrl || 'this website'} are provided on an "as is" basis. ${companyName || 'We'} make no warranties, expressed or implied, and hereby disclaim all other warranties including, without limitation, implied warranties of merchantability, fitness for a particular purpose, or non-infringement of intellectual property.`
      },
      {
        id: 'limitations',
        title: 'Limitations of Liability',
        content: `In no event shall ${companyName || 'we'} or our suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on ${websiteUrl || 'this website'}.`
      },
      {
        id: 'governing-law',
        title: 'Governing Law',
        content: `These terms and conditions are governed by and construed in accordance with the laws of ${governingLaw} and you irrevocably submit to the exclusive jurisdiction of the courts in that location.`
      },
      {
        id: 'changes',
        title: 'Changes to Terms',
        content: `${companyName || 'We'} reserve the right to modify or replace these Terms at any time. By continuing to access the Service after revisions become effective, you agree to be bound by the revised terms.`
      },
      {
        id: 'contact',
        title: 'Contact Us',
        content: `If you have any questions about these Terms, please contact us${email ? ` at ${email}` : ''}.`
      }
    ];

    return {
      sections,
      lastUpdated: new Date().toISOString().split('T')[0],
      html: sections.map(s => `<section id="${s.id}">\n  <h2>${s.title}</h2>\n  <p>${s.content}</p>\n</section>`).join('\n\n')
    };
  }

  /**
   * Generate cookie notice
   */
  async cookieNotice(params) {
    const { companyName, policyUrl, types = ['essential', 'analytics'] } = params;

    const notice = {
      banner: `${companyName || 'This website'} uses cookies to enhance your browsing experience, analyze site traffic, and serve personalized content. By clicking "Accept", you consent to our use of cookies.`,

      essential: 'Essential cookies are necessary for the website to function properly and cannot be disabled.',

      analytics: 'Analytics cookies help us understand how visitors interact with our website by collecting and reporting information anonymously.',

      marketing: 'Marketing cookies are used to track visitors across websites to display relevant advertisements.',

      preferences: 'Preference cookies enable the website to remember information that changes the way the website behaves or looks.',

      learnMore: policyUrl ? `Learn more about our cookie policy at ${policyUrl}` : 'Learn more in our Cookie Policy.'
    };

    const buttons = [
      { id: 'accept-all', text: 'Accept All', action: 'acceptAll' },
      { id: 'accept-essential', text: 'Essential Only', action: 'acceptEssential' },
      { id: 'customize', text: 'Customize', action: 'showSettings' }
    ];

    return {
      notice,
      buttons,
      types,
      html: `<div class="cookie-banner" role="dialog" aria-label="Cookie consent">
  <p>${notice.banner}</p>
  <div class="cookie-buttons">
    ${buttons.map(b => `<button id="${b.id}" data-action="${b.action}">${b.text}</button>`).join('\n    ')}
  </div>
  <p class="cookie-learn-more">${notice.learnMore}</p>
</div>`
    };
  }

  /**
   * Get cookie category information
   */
  async cookieCategories(params) {
    const categories = [
      {
        id: 'essential',
        name: 'Essential Cookies',
        description: 'These cookies are necessary for the website to function and cannot be switched off. They are usually set in response to actions made by you such as setting your privacy preferences, logging in, or filling in forms.',
        required: true,
        examples: ['Session cookies', 'Authentication cookies', 'Security cookies']
      },
      {
        id: 'analytics',
        name: 'Analytics Cookies',
        description: 'These cookies allow us to count visits and traffic sources so we can measure and improve the performance of our site. They help us know which pages are the most and least popular and see how visitors move around the site.',
        required: false,
        examples: ['Google Analytics', 'Page view tracking', 'User behavior analysis']
      },
      {
        id: 'marketing',
        name: 'Marketing Cookies',
        description: 'These cookies may be set through our site by our advertising partners. They may be used by those companies to build a profile of your interests and show you relevant advertisements on other sites.',
        required: false,
        examples: ['Ad targeting', 'Retargeting pixels', 'Social media tracking']
      },
      {
        id: 'preferences',
        name: 'Preference Cookies',
        description: 'These cookies enable the website to provide enhanced functionality and personalization. They may be set by us or by third-party providers whose services we have added to our pages.',
        required: false,
        examples: ['Language preferences', 'Region settings', 'Accessibility options']
      }
    ];

    return { categories };
  }

  /**
   * Generate copyright notice
   */
  async copyrightNotice(params) {
    const { holder, year, yearEnd, rights = 'all', includeSymbol = true } = params;

    const currentYear = new Date().getFullYear();
    const startYear = year || currentYear;
    const endYear = yearEnd || currentYear;

    const yearStr = startYear === endYear ? startYear : `${startYear}-${endYear}`;
    const symbol = includeSymbol ? '©' : 'Copyright';

    const rightsText = {
      all: 'All rights reserved.',
      some: 'Some rights reserved.',
      none: '',
      cc: 'Licensed under Creative Commons.'
    };

    const notice = `${symbol} ${yearStr} ${holder || 'Company Name'}. ${rightsText[rights] || rightsText.all}`;

    return {
      notice,
      year: startYear,
      yearEnd: endYear,
      holder,
      html: `<p class="copyright">${notice}</p>`
    };
  }

  /**
   * Generate GDPR rights information
   */
  async gdprRights(params) {
    const { companyName, email } = params;

    const rights = [
      {
        id: 'access',
        name: 'Right of Access',
        description: 'You have the right to request copies of your personal data from us.'
      },
      {
        id: 'rectification',
        name: 'Right to Rectification',
        description: 'You have the right to request that we correct any information you believe is inaccurate or complete information you believe is incomplete.'
      },
      {
        id: 'erasure',
        name: 'Right to Erasure',
        description: 'You have the right to request that we erase your personal data, under certain conditions.'
      },
      {
        id: 'restrict',
        name: 'Right to Restrict Processing',
        description: 'You have the right to request that we restrict the processing of your personal data, under certain conditions.'
      },
      {
        id: 'portability',
        name: 'Right to Data Portability',
        description: 'You have the right to request that we transfer the data we have collected to another organization, or directly to you, under certain conditions.'
      },
      {
        id: 'object',
        name: 'Right to Object',
        description: 'You have the right to object to our processing of your personal data, under certain conditions.'
      }
    ];

    const intro = `Under the General Data Protection Regulation (GDPR), if you are a resident of the European Economic Area (EEA), you have certain data protection rights. ${companyName || 'We'} aim to take reasonable steps to allow you to correct, amend, delete, or limit the use of your Personal Data.`;

    const contact = email
      ? `To exercise any of these rights, please contact us at ${email}.`
      : 'To exercise any of these rights, please contact us through our website.';

    return {
      intro,
      rights,
      contact,
      html: `<div class="gdpr-rights">
  <p>${intro}</p>
  <ul>
    ${rights.map(r => `<li><strong>${r.name}:</strong> ${r.description}</li>`).join('\n    ')}
  </ul>
  <p>${contact}</p>
</div>`
    };
  }

  /**
   * Generate CCPA rights information
   */
  async ccpaRights(params) {
    const { companyName, email } = params;

    const rights = [
      {
        id: 'know',
        name: 'Right to Know',
        description: 'You have the right to know what personal information is being collected about you, whether it is sold or disclosed, and to whom.'
      },
      {
        id: 'delete',
        name: 'Right to Delete',
        description: 'You have the right to request deletion of your personal information, with some exceptions.'
      },
      {
        id: 'opt-out',
        name: 'Right to Opt-Out',
        description: 'You have the right to opt out of the sale of your personal information.'
      },
      {
        id: 'non-discrimination',
        name: 'Right to Non-Discrimination',
        description: 'You have the right not to be discriminated against for exercising your CCPA rights.'
      }
    ];

    const intro = `Under the California Consumer Privacy Act (CCPA), California residents have specific rights regarding their personal information.`;

    return {
      intro,
      rights,
      contact: email ? `Contact us at ${email} to exercise your rights.` : 'Contact us to exercise your rights.',
      html: `<div class="ccpa-rights">
  <p>${intro}</p>
  <ul>
    ${rights.map(r => `<li><strong>${r.name}:</strong> ${r.description}</li>`).join('\n    ')}
  </ul>
</div>`
    };
  }

  /**
   * Generate age gate content
   */
  async ageGate(params) {
    const { minAge = 18, companyName, redirectUrl, reason = 'age-restricted' } = params;

    const content = {
      title: 'Age Verification Required',
      message: `You must be ${minAge} years or older to access ${companyName || 'this website'}.`,
      question: `Are you ${minAge} years of age or older?`,
      confirmButton: `Yes, I am ${minAge} or older`,
      denyButton: 'No, I am not',
      deniedMessage: `We're sorry, but you must be at least ${minAge} years old to access this content.`
    };

    return {
      content,
      minAge,
      redirectUrl,
      reason,
      html: `<div class="age-gate" role="dialog" aria-labelledby="age-gate-title">
  <h2 id="age-gate-title">${content.title}</h2>
  <p>${content.message}</p>
  <p>${content.question}</p>
  <div class="age-gate-buttons">
    <button id="age-confirm" class="btn-confirm">${content.confirmButton}</button>
    <button id="age-deny" class="btn-deny">${content.denyButton}</button>
  </div>
</div>`
    };
  }

  /**
   * Get license information
   */
  async licenseInfo(params) {
    const { license, year, holder } = params;

    const licenseData = this.licenses[license];
    if (!licenseData) {
      return {
        available: Object.keys(this.licenses),
        error: `Unknown license: ${license}. Available: ${Object.keys(this.licenses).join(', ')}`
      };
    }

    const result = {
      name: licenseData.name,
      permissions: licenseData.permissions,
      conditions: licenseData.conditions,
      limitations: licenseData.limitations
    };

    if (licenseData.template && year && holder) {
      result.text = licenseData.template(year, holder);
    }

    return result;
  }

  /**
   * Generate accessibility statement
   */
  async accessibilityStatement(params) {
    const { companyName, websiteUrl, email, conformanceLevel = 'AA', standard = 'WCAG 2.1' } = params;

    const statement = {
      intro: `${companyName || 'We'} are committed to ensuring digital accessibility for people with disabilities. We are continually improving the user experience for everyone and applying the relevant accessibility standards.`,

      conformance: `${websiteUrl || 'This website'} aims to conform to ${standard} Level ${conformanceLevel}. These guidelines explain how to make web content more accessible for people with disabilities.`,

      measures: [
        'Include accessibility as part of our mission statement',
        'Integrate accessibility into our procurement practices',
        'Provide continual accessibility training for our staff',
        'Include people with disabilities in our design personas'
      ],

      feedback: `We welcome your feedback on the accessibility of ${websiteUrl || 'this website'}. Please let us know if you encounter accessibility barriers${email ? ` by contacting us at ${email}` : ''}.`
    };

    return {
      statement,
      conformanceLevel,
      standard,
      html: `<div class="accessibility-statement">
  <h2>Accessibility Statement</h2>
  <p>${statement.intro}</p>
  <h3>Conformance Status</h3>
  <p>${statement.conformance}</p>
  <h3>Measures Taken</h3>
  <ul>
    ${statement.measures.map(m => `<li>${m}</li>`).join('\n    ')}
  </ul>
  <h3>Feedback</h3>
  <p>${statement.feedback}</p>
</div>`
    };
  }

  // Helper methods
  textToHtml(text, title) {
    const paragraphs = text.split('\n\n').filter(p => p.trim());
    const htmlParagraphs = paragraphs.map((p, i) => {
      if (i === 0 && p.toUpperCase() === p) {
        return `<h2>${p}</h2>`;
      }
      return `<p>${p}</p>`;
    });
    return `<div class="legal-text">\n${htmlParagraphs.join('\n')}\n</div>`;
  }
}

module.exports = new LegalHandler();
