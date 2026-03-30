// Agent 2: Accessibility Auditor
// Scans target URL for WCAG AA violations using axe-core + Playwright

import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { createHtmlReport } from 'axe-html-reporter';
import fs from 'fs';
import Anthropic from '@anthropic-ai/sdk';

const TARGET_URL = process.argv[2] || 'https://trailhead.salesforce.com';
const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const REPORT_DIR = `reports/ally-${timestamp}`;

fs.mkdirSync(REPORT_DIR, { recursive: true });

async function runAccessibilityAudit() {
  console.log(`\n🔍 Accessibility Auditor starting...`);
  console.log(`   Target: ${TARGET_URL}\n`);

  // Launch browser
  const browser = await chromium.launch({
    headless: process.env.HEADLESS === 'true'
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });
  const page = await context.newPage();

  // Navigate to target
  await page.goto(TARGET_URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000); // Let dynamic content settle

  // Take a screenshot of what we're testing
  await page.screenshot({
    path: `${REPORT_DIR}/page-screenshot.png`,
    fullPage: true
  });

  console.log('   Running axe-core WCAG scan...\n');

  // Run axe-core with WCAG 2.1 AA + AAA tags
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze();

  // Generate HTML report
  createHtmlReport({
    results,
    options: {
      outputDir: REPORT_DIR,
      reportFileName: 'accessibility-report.html',
    },
  });

  // Save raw JSON
  fs.writeFileSync(
    `${REPORT_DIR}/raw-results.json`,
    JSON.stringify(results, null, 2)
  );

  // Categorize violations by impact
  const critical = results.violations.filter(v => v.impact === 'critical');
  const serious = results.violations.filter(v => v.impact === 'serious');
  const moderate = results.violations.filter(v => v.impact === 'moderate');
  const minor = results.violations.filter(v => v.impact === 'minor');

  // Extract contrast-specific violations
  const contrastIssues = results.violations.filter(v =>
    v.id === 'color-contrast' ||
    v.id === 'color-contrast-enhanced' ||
    v.id === 'link-in-text-block'
  );

  // Count total affected nodes
  const totalNodes = results.violations.reduce(
    (sum, v) => sum + v.nodes.length, 0
  );

  // Build summary
  const summary = {
    url: TARGET_URL,
    timestamp,
    total_violations: results.violations.length,
    total_affected_nodes: totalNodes,
    by_impact: {
      critical: critical.length,
      serious: serious.length,
      moderate: moderate.length,
      minor: minor.length,
    },
    contrast_issues: contrastIssues.length,
    contrast_affected_nodes: contrastIssues.reduce(
      (sum, v) => sum + v.nodes.length, 0
    ),
    passes: results.passes.length,
    violations_detail: results.violations.map(v => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      help: v.help,
      helpUrl: v.helpUrl,
      affected_nodes: v.nodes.length,
      wcag_tags: v.tags.filter(t => t.startsWith('wcag')),
      sample_html: v.nodes[0]?.html?.substring(0, 200) || '',
      sample_target: v.nodes[0]?.target || [],
    })),
  };

  fs.writeFileSync(
    `${REPORT_DIR}/summary.json`,
    JSON.stringify(summary, null, 2)
  );

  // Console output
  console.log(' ================================================');
  console.log('   ACCESSIBILITY AUDIT RESULTS');
  console.log(' ================================================');
  console.log(`   URL: ${TARGET_URL}`);
  console.log(`   Total violations: ${summary.total_violations}`);
  console.log(`   Affected DOM nodes: ${summary.total_affected_nodes}`);
  console.log('   --------------------------------');
  console.log(`   🔴 Critical: ${summary.by_impact.critical}`);
  console.log(`   🟠 Serious:  ${summary.by_impact.serious}`);
  console.log(`   🟡 Moderate: ${summary.by_impact.moderate}`);
  console.log(`   🔵 Minor:    ${summary.by_impact.minor}`);
  console.log('   --------------------------------');
  console.log(`   🎨 Contrast failures: ${summary.contrast_issues} rules, ${summary.contrast_affected_nodes} nodes`);
  console.log(`   ✅ Passing rules: ${summary.passes}`);
  console.log(' ================================================\n');

  if (summary.total_violations > 0) {
    console.log('   Top violations:\n');
    summary.violations_detail
      .sort((a, b) => {
        const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
        return (order[a.impact] ?? 4) - (order[b.impact] ?? 4);
      })
      .slice(0, 10)
      .forEach((v, i) => {
        const icon = { critical: '🔴', serious: '🟠', moderate: '🟡', minor: '🔵' };
        console.log(`   ${i + 1}. ${icon[v.impact]} [${v.impact}] ${v.help}`);
        console.log(`      ${v.affected_nodes} nodes affected`);
        console.log(`      Rule: ${v.id} | ${v.wcag_tags.join(', ')}`);
        console.log(`      Fix: ${v.helpUrl}\n`);
      });
  }

  // Use Claude to generate a plain-English summary
  if (process.env.ANTHROPIC_API_KEY && summary.total_violations > 0) {
    console.log('   Generating Claude analysis...\n');

    const anthropic = new Anthropic();
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1500,
      messages: [{
        role: 'user',
        content: `You are an accessibility expert reviewing an automated WCAG audit. Summarize these findings for a UX design team in plain English. Focus on: what real users would experience, which issues are most urgent, and what the team should fix first.

Keep it under 300 words. Be specific about the user impact.

Audit results:
${JSON.stringify(summary.violations_detail.slice(0, 15), null, 2)}`
      }],
    });

    const analysis = message.content[0].text;

    fs.writeFileSync(`${REPORT_DIR}/claude-analysis.txt`, analysis);
    console.log('   CLAUDE ACCESSIBILITY ANALYSIS:');
    console.log('   --------------------------------');
    console.log(`   ${analysis.split('\n').join('\n   ')}`);
    console.log('   --------------------------------\n');
  }

  console.log(`   📋 Full report: ${REPORT_DIR}/accessibility-report.html`);
  console.log(`   📊 Summary:     ${REPORT_DIR}/summary.json\n`);

  await browser.close();
  return summary;
}

runAccessibilityAudit().catch(console.error);
