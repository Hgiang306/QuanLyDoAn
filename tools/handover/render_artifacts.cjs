const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width:1600,height:930 },deviceScaleFactor:1 });
    if(process.argv.includes('--diagrams')) {
      for(const name of ['erd','architecture','workflow']) {
        const file = path.join(root,'handover/diagrams',name+'.svg');
        await page.goto(pathToFileURL(file).href);
        await page.locator('svg').screenshot({path:file.replace('.svg','.png')});
      }
    } else {
      for(const file of ['report/bao-cao-datn','slides/bao-ve-datn']) {
        const base = path.join(root,'handover',file);
        await page.goto(pathToFileURL(base+'.html').href);
        await page.evaluate(() => document.fonts.ready);
        await page.pdf({path:base+'.pdf',preferCSSPageSize:true,printBackground:true,
          displayHeaderFooter:file.startsWith('report'),headerTemplate:'<span></span>',
          footerTemplate:'<div style="font-size:9px;text-align:center;width:100%;color:#6b7f94">ĐATN · Nguyễn Hương Giang · <span class="pageNumber"></span> / <span class="totalPages"></span></div>'});
      }
    }
    console.log('Rendered artifacts');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
