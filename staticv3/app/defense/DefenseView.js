define(function (require) {
  "use strict";

  const $ = require('jquery');
  const Gonrin = require('gonrin');
  const template = require('text!./tpl/defense.html');

  const STATUS_META = {
    not_submitted: { label: 'Chưa nộp hồ sơ', badgeCls: 'v3-badge-gray', icon: 'fa-regular fa-circle' },
    pending: { label: 'Chờ GVHD xét duyệt', badgeCls: 'v3-badge-blue', icon: 'fa-regular fa-hourglass-half' },
    eligible: { label: 'Đủ điều kiện bảo vệ', badgeCls: 'v3-badge-success', icon: 'fa-solid fa-circle-check' },
    needs_revision: { label: 'Yêu cầu bổ sung', badgeCls: 'v3-badge-warning', icon: 'fa-solid fa-triangle-exclamation' },
    not_eligible: { label: 'Chưa đủ điều kiện', badgeCls: 'v3-badge-danger', icon: 'fa-solid fa-ban' }
  };

  function formatTs(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts) * 1000);
    if (isNaN(d.getTime())) return '';
    return String(d.getHours()).padStart(2, '0') + ':' +
      String(d.getMinutes()).padStart(2, '0') + ' • ' +
      String(d.getDate()).padStart(2, '0') + '/' +
      String(d.getMonth() + 1).padStart(2, '0') + '/' +
      d.getFullYear();
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function escHtml(v) {
    if (window.App && typeof window.App.escapeHtml === 'function') {
      return window.App.escapeHtml(v);
    }
    return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderAttachmentLinksHtml(rec) {
    const links = [];
    if (rec.report_file && rec.report_file.url) {
      links.push('<a class="v3-def-file-chip is-report" href="' + escHtml(rec.report_file.url) + '" target="_blank" rel="noopener"><i class="fa-regular fa-file-pdf"></i> ' + escHtml(rec.report_file.name) + '</a>');
    }
    if (rec.report_url) {
      links.push('<a class="v3-def-file-chip is-link" href="' + escHtml(rec.report_url) + '" target="_blank" rel="noopener"><i class="fa-solid fa-link"></i> Link Khóa luận</a>');
    }
    if (rec.slide_file && rec.slide_file.url) {
      links.push('<a class="v3-def-file-chip is-slide" href="' + escHtml(rec.slide_file.url) + '" target="_blank" rel="noopener"><i class="fa-regular fa-file-powerpoint"></i> ' + escHtml(rec.slide_file.name) + '</a>');
    }
    if (rec.slide_url) {
      links.push('<a class="v3-def-file-chip is-link" href="' + escHtml(rec.slide_url) + '" target="_blank" rel="noopener"><i class="fa-solid fa-display"></i> Link Slide</a>');
    }
    if (rec.source_url) {
      links.push('<a class="v3-def-file-chip is-code" href="' + escHtml(rec.source_url) + '" target="_blank" rel="noopener"><i class="fa-brands fa-github"></i> Source Code</a>');
    }
    if (rec.demo_url) {
      links.push('<a class="v3-def-file-chip is-demo" href="' + escHtml(rec.demo_url) + '" target="_blank" rel="noopener"><i class="fa-solid fa-globe"></i> Demo</a>');
    }
    return links.length ? ('<div class="v3-def-chips-wrap">' + links.join('') + '</div>') : '<span class="v3-text-12 v3-text-muted">Chưa đính kèm tài liệu</span>';
  }

  return Gonrin.View.extend({
    template: template,
    records: [],
    councils: [],
    lecturers: [],
    config: { weights: { gvhd: 0.3, pb: 0.3, hd: 0.4 }, discrepancy_threshold: 2.0, rubric_criteria: [] },
    stats: {},
    activeTerm: null,
    activeTab: 'eligibility',
    statusFilter: 'all',
    searchQuery: '',
    draftFiles: {},
    activeReviewPid: '',
    editingCouncilId: '',
    activeGradePid: '',
    activeGradeSlot: 'gvhd',
    selectedScorePids: {},
    eligPage: 1,
    eligPageSize: 10,
    revPage: 1,
    revPageSize: 10,
    gradePage: 1,
    gradePageSize: 10,
    eligSortField: '',
    eligSortDir: '',
    revSortField: '',
    revSortDir: '',
    gradeSortField: '',
    gradeSortDir: '',
    colFilters: {},

    events: {
      'click #btn-def-refresh': 'loadRecords',
      'click .v3-def-tab': 'onSwitchTab',
      'click .btn-def-open-review': 'onOpenReviewModal',
      'click #btn-def-modal-close': 'closeReviewModal',
      'click #btn-def-act-eligible': function () { this.submitEligibility('eligible'); },
      'click #btn-def-act-revision': function () { this.submitEligibility('needs_revision'); },
      'click #btn-def-act-not-eligible': function () { this.submitEligibility('not_eligible'); },
      'click #btn-def-act-reopen': function () { this.submitEligibility('pending'); },
      'change .def-upload-input': 'onFileSelected',
      'click .btn-def-remove-file': 'onRemoveDraftFile',
      'click #btn-def-submit-dossier': 'onSubmitStudentDossier',
      'change .def-reviewer-select': 'onReviewerChange',
      'click #btn-def-new-council': function () { this.openCouncilModal(null); },
      'click .btn-def-edit-council': 'onEditCouncilClick',
      'click .btn-def-del-council': 'onDeleteCouncilClick',
      'click #btn-def-council-close, #btn-def-council-cancel': 'closeCouncilModal',
      'click #btn-def-council-save': 'saveCouncilModal',
      'click .btn-def-open-grade': 'onOpenGradeModal',
      'click #btn-def-grade-close, #btn-def-grade-cancel': 'closeGradeModal',
      'input .def-rubric-score-input': 'recalcGradePreview',
      'click #btn-def-grade-save': 'saveGradeModal',
      'change #chk-def-score-all': 'onToggleScoreAll',
      'change .chk-def-score-row': 'onToggleScoreRow',
      'click #btn-def-publish-selected': function () { this.publishSelectedScores(true, true); },
      'click #btn-def-unlock-selected': function () { this.publishSelectedScores(false, false); },
      'click #btn-def-export-scores': 'onExportScores',
      'click #btn-def-export-pdf': 'onExportPdf',
      'click .btn-def-export-row-pdf': 'onExportRowPdf'
    },

    render: function () {
      const self = this;
      self.$el.html(self.template);
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      if (app && typeof app.getSelectedTerm === 'function' && app.termsCache) {
        self.activeTerm = app.getSelectedTerm(app.termsCache);
      }
      self.loadRecords();
      return this;
    },

    applyTermSelection: function (term) {
      this.activeTerm = term || null;
      this.selectedScorePids = {};
      this.eligPage = 1;
      this.revPage = 1;
      this.gradePage = 1;
      this.colFilters = {};
      this.loadRecords();
    },

    onSwitchTab: function (e) {
      const tab = $(e.currentTarget).attr('data-tab') || 'eligibility';
      this.activeTab = tab;
      this.$('.v3-def-tab').removeClass('active');
      $(e.currentTarget).addClass('active');
      this.$('#def-tab-eligibility').toggleClass('v3-hidden', tab !== 'eligibility');
      this.$('#def-tab-council').toggleClass('v3-hidden', tab !== 'council');
      this.$('#def-tab-grading').toggleClass('v3-hidden', tab !== 'grading');
    },

    onGlobalSearch: function (query) {
      this.searchQuery = String(query || '').trim().toLowerCase();
      this.eligPage = 1;
      this.revPage = 1;
      this.gradePage = 1;
      this.renderStaffTable();
      this.renderCouncilsTab();
      this.renderGradingTab();
    },

    loadRecords: function () {
      const self = this;
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      const isStudent = app && typeof app.isStudent === 'function' && app.isStudent();
      const isAdmin = app && typeof app.isAdmin === 'function' && app.isAdmin();
      const termId = (!isStudent && app && typeof app.getSelectedTermId === 'function')
        ? (app.getSelectedTermId() || (self.activeTerm && self.activeTerm.id) || '')
        : '';
      const qs = termId ? ('?term_id=' + encodeURIComponent(termId)) : '';

      $.getJSON('/api/v1/datn/defense/records' + qs).done(function (res) {
        if (app && app.currentView && app.currentView !== self) return;
        self.records = (res && res.objects) || [];
        self.councils = (res && res.councils) || [];
        self.lecturers = (res && res.lecturers) || [];
        if (res && res.config) self.config = res.config;
        self.configVersion = (res && res.config_version) || '';
        self.stats = (res && res.stats) || {};

        if (isStudent) {
          self.$('#btn-def-export-scores').addClass('v3-hidden');
          self.$('#def-staff-wrap').addClass('v3-hidden');
          self.$('#def-student-wrap').removeClass('v3-hidden');
          self.renderStudentWorkspace();
        } else {
          self.$('#btn-def-new-council, #def-admin-grade-actions').toggleClass('v3-hidden', !isAdmin);
          self.$('#btn-def-export-scores').removeClass('v3-hidden');
          self.$('#def-student-wrap').addClass('v3-hidden');
          self.$('#def-staff-wrap').removeClass('v3-hidden');
          self.renderStaffKPIs();
          self.renderStaffTable();
          self.renderCouncilsTab();
          self.renderGradingTab();
        }
      }).fail(function () {
        if (app && app.showToast) app.showToast('Không tải được dữ liệu Hồ sơ Bảo vệ.');
      });
    },

    renderStudentWorkspace: function () {
      const self = this;
      const $wrap = self.$('#def-student-wrap');
      if (!self.records.length) {
        $wrap.html(
          '<div class="v3-card v3-empty-state v3-p-24">' +
            '<i class="fa-solid fa-folder-open empty-icon v3-text-28"></i>' +
            '<div class="empty-title">Bạn chưa có đề tài ĐATN được duyệt</div>' +
            '<div class="empty-desc">Hãy hoàn tất đăng ký đề tài và GVHD trước khi nộp hồ sơ bảo vệ cuối kỳ.</div>' +
          '</div>'
        );
        return;
      }

      const rec = self.records[0];
      const pid = String(rec.project_id);
      if (!self.draftFiles[pid]) {
        self.draftFiles[pid] = {
          report_file: rec.report_file || null,
          slide_file: rec.slide_file || null
        };
      }
      const draft = self.draftFiles[pid];
      const stMeta = STATUS_META[rec.eligibility] || STATUS_META.not_submitted;
      const isLocked = rec.eligibility === 'eligible';

      const step1Done = rec.has_submission;
      const step2Done = rec.eligibility === 'eligible';
      const step3Done = Boolean(rec.council_id || rec.reviewer_id);
      const step4Done = Boolean(rec.scores_published && rec.final_score !== null && rec.final_score !== undefined);

      const stepperHtml =
        '<div class="v3-card v3-def-stepper-card">' +
          '<div class="v3-def-stepper">' +
            '<div class="v3-def-step ' + (step1Done ? 'is-done' : 'is-current') + '"><span class="num">1</span><span>Nộp hồ sơ cuối kỳ</span></div>' +
            '<div class="v3-def-step ' + (step2Done ? 'is-done' : (step1Done ? 'is-current' : '')) + '"><span class="num">2</span><span>GVHD xét điều kiện</span></div>' +
            '<div class="v3-def-step ' + (step3Done ? 'is-done' : (step2Done ? 'is-current' : '')) + '"><span class="num">3</span><span>Phản biện &amp; Hội đồng</span></div>' +
            '<div class="v3-def-step ' + (step4Done ? 'is-done' : (step3Done ? 'is-current' : '')) + '"><span class="num">4</span><span>Điểm tổng kết</span></div>' +
          '</div>' +
        '</div>';

      let stage23CardsHtml = '';
      if (rec.reviewer_name || rec.council_name || rec.scores_published) {
        const w = rec.grading_config && rec.grading_config.weights;
        const scheduleCard = (rec.reviewer_name || rec.council_name)
          ? '<div class="v3-def-field-card">' +
              '<div class="v3-def-field-title"><i class="fa-solid fa-calendar-check v3-text-primary"></i> Thông tin Phản biện &amp; Lịch Bảo vệ</div>' +
              '<div class="v3-text-12"><strong>GV Phản biện:</strong> ' + escHtml(rec.reviewer_name || 'Chưa phân công') + '</div>' +
              (rec.council_name
                ? '<div class="v3-text-12 v3-mt-4"><strong>Hội đồng:</strong> ' + escHtml(rec.council_name) +
                  ' • <strong>Ngày:</strong> ' + escHtml(rec.defense_date) +
                  ' (' + escHtml(rec.defense_start + '–' + rec.defense_end) + ')' +
                  (rec.defense_room ? (' • <strong>Phòng:</strong> ' + escHtml(rec.defense_room)) : '') +
                  '</div>'
                : '<div class="v3-text-12 v3-text-muted v3-mt-4">Chưa xếp vào Hội đồng bảo vệ.</div>') +
            '</div>'
          : '';
        const scoreCard = rec.scores_published
          ? '<div class="v3-def-field-card">' +
              '<div class="v3-def-field-title"><i class="fa-solid fa-award v3-text-success"></i> Kết quả Điểm Tổng kết ĐATN</div>' +
              '<div class="v3-text-12">GVHD' + (w ? (' (' + Number((w.gvhd * 100).toFixed(2)) + '%)') : '') + ': <strong>' + (rec.score_gvhd !== null ? rec.score_gvhd : '—') + '</strong>' +
                ' • GVPB' + (w ? (' (' + Number((w.pb * 100).toFixed(2)) + '%)') : '') + ': <strong>' + (rec.score_pb !== null ? rec.score_pb : '—') + '</strong>' +
                ' • Hội đồng' + (w ? (' (' + Number((w.hd * 100).toFixed(2)) + '%)') : '') + ': <strong>' + (rec.score_hd !== null ? rec.score_hd : '—') + '</strong></div>' +
              '<div class="v3-text-11 v3-text-muted v3-mt-6">' + escHtml(rec.grading_config_version || 'Bảng điểm cũ chưa lưu Rubric gốc') + '</div>' +
              '<div class="v3-mt-6"><span class="v3-badge v3-badge-success">Điểm tổng kết: ' + (rec.final_score !== null ? rec.final_score : '—') + ' • ' + escHtml(rec.grade_letter || '') + '</span></div>' +
            '</div>'
          : '';
        if (scheduleCard || scoreCard) {
          stage23CardsHtml = '<div class="v3-def-form-grid v3-mb-16">' + scheduleCard + scoreCard + '</div>';
        }
      }

      let alertHtml = '';
      if (rec.eligibility === 'eligible') {
        alertHtml = '<div class="v3-def-alert is-eligible"><i class="fa-solid fa-circle-check"></i><div><strong>Chúc mừng! Hồ sơ đã đạt Đủ điều kiện bảo vệ.</strong>' +
          (rec.eligibility_note ? ('<div>Nhận xét của ' + escHtml(rec.eligibility_by_name || 'GVHD') + ': ' + escHtml(rec.eligibility_note) + '</div>') : '') +
          '</div></div>';
      } else if (rec.eligibility === 'needs_revision') {
        alertHtml = '<div class="v3-def-alert is-revision"><i class="fa-solid fa-triangle-exclamation"></i><div><strong>GVHD yêu cầu bổ sung / chỉnh sửa lại hồ sơ</strong>' +
          (rec.eligibility_note ? ('<div>Lý do (' + escHtml(rec.eligibility_by_name || 'GVHD') + '): ' + escHtml(rec.eligibility_note) + '</div>') : '') +
          '</div></div>';
      } else if (rec.eligibility === 'not_eligible') {
        alertHtml = '<div class="v3-def-alert is-danger"><i class="fa-solid fa-ban"></i><div><strong>Chưa đủ điều kiện bảo vệ</strong>' +
          (rec.eligibility_note ? ('<div>Lý do: ' + escHtml(rec.eligibility_note) + '</div>') : '') +
          '</div></div>';
      } else if (rec.eligibility === 'pending') {
        alertHtml = '<div class="v3-def-alert is-pending"><i class="fa-regular fa-hourglass-half"></i><div><strong>Đã nộp hồ sơ cuối kỳ</strong> — Đang chờ GVHD (' + escHtml(rec.lecturer_text) + ') xem và duyệt điều kiện bảo vệ.</div></div>';
      }

      const renderFileBox = function (kind, title, accept, fileMeta, urlInputId, urlPlaceholder, urlVal) {
        const fileChip = fileMeta && fileMeta.url
          ? '<div class="v3-def-uploaded-box">' +
              '<a href="' + escHtml(fileMeta.url) + '" target="_blank" rel="noopener" class="v3-def-uploaded-link"><i class="fa-solid fa-file-lines"></i> ' + escHtml(fileMeta.name) + ' <span class="v3-text-muted">(' + escHtml(formatBytes(fileMeta.size)) + ')</span></a>' +
              (isLocked ? '' : '<button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-def-remove-file" data-kind="' + kind + '" data-pid="' + escHtml(pid) + '"><i class="fa-solid fa-xmark"></i> Gỡ</button>') +
            '</div>'
          : '<div class="v3-text-12 v3-text-muted">Chưa tải lên tệp nào (tối đa 25MB).</div>';

        return (
          '<div class="v3-def-field-card">' +
            '<div class="v3-def-field-title">' + title + '</div>' +
            fileChip +
            (isLocked ? '' : (
              '<div class="v3-def-upload-row">' +
                '<label class="v3-btn v3-btn-outline v3-btn-sm v3-def-upload-btn">' +
                  '<i class="fa-solid fa-cloud-arrow-up"></i> Chọn tệp tải lên' +
                  '<input type="file" class="v3-hidden def-upload-input" data-kind="' + kind + '" data-pid="' + escHtml(pid) + '" accept="' + accept + '">' +
                '</label>' +
                '<span class="v3-text-11 v3-text-muted" id="def-upload-status-' + kind + '">Hỗ trợ ' + accept + '</span>' +
              '</div>'
            )) +
            '<div class="v3-def-share-link v3-mt-10">' +
              '<label class="v3-text-12 v3-text-muted" for="' + urlInputId + '">Hoặc dán link chia sẻ (Google Drive / Docs / Canva...)</label>' +
              '<input type="url" class="v3-input" id="' + urlInputId + '" placeholder="' + escHtml(urlPlaceholder) + '" value="' + escHtml(urlVal || '') + '"' + (isLocked ? ' disabled' : '') + '>' +
            '</div>' +
          '</div>'
        );
      };

      const formHtml =
        '<div class="v3-card v3-def-form-card">' +
          '<div class="v3-def-proj-head">' +
            '<div>' +
              '<div class="v3-text-12 v3-text-muted">' + escHtml(rec.project_code) + ' • ' + escHtml(rec.term_label) + ' • GVHD: ' + escHtml(rec.lecturer_text) + '</div>' +
              '<h3 class="v3-def-proj-title">' + escHtml(rec.project_name) + '</h3>' +
            '</div>' +
            '<span class="v3-badge ' + stMeta.badgeCls + '"><i class="' + stMeta.icon + '"></i> ' + stMeta.label + '</span>' +
          '</div>' +
          alertHtml +
          '<div class="v3-def-form-grid">' +
            renderFileBox('report', '<i class="fa-regular fa-file-pdf v3-text-danger"></i> Quyển Khóa luận / Báo cáo Tổng kết', '.pdf,.doc,.docx,.zip,.rar', draft.report_file, 'def-report-url', 'https://drive.google.com/...', rec.report_url) +
            renderFileBox('slide', '<i class="fa-regular fa-file-powerpoint v3-text-warning"></i> Slide Bảo vệ Đồ án', '.ppt,.pptx,.pdf,.zip', draft.slide_file, 'def-slide-url', 'https://docs.google.com/presentation/...', rec.slide_url) +
          '</div>' +
          '<div class="v3-def-form-grid v3-mt-14">' +
            '<div class="v3-def-field-card">' +
              '<label class="v3-def-field-title" for="def-source-url"><i class="fa-brands fa-github"></i> Link Source Code (GitHub / GitLab)</label>' +
              '<input type="url" class="v3-input" id="def-source-url" placeholder="https://github.com/..." value="' + escHtml(rec.source_url || '') + '"' + (isLocked ? ' disabled' : '') + '>' +
            '</div>' +
            '<div class="v3-def-field-card">' +
              '<label class="v3-def-field-title" for="def-demo-url"><i class="fa-solid fa-globe v3-text-primary"></i> Link Demo / Video sản phẩm</label>' +
              '<input type="url" class="v3-input" id="def-demo-url" placeholder="https://..." value="' + escHtml(rec.demo_url || '') + '"' + (isLocked ? ' disabled' : '') + '>' +
            '</div>' +
          '</div>' +
          '<div class="v3-mt-14">' +
            '<label class="v3-def-field-title" for="def-student-note"><i class="fa-regular fa-note-sticky"></i> Ghi chú gửi GVHD</label>' +
            '<textarea class="v3-textarea" id="def-student-note" rows="2" placeholder="Ví dụ: Em đã hoàn thiện quyển khóa luận bản chốt và đẩy full source code kèm file README..."' + (isLocked ? ' disabled' : '') + '>' + escHtml(rec.student_note || '') + '</textarea>' +
          '</div>' +
          '<div class="v3-def-form-foot">' +
            '<div class="v3-text-12 v3-text-muted">' +
              (rec.submitted_at ? ('Nộp gần nhất: ' + escHtml(formatTs(rec.submitted_at))) : 'Chưa nộp bản chốt cuối kỳ') +
            '</div>' +
            (isLocked
              ? '<span class="v3-badge v3-badge-green"><i class="fa-solid fa-lock"></i> Đã khóa sau khi duyệt Đủ điều kiện</span>'
              : '<button type="button" class="v3-btn v3-btn-primary" id="btn-def-submit-dossier" data-pid="' + escHtml(pid) + '"><i class="fa-solid fa-paper-plane"></i> ' + (rec.has_submission ? 'Cập nhật &amp; Nộp lại Hồ sơ' : 'Nộp Hồ sơ Cuối kỳ') + '</button>'
            ) +
          '</div>' +
        '</div>';

      $wrap.html(stepperHtml + stage23CardsHtml + formHtml);
    },

    onFileSelected: function (e) {
      const self = this;
      const input = e.currentTarget;
      const file = input.files && input.files[0];
      if (!file) return;
      const kind = $(input).attr('data-kind') || 'report';
      const pid = $(input).attr('data-pid') || '';
      const app = window.gonrinApp ? window.gonrinApp() : window.App;

      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', kind);
      fd.append('project_id', pid);

      self.$('#def-upload-status-' + kind).text('Đang tải lên...');
      $.ajax({
        url: '/api/v1/datn/defense/upload',
        type: 'POST',
        data: fd,
        processData: false,
        contentType: false
      }).done(function (res) {
        if (res && res.error_code === 0 && res.data) {
          if (!self.draftFiles[pid]) self.draftFiles[pid] = {};
          self.draftFiles[pid][kind === 'slide' ? 'slide_file' : 'report_file'] = res.data;
          if (app && app.showToast) app.showToast('Đã tải tệp ' + file.name + ' lên thành công!');
          self.renderStudentWorkspace();
        } else {
          const msg = (res && res.error_message) || 'Upload thất bại.';
          if (app && app.showToast) app.showToast(msg);
          self.$('#def-upload-status-' + kind).text(msg);
        }
      }).fail(function (xhr) {
        const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không tải được tệp lên máy chủ.';
        if (app && app.showToast) app.showToast(msg);
        self.$('#def-upload-status-' + kind).text(msg);
      });
    },

    onRemoveDraftFile: function (e) {
      const $btn = $(e.currentTarget);
      const kind = $btn.attr('data-kind');
      const pid = $btn.attr('data-pid');
      if (this.draftFiles[pid]) {
        this.draftFiles[pid][kind === 'slide' ? 'slide_file' : 'report_file'] = null;
        this.renderStudentWorkspace();
      }
    },

    onSubmitStudentDossier: function (e) {
      const self = this;
      const pid = $(e.currentTarget).attr('data-pid') || '';
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      const draft = self.draftFiles[pid] || {};
      const payload = {
        project_id: pid,
        report_file: draft.report_file || null,
        slide_file: draft.slide_file || null,
        report_url: String(self.$('#def-report-url').val() || '').trim(),
        slide_url: String(self.$('#def-slide-url').val() || '').trim(),
        source_url: String(self.$('#def-source-url').val() || '').trim(),
        demo_url: String(self.$('#def-demo-url').val() || '').trim(),
        student_note: String(self.$('#def-student-note').val() || '').trim()
      };

      const $btn = self.$('#btn-def-submit-dossier');
      $btn.prop('disabled', true);
      $.ajax({
        url: '/api/v1/datn/defense/submission',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify(payload)
      }).done(function (res) {
        if (res && res.error_code === 0) {
          if (app && app.showToast) app.showToast(res.message || 'Đã nộp hồ sơ bảo vệ cuối kỳ!');
          self.loadRecords();
          if (app && typeof app.refreshNavBadges === 'function') app.refreshNavBadges();
        } else {
          if (app && app.showToast) app.showToast((res && res.error_message) || 'Không nộp được hồ sơ.');
        }
      }).fail(function (xhr) {
        const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Lỗi gửi hồ sơ cuối kỳ.';
        if (app && app.showToast) app.showToast(msg);
      }).always(function () {
        $btn.prop('disabled', false);
      });
    },

    renderStaffKPIs: function () {
      const st = this.stats || {};
      this.$('#def-stat-total').text(st.total || 0);
      this.$('#def-stat-pending').text(st.pending || 0);
      this.$('#def-stat-eligible').text(st.eligible || 0);
      this.$('#def-stat-council-sub').text((st.council_assigned || 0) + ' đã xếp HĐ • ' + (st.reviewer_assigned || 0) + ' có GVPB');
      this.$('#def-stat-graded').text(st.graded || 0);
      this.$('#def-stat-published-sub').text((st.published || 0) + ' đã công bố điểm');
    },

    getFilteredStaffRecords: function () {
      const q = this.searchQuery;
      const f = this.statusFilter;
      return (this.records || []).filter(function (r) {
        if (f !== 'all' && r.eligibility !== f) return false;
        if (q) {
          const hay = [r.project_code, r.project_name, r.students_text, r.lecturer_text, r.term_label].join(' ').toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
    },

    renderStaffTable: function () {
      const self = this;
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      const isAdmin = app && typeof app.isAdmin === 'function' && app.isAdmin();
      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const baseList = self.getFilteredStaffRecords();
      const fProj = Array.isArray(self.colFilters.elig_project) ? self.colFilters.elig_project : [];
      const fLec = Array.isArray(self.colFilters.elig_gvhd) ? self.colFilters.elig_gvhd : [];
      const fSub = Array.isArray(self.colFilters.elig_sub) ? self.colFilters.elig_sub : [];
      const fSt = Array.isArray(self.colFilters.elig_status) ? self.colFilters.elig_status : [];

      let list = baseList.filter(function (r) {
        if (fProj.length > 0 && fProj.indexOf(String((r.project_code || '') + ' — ' + (r.project_name || ''))) === -1) return false;
        if (fLec.length > 0 && fLec.indexOf(String(r.lecturer_text || 'Chưa phân công')) === -1) return false;
        if (fSub.length > 0) {
          const sk = r.has_submission ? 'submitted' : 'not_submitted';
          if (fSub.indexOf(sk) === -1) return false;
        }
        if (fSt.length > 0 && fSt.indexOf(String(r.eligibility || 'not_submitted')) === -1) return false;
        return true;
      });
      if (self.eligSortField && app && typeof app.sortItems === 'function') {
        list = app.sortItems(list, self.eligSortField, self.eligSortDir, function (r, key) {
          if (key === 'project') return (r.project_code || '') + ' ' + (r.project_name || '');
          if (key === 'student') return app.viNameSortKey(r.students_text || '');
          if (key === 'submitted') return r.submitted_at || 0;
          if (key === 'eligibility') {
            const ord = { pending: 1, needs_revision: 2, eligible: 3, not_eligible: 4, not_submitted: 5 };
            return ord[r.eligibility] || 9;
          }
          return '';
        });
      }
      const $wrap = self.$('#def-table-container');

      if (!list.length) {
        $wrap.html(
          '<div class="v3-empty-state v3-p-24">' +
            '<i class="fa-regular fa-folder-open empty-icon v3-text-28"></i>' +
            '<div class="empty-title">Không có hồ sơ bảo vệ phù hợp bộ lọc</div>' +
            '<div class="empty-desc">Thử đổi trạng thái lọc hoặc kiểm tra lại Đợt ĐATN đang chọn ở sidebar.</div>' +
            ((fProj.length || fLec.length || fSub.length || fSt.length)
              ? '<div class="v3-mt-10"><button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-def-clear-col-filters"><i class="fa-solid fa-rotate-left"></i> Xóa bộ lọc cột</button></div>'
              : '') +
          '</div>'
        );
        $wrap.find('.btn-def-clear-col-filters').on('click', function () {
          self.colFilters.elig_project = []; self.colFilters.elig_gvhd = []; self.colFilters.elig_sub = []; self.colFilters.elig_status = [];
          self.statusFilter = 'all'; self.eligPage = 1;
          self.renderStaffTable();
        });
        return;
      }

      const pg = app && typeof app.paginateList === 'function'
        ? app.paginateList(list, self.eligPage, self.eligPageSize)
        : { items: list, total: list.length, page: 1, pageSize: list.length || 10, totalPages: 1, startIdx: 0 };
      self.eligPage = pg.page;

      const rowsHtml = pg.items.map(function (r, idx) {
        const meta = STATUS_META[r.eligibility] || STATUS_META.not_submitted;
        const myRoles = r.my_defense_roles || [];
        const canReviewElig = isAdmin || myRoles.indexOf('gvhd') !== -1;
        const btnLabel = r.eligibility === 'pending' ? 'Xét duyệt' : (r.has_submission ? 'Xem / Đổi KQ' : 'Chưa nộp');
        const btnCls = r.eligibility === 'pending' ? 'v3-btn-primary' : 'v3-btn-outline';
        const noteHtml = r.eligibility_note
          ? '<div class="v3-text-11 v3-text-muted v3-mt-4"><i class="fa-regular fa-comment-dots"></i> ' + escHtml(r.eligibility_note) + '</div>'
          : '';
        const actionHtml = canReviewElig
          ? '<button type="button" class="v3-btn ' + btnCls + ' v3-btn-sm btn-def-open-review" data-pid="' + escHtml(r.project_id) + '"' + (r.has_submission ? '' : ' disabled') + '>' + btnLabel + '</button>'
          : '<span class="v3-badge v3-badge-purple" title="Chỉ GVHD hoặc Quản trị viên mới xét điều kiện bảo vệ">Vai trò PB / HĐ</span>';
        return (
          '<tr>' +
            '<td>' + (pg.startIdx + idx + 1) + '</td>' +
            '<td>' +
              '<div class="v3-title-12">' + escHtml(r.project_code) + ' — ' + escHtml(r.project_name) + '</div>' +
              '<div class="v3-text-11 v3-text-muted">' + escHtml(r.term_label) + '</div>' +
            '</td>' +
            '<td>' +
              '<div class="v3-text-12">' + escHtml(r.students_text) + '</div>' +
              '<div class="v3-text-11 v3-text-muted">GVHD: ' + escHtml(r.lecturer_text) + '</div>' +
            '</td>' +
            '<td>' + renderAttachmentLinksHtml(r) +
              (r.submitted_at ? ('<div class="v3-text-11 v3-text-muted v3-mt-4">Nộp lúc: ' + escHtml(formatTs(r.submitted_at)) + '</div>') : '') +
            '</td>' +
            '<td>' +
              '<span class="v3-badge ' + meta.badgeCls + '"><i class="' + meta.icon + '"></i> ' + meta.label + '</span>' +
              noteHtml +
            '</td>' +
            '<td>' + actionHtml + '</td>' +
          '</tr>'
        );
      }).join('');

      const eligProjOpts = app && app.buildDistinctFilterOptions
        ? app.buildDistinctFilterOptions(baseList, function (r) { return (r.project_code || '') + ' — ' + (r.project_name || ''); }, 'Đề tài')
        : [];
      const eligGvhdOpts = app && app.buildDistinctFilterOptions
        ? app.buildDistinctFilterOptions(baseList, function (r) { return r.lecturer_text || ''; }, 'Chưa phân công')
        : [];
      const eligSubOpts = [
        { value: 'submitted', label: 'Đã nộp hồ sơ', count: baseList.filter(function (r) { return !!r.has_submission; }).length },
        { value: 'not_submitted', label: 'Chưa nộp', count: baseList.filter(function (r) { return !r.has_submission; }).length }
      ];
      const eligStatusOpts = [
        { value: 'eligible', label: 'Đủ điều kiện bảo vệ', dotCls: 'is-green' },
        { value: 'pending', label: 'Chờ GVHD xét duyệt', dotCls: 'is-yellow' },
        { value: 'needs_revision', label: 'Yêu cầu bổ sung', dotCls: 'is-yellow' },
        { value: 'not_eligible', label: 'Chưa đủ điều kiện', dotCls: 'is-red' },
        { value: 'not_submitted', label: 'Chưa nộp hồ sơ', dotCls: 'is-gray' }
      ];

      $wrap.html(
        '<div class="v3-table-responsive">' +
          '<table class="v3-table v3-tbl-fixed v3-tbl-def-elig">' +
            '<thead><tr>' +
              '<th>#</th>' +
              app.renderAntTh({ label: 'Đề tài ĐATN', sortKey: 'project', activeField: self.eligSortField, activeDir: self.eligSortDir, filterKey: 'elig_project', filterOptions: eligProjOpts, activeFilters: fProj }) +
              app.renderAntTh({ label: 'Sinh viên & GVHD', sortKey: 'student', activeField: self.eligSortField, activeDir: self.eligSortDir, filterKey: 'elig_gvhd', filterOptions: eligGvhdOpts, activeFilters: fLec }) +
              app.renderAntTh({ label: 'Hồ sơ Cuối kỳ Đã nộp', sortKey: 'submitted', activeField: self.eligSortField, activeDir: self.eligSortDir, filterKey: 'elig_sub', filterOptions: eligSubOpts, activeFilters: fSub }) +
              app.renderAntTh({ label: 'Điều kiện Bảo vệ', sortKey: 'eligibility', activeField: self.eligSortField, activeDir: self.eligSortDir, filterKey: 'elig_status', filterOptions: eligStatusOpts, activeFilters: fSt }) +
              '<th>Thao tác</th>' +
            '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div id="def-elig-pagination-footer"></div>'
      );
      if (app && typeof app.bindAntTable === 'function') {
        app.bindAntTable($wrap, {
          state: self,
          sortFieldKey: 'eligSortField',
          sortDirKey: 'eligSortDir',
          filtersKey: 'colFilters',
          pageKey: 'eligPage',
          onChange: function (meta) {
            if (meta && meta.type === 'filter' && meta.key === 'elig_status') {
              const vals = Array.isArray(meta.values) ? meta.values : [];
              self.statusFilter = vals.length === 1 ? vals[0] : 'all';
            }
            self.renderStaffTable();
          }
        });
      }
      if (app && typeof app.renderPaginationFooter === 'function') {
        app.renderPaginationFooter($wrap.find('#def-elig-pagination-footer'), {
          total: pg.total,
          page: pg.page,
          pageSize: pg.pageSize,
          totalPages: pg.totalPages,
          itemLabel: 'hồ sơ',
          onPageChange: function (nextPage) {
            self.eligPage = nextPage;
            self.renderStaffTable();
          },
          onPageSizeChange: function (nextSize) {
            self.eligPageSize = nextSize;
            self.eligPage = 1;
            self.renderStaffTable();
          }
        });
      }
    },

    renderCouncilsTab: function () {
      const self = this;
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      const isAdmin = app && typeof app.isAdmin === 'function' && app.isAdmin();

      const $cWrap = self.$('#def-councils-list');
      if (!self.councils.length) {
        $cWrap.html('<div class="v3-text-12 v3-text-muted">Chưa có Hội đồng bảo vệ nào trong Đợt này.</div>');
      } else {
        $cWrap.html('<div class="v3-def-councils-grid">' + self.councils.map(function (c) {
          const slotsHtml = (c.slots || []).map(function (s) {
            return '<div class="v3-def-slot-item"><span><strong>' + escHtml(s.start_time + '–' + s.end_time) + '</strong> • ' + escHtml(s.project_code) + ' (' + escHtml(s.students_text) + ')</span></div>';
          }).join('') || '<div class="v3-text-11 v3-text-muted">Chưa xếp đề tài vào Hội đồng</div>';
          return (
            '<div class="v3-def-council-card">' +
              '<div class="v3-flex-between v3-mb-6">' +
                '<div><strong>' + escHtml(c.name) + '</strong> <span class="v3-badge v3-badge-purple">' + (c.slots || []).length + ' đề tài</span></div>' +
                (isAdmin ? (
                  '<div class="v3-flex v3-gap-4">' +
                    '<button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-def-edit-council" data-cid="' + escHtml(c.id) + '">Sửa</button>' +
                    '<button type="button" class="v3-btn v3-btn-outline-danger v3-btn-sm btn-def-del-council" data-cid="' + escHtml(c.id) + '"><i class="fa-regular fa-trash-can"></i></button>' +
                  '</div>'
                ) : '') +
              '</div>' +
              '<div class="v3-text-12 v3-text-muted v3-mb-6"><i class="fa-regular fa-calendar"></i> ' + escHtml(c.defense_date) + ' • ' + escHtml(c.start_time) + (c.room ? (' • Phòng ' + escHtml(c.room)) : '') + '</div>' +
              '<div class="v3-text-11 v3-mb-8">Chủ tịch: <strong>' + escHtml(c.chair_name || '—') + '</strong> • Thư ký: <strong>' + escHtml(c.secretary_name || '—') + '</strong></div>' +
              '<div class="v3-def-slots-list">' + slotsHtml + '</div>' +
            '</div>'
          );
        }).join('') + '</div>');
      }

      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const eligibleBase = (self.records || []).filter(function (r) { return r.eligibility === 'eligible'; });
      const fRevGvhd = Array.isArray(self.colFilters.rev_gvhd) ? self.colFilters.rev_gvhd : [];
      const fRevState = Array.isArray(self.colFilters.rev_state) ? self.colFilters.rev_state : [];
      const fRevCnc = Array.isArray(self.colFilters.rev_council) ? self.colFilters.rev_council : [];

      let eligibleRecs = eligibleBase.filter(function (r) {
        if (fRevGvhd.length > 0 && fRevGvhd.indexOf(String(r.lecturer_text || 'Chưa phân công')) === -1) return false;
        if (fRevState.length > 0 && fRevState.indexOf(r.reviewer_id ? 'assigned' : 'unassigned') === -1) return false;
        if (fRevCnc.length > 0 && fRevCnc.indexOf(r.council_name ? 'assigned' : 'unassigned') === -1) return false;
        return true;
      });
      if (self.revSortField && app && typeof app.sortItems === 'function') {
        eligibleRecs = app.sortItems(eligibleRecs, self.revSortField, self.revSortDir, function (r, key) {
          if (key === 'project') return (r.project_code || '') + ' ' + (r.project_name || '');
          if (key === 'gvhd') return app.viNameSortKey(r.lecturer_text || '');
          if (key === 'reviewer') return app.viNameSortKey(r.reviewer_name || '');
          if (key === 'council') return r.council_name || '';
          return '';
        });
      }
      const $rWrap = self.$('#def-reviewer-table-container');
      if (!eligibleRecs.length) {
        $rWrap.html(
          '<div class="v3-empty-state v3-p-24"><div class="empty-title">' +
          (eligibleBase.length ? 'Không có đề tài khớp bộ lọc cột' : 'Chưa có đề tài Đủ điều kiện bảo vệ') +
          '</div><div class="empty-desc">' +
          (eligibleBase.length ? 'Thử xóa bộ lọc cột để xem lại toàn bộ danh sách.' : 'GVHD cần xét Đủ điều kiện bảo vệ ở Tab 1 trước khi phân công GVPB &amp; xếp Hội đồng.') +
          '</div>' +
          ((fRevGvhd.length || fRevState.length || fRevCnc.length)
            ? '<div class="v3-mt-10"><button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-def-clear-rev-filters"><i class="fa-solid fa-rotate-left"></i> Xóa bộ lọc cột</button></div>'
            : '') +
          '</div>'
        );
        $rWrap.find('.btn-def-clear-rev-filters').on('click', function () {
          self.colFilters.rev_gvhd = []; self.colFilters.rev_state = []; self.colFilters.rev_council = [];
          self.revPage = 1; self.renderCouncilsTab();
        });
        return;
      }

      const pgRev = app && typeof app.paginateList === 'function'
        ? app.paginateList(eligibleRecs, self.revPage, self.revPageSize)
        : { items: eligibleRecs, total: eligibleRecs.length, page: 1, pageSize: eligibleRecs.length || 10, totalPages: 1, startIdx: 0 };
      self.revPage = pgRev.page;

      const rowsHtml = pgRev.items.map(function (r, idx) {
        const gvhdIds = r.lecturer_ids || [];
        let revCellHtml = '';
        if (isAdmin) {
          const opts = ['<option value="">-- Chọn GV Phản biện --</option>'].concat(
            (self.lecturers || []).filter(function (l) {
              return gvhdIds.indexOf(String(l.id)) === -1;
            }).map(function (l) {
              return '<option value="' + escHtml(l.id) + '"' + (String(l.id) === String(r.reviewer_id) ? ' selected' : '') + '>' + escHtml(l.name) + (l.code ? (' (' + escHtml(l.code) + ')') : '') + '</option>';
            })
          );
          revCellHtml = '<select class="v3-select def-reviewer-select" data-pid="' + escHtml(r.project_id) + '">' + opts.join('') + '</select>';
        } else {
          revCellHtml = escHtml(r.reviewer_name || 'Chưa phân công');
        }
        const councilTxt = r.council_name
          ? ('<div><strong>' + escHtml(r.council_name) + '</strong></div><div class="v3-text-11 v3-text-muted">' + escHtml(r.defense_date + ' • ' + r.defense_start + '–' + r.defense_end + (r.defense_room ? (' • P.' + r.defense_room) : '')) + '</div>')
          : '<span class="v3-text-12 v3-text-muted">Chưa xếp Hội đồng</span>';
        return (
          '<tr>' +
            '<td>' + (pgRev.startIdx + idx + 1) + '</td>' +
            '<td><div class="v3-title-12">' + escHtml(r.project_code) + ' — ' + escHtml(r.project_name) + '</div><div class="v3-text-11 v3-text-muted">SV: ' + escHtml(r.students_text) + '</div></td>' +
            '<td>' + escHtml(r.lecturer_text) + '</td>' +
            '<td>' + revCellHtml + '</td>' +
            '<td>' + councilTxt + '</td>' +
          '</tr>'
        );
      }).join('');

      const revGvhdOpts = app && app.buildDistinctFilterOptions
        ? app.buildDistinctFilterOptions(eligibleBase, function (r) { return r.lecturer_text || ''; }, 'Chưa phân công')
        : [];
      const revStateOpts = [
        { value: 'assigned', label: 'Đã phân công GVPB', dotCls: 'is-green', count: eligibleBase.filter(function (r) { return !!r.reviewer_id; }).length },
        { value: 'unassigned', label: 'Chưa phân công GVPB', dotCls: 'is-yellow', count: eligibleBase.filter(function (r) { return !r.reviewer_id; }).length }
      ];
      const revCncOpts = [
        { value: 'assigned', label: 'Đã xếp Hội đồng', dotCls: 'is-green', count: eligibleBase.filter(function (r) { return !!r.council_name; }).length },
        { value: 'unassigned', label: 'Chưa xếp Hội đồng', dotCls: 'is-gray', count: eligibleBase.filter(function (r) { return !r.council_name; }).length }
      ];

      $rWrap.html(
        '<div class="v3-table-responsive">' +
          '<table class="v3-table v3-tbl-fixed v3-tbl-def-rev">' +
            '<thead><tr>' +
              '<th>#</th>' +
              app.renderAntTh({ label: 'Đề tài Đủ ĐK', sortKey: 'project', activeField: self.revSortField, activeDir: self.revSortDir }) +
              app.renderAntTh({ label: 'GVHD', sortKey: 'gvhd', activeField: self.revSortField, activeDir: self.revSortDir, filterKey: 'rev_gvhd', filterOptions: revGvhdOpts, activeFilters: fRevGvhd }) +
              app.renderAntTh({ label: 'Giảng viên Phản biện', sortKey: 'reviewer', activeField: self.revSortField, activeDir: self.revSortDir, filterKey: 'rev_state', filterOptions: revStateOpts, activeFilters: fRevState }) +
              app.renderAntTh({ label: 'Hội đồng & Ca bảo vệ', sortKey: 'council', activeField: self.revSortField, activeDir: self.revSortDir, filterKey: 'rev_council', filterOptions: revCncOpts, activeFilters: fRevCnc }) +
            '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div id="def-rev-pagination-footer"></div>'
      );
      if (app && typeof app.bindAntTable === 'function') {
        app.bindAntTable($rWrap, {
          state: self,
          sortFieldKey: 'revSortField',
          sortDirKey: 'revSortDir',
          filtersKey: 'colFilters',
          pageKey: 'revPage',
          onChange: function () { self.renderCouncilsTab(); }
        });
      }
      if (app && typeof app.renderPaginationFooter === 'function') {
        app.renderPaginationFooter($rWrap.find('#def-rev-pagination-footer'), {
          total: pgRev.total,
          page: pgRev.page,
          pageSize: pgRev.pageSize,
          totalPages: pgRev.totalPages,
          itemLabel: 'đề tài',
          onPageChange: function (nextPage) {
            self.revPage = nextPage;
            self.renderCouncilsTab();
          },
          onPageSizeChange: function (nextSize) {
            self.revPageSize = nextSize;
            self.revPage = 1;
            self.renderCouncilsTab();
          }
        });
      }
    },

    renderGradingTab: function () {
      const self = this;
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      const isAdmin = app && typeof app.isAdmin === 'function' && app.isAdmin();
      const w = (self.config && self.config.weights) || { gvhd: 0.3, pb: 0.3, hd: 0.4 };
      self.$('#def-weights-pill').text('Mặc định mới: GVHD ' + Number((w.gvhd * 100).toFixed(2)) + '% • GVPB ' + Number((w.pb * 100).toFixed(2)) + '% • HĐ ' + Number((w.hd * 100).toFixed(2)) + '%');

      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const gradeBase = (self.records || []).filter(function (r) {
        return r.eligibility === 'eligible' || r.final_score !== null;
      });
      const fGrFinal = Array.isArray(self.colFilters.grade_final) ? self.colFilters.grade_final : [];
      const fGrStatus = Array.isArray(self.colFilters.grade_status) ? self.colFilters.grade_status : [];
      let gradeList = gradeBase.filter(function (r) {
        if (fGrFinal.length > 0) {
          const fk = r.has_discrepancy ? 'discrepancy' : (r.final_score !== null && r.final_score !== undefined ? 'done' : 'pending');
          if (fGrFinal.indexOf(fk) === -1) return false;
        }
        if (fGrStatus.length > 0) {
          const sk = r.scores_published ? 'published' : (r.scores_locked ? 'locked' : 'draft');
          if (fGrStatus.indexOf(sk) === -1) return false;
        }
        return true;
      });
      if (self.gradeSortField && app && typeof app.sortItems === 'function') {
        gradeList = app.sortItems(gradeList, self.gradeSortField, self.gradeSortDir, function (r, key) {
          if (key === 'project') return (r.project_code || '') + ' ' + (r.project_name || '');
          if (key === 'score_gvhd') return r.score_gvhd !== null && r.score_gvhd !== undefined ? Number(r.score_gvhd) : -1;
          if (key === 'score_pb') return r.score_pb !== null && r.score_pb !== undefined ? Number(r.score_pb) : -1;
          if (key === 'score_hd') return r.score_hd !== null && r.score_hd !== undefined ? Number(r.score_hd) : -1;
          if (key === 'final_score') return r.final_score !== null && r.final_score !== undefined ? Number(r.final_score) : -1;
          if (key === 'status') return r.scores_published ? 1 : (r.scores_locked ? 2 : 3);
          return '';
        });
      }
      const $wrap = self.$('#def-grading-table-container');
      if (!gradeList.length) {
        $wrap.html(
          '<div class="v3-empty-state v3-p-24"><div class="empty-title">' +
          (gradeBase.length ? 'Không có đề tài khớp bộ lọc cột' : 'Chưa có đề tài sẵn sàng chấm điểm') +
          '</div><div class="empty-desc">' +
          (gradeBase.length ? 'Thử bỏ bộ lọc cột để hiển thị lại toàn bộ bảng điểm.' : 'Đề tài cần đạt Đủ điều kiện bảo vệ để vào bảng chấm điểm Rubric OBE.') +
          '</div>' +
          ((fGrFinal.length || fGrStatus.length)
            ? '<div class="v3-mt-10"><button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-def-clear-grade-filters"><i class="fa-solid fa-rotate-left"></i> Xóa bộ lọc cột</button></div>'
            : '') +
          '</div>'
        );
        $wrap.find('.btn-def-clear-grade-filters').on('click', function () {
          self.colFilters.grade_final = []; self.colFilters.grade_status = [];
          self.gradePage = 1; self.renderGradingTab();
        });
        return;
      }

      const fmtScoreCell = function (val, enteredFlag) {
        if (val !== null && val !== undefined && val !== '') return '<strong>' + val + '</strong>';
        if (enteredFlag) return '<span class="v3-text-11 v3-text-muted" title="Điểm kín trước khi công bố"><i class="fa-solid fa-lock"></i> Điểm kín</span>';
        return '<span class="v3-text-muted">—</span>';
      };

      const pgGrade = app && typeof app.paginateList === 'function'
        ? app.paginateList(gradeList, self.gradePage, self.gradePageSize)
        : { items: gradeList, total: gradeList.length, page: 1, pageSize: gradeList.length || 10, totalPages: 1, startIdx: 0 };
      self.gradePage = pgGrade.page;

      const rowsHtml = pgGrade.items.map(function (r, idx) {
        const myRoles = r.my_defense_roles || [];
        const gradeBtns = [];
        if (!r.scores_locked) {
          if (myRoles.indexOf('gvhd') !== -1) gradeBtns.push('<button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-def-open-grade" data-pid="' + escHtml(r.project_id) + '" data-slot="gvhd">Chấm GVHD</button>');
          if (myRoles.indexOf('pb') !== -1) gradeBtns.push('<button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-def-open-grade" data-pid="' + escHtml(r.project_id) + '" data-slot="pb">Chấm GVPB</button>');
          if (myRoles.indexOf('hd') !== -1) gradeBtns.push('<button type="button" class="v3-btn v3-btn-primary v3-btn-sm btn-def-open-grade" data-pid="' + escHtml(r.project_id) + '" data-slot="hd">Phiếu chấm của tôi</button>');
        }
        const warnHtml = r.has_discrepancy
          ? '<div><span class="v3-badge v3-badge-danger"><i class="fa-solid fa-triangle-exclamation"></i> Lệch ' + r.score_spread + 'đ</span></div>'
          : '';
        const statusHtml = r.scores_published
          ? '<span class="v3-badge v3-badge-success"><i class="fa-solid fa-lock"></i> Đã công bố</span>'
          : (r.scores_locked ? '<span class="v3-badge v3-badge-warning">Đã khóa</span>' : '<span class="v3-badge v3-badge-gray">Chờ công bố</span>');
        const pdfRowBtn = '<button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-def-export-row-pdf" data-pid="' + escHtml(r.project_id) + '" title="Xuất Biên bản / Phiếu điểm PDF đề tài này"><i class="fa-solid fa-file-pdf v3-text-danger"></i> PDF</button>';
        const actionsCell = gradeBtns.concat([pdfRowBtn]).join('');
        const memberRows = (r.hd_members || []).map(function (m) {
          const own = r.my_hd_grade && r.my_hd_grade.grader_id === m.grader_id;
          return '<div class="v3-text-11 v3-mt-6">' + escHtml(m.grader_name) + (own ? ' (Tôi)' : '') + ': ' +
            (m.score !== undefined && m.score !== null ? ('<strong>' + escHtml(m.score) + '</strong>') : (m.submitted ? 'Đã chấm • Điểm kín' : 'Chưa chấm')) + '</div>';
        }).join('');
        const hdCell = fmtScoreCell(r.score_hd, r.hd_entered) +
          '<div class="v3-text-11 v3-mt-6">Đã chấm ' + (r.hd_submitted_count || 0) + '/' + (r.hd_required_count || 0) + ' thành viên</div>' +
          (r.legacy_hd_grade ? '<div class="v3-text-11 v3-text-muted">Có điểm chung cũ được lưu lịch sử</div>' : '') +
          (r.hd_has_discrepancy ? '<div class="v3-text-11 v3-text-danger">Lệch giữa thành viên: ' + r.hd_score_spread + 'đ</div>' : '') +
          (memberRows ? '<details class="v3-mt-6"><summary class="v3-text-11">Phiếu thành viên</summary>' + memberRows + '</details>' : '');
        const checked = self.selectedScorePids[String(r.project_id)] ? ' checked' : '';
        const savedWeights = r.grading_config && r.grading_config.weights;
        const rubricInfo = r.grading_config_version
          ? r.grading_config_version + (savedWeights ? (' • GVHD/PB/HĐ: ' + ['gvhd', 'pb', 'hd'].map(function (slot) { return Number((savedWeights[slot] * 100).toFixed(2)) + '%'; }).join(' / ')) : '')
          : (r.grading_config_status === 'legacy_missing' ? 'Chưa lưu Rubric gốc' : 'Rubric sẽ được lưu khi chấm lần đầu');
        const pendingSlots = r.grading_config_pending_slots || [];
        return (
          '<tr>' +
            (isAdmin ? '<td><input type="checkbox" class="chk-def-score-row" data-pid="' + escHtml(r.project_id) + '"' + checked + '></td>' : '<td>' + (pgGrade.startIdx + idx + 1) + '</td>') +
            '<td><div class="v3-title-12">' + escHtml(r.project_code) + ' — ' + escHtml(r.project_name) + '</div><div class="v3-text-11 v3-text-muted">' + escHtml(r.students_text) + '</div><div class="v3-text-11 v3-text-muted v3-mt-6">' + escHtml(rubricInfo) + '</div>' + (pendingSlots.length ? '<div class="v3-text-11 v3-text-danger">Cần chấm lại theo Rubric đã lưu: ' + escHtml(pendingSlots.join(', ')) + '</div>' : '') + '</td>' +
            '<td>' + fmtScoreCell(r.score_gvhd, r.gvhd_entered) + '</td>' +
            '<td>' + fmtScoreCell(r.score_pb, r.pb_entered) + '</td>' +
            '<td>' + hdCell + '</td>' +
            '<td><strong>' + (r.final_score !== null && r.final_score !== undefined ? r.final_score : '—') + '</strong>' + (r.grade_letter ? ('<div class="v3-text-11 v3-text-success">' + escHtml(r.grade_letter) + '</div>') : '') + warnHtml + '</td>' +
            '<td>' + statusHtml + '</td>' +
            '<td><div class="v3-flex v3-gap-4 v3-flex-wrap">' + actionsCell + '</div></td>' +
          '</tr>'
        );
      }).join('');

      const gradeFinalOpts = [
        { value: 'done', label: 'Đã có điểm tổng kết', dotCls: 'is-green', count: gradeBase.filter(function (r) { return !r.has_discrepancy && r.final_score !== null && r.final_score !== undefined; }).length },
        { value: 'discrepancy', label: 'Cảnh báo lệch điểm', dotCls: 'is-red', count: gradeBase.filter(function (r) { return !!r.has_discrepancy; }).length },
        { value: 'pending', label: 'Chưa đủ điểm', dotCls: 'is-gray', count: gradeBase.filter(function (r) { return !r.has_discrepancy && (r.final_score === null || r.final_score === undefined); }).length }
      ];
      const gradeStatusOpts = [
        { value: 'published', label: 'Đã công bố', dotCls: 'is-green', count: gradeBase.filter(function (r) { return !!r.scores_published; }).length },
        { value: 'locked', label: 'Đã khóa', dotCls: 'is-yellow', count: gradeBase.filter(function (r) { return !r.scores_published && !!r.scores_locked; }).length },
        { value: 'draft', label: 'Chờ công bố', dotCls: 'is-gray', count: gradeBase.filter(function (r) { return !r.scores_published && !r.scores_locked; }).length }
      ];

      $wrap.html(
        '<div class="v3-table-responsive">' +
          '<table class="v3-table v3-tbl-fixed v3-tbl-def-grade">' +
            '<thead><tr>' +
              (isAdmin ? '<th><input type="checkbox" id="chk-def-score-all"></th>' : '<th>#</th>') +
              app.renderAntTh({ label: 'Đề tài & SV', sortKey: 'project', activeField: self.gradeSortField, activeDir: self.gradeSortDir }) +
              app.renderAntTh({ label: 'GVHD', sortKey: 'score_gvhd', activeField: self.gradeSortField, activeDir: self.gradeSortDir }) +
              app.renderAntTh({ label: 'GVPB', sortKey: 'score_pb', activeField: self.gradeSortField, activeDir: self.gradeSortDir }) +
              app.renderAntTh({ label: 'Hội đồng', sortKey: 'score_hd', activeField: self.gradeSortField, activeDir: self.gradeSortDir }) +
              app.renderAntTh({ label: 'Tổng kết', sortKey: 'final_score', activeField: self.gradeSortField, activeDir: self.gradeSortDir, filterKey: 'grade_final', filterOptions: gradeFinalOpts, activeFilters: fGrFinal }) +
              app.renderAntTh({ label: 'Trạng thái', sortKey: 'status', activeField: self.gradeSortField, activeDir: self.gradeSortDir, filterKey: 'grade_status', filterOptions: gradeStatusOpts, activeFilters: fGrStatus }) +
              '<th>Chấm Rubric</th>' +
            '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div id="def-grade-pagination-footer"></div>'
      );
      if (app && typeof app.bindAntTable === 'function') {
        app.bindAntTable($wrap, {
          state: self,
          sortFieldKey: 'gradeSortField',
          sortDirKey: 'gradeSortDir',
          filtersKey: 'colFilters',
          pageKey: 'gradePage',
          onChange: function () { self.renderGradingTab(); }
        });
      }
      if (isAdmin) {
        const allCheckedOnPage = pgGrade.items.length > 0 && pgGrade.items.every(function (r) {
          return !!self.selectedScorePids[String(r.project_id)];
        });
        $wrap.find('#chk-def-score-all').prop('checked', allCheckedOnPage);
      }
      if (app && typeof app.renderPaginationFooter === 'function') {
        app.renderPaginationFooter($wrap.find('#def-grade-pagination-footer'), {
          total: pgGrade.total,
          page: pgGrade.page,
          pageSize: pgGrade.pageSize,
          totalPages: pgGrade.totalPages,
          itemLabel: 'đề tài',
          onPageChange: function (nextPage) {
            self.gradePage = nextPage;
            self.renderGradingTab();
          },
          onPageSizeChange: function (nextSize) {
            self.gradePageSize = nextSize;
            self.gradePage = 1;
            self.renderGradingTab();
          }
        });
      }
    },

    onReviewerChange: function (e) {
      const self = this;
      const $sel = $(e.currentTarget);
      const pid = $sel.attr('data-pid');
      const revId = $sel.val() || '';
      const app = window.gonrinApp ? window.gonrinApp() : window.App;

      $.ajax({
        url: '/api/v1/datn/defense/assign-reviewer',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ project_id: pid, reviewer_id: revId })
      }).done(function (res) {
        if (res && res.error_code === 0) {
          if (app && app.showToast) app.showToast(res.message);
          self.loadRecords();
        } else {
          if (app && app.showToast) app.showToast((res && res.error_message) || 'Không phân công được GVPB.');
          self.renderCouncilsTab();
        }
      }).fail(function (xhr) {
        const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Lỗi phân công GVPB.';
        if (app && app.showToast) app.showToast(msg);
        self.renderCouncilsTab();
      });
    },

    openCouncilModal: function (existing) {
      const self = this;
      self.editingCouncilId = existing ? String(existing.id) : '';
      self.$('#def-council-modal-title').text(existing ? ('Chỉnh sửa ' + existing.name) : 'Lập Hội đồng Bảo vệ Mới');
      const c = existing || {
        name: 'Hội đồng Bảo vệ ' + (self.councils.length + 1),
        defense_date: new Date().toISOString().slice(0, 10),
        start_time: '08:00',
        slot_minutes: 30,
        room: 'P.301',
        chair_id: '',
        secretary_id: '',
        member_ids: [],
        slots: []
      };
      const assignedPids = (c.slots || []).map(function (s) { return String(s.project_id); });
      const lecOpts = function (selId, blankLbl) {
        return '<option value="">' + blankLbl + '</option>' + (self.lecturers || []).map(function (l) {
          return '<option value="' + escHtml(l.id) + '"' + (String(l.id) === String(selId) ? ' selected' : '') + '>' + escHtml(l.name) + '</option>';
        }).join('');
      };
      const eligibleRecs = (self.records || []).filter(function (r) { return r.eligibility === 'eligible'; });
      const projChks = eligibleRecs.map(function (r) {
        const isChecked = assignedPids.indexOf(String(r.project_id)) !== -1;
        const otherCouncil = (r.council_id && String(r.council_id) !== self.editingCouncilId) ? (' (' + escHtml(r.council_name) + ')') : '';
        return '<label class="v3-def-chk-row"><input type="checkbox" class="chk-def-council-proj" value="' + escHtml(r.project_id) + '"' + (isChecked ? ' checked' : '') + '> <span><strong>' + escHtml(r.project_code) + '</strong> — ' + escHtml(r.project_name) + ' <span class="v3-text-muted">(' + escHtml(r.students_text) + ')' + otherCouncil + '</span></span></label>';
      }).join('') || '<div class="v3-text-12 v3-text-muted">Chưa có đề tài nào Đủ điều kiện bảo vệ.</div>';

      self.$('#def-council-modal-body').html(
        '<div class="v3-def-form-grid">' +
          '<div class="form-group"><label>Tên Hội đồng *</label><input type="text" class="v3-input" id="def-c-name" value="' + escHtml(c.name) + '"></div>' +
          '<div class="form-group"><label>Phòng bảo vệ</label><input type="text" class="v3-input" id="def-c-room" value="' + escHtml(c.room || '') + '"></div>' +
          '<div class="form-group"><label>Ngày bảo vệ *</label><input type="date" class="v3-input" id="def-c-date" value="' + escHtml(c.defense_date) + '"></div>' +
          '<div class="v3-def-form-grid">' +
            '<div class="form-group"><label for="def-c-start">Giờ bắt đầu (24h)</label><input type="time" class="v3-input" id="def-c-start" lang="vi" step="60" required value="' + escHtml(c.start_time || '08:00') + '"></div>' +
            '<div class="form-group"><label>Phút / ca</label><input type="number" class="v3-input" id="def-c-slotmin" min="10" max="120" value="' + (c.slot_minutes || 30) + '"></div>' +
          '</div>' +
          '<div class="form-group"><label>Chủ tịch Hội đồng</label><select class="v3-select v3-w-full" id="def-c-chair" data-searchable="true" data-search-placeholder="Tìm tên giảng viên...">' + lecOpts(c.chair_id, '-- Chọn Chủ tịch --') + '</select></div>' +
          '<div class="form-group"><label>Thư ký Hội đồng</label><select class="v3-select v3-w-full" id="def-c-sec" data-searchable="true" data-search-placeholder="Tìm tên giảng viên...">' + lecOpts(c.secretary_id, '-- Chọn Thư ký --') + '</select></div>' +
        '</div>' +
        '<div class="v3-mt-10"><div class="v3-def-field-title">Chọn Đề tài đủ điều kiện vào Hội đồng (tự chia ca)</div><div class="v3-def-proj-picklist">' + projChks + '</div></div>'
      );
      self.$('#def-council-modal').removeClass('v3-hidden');
    },

    onEditCouncilClick: function (e) {
      const cid = String($(e.currentTarget).attr('data-cid') || '');
      const found = (this.councils || []).find(function (x) { return String(x.id) === cid; });
      if (found) this.openCouncilModal(found);
    },

    onDeleteCouncilClick: function (e) {
      const self = this;
      const cid = String($(e.currentTarget).attr('data-cid') || '');
      if (!cid || !window.confirm('Xóa Hội đồng bảo vệ này khỏi Lịch?')) return;
      $.ajax({ url: '/api/v1/datn/councils/' + encodeURIComponent(cid), type: 'DELETE' }).done(function () {
        self.loadRecords();
      });
    },

    closeCouncilModal: function () {
      this.editingCouncilId = '';
      this.$('#def-council-modal').addClass('v3-hidden');
    },

    saveCouncilModal: function () {
      const self = this;
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      const startInput = self.$('#def-c-start')[0];
      if (!startInput.reportValidity()) return;
      const projIds = [];
      self.$('.chk-def-council-proj:checked').each(function () {
        projIds.push($(this).val());
      });
      const payload = {
        name: String(self.$('#def-c-name').val() || '').trim(),
        room: String(self.$('#def-c-room').val() || '').trim(),
        defense_date: String(self.$('#def-c-date').val() || '').trim(),
        start_time: startInput.value,
        slot_minutes: parseInt(self.$('#def-c-slotmin').val(), 10) || 30,
        chair_id: self.$('#def-c-chair').val() || '',
        secretary_id: self.$('#def-c-sec').val() || '',
        term_id: (self.activeTerm && self.activeTerm.id) ? String(self.activeTerm.id) : '',
        project_ids: projIds
      };
      const isEdit = !!self.editingCouncilId;
      $.ajax({
        url: isEdit ? ('/api/v1/datn/councils/' + encodeURIComponent(self.editingCouncilId)) : '/api/v1/datn/councils',
        type: isEdit ? 'PUT' : 'POST',
        contentType: 'application/json',
        data: JSON.stringify(payload)
      }).done(function (res) {
        if (res && res.error_code === 0) {
          if (app && app.showToast) app.showToast(res.message);
          self.closeCouncilModal();
          self.loadRecords();
        } else {
          if (app && app.showToast) app.showToast((res && res.error_message) || 'Lỗi lưu Hội đồng.');
        }
      }).fail(function (xhr) {
        const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu Hội đồng.';
        if (app && app.showToast) app.showToast(msg);
      });
    },

    onOpenGradeModal: function (e) {
      const self = this;
      const pid = String($(e.currentTarget).attr('data-pid') || '');
      const slot = String($(e.currentTarget).attr('data-slot') || 'gvhd');
      const rec = (self.records || []).find(function (r) { return String(r.project_id) === pid; });
      if (!rec) return;

      self.activeGradePid = pid;
      self.activeGradeSlot = slot;
      const roleTitle = { gvhd: 'GV Hướng dẫn', pb: 'GV Phản biện', hd: 'Phiếu Hội đồng của tôi' }[slot] || slot;
      const ownGrade = slot === 'hd' ? (rec.my_hd_grade || {}) : null;
      const needsRegrade = rec.grading_config_status === 'legacy_missing' || (rec.grading_config_pending_slots || []).indexOf(slot) !== -1;
      const existingRubric = needsRegrade ? {} : (ownGrade ? (ownGrade.criteria_scores || {}) : (rec['rubric_' + slot] || {}));
      const existingComment = ownGrade ? (ownGrade.comment || '') : (rec['comment_' + slot] || '');
      const existingScore = needsRegrade ? null : (ownGrade ? ownGrade.score : rec['score_' + slot]);
      const criteria = ((ownGrade && ownGrade.rubric_config) || rec.grading_config || self.config || {}).rubric_criteria || [];
      self.activeGradeCriteria = criteria;
      self.activeGradeVersion = rec.grading_config_version || self.configVersion || '';

      self.$('#def-grade-modal-title').text('Chấm điểm ' + roleTitle + ' — ' + rec.project_code);
      self.$('#def-grade-modal-sub').text(rec.project_name + ' • SV: ' + rec.students_text + ' • Rubric: ' + (self.activeGradeVersion || 'Sẽ lưu khi chấm'));

      const critRows = criteria.map(function (c) {
        const v = (existingRubric[c.id] !== undefined && existingRubric[c.id] !== null) ? existingRubric[c.id] : (existingScore !== null && existingScore !== undefined ? existingScore : '');
        return (
          '<tr>' +
            '<td><strong>' + escHtml(c.clo) + '</strong></td>' +
            '<td>' + escHtml(c.name) + '</td>' +
            '<td>' + Number(((c.weight || 0) * 100).toFixed(2)) + '%</td>' +
            '<td><input type="number" step="0.25" min="0" max="10" class="v3-input def-rubric-score-input" data-cid="' + escHtml(c.id) + '" data-w="' + c.weight + '" value="' + escHtml(v) + '" placeholder="0–10"></td>' +
          '</tr>'
        );
      }).join('');

      self.$('#def-grade-modal-body').html(
        (rec.grading_config_status === 'legacy_missing' ? '<p class="v3-text-danger v3-text-12">Bảng điểm cũ chưa lưu Rubric gốc. Lưu phiếu sẽ bắt đầu phiên bản hiện tại; các vai trò có điểm cũ cần chấm lại để thống nhất Rubric. Điểm cũ được giữ trong lịch sử.</p>' : '') +
        '<table class="v3-table v3-mb-12"><thead><tr><th>CLO</th><th>Tiêu chí đánh giá</th><th>Trọng số</th><th>Điểm (0–10)</th></tr></thead><tbody>' + critRows + '</tbody></table>' +
        '<div class="v3-flex-between v3-mb-12"><span>Điểm trung bình trọng số (' + roleTitle + '):</span><strong class="v3-text-primary" id="def-grade-preview-val">' + (existingScore !== null && existingScore !== undefined ? existingScore : '—') + '</strong></div>' +
        '<div><label class="v3-def-field-title">Nhận xét chấm điểm (' + roleTitle + ')</label><textarea class="v3-textarea" id="def-grade-comment" rows="2">' + escHtml(existingComment) + '</textarea></div>'
      );
      self.recalcGradePreview();
      self.$('#def-grade-modal').removeClass('v3-hidden');
    },

    recalcGradePreview: function () {
      let sum = 0;
      let wSum = 0;
      this.$('.def-rubric-score-input').each(function () {
        const val = $(this).val();
        const w = parseFloat($(this).attr('data-w')) || 0;
        if (val !== '' && !isNaN(Number(val))) {
          sum += Number(val) * w;
          wSum += w;
        }
      });
      this.$('#def-grade-preview-val').text(wSum > 0 ? (Math.round((sum / wSum) * 100) / 100) + ' / 10' : '—');
    },

    closeGradeModal: function () {
      this.activeGradePid = '';
      this.$('#def-grade-modal').addClass('v3-hidden');
    },

    saveGradeModal: function () {
      const self = this;
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      const critScores = {};
      self.$('.def-rubric-score-input').each(function () {
        const v = $(this).val();
        if (v !== '') critScores[$(this).attr('data-cid')] = Number(v);
      });
      if (self.activeGradeSlot === 'hd' && (self.activeGradeCriteria || []).some(function (cr) {
        return !Object.prototype.hasOwnProperty.call(critScores, cr.id) || !Number.isFinite(critScores[cr.id]) || critScores[cr.id] < 0 || critScores[cr.id] > 10;
      })) {
        if (app && app.showToast) app.showToast('Vui lòng chấm đầy đủ các tiêu chí Rubric từ 0 đến 10.');
        return;
      }
      $.ajax({
        url: '/api/v1/datn/defense/grade',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
          project_id: self.activeGradePid,
          role_slot: self.activeGradeSlot,
          rubric_version: self.activeGradeVersion,
          criteria_scores: critScores,
          comment: String(self.$('#def-grade-comment').val() || '').trim()
        })
      }).done(function (res) {
        if (res && res.error_code === 0) {
          if (app && app.showToast) app.showToast(res.message);
          self.closeGradeModal();
          self.loadRecords();
        } else {
          if (app && app.showToast) app.showToast((res && res.error_message) || 'Không thể lưu điểm.');
        }
      }).fail(function (xhr) {
        const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Lỗi lưu điểm.';
        if (app && app.showToast) app.showToast(msg);
        if (xhr.responseJSON && xhr.responseJSON.error_code === 'RUBRIC_CHANGED') {
          self.closeGradeModal();
          self.loadRecords();
        }
      });
    },

    onToggleScoreAll: function (e) {
      const self = this;
      const checked = $(e.currentTarget).is(':checked');
      if (!self.selectedScorePids) self.selectedScorePids = {};
      self.$('.chk-def-score-row').each(function () {
        const pid = String($(this).attr('data-pid') || '');
        $(this).prop('checked', checked);
        if (!pid) return;
        if (checked) self.selectedScorePids[pid] = true;
        else delete self.selectedScorePids[pid];
      });
    },

    onToggleScoreRow: function (e) {
      const pid = String($(e.currentTarget).attr('data-pid') || '');
      if ($(e.currentTarget).is(':checked')) this.selectedScorePids[pid] = true;
      else delete this.selectedScorePids[pid];
      const $rows = this.$('.chk-def-score-row');
      const allCheckedOnPage = $rows.length > 0 && $rows.toArray().every(function (el) { return el.checked; });
      this.$('#chk-def-score-all').prop('checked', allCheckedOnPage);
    },

    publishSelectedScores: function (published, locked) {
      const self = this;
      const pids = Object.keys(self.selectedScorePids || {});
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      if (!pids.length) {
        if (app && app.showToast) app.showToast('Vui lòng tích chọn ít nhất 1 đề tài trong bảng điểm.');
        return;
      }
      const reason = !locked ? window.prompt('Lý do mở khóa bảng điểm (bắt buộc):') : '';
      if (!locked && !String(reason || '').trim()) return;
      $.ajax({
        url: '/api/v1/datn/defense/publish',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ project_ids: pids, scores_published: published, scores_locked: locked, reason: reason || '' })
      }).done(function (res) {
        if (res && res.error_code === 0) {
          if (app && app.showToast) app.showToast(res.message);
          self.selectedScorePids = {};
          self.loadRecords();
        }
      }).fail(function (xhr) {
        if (app && app.showToast) app.showToast((xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể cập nhật trạng thái bảng điểm.');
      });
    },

    onExportScores: function () {
      const tid = (this.activeTerm && this.activeTerm.id) ? ('?term_id=' + encodeURIComponent(this.activeTerm.id)) : '';
      window.location.href = '/api/v1/datn/defense/export-scores' + tid;
    },

    onExportPdf: function () {
      const tid = (this.activeTerm && this.activeTerm.id) ? ('?term_id=' + encodeURIComponent(this.activeTerm.id)) : '';
      window.location.href = '/api/v1/datn/defense/export-pdf' + tid;
    },

    onExportRowPdf: function (e) {
      const pid = String($(e.currentTarget).attr('data-pid') || '');
      if (!pid) return;
      const params = ['project_id=' + encodeURIComponent(pid)];
      if (this.activeTerm && this.activeTerm.id) params.push('term_id=' + encodeURIComponent(this.activeTerm.id));
      window.location.href = '/api/v1/datn/defense/export-pdf?' + params.join('&');
    },

    onOpenReviewModal: function (e) {
      const pid = String($(e.currentTarget).attr('data-pid') || '');
      const rec = (this.records || []).find(function (it) { return String(it.project_id) === pid; });
      if (!rec) return;
      this.activeReviewPid = pid;
      const meta = STATUS_META[rec.eligibility] || STATUS_META.not_submitted;

      this.$('#def-modal-title').text(rec.project_code + ' — ' + rec.project_name);
      this.$('#def-modal-subtitle').text('SV: ' + rec.students_text + ' • GVHD: ' + rec.lecturer_text);
      this.$('#def-modal-body').html(
        '<div class="v3-mb-12"><span class="v3-badge ' + meta.badgeCls + '"><i class="' + meta.icon + '"></i> ' + meta.label + '</span></div>' +
        '<div class="v3-def-field-card v3-mb-12">' +
          '<div class="v3-def-field-title">Tài liệu Sinh viên đã nộp</div>' +
          renderAttachmentLinksHtml(rec) +
          (rec.student_note ? ('<div class="v3-text-12 v3-mt-8"><strong>Ghi chú SV:</strong> ' + escHtml(rec.student_note) + '</div>') : '') +
        '</div>' +
        '<div>' +
          '<label class="v3-def-field-title" for="def-modal-note">Nhận xét / Lý do xét điều kiện</label>' +
          '<textarea class="v3-textarea" id="def-modal-note" rows="3" placeholder="Ghi nhận xét cho sinh viên (bắt buộc nếu Yêu cầu bổ sung hoặc Không đủ ĐK)...">' + escHtml(rec.eligibility_note || '') + '</textarea>' +
        '</div>'
      );
      this.$('#btn-def-act-reopen').toggleClass('v3-hidden', rec.eligibility === 'pending');
      this.$('#def-review-modal').removeClass('v3-hidden');
    },

    closeReviewModal: function () {
      this.activeReviewPid = '';
      this.$('#def-review-modal').addClass('v3-hidden');
    },

    submitEligibility: function (statusVal) {
      const self = this;
      if (!self.activeReviewPid) return;
      const app = window.gonrinApp ? window.gonrinApp() : window.App;
      const note = String(self.$('#def-modal-note').val() || '').trim();
      if ((statusVal === 'needs_revision' || statusVal === 'not_eligible') && !note) {
        if (app && app.showToast) app.showToast('Vui lòng nhập nhận xét / lý do gửi sinh viên.');
        return;
      }

      $.ajax({
        url: '/api/v1/datn/defense/eligibility',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
          project_id: self.activeReviewPid,
          eligibility: statusVal,
          eligibility_note: note
        })
      }).done(function (res) {
        if (res && res.error_code === 0) {
          if (app && app.showToast) app.showToast(res.message || 'Đã lưu kết quả xét điều kiện!');
          self.closeReviewModal();
          self.loadRecords();
          if (app && typeof app.refreshNavBadges === 'function') app.refreshNavBadges();
        } else {
          if (app && app.showToast) app.showToast((res && res.error_message) || 'Không cập nhật được trạng thái.');
        }
      }).fail(function (xhr) {
        const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Lỗi cập nhật xét điều kiện bảo vệ.';
        if (app && app.showToast) app.showToast(msg);
      });
    }
  });
});
