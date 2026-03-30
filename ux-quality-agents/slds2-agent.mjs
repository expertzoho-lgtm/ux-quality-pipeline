// Agent 3: SLDS2 Compliance Inspector
// Reads the DOM and checks for SLDS2 compliance patterns

import { chromium } from 'playwright';
import fs from 'fs';
import Anthropic from '@anthropic-ai/sdk';

const TARGET_URL = process.argv[2] || 'https://trailhead.salesforce.com';
const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const REPORT_DIR = `reports/slds2-${timestamp}`;

fs.mkdirSync(REPORT_DIR, { recursive: true });

async function runSLDS2Inspection() {
  console.log(`\n🔎 SLDS2 Inspector starting...`);
  console.log(`   Target: ${TARGET_URL}\n`);

  const browser = await chromium.launch({
    headless: process.env.HEADLESS === 'true'
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });
  const page = await context.newPage();

  await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2000);

  await page.screenshot({
    path: `${REPORT_DIR}/page-screenshot.png`,
    fullPage: true
  });

  console.log('   Extracting DOM data...\n');

  // Extract comprehensive DOM information
  const domData = await page.evaluate(() => {
    const data = {
      allClasses: new Set(),
      sldsClasses: [],
      cssCustomProperties: [],
      inlineStyles: [],
      components: {
        buttons: [],
        inputs: [],
        cards: [],
        modals: [],
        tables: [],
        icons: [],
        badges: [],
        tabs: [],
        menus: [],
      },
      deprecatedPatterns: [],
      tokenUsage: [],
      ariaAttributes: [],
      headings: [],
      landmarks: [],
      htmlSamples: [],
    };

    // Walk the entire DOM
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_ELEMENT
    );

    let nodeCount = 0;
    let node;
    while ((node = walker.nextNode()) && nodeCount < 5000) {
      nodeCount++;
      const el = node;
      const classList = Array.from(el.classList || []);

      // Collect all classes
      classList.forEach(c => data.allClasses.add(c));

      // Find SLDS classes
      const sldsMatch = classList.filter(c =>
        c.startsWith('slds-') ||
        c.startsWith('slds_') ||
        c.startsWith('lightning-')
      );
      if (sldsMatch.length > 0) {
        data.sldsClasses.push({
          classes: sldsMatch,
          tag: el.tagName.toLowerCase(),
          sample: el.outerHTML.substring(0, 150),
        });
      }

      // Check for inline styles (anti-pattern in SLDS)
      if (el.getAttribute('style')) {
        data.inlineStyles.push({
          tag: el.tagName.toLowerCase(),
          classes: classList.slice(0, 3),
          style: el.getAttribute('style').substring(0, 200),
        });
      }

      // Categorize components
      const tag = el.tagName.toLowerCase();
      if (tag === 'button' || el.getAttribute('role') === 'button') {
        data.components.buttons.push({
          classes: classList.slice(0, 5),
          text: el.textContent?.trim().substring(0, 50),
          html: el.outerHTML.substring(0, 200),
        });
      }

      if (tag === 'input' || tag === 'select' || tag === 'textarea') {
        data.components.inputs.push({
          type: el.getAttribute('type') || tag,
          classes: classList.slice(0, 5),
          label: el.getAttribute('aria-label') ||
                 el.getAttribute('placeholder') || 'none',
          html: el.outerHTML.substring(0, 200),
        });
      }

      // Check for deprecated SLDS1 patterns
      const deprecatedClasses = classList.filter(c =>
        c.match(/slds-theme--/) ||       // Old theme classes
        c.match(/slds-m-/) ||             // Some spacing utilities changed
        c.match(/slds-text-heading--/)    // Old heading classes
      );
      if (deprecatedClasses.length > 0) {
        data.deprecatedPatterns.push({
          classes: deprecatedClasses,
          tag,
          sample: el.outerHTML.substring(0, 150),
        });
      }

      // Collect ARIA attributes
      const ariaAttrs = Array.from(el.attributes)
        .filter(a => a.name.startsWith('aria-') || a.name === 'role');
      if (ariaAttrs.length > 0) {
        data.ariaAttributes.push({
          tag,
          attributes: ariaAttrs.map(a => ({ name: a.name, value: a.value })),
        });
      }

      // Headings
      if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
        data.headings.push({
          level: tag,
          text: el.textContent?.trim().substring(0, 100),
          classes: classList.slice(0, 3),
        });
      }

      // Landmarks
      const role = el.getAttribute('role');
      if (['banner', 'navigation', 'main', 'contentinfo', 'complementary',
           'search', 'form', 'region'].includes(role) ||
          ['header', 'nav', 'main', 'footer', 'aside'].includes(tag)) {
        data.landmarks.push({ tag, role, classes: classList.slice(0, 3) });
      }
    }

    // Get CSS custom properties from :root
    const rootStyles = getComputedStyle(document.documentElement);
    for (let i = 0; i < rootStyles.length; i++) {
      const prop = rootStyles[i];
      if (prop.startsWith('--slds') || prop.startsWith('--lwc')) {
        data.cssCustomProperties.push({
          property: prop,
          value: rootStyles.getPropertyValue(prop).trim().substring(0, 100),
        });
      }
    }

    // Convert Set to Array
    data.allClasses = Array.from(data.allClasses);

    // Grab sample HTML from key regions
    const mainContent = document.querySelector('main') ||
                        document.querySelector('[role="main"]') ||
                        document.querySelector('.slds-page-header');
    if (mainContent) {
      data.htmlSamples.push({
        region: 'main content',
        html: mainContent.outerHTML.substring(0, 3000),
      });
    }

    // Summary stats
    data.stats = {
      total_nodes_scanned: nodeCount,
      total_unique_classes: data.allClasses.length,
      slds_classes_found: data.sldsClasses.length,
      inline_styles_found: data.inlineStyles.length,
      deprecated_patterns_found: data.deprecatedPatterns.length,
      css_custom_properties: data.cssCustomProperties.length,
      buttons: data.components.buttons.length,
      inputs: data.components.inputs.length,
      headings: data.headings.length,
      landmarks: data.landmarks.length,
      aria_elements: data.ariaAttributes.length,
    };

    return data;
  });

  // Save raw DOM data
  fs.writeFileSync(
    `${REPORT_DIR}/dom-data.json`,
    JSON.stringify(domData, null, 2)
  );

  // Console summary
  console.log(' ================================================');
  console.log('   SLDS2 DOM INSPECTION RESULTS');
  console.log(' ================================================');
  console.log(`   Nodes scanned: ${domData.stats.total_nodes_scanned}`);
  console.log(`   Unique CSS classes: ${domData.stats.total_unique_classes}`);
  console.log(`   SLDS classes found: ${domData.stats.slds_classes_found}`);
  console.log(`   CSS custom properties (hooks): ${domData.stats.css_custom_properties}`);
  console.log(`   Inline styles (anti-pattern): ${domData.stats.inline_styles_found}`);
  console.log(`   Deprecated patterns: ${domData.stats.deprecated_patterns_found}`);
  console.log(' ================================================\n');

  // Send to Claude for SLDS2 compliance analysis
  if (process.env.ANTHROPIC_API_KEY) {
    console.log('   Sending to Claude for SLDS2 compliance analysis...\n');

    const anthropic = new Anthropic();

    const analysisPayload = {
      url: TARGET_URL,
      stats: domData.stats,
      slds_classes_sample: domData.sldsClasses.slice(0, 30),
      css_custom_properties: domData.cssCustomProperties.slice(0, 50),
      inline_styles_sample: domData.inlineStyles.slice(0, 20),
      deprecated_patterns: domData.deprecatedPatterns.slice(0, 20),
      components: {
        buttons_sample: domData.components.buttons.slice(0, 10),
        inputs_sample: domData.components.inputs.slice(0, 10),
      },
      headings: domData.headings,
      landmarks: domData.landmarks,
      html_samples: domData.htmlSamples,
    };

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 3000,
      messages: [{
        role: 'user',
        content: `You are a Salesforce Lightning Design System expert reviewing a page for SLDS2 compliance. SLDS2 (Salesforce Cosmos theme) uses:

- CSS custom properties (styling hooks) like --slds-g-* (global) instead of SLDS1 design tokens like --lwc-*
- Component classes like slds-button, slds-card, slds-input
- Styling hooks documented at lightningdesignsystem.com
- No inline styles (all theming via CSS custom properties)
- Semantic UI color hooks replacing hardcoded color values
- SLDS1 design tokens are deprecated in SLDS2 themes

Analyze this DOM extraction and provide:

1. SLDS2 COMPLIANCE SCORE (0-100)
   - 100 = fully SLDS2 compliant
   - Deduct for: inline styles, deprecated tokens, non-SLDS components, missing styling hooks, hardcoded colors

2. STYLING HOOKS ASSESSMENT
   - Are --slds-g-* global hooks present?
   - Are deprecated --lwc-* or --sds-* tokens still in use?
   - Are components using proper semantic color hooks?

3. COMPONENT COMPLIANCE
   - Are buttons using slds-button classes?
   - Are inputs using slds-input patterns?
   - Are custom components following SLDS blueprint structure?

4. ANTI-PATTERNS FOUND
   - Inline styles that should use styling hooks
   - Hardcoded color values in the DOM
   - Deprecated SLDS1 class patterns
   - Components that don't follow SLDS blueprints

5. MIGRATION RECOMMENDATIONS
   - Specific changes needed to move from SLDS1 → SLDS2
   - Which styling hooks to adopt
   - Priority order for fixes

6. CONTRAST AND THEMING
   - Are colors coming from design system tokens or hardcoded?
   - Would this page look correct under a custom Cosmos theme?
   - Any theming risks if an org enables custom branding?

Be specific. Reference actual classes and properties from the data.
Keep the report under 500 words.

DOM Data:
${JSON.stringify(analysisPayload, null, 2)}`
      }],
    });

    const analysis = message.content[0].text;

    fs.writeFileSync(`${REPORT_DIR}/slds2-analysis.txt`, analysis);
    fs.writeFileSync(`${REPORT_DIR}/slds2-analysis.json`, JSON.stringify({
      url: TARGET_URL,
      timestamp,
      stats: domData.stats,
      claude_analysis: analysis,
    }, null, 2));

    console.log('   SLDS2 COMPLIANCE ANALYSIS:');
    console.log('   --------------------------------');
    console.log(`   ${analysis.split('\n').join('\n   ')}`);
    console.log('   --------------------------------\n');
  } else {
    console.log('   ⚠️  No ANTHROPIC_API_KEY set — skipping Claude analysis');
    console.log('   Raw DOM data saved. Set the API key and re-run for full analysis.\n');
  }

  console.log(`   📋 Full DOM data: ${REPORT_DIR}/dom-data.json`);
  console.log(`   📊 Analysis:      ${REPORT_DIR}/slds2-analysis.txt\n`);

  await browser.close();
}

runSLDS2Inspection().catch(console.error);
