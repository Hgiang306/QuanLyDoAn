define(function (require) {
  'use strict';
  const $ = require('jquery');
  const Gonrin = require('gonrin');
  const template = require('text!./tpl/milestones.html');
  const labels = {not_submitted:'Chưa nộp',pending:'Chờ duyệt',approved:'Đã đạt',needs_revision:'Cần bổ sung'};
  return Gonrin.View.extend({
    template: template,
    events: {
      'change #ms-project':'loadProject',
      'click [data-ms-action]':'openAction', 'click #ms-close, #ms-cancel':'closeDialog',
      'click [data-ms-select]':'selectGate',
      'click #ms-remove-file':'removeCurrentFile',
      'click #ms-file-pick':'pickFile', 'change #ms-document-file':'fileChanged',
      'click #ms-selected-remove':'removeSelectedFile',
      'dragenter #ms-file-pick':'dragOverFile', 'dragover #ms-file-pick':'dragOverFile',
      'dragleave #ms-file-pick':'dragLeaveFile', 'drop #ms-file-pick':'dropFile',
      'submit #ms-form':'save', 'keydown #ms-dialog':function(e) { if(e.key === 'Escape') this.closeDialog(); }
    },
    render: function () {
      const self = this;
      self.$el.html(self.template);
      self.state = null;
      self.selectedGate = null;
      self._closed = false;
      const app = gonrinApp();
      self.$('#ms-project-toolbar').toggleClass('v3-hidden', app.isStudent());
      app.fetchAllPages('/api/v1/project?results_per_page=500').done(function(res) {
        if(self._closed) return;
        const term = app.getSelectedTerm();
        const projects = (res.objects || []).filter(p => !term || app.projectMatchesTerm(p,term));
        self.$('#ms-project').html(projects.map(p => '<option value="'+app.escapeHtml(p.id)+'">'+app.escapeHtml(p.code+' — '+p.name)+'</option>').join(''));
        const selected = sessionStorage.getItem('datn_active_project_id');
        if(projects.some(p => String(p.id) === selected)) self.$('#ms-project').val(selected);
        if(!projects.length) self.$('#ms-message').text('Chưa có đề tài trong phạm vi được phép xem.');
        else self.loadProject();
      }).fail(function() { self.$('#ms-message').text('Không tải được đề tài. Vui lòng thử lại.'); });
      return self;
    },
    onRouteLeave: function () { this._closed = true; this.closeDialog(true); },
    applyTermSelection: function () { this.render(); },
    loadProject: function () {
      const self = this;
      const pid = self.$('#ms-project').val();
      if(!pid) return;
      const sequence = self._sequence = (self._sequence || 0)+1;
      self.state = null;
      self.selectedGate = null;
      self.$('#ms-workflow').addClass('v3-hidden');
      self.$('#ms-steps').empty();
      self.$('#ms-cards').empty();
      self.$('#ms-message').text('Đang tải mốc đồ án…');
      $.getJSON('/api/v1/datn/milestones',{project_id:pid}).done(function(res) {
        if(self._closed || sequence !== self._sequence) return;
        self.state = res.data;
        self.paint();
      }).fail(function(xhr) { if(sequence === self._sequence) self.$('#ms-message').text((xhr.responseJSON || {}).error_message || 'Không tải được mốc.'); });
    },
    date: function(ts) { return ts ? new Date(ts*1000).toLocaleString('vi-VN') : 'Chưa thiết lập'; },
    shortDate: function(ts) { return ts ? new Date(ts*1000).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}) : 'Chưa thiết lập'; },
    link: function(url,label) {
      try { const parsed = new URL(url,location.origin); if(!['http:','https:'].includes(parsed.protocol)) return ''; }
      catch(e) { return ''; }
      return '<a href="'+gonrinApp().escapeHtml(url)+'" target="_blank" rel="noopener">'+gonrinApp().escapeHtml(label)+'</a>';
    },
    links: function(v) {
      const app = gonrinApp();
      const resource = (url, name, meta, icon) => {
        const link = this.link(url, name);
        if(!link) return '';
        return '<div class="v3-ms-resource"><span class="v3-ms-resource-icon"><i class="fa-regular '+icon+'" aria-hidden="true"></i></span><div class="v3-ms-resource-body">'+link+'<span>'+app.escapeHtml(meta)+'</span></div><i class="fa-solid fa-arrow-up-right-from-square v3-ms-resource-open" aria-hidden="true"></i></div>';
      };
      return [['report_url','Quyển báo cáo'],['slide_url','Slide'],['source_url','Mã nguồn'],['demo_url','Demo'],['document_url','Tài liệu mốc']].map(pair => v[pair[0]] ? resource(v[pair[0]],pair[1],'Liên kết tài liệu','fa-file-lines'):'').join('')+
        ['report_file','slide_file','document_file'].map(key => {
          const file = v[key];
          if(!file || !file.url) return '';
          const extension = String(file.name || '').split('.').pop().toUpperCase();
          const size = Number(file.size) || 0;
          const details = [extension, size ? (size < 1024*1024 ? Math.ceil(size/1024)+' KB' : (size/1024/1024).toFixed(1)+' MB') : ''].filter(Boolean).join(' · ');
          const icon = /^(DOC|DOCX)$/.test(extension) ? 'fa-file-word' : extension === 'PDF' ? 'fa-file-pdf' : 'fa-file-lines';
          return resource(file.url,file.name || 'Tệp đính kèm',details,icon);
        }).join('');
    },
    paint: function () {
      const self = this, app = gonrinApp(), state = self.state;
      self.$('#ms-message').text(state.configured ? '' : 'Chưa cấu hình lịch mốc cho đợt này. Admin thiết lập tại Cài đặt → Lịch mốc G1–G3 theo đợt.');
      self.$('#ms-message').toggleClass('is-warning', !state.configured);
      const gates = state.gates;
      const completed = gates.filter(g => g.status === 'approved').length;
      const current = gates.find(g => g.status !== 'approved') || gates[gates.length - 1];
      if (!gates.some(g => g.code === self.selectedGate)) self.selectedGate = current ? current.code : null;
      const roles = {not_submitted:'Sinh viên nộp tài liệu',pending:'Chờ giảng viên hướng dẫn duyệt',approved:'Giảng viên đã duyệt',needs_revision:'Sinh viên bổ sung tài liệu'};
      self.$('#ms-workflow').removeClass('v3-hidden');
      self.$('#ms-progress').text(completed + '/' + gates.length + ' mốc đã đạt');
      self.$('#ms-steps').html(gates.map((g,index) => {
        const selected = g.code === self.selectedGate;
        return '<li class="v3-ms-step-item is-'+app.escapeHtml(g.status)+(current && current.code === g.code ? ' is-current':'')+'"><button type="button" class="v3-ms-step'+(selected?' is-selected':'')+'" data-ms-select="'+app.escapeHtml(g.code)+'" aria-pressed="'+selected+'" aria-controls="ms-cards">'+
          '<span class="v3-ms-step-label">'+app.escapeHtml(g.code+' · '+g.name)+'</span><span class="v3-ms-step-track"><span class="v3-ms-step-dot" aria-hidden="true">'+(g.status === 'approved'?'✓':index+1)+'</span></span>'+
          '<span class="v3-ms-step-role">'+app.escapeHtml(!g.previous_passed ? 'Hoàn thành mốc trước để mở' : g.status === 'pending' ? roles.pending : g.can_submit ? 'Đang mở nộp tài liệu' : roles[g.status] || '')+'</span><span class="v3-ms-state is-'+app.escapeHtml(g.status)+'">'+app.escapeHtml(labels[g.status] || g.status)+'</span><span class="v3-ms-step-date"><i class="fa-regular fa-calendar" aria-hidden="true"></i> Hạn nộp: '+self.shortDate(g.deadline_ts)+'</span></button></li>';
      }).join(''));
      self.$('#ms-cards').html(gates.filter(g => g.code === self.selectedGate).map(g => {
        const submission = g.submission || {}, review = g.review || {};
        const button = (action,label) => '<button class="v3-btn '+(action === 'submit'?'v3-btn-primary':'v3-btn-outline')+'" data-ms-action="'+action+'" data-gate="'+g.code+'">'+(action === 'submit'?'<i class="fa-solid fa-arrow-up-from-bracket" aria-hidden="true"></i> ':'')+label+'</button>';
        const history = (g.revisions || []).concat(g.submission ? [{revision:g.revision,submission:submission,review:g.review}]:[]);
        const emptyHint = !app.isStudent() ? 'Tài liệu sẽ xuất hiện tại đây sau khi sinh viên nộp.' : !g.previous_passed ? 'Mốc này sẽ mở sau khi mốc trước được duyệt đạt.' : g.can_submit ? 'Tải tệp từ máy hoặc gửi link tài liệu để GVHD nhận xét.' : 'Bạn có thể nộp tài liệu trong thời gian mở của mốc.';
        return '<article class="v3-ms-card"><div class="v3-ms-detail-heading"><h3>'+app.escapeHtml(g.code+' · '+g.name)+'</h3><span class="v3-ms-state is-'+g.status+'">'+labels[g.status]+'</span></div><div class="v3-ms-detail-layout"><div><div class="v3-ms-submission">'+(g.submission ? self.links(submission) : '<div class="v3-ms-empty"><span class="v3-ms-empty-icon"><i class="fa-regular fa-file-lines" aria-hidden="true"></i></span><div><strong>Chưa có tài liệu</strong><p>'+app.escapeHtml(emptyHint)+'</p></div></div>')+'</div>'+(review.note ? '<div class="v3-ms-review"><span class="v3-ms-review-icon"><i class="fa-regular fa-comment-dots" aria-hidden="true"></i></span><div class="v3-ms-review-body"><div class="v3-ms-review-heading"><strong>Nhận xét của GVHD</strong>'+(review.at ? '<span class="v3-ms-review-time">'+app.escapeHtml(self.date(review.at))+'</span>':'')+'</div><p>'+app.escapeHtml(review.note)+'</p></div></div>':'')+'<div class="v3-ms-actions">'+
          (app.isStudent() && g.can_submit ? button('submit',g.revision ? 'Nộp lại tài liệu':'Nộp tài liệu'):'')+
          (app.isStudent() && g.status === 'pending' && state.configured && Date.now()/1000 > g.deadline_ts ? '<button type="button" class="v3-btn v3-btn-outline" disabled>Nộp lại tài liệu</button><span class="v3-ms-muted">Đã hết hạn nộp. Liên hệ GVHD để gia hạn.</span>':'')+
          (!app.isStudent() && g.status === 'pending' ? button('review','Duyệt / yêu cầu bổ sung'):'')+
          (!app.isStudent() && state.configured && g.status !== 'approved' ? button('extend','Gia hạn'):'')+'</div></div><dl class="v3-ms-dates"><div><dt>Ngày mở</dt><dd>'+self.shortDate(g.start_ts)+'</dd></div><div><dt>Hạn nộp · 23:59</dt><dd>'+self.shortDate(g.deadline_ts)+'</dd></div></dl></div><details><summary>Lịch sử tài liệu · '+history.length+' phiên bản</summary>'+history.map(v => '<div class="v3-ms-record"><strong>Bản '+v.revision+' · '+self.date(v.submission.at)+'</strong>'+self.links(v.submission)+'<p>'+app.escapeHtml((v.review || {}).note || 'Chưa có nhận xét')+'</p></div>').join('')+(g.events || []).filter(e => e.action === 'extend').map(e => '<p>Gia hạn · '+self.date(e.at)+' · '+app.escapeHtml(e.note || '')+'</p>').join('')+'</details></article>';
      }).join(''));
    },
    selectGate: function(e) {
      if(!this.state) return;
      const code = $(e.currentTarget).attr('data-ms-select');
      if(!this.state.gates.some(g => g.code === code)) return;
      this.selectedGate = code;
      this.paint();
      this.$('[data-ms-select="'+code+'"]').trigger('focus');
    },
    field: function(name,label,type,value,required) {
      return '<label for="ms-'+name+'">'+label+'</label><input id="ms-'+name+'" name="'+name+'" type="'+type+'"'+(required === false ? '':' required')+' value="'+gonrinApp().escapeHtml(value || '')+'">';
    },
    openAction: function(e) {
      if(!this.state || this.saving) return;
      const button = $(e.currentTarget), action = button.data('ms-action'), code = button.data('gate');
      const gate = this.state.gates.find(g => g.code === code);
      const currentFile = (gate.submission || {}).document_file;
      this.keepFile = !!currentFile;
      this.edit = {project_id:this.state.project_id,gate:code,action:action,revision:gate.revision};
      this.$('#ms-dialog-title').text(code+' · '+{submit:'Nộp tài liệu',review:'Nhận xét mốc',extend:'Gia hạn'}[action]);
      this.$('#ms-dialog-description').text({submit:'Đính kèm tài liệu hoặc gửi liên kết để GVHD xem và nhận xét.',review:'Đánh giá tài liệu và gửi nhận xét cho sinh viên.',extend:'Cập nhật hạn nộp và lý do gia hạn cho mốc này.'}[action]);
      this.$('#ms-fields').html((action === 'submit' ?
        '<label for="ms-document-file">Tài liệu đính kèm</label><input id="ms-document-file" class="v3-hidden" tabindex="-1" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.zip,.rar">'+
        '<button id="ms-file-pick" class="v3-ms-upload-box" type="button" aria-describedby="ms-file-help"><i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i><strong id="ms-file-pick-label">Chọn hoặc kéo thả tệp vào đây</strong><span>PDF, Word, PowerPoint, ZIP/RAR · Tối đa 25 MB</span></button>'+
        '<div id="ms-selected-file" class="v3-ms-selected-file v3-hidden" role="group" aria-label="Tệp đã chọn"><i class="fa-regular fa-file-lines" aria-hidden="true"></i><div><strong id="ms-selected-name"></strong><span id="ms-selected-size"></span></div><button id="ms-selected-remove" type="button" aria-label="Bỏ tệp đã chọn" title="Bỏ tệp đã chọn">×</button></div>'+
        '<p id="ms-file-help" class="v3-ms-file-help">Tệp được tải lên khi bạn bấm Lưu.</p>'+
        (currentFile ? '<div id="ms-current-file" class="v3-ms-file-current">'+this.links({document_file:currentFile})+'<button id="ms-remove-file" type="button" aria-label="Bỏ tệp khỏi lần nộp này" title="Bỏ tệp khỏi lần nộp này"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>':'')+
        this.field('document_url','Link tài liệu (không bắt buộc nếu đã chọn tệp)','url',(gate.submission || {}).document_url,false):'')+
        (action === 'review' ? '<label for="ms-status">Kết quả</label><select id="ms-status" name="status" class="v3-select v3-w-full" data-option-style="status"><option value="approved">Đạt mốc</option><option value="needs_revision">Yêu cầu bổ sung</option></select>':'')+
        (action === 'extend' ? this.field('extended_until','Gia hạn đến ngày','date',''):'')+
        (action !== 'submit' ? '<label for="ms-note">Nhận xét / lý do</label><textarea id="ms-note" name="note" maxlength="10000" required></textarea>' : ''));
      if(action === 'review' && typeof gonrinApp().enhanceSelects === 'function') gonrinApp().enhanceSelects(this.$('#ms-fields'));
      this.showDialog();
    },
    pickFile: function() { if(!this.saving) this.$('#ms-document-file').trigger('click'); },
    fileChanged: function() {
      const input = this.$('#ms-document-file')[0];
      const file = input.files[0];
      let error = '';
      if(file && !/\.(pdf|docx?|pptx?|zip|rar)$/i.test(file.name)) error = 'Hỗ trợ PDF, Word, PowerPoint và ZIP/RAR.';
      else if(file && !file.size) error = 'Tệp đã chọn đang rỗng.';
      else if(file && file.size > 25*1024*1024) error = 'Dung lượng tệp tối đa là 25 MB.';
      if(error) input.value = '';
      const chosen = input.files[0];
      this.$('#ms-form-error').text(error);
      this.$('#ms-selected-file').toggleClass('v3-hidden', !chosen);
      this.$('#ms-file-pick').toggleClass('has-file', !!chosen);
      this.$('#ms-file-pick-label').text(chosen ? 'Chọn tệp khác' : 'Chọn hoặc kéo thả tệp vào đây');
      this.$('#ms-selected-name').text(chosen ? chosen.name : '');
      this.$('#ms-selected-size').text(chosen ? (chosen.size < 1024*1024 ? Math.max(1,Math.ceil(chosen.size/1024))+' KB' : (chosen.size/1024/1024).toFixed(1)+' MB') : '');
      this.$('#ms-current-file').toggleClass('v3-hidden', !!chosen || !this.keepFile);
    },
    removeSelectedFile: function() { if(!this.saving) { this.$('#ms-document-file').val(''); this.fileChanged(); this.$('#ms-file-pick').trigger('focus'); } },
    dragOverFile: function(e) { e.preventDefault(); if(!this.saving) { this.$('#ms-file-pick').addClass('is-dragging'); if(e.originalEvent.dataTransfer) e.originalEvent.dataTransfer.dropEffect = 'copy'; } },
    dragLeaveFile: function(e) { if(!e.currentTarget.contains(e.relatedTarget)) this.$('#ms-file-pick').removeClass('is-dragging'); },
    dropFile: function(e) {
      e.preventDefault(); e.stopPropagation(); this.$('#ms-file-pick').removeClass('is-dragging');
      if(this.saving) return;
      const files = e.originalEvent.dataTransfer.files;
      if(files.length !== 1) { this.$('#ms-form-error').text('Chọn một tệp cho mỗi lần nộp.'); return; }
      this.$('#ms-document-file')[0].files = files;
      this.fileChanged();
    },
    removeCurrentFile: function() { this.keepFile = false; this.$('#ms-current-file').addClass('v3-hidden'); },
    showDialog: function() { this.$('#ms-form-error').empty(); this.$('#ms-dialog').removeClass('v3-hidden'); this.$('#ms-file-pick, #ms-fields input:visible, #ms-fields select:visible, #ms-fields .v3-dropdown-trigger:visible').first().trigger('focus'); },
    closeDialog: function(force) { if(this.saving && force !== true) return; if(typeof gonrinApp().closeCustomDropdowns === 'function') gonrinApp().closeCustomDropdowns(); this.$('#ms-dialog').addClass('v3-hidden'); },
    save: async function(e) {
      e.preventDefault();
      if(this.saving) return;
      const self = this, payload = Object.assign({},self.edit);
      self.$('#ms-form').serializeArray().forEach(item => { payload[item.name] = item.value; });
      const fileInput = self.$('#ms-document-file')[0];
      const file = fileInput && fileInput.files[0];
      if(payload.action === 'submit') {
        payload.keep_file = !!self.keepFile;
        if(!file && !payload.keep_file && !String(payload.document_url || '').trim()) { self.$('#ms-form-error').text('Chọn tệp từ máy hoặc nhập link tài liệu.'); return; }
        if(file && file.size > 25*1024*1024) { self.$('#ms-form-error').text('Dung lượng tệp tối đa là 25 MB.'); return; }
      }
      const options = {method:'POST',credentials:'same-origin'};
      if(file && payload.action === 'submit') {
        const form = new FormData(); form.append('payload',JSON.stringify(payload)); form.append('file',file);
        options.body = form;
      } else { options.headers = {'Content-Type':'application/json'}; options.body = JSON.stringify(payload); }
      self.saving = true;
      self.$('#ms-form-error').empty();
      self.$('#ms-save').prop('disabled',true).text(file ? 'Đang tải và lưu…':'Đang lưu…');
      self.$('#ms-close, #ms-cancel, #ms-document-file, #ms-remove-file, #ms-file-pick, #ms-selected-remove').prop('disabled',true);
      try {
        const response = await fetch('/api/v1/datn/milestones/action',options);
        const res = await response.json();
        if(!response.ok || res.error_code) throw new Error(res.error_message || 'Không lưu được. Vui lòng thử lại.');
        if(self._closed || !self.state || self.state.project_id !== payload.project_id) return;
        self.state = res.data; self.saving = false; self.closeDialog(); self.paint(); gonrinApp().showToast('Đã lưu mốc đồ án.','success');
      } catch(error) { if(!self._closed) self.$('#ms-form-error').text(error.message || 'Không lưu được. Vui lòng thử lại.'); }
      finally {
        self.saving = false;
        self.$('#ms-save').prop('disabled',false).text('Lưu');
        self.$('#ms-close, #ms-cancel, #ms-document-file, #ms-remove-file, #ms-file-pick, #ms-selected-remove').prop('disabled',false);
      }
    }
  });
});
