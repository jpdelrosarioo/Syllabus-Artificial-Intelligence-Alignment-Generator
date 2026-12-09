'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { extract } = require('./extract');
const R = require('./rules');
const P = require('./prompt');
const { questionsOf } = require('./judge');
const G = require('./generate');
const T = require('./testSyllabus');

describe('CHED Diverse Learners & Differentiated Assessment Tasks (Checker + Generator)', () => {
  it('passes weekly tasks as read-only context (not a parent) to ACTIVITY-FIT so diverse can credit Differentiated Tasks', () => {
    const syl = T.conforming();
    const row = syl.plan.find(r => r.id === 'r3');
    row.tasks = [
      '- Foundational: Identify basic array operations and syntax.',
      '- Application: Write a program that processes tabular data with arrays.',
      '- Diverse: Analyze array-based datasets using varied visual and real-world representations.',
    ].join('\n');

    const map = extract(syl, T.MASTERS);
    const q = questionsOf(map).find(x => x.id === 'ACTIVITY-FIT|activities:r3');
    assert.ok(q, 'ACTIVITY-FIT question exists for week r3');
    assert.ok(q.to.some(t => t.field === 'tasks' && t.text.includes('Diverse: Analyze array-based datasets')), 'tasks included in ACTIVITY-FIT context');
    assert.ok(!q.parents.some(p => p.startsWith('tasks:')), 'tasks must NOT be in ACTIVITY-FIT parents (no circular dependency)');

    // Judge quoting the Differentiated Task in tasks passes validateAnswers
    const raw = JSON.stringify({
      answers: [{
        q: q.id,
        items: [
          { id: 'content', answer: 'yes' },
          { id: 'ilo', answer: 'yes' },
          { id: 'level', answer: 'yes' },
          { id: 'diverse', answer: 'yes' },
        ],
        quote: 'Diverse: Analyze array-based datasets',
        explanation: 'Differentiation for diverse learners is provided in the differentiated assessment task alongside the learning activities.',
      }],
    });
    const checked = P.validateAnswers({ id: q.group, course: map.course, questions: [q] }, raw);
    assert.equal(checked.rejected.length, 0);
    assert.equal(checked.answers.get(q.id).items.diverse, 'yes');
  });

  it('documents 3-tier and 4-part Differentiated Tasks in shared RULES_TEXT, checklists, and generator prompts', () => {
    assert.match(P.RULES_TEXT, /Differentiated Task/);
    assert.match(P.RULES_TEXT, /3 tiers.*Foundational.*Application.*Diverse/i);
    assert.match(P.RULES_TEXT, /4 parts.*Foundational.*Application.*Group.*Support Provided/i);
    assert.match(R.CHECKLISTS['ACTIVITY-FIT'].items.find(i => i.id === 'diverse').ask, /differentiated assessment task/i);
    assert.match(R.CHECKLISTS['TASK-FIT'].items.find(i => i.id === 'level').ask, /Differentiated Task/i);
    assert.match(P.REWRITE_SYSTEM, /\*\*Diverse Needs:\*\*/);
    assert.match(P.REWRITE_SYSTEM, /\*\*Foundational:\*\*.*\*\*Application:\*\*.*\*\*Diverse:\*\*/);
    assert.match(P.REWRITE_SYSTEM, /\*\*Support Provided:\*\*/);

    const outline = new Map([[2, { clo: 1, alsoClo: 0, contents: 'Sets; Subsets; Set operations' }]]);
    const msg = G.weeksMessage({
      subject: { title: 'Discrete Mathematics', code: 'IT 102', lectureUnits: '3', labUnits: '0', contactHoursPerWeek: 3 },
      clos: [{ level: 'Introductory', statement: 'Explain discrete structures.' }],
      outline,
      weeks: [2],
      before: [],
    });
    const sysText = Array.isArray(msg.system) ? msg.system.join('\n\n') : msg.system;
    assert.match(sysText, /\*\*Diverse Needs:\*\*/);
    assert.match(sysText, /\*\*Foundational:\*\*.*\*\*Application:\*\*.*\*\*Diverse:\*\*/);
    assert.match(msg.user, /\*\*Foundational:\*\*.*\*\*Application:\*\*.*\*\*Diverse:\*\*/);
    assert.match(msg.user, /\*\*Support Provided:\*\*/);
  });

  it('accepts both 3-tier and 4-part Differentiated Tasks in generate.readWeeks without a soft warning', () => {
    const outline = new Map([
      [2, { clo: 1, alsoClo: 0, contents: 'Sets; Subsets; Set operations' }],
      [3, { clo: 2, alsoClo: 0, contents: 'Functions; Inverse; Composition' }],
    ]);
    const raw = JSON.stringify({
      weeks: [
        {
          week: 2,
          ilo: 'Explain set operations and subset relationships.',
          ilo2: '',
          activities: ['Interactive lecture with visual Venn diagrams', 'Small-group set representation exercises'],
          tasks: [
            'Foundational: Identify basic set notation and subsets on a guided worksheet.',
            'Application: Solve set-equality proof problems.',
            'Diverse: Analyze set problems using varied real-world representations.',
          ],
          values: 'Interiority',
        },
        {
          week: 3,
          ilo: 'Apply function composition to solve computational problems.',
          ilo2: '',
          activities: [
            'Function mapping demonstration with annotated examples',
            'Guided inverse-function lab exercise',
            '**Diverse Needs:** Provide color-coded mapping charts and step-by-step templates.',
          ],
          tasks: [
            '**Foundational / Guided:** Complete a matching worksheet on domain, codomain, and range.',
            '**Application / Hands-on:** Construct composite functions to solve applied problems.',
            '**Group:** Compare two real-world models using inverse functions.',
            '**Support Provided:** Annotated examples, reference sheet, and guided templates.',
          ],
          values: 'Humility',
        },
      ],
    });
    const out = G.readWeeks(raw, [2, 3], [], outline, false);
    assert.equal(out.problems, undefined, '3-tier and 4-part Differentiated Tasks should pass readWeeks with no problems');
    assert.equal(out.map.size, 2);
    // Regression check: bullets() must NOT strip the leading '*' from **Bold:** headings, and auto-bolds unbolded tier headings
    assert.ok(out.map.get(2).tasks.includes('- **Foundational:** Identify basic set notation'), 'auto-bolds Foundational: heading');
    assert.ok(out.map.get(2).tasks.includes('- **Application:** Solve set-equality'), 'auto-bolds Application: heading');
    assert.ok(out.map.get(2).tasks.includes('- **Diverse:** Analyze set problems'), 'auto-bolds Diverse: heading');
    assert.ok(out.map.get(3).activities.includes('- **Diverse Needs:** Provide color-coded'), 'preserves **Diverse Needs:** bold heading');
    assert.ok(out.map.get(3).tasks.includes('- **Foundational / Guided:** Complete a matching'), 'preserves **Foundational / Guided:** bold heading');
    assert.ok(out.map.get(3).tasks.includes('- **Support Provided:** Annotated examples'), 'preserves **Support Provided:** bold heading');
  });

  it('auto-bolds differentiated tier headings in AI Checker rewrites when the model omits **', () => {
    const res = P.validateRewrite(
      { field: 'tasks', text: 'Quiz on hardware' },
      JSON.stringify({
        text: '• Foundational: Identify computer hardware components.\n• Application: Analyze a basic hardware problem.\n• Diverse: Examine hardware requirements for varied users.',
        explanation: 'Added differentiated tiers.',
      })
    );
    assert.equal(res.rejected, undefined);
    assert.ok(res.text.includes('• **Foundational:** Identify'), 'Foundational bolded');
    assert.ok(res.text.includes('• **Application:** Analyze'), 'Application bolded');
    assert.ok(res.text.includes('• **Diverse:** Examine'), 'Diverse bolded');
    assert.ok(!res.text.includes('****'), 'never double-bolded');
  });
});
