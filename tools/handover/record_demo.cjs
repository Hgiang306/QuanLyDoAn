const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const state = JSON.parse(fs.readFileSync(path.join(__dirname,'.demo-state.json'),'utf8'));
const out = path.resolve(__dirname,'../../handover/demo');
const done = path.join(__dirname,'.demo-done.json');
const captions = [];
(async () => {
  const browser = await chromium.launch({headless:true});
  const context = await browser.newContext({viewport:{width:1440,height:1000},recordVideo:{dir:out,size:{width:1440,height:1000}}});
  const page = await context.newPage();
  const started = Date.now();
  const errors = [];
  let outcome = {ok:false,error:'Recording interrupted'};
  page.on('pageerror',e => errors.push(e.message));
  await context.addInitScript(({term,pid}) => {if(location.protocol==='http:') {sessionStorage.setItem('datn_selected_term_id',term);sessionStorage.setItem('datn_active_project_id',pid);}}, {term:state.term_id,pid:state.project_id});
  const api = '/api/v1/datn';
  async function post(route,body) {
    const r=await context.request.post(state.base+api+route,{data:body});
    if(r.status()!==200) throw Error(route+': '+r.status()+' '+(await r.text()).slice(0,250));
    return r.json();
  }
  async function caption(text,seconds=3) {
    captions.push({at:(Date.now()-started)/1000,text});
    await page.evaluate(text => {
      let el=document.getElementById('demo-caption');
      if(!el) { el=document.createElement('aside');el.id='demo-caption';document.body.appendChild(el); }
      Object.assign(el.style,{position:'fixed',bottom:'12px',left:'340px',right:'25px',padding:'14px 20px',background:'#102d4ff2',color:'white',font:'16px Arial',borderRadius:'12px',zIndex:'99999',boxShadow:'0 6px 25px #1234',pointerEvents:'none'});
      el.textContent='DEMO · DỮ LIỆU TỔNG HỢP | '+text;
    },text);
    await page.waitForTimeout(seconds*1000);
  }
  async function as(role,route='milestones') {
    await context.request.post(state.base+'/api/v1/auth/logout');
    await page.goto('about:blank');
    await context.clearCookies();
    const response=await context.request.post(state.base+'/api/v1/auth/login',{data:{email:state.users[role].email,password:state.password}});
    if(response.status()!==200) throw Error('Login '+role);
    await page.goto(state.base+'/v3/index.html#'+route);
    if(route==='milestones') await page.waitForSelector('.v3-ms-card',{timeout:30000});
    else if(route==='settings') await page.waitForSelector('#settings-milestone-form',{state:'attached',timeout:30000});
    else await page.waitForSelector('#defense-page',{timeout:30000});
    await page.waitForTimeout(800);
    const actual = await page.evaluate(() => window.App && window.App.backendUser && window.App.backendUser.email);
    if(actual !== state.users[role].email) throw Error('Unexpected active identity for '+role+': '+actual);
  }
  async function submit(code,version=1) {
    await page.locator(`[data-ms-action="submit"][data-gate="${code}"]`).click();
    await page.locator('#ms-document_url').fill('https://example.com/'+code+'-v'+version+'.pdf');
    await caption('Sinh viên nộp '+code+' · phiên bản '+version,2);
    await page.locator('#ms-save').click();
    await page.waitForSelector('#ms-dialog',{state:'hidden'});
  }
  async function review(code,status='approved') {
    await page.locator(`[data-ms-action="review"][data-gate="${code}"]`).click();
    await page.locator('#ms-status + .v3-custom-dropdown .v3-dropdown-trigger').click();
    await page.locator('.v3-dropdown-menu.open .v3-dropdown-item[data-val="'+status+'"]').click();
    await page.locator('#ms-note').fill(status==='approved'?'Đạt yêu cầu mốc; cho phép chuyển bước tiếp theo.':'Cần bổ sung phạm vi và phương pháp kiểm chứng.');
    await caption('GVHD '+(status==='approved'?'duyệt đạt ':'yêu cầu bổ sung ')+code,2);
    await page.locator('#ms-save').click();
    await page.waitForSelector('#ms-dialog',{state:'hidden'});
  }
  try {
    await as('admin','settings');
    await page.locator('[data-target-section="milestones"]').click();
    const today=new Date(), start=new Date(today.getTime()-86400000*3).toISOString().slice(0,10), end=new Date(today.getTime()+86400000*7).toISOString().slice(0,10);
    for(const code of ['G1','G2','G3']) {
      for(const [suffix,date] of [['_start',start],['_end',end]]) {
        const input=page.locator('#cfg-ms-'+code+suffix.replace('_','-')).locator('..').locator('.v3-date-vn-input');
        await input.fill(date.split('-').reverse().join('/'));await input.press('Tab');
      }
    }
    await page.locator('#cfg-ms-reason').fill('Thiết lập lịch cho đợt trình diễn tổng hợp.');
    await caption('Admin cấu hình ngày mở và hạn G1–G3 theo đợt',4);
    await page.locator('#btn-save-milestones').click();
    await page.waitForFunction(()=>document.querySelector('#settings-ms-status').textContent.includes('Đã lưu lịch mốc'));
    await page.screenshot({path:path.join(out,'01-admin-lich-moc.png'),fullPage:true});
    await as('student');await caption('Sinh viên: G2/G3 chưa được nộp khi mốc trước chưa đạt',4);await submit('G1');
    await as('gvhd');await review('G1','needs_revision');
    await as('student');await submit('G1',2);
    await page.locator('.v3-ms-card').first().locator('summary').click();
    await caption('Nộp lại giữ nguyên tài liệu và nhận xét phiên bản cũ',4);
    await page.screenshot({path:path.join(out,'02-sinh-vien-lich-su.png'),fullPage:true});
    await as('gvhd');await review('G1');
    await as('student');await submit('G2');
    await as('gvhd');await review('G2');
    await as('student');await submit('G3');
    await as('gvhd');await review('G3');
    await caption('GVHD: đủ G1/G2/G3; tiếp tục xét hồ sơ bảo vệ',4);
    await page.screenshot({path:path.join(out,'03-gvhd-du-ba-moc.png'),fullPage:true});
    await as('student','defense');
    await page.locator('#def-report-url').fill('https://example.com/quyen-demo.pdf');
    await caption('Sinh viên nộp hồ sơ cuối kỳ; tài liệu có lịch sử phiên bản',3);
    await page.locator('#btn-def-submit-dossier').click();
    await page.waitForTimeout(1600);
    await as('gvhd');
    await post('/defense/eligibility',{project_id:state.project_id,eligibility:'eligible'});
    await as('admin','defense');
    await post('/defense/assign-reviewer',{project_id:state.project_id,reviewer_id:state.users.pb.id});
    await post('/councils',{name:'[DEMO] Hội đồng tổng hợp',term_id:state.term_id,defense_date:'2027-03-05',start_time:'08:00',slot_minutes:30,room:'Phòng demo',chair_id:state.users.hd.id,secretary_id:state.users.secretary.id,member_ids:[state.users.member.id],project_ids:[state.project_id]});
    await page.reload();await page.waitForTimeout(1500);
    await caption('Admin phân công phản biện và ba thành viên Hội đồng (qua API nghiệp vụ)',4);
    const cfg = await (await context.request.get(state.base+api+'/defense/config')).json();
    for(const [role,slot,score] of [['gvhd','gvhd',8.5],['pb','pb',9],['secretary','hd',8],['member','hd',9]]) {
      await as(role,'defense');
      await post('/defense/grade',{project_id:state.project_id,role_slot:slot,criteria_scores:Object.fromEntries(cfg.config.rubric_criteria.map(c=>[c.id,score]))});
    }
    await as('hd','defense');
    await page.locator('[data-tab="grading"]').click();
    await page.locator('.btn-def-open-grade[data-slot="hd"]').first().click();
    await page.waitForSelector('#def-grade-modal:not(.v3-hidden)');
    const inputs=page.locator('.def-rubric-score-input');
    for(let i=0;i<await inputs.count();i++) await inputs.nth(i).fill('8');
    await caption('Hội đồng: mỗi người chấm phiếu riêng, không xem điểm người khác',5);
    await page.screenshot({path:path.join(out,'04-hoi-dong-phieu-rieng.png'),fullPage:true});
    await page.locator('#btn-def-grade-save').click();await page.waitForTimeout(1200);
    await as('admin','defense');await page.locator('[data-tab="grading"]').click();
    await caption('Admin: đủ mọi phiếu mới tổng hợp; bảng điểm giữ snapshot Rubric',5);
    await post('/defense/publish',{project_ids:[state.project_id],scores_published:true,scores_locked:true});
    await page.reload();await page.waitForTimeout(1500);await page.locator('[data-tab="grading"]').click();
    await caption('Công bố đồng thời khóa điểm; có chức năng xuất Excel và PDF',5);
    await page.screenshot({path:path.join(out,'05-admin-cong-bo.png'),fullPage:true});
    await as('student','defense');
    await caption('Sinh viên xem điểm sau công bố · Kết thúc demo dữ liệu tổng hợp',5);
    if(errors.length) throw Error('Browser errors: '+errors.join('; '));
    outcome = {ok:true};
  } catch(e) {
    await page.screenshot({path:path.join(out,'recording-error.png'),fullPage:true}).catch(()=>{});
    outcome = {ok:false,error:e.message};
    throw e;
  } finally {
    await context.request.post(state.base+'/api/v1/auth/logout').catch(()=>{});
    const video=page.video();await context.close();
    await video.saveAs(path.join(out,'.recording.webm'));
    await video.delete();await browser.close();
    function timestamp(n) {let ms=Math.round(n*1000);const h=Math.floor(ms/3600000);ms%=3600000;const m=Math.floor(ms/60000);ms%=60000;const s=Math.floor(ms/1000);return [h,m,s].map(x=>String(x).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0');}
    fs.writeFileSync(path.join(out,'demo-datn.srt'),captions.map((c,i)=>`${i+1}\n${timestamp(c.at)} --> ${timestamp(captions[i+1]?.at || (Date.now()-started)/1000)}\n${c.text}\n`).join('\n'),'utf8');
    fs.writeFileSync(done,JSON.stringify(outcome));
  }
})().catch(error=>{console.error(error);process.exit(1)});
