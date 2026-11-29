// Records a real walkthrough of the running SyllBase app (http://localhost:5173) at 1920x1080.
// Run through Playwright MCP's browser_run_code_unsafe with filename pointing here. It opens a fresh
// recording context that reuses the signed-in session of the MCP page, clicks through real pages only,
// and returns the segment markers (seconds from the start of the video) used by the Remotion timeline.
async (page) => {
  // Frames go to the local receiver (promo/scripts/frame-receiver.cjs) because this sandbox has no file access.
  const RECEIVER = 'http://127.0.0.1:4599';
  const APP = 'http://localhost:5173';
  const browser = page.context().browser();
  const state = await page.context().storageState();
  const ctx = await browser.newContext({
    storageState: state,
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const p = await ctx.newPage();
  await p.goto(APP + '/#dashboard');
  await p.getByText('Program Compliance').first().waitFor({ timeout: 20000 });
  await p.waitForTimeout(1500);

  // Chrome screencast of the real page: every painted frame with its timestamp (seconds).
  const cdp = await ctx.newCDPSession(p);
  let n = 0;
  let firstTs = null;
  const posts = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (firstTs === null) firstTs = metadata.timestamp;
    const i = n++;
    posts.push(p.request.post(`${RECEIVER}/frame?n=${i}&t=${metadata.timestamp}`, { data, headers: { 'content-type': 'text/plain' } }));
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  await p.waitForTimeout(500);
  const marks = [];
  const mark = (id) => marks.push({ id, wall: Date.now() / 1000 });
  const wait = (ms) => p.waitForTimeout(ms);
  const nav = async (label) => { await p.locator('aside.sidebar nav button', { hasText: label }).first().click(); };
  const smoothWheel = async (dy, steps = 24, x = 1100, y = 600) => {
    await p.mouse.move(x, y);
    for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, dy / steps); await wait(28); }
  };

  // 1. Dashboard
  mark('dashboard');
  await wait(3000);
  await smoothWheel(420);
  await wait(2200);
  await smoothWheel(-420);
  await wait(600);

  // 2. Syllabus Builder (seven guided steps)
  mark('builder');
  await nav('Syllabus Builder');
  await wait(2200);
  for (const step of ['Learning Outcomes', 'Learning Plan', 'References', 'Grading System']) {
    await p.getByRole('button', { name: new RegExp(step) }).first().click({ timeout: 3000 }).catch(() => {});
    await wait(850);
  }
  await wait(500);

  // 3. Checker: open a real stored check
  mark('checker');
  await nav('Checker');
  await wait(1800);
  await p.getByText('IT 204').first().click();
  mark('checker-open');
  await wait(5200);
  await p.keyboard.press('Escape');
  await wait(700);

  // 4. Review & Approval
  mark('review');
  await nav('Review & Approval');
  await wait(3600);

  // 5. Curriculum
  mark('curriculum');
  await nav('Curriculum');
  await wait(2200);
  await smoothWheel(380);
  await wait(2200);

  // 6. Repository with live search
  mark('repository');
  await nav('Repository');
  await wait(1500);
  const search = p.getByPlaceholder('Course code, title or faculty');
  await search.click();
  await search.pressSequentially('IT 202', { delay: 140 });
  await wait(2600);

  // 7. Compliance
  mark('compliance');
  await nav('Compliance');
  await wait(3600);

  // 8. Analytics
  mark('analytics');
  await nav('Analytics');
  await wait(2400);
  await smoothWheel(450);
  await wait(2400);

  // 9. Reports
  mark('reports');
  await nav('Reports');
  await wait(3400);
  mark('end');
  await wait(300);

  await cdp.send('Page.stopScreencast');
  await Promise.all(posts);
  await p.request.post(`${RECEIVER}/done`, { data: JSON.stringify({ firstTs, marks }), headers: { 'content-type': 'text/plain' } });
  await ctx.close();
  return { frames: n, firstTs, marks };
}
