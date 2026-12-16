// Run from repository root with Playwright and Chromium available.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(6000);
    page.on('dialog',d=>d.accept());
    await page.goto(pathToFileURL('public/bond-landscape-editor.html').href);
    const state=await page.evaluate(()=>landscapeEditor.getState());
    const old={...state};
    delete old.layout;
    old.body=old.body.replace(/<ul class="table-explainer">.*?<\/ul>/,'').replace('<table','<table class="table-explainer-off"');
    const source=`<style id="appStyle">
      .slide#s5 table td {font-size:15px!important;padding:4px 6px!important}
      #s4 .plot {height:157px}
      .toolbar {display:none!important}
      .slide {background-image:url("https://example.invalid/image")}
      @media print {.slide#s5 table td {font-size:14px!important}}
      </style><script type="application/json" id="embeddedState">${JSON.stringify(old)}</script>`;
    await page.locator('#importHtmlFile').setInputFiles({name:'legacy.html',mimeType:'text/html',buffer:Buffer.from(source)});
    await page.waitForFunction(()=>document.querySelector('#reportLayout').textContent.includes('157px'));
    const snapshot=()=>page.evaluate(()=>{
      const results=landscapeEditor.checkOverflow();
      const cell=document.querySelector('#doc table td');
      const css=getComputedStyle(cell);
      return [css.fontSize,css.padding,document.querySelectorAll('#doc .table-explainer').length,results.map(r=>r.overflow)];
    });
    const loaded=await snapshot();
    assert.deepEqual(loaded.slice(0,3),['15px','4px 6px',0]);
    assert(await page.locator('.toolbar').isVisible());
    const saved=await page.evaluate(()=>landscapeEditor.getState());
    assert(!saved.layout.includes('example.invalid'));
    await page.setViewportSize({width:920,height:640});
    assert.deepEqual(await snapshot(),loaded);
    await page.emulateMedia({media:'print'});
    assert.equal((await snapshot())[0],'14px');
    await page.emulateMedia({media:'screen'});
    await page.selectOption('#pageSelect','5');
    await page.locator('[data-act=toggle-tools]').click();
    await page.locator('[data-act=page-up]').click();
    assert.equal((await snapshot())[0],'15px');
    await page.locator('[data-act=undo]').click();
    assert.deepEqual(await snapshot(),loaded);
    await page.evaluate(st=>landscapeEditor.restoreState(st),state);
    assert.equal(await page.locator('#reportLayout').textContent(),'');
    await page.evaluate(st=>landscapeEditor.restoreState(st),saved);
    assert.deepEqual(await snapshot(),loaded);
    const html=await page.evaluate(()=>landscapeEditor.exportHTML());
    const receiver=await browser.newPage();await receiver.setContent(html);
    assert.equal(await receiver.evaluate(()=>landscapeEditor.getState().layout),saved.layout);
    console.log('PASS legacy HTML, CSS scope, table opt-out, zoom, print, reorder, undo, JSON, reset, HTML reopen');
  }finally{await browser.close();}
})();
