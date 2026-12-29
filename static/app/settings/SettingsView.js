// @ts-nocheck
define(function (require) {
  "use strict";

  const $ = require('jquery');
  const Gonrin = require('gonrin');
  const template = require('text!./tpl/settings.html');

  return Gonrin.View.extend({
    template: template,
    settings: {
      max_topics_per_gvhd: 5,
      max_students_per_topic: 2,
      max_students_per_gvhd: 8,
      lock_weekly_after_deadline: true,
      term_name: '',
      term_start_date: '',
      term_end_date: ''
    },
    terms: [],
    selectedTermId: null,
    lecturers: [],
    quotaDrafts: {},
    searchQuery: '',
    termsPage: 1,
    termsPageSize: 10,
    quotasPage: 1,
    quotasPageSize: 10,
    defenseConfig: {
      weights: { gvhd: 0.3, pb: 0.3, hd: 0.4 },
      discrepancy_threshold: 2.0,
      rubric_criteria: []
    },

    render: function () {
      const self = this;
      self.$el.html(self.template);
      self.quotaDrafts = {};
      self.searchQuery = '';
      self._closed = false;
      self.milestoneDirty = false;
      self.$('#settings-milestone-form').off('submit').on('submit', function (event) { event.preventDefault(); self.saveMilestoneSchedule(); });
      self.$('#settings-milestone-form').off('input change').on('input change', function () { self.milestoneDirty = true; });
      self.$('#btn-reload-milestones').off('click').on('click', function () { self.loadMilestoneSchedule(); });

      self.$('#cfg-max-topics, #cfg-max-students-gvhd').off('input change').on('input change', function () {
        self.renderLecturerStats();
      });

      self.$('#settings-lec-search').off('input').on('input', function () {
        self.searchQuery = ($(this).val() || '').trim();
        self.quotasPage = 1;
        self.renderLecturerStats();
      });

      self.$('#btn-add-new-term').off('click').on('click', function () {
        self.openTermModal(null);
      });

      self.$('#btn-save-settings-page').off('click').on('click', function () {
        self.saveSettings();
      });

      self.$('#btn-save-lecturer-quotas').off('click').on('click', function () {
        self.saveLecturerQuotasOnly();
      });

      self.$('#cfg-def-wg, #cfg-def-wp, #cfg-def-wh').off('input change').on('input change', function () {
        self.updateDefenseWeightsBadge();
      });

      self.$('#btn-cfg-add-clo').off('click').on('click', function () {
        self.addDefenseCloRow();
      });

      self.$('#cfg-def-clo-tbody').off('click', '.btn-cfg-del-clo').on('click', '.btn-cfg-del-clo', function () {
        if (self.$('#cfg-def-clo-tbody tr').length > 1) {
          $(this).closest('tr').remove();
          self.renumberDefenseCloRows();
        }
      });

      self.$('#btn-save-defense-config').off('click').on('click', function () {
        self.saveDefenseConfig(false);
      });

      self.initSectionCollapse();
      self.loadData();
      return this;
    },

    getCollapsedSections: function () {
      if (!this._collapsedSections) {
        this._collapsedSections = { terms: true, milestones: true, limits: true, quotas: true, rubric: true };
      }
      return this._collapsedSections;
    },

    saveCollapsedSections: function (map) {
      this._collapsedSections = map || { terms: true, milestones: true, limits: true, quotas: true, rubric: true };
    },

    syncCollapseUI: function (map) {
      const self = this;
      const stateMap = map || self.getCollapsedSections();
      let allCollapsed = true;
      self.$('.v3-settings-card[data-section]').each(function () {
        const key = $(this).attr('data-section');
        const isCol = !!stateMap[key];
        if (!isCol) allCollapsed = false;
        $(this).toggleClass('is-collapsed', isCol);
        $(this).find('.v3-settings-collapse-trigger[data-target-section="' + key + '"]').attr('aria-expanded', isCol ? 'false' : 'true');
      });
      const $btnAll = self.$('#btn-toggle-all-settings');
      if ($btnAll.length) {
        $btnAll.html(allCollapsed
          ? '<i class="fa-solid fa-expand"></i> Mở tất cả'
          : '<i class="fa-solid fa-compress"></i> Thu gọn tất cả');
      }
    },

    initSectionCollapse: function () {
      const self = this;
      self._collapsedSections = { terms: true, milestones: true, limits: true, quotas: true, rubric: true };
      self.syncCollapseUI(self._collapsedSections);

      self.$('.v3-settings-collapse-trigger').off('click').on('click', function () {
        const key = $(this).attr('data-target-section');
        if (!key) return;
        const map = self.getCollapsedSections();
        map[key] = !map[key];
        self.saveCollapsedSections(map);
        self.syncCollapseUI(map);
      });

      self.$('#btn-toggle-all-settings').off('click').on('click', function () {
        const map = self.getCollapsedSections();
        const keys = [];
        self.$('.v3-settings-card[data-section]').each(function () {
          keys.push($(this).attr('data-section'));
        });
        const allCollapsed = keys.length > 0 && keys.every(function (k) { return !!map[k]; });
        keys.forEach(function (k) { map[k] = !allCollapsed; });
        self.saveCollapsedSections(map);
        self.syncCollapseUI(map);
      });
    },

    addDaysIso: function (isoStr, days) {
      if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return '';
      const parts = isoStr.split('-').map(function (v) { return parseInt(v, 10); });
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + (days || 0)));
      return d.toISOString().slice(0, 10);
    },

    inferAcademicYear: function (isoStr) {
      const m = String(isoStr || '').match(/^(\d{4})-(\d{2})/);
      if (m) {
        const y = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        return mo >= 8 ? (y + '-' + (y + 1)) : ((y - 1) + '-' + y);
      }
      const now = new Date();
      return now.getMonth() + 1 >= 8 ? (now.getFullYear() + '-' + (now.getFullYear() + 1)) : ((now.getFullYear() - 1) + '-' + now.getFullYear());
    },

    getSelectedTerm: function () {
      const self = this;
      if (!self.selectedTermId || !self.terms || self.terms.length === 0) return null;
      return self.terms.find(function (t) { return String(t.id) === String(self.selectedTermId); }) || null;
    },

    getSelectedTermLabel: function () {
      const t = this.getSelectedTerm();
      if (!t) return 'Mặc định chung';
      const parts = [];
      if (t.cohort) parts.push(t.cohort);
      if (t.batch) parts.push(t.batch);
      if (t.academic_year) parts.push(t.academic_year);
      return parts.join(' • ') || 'Mặc định chung';
    },

    applyTermSelection: function (term) {
      const self = this;
      if (term && term.id) {
        self.selectTerm(term.id, false);
      } else {
        self.selectTerm(null, false);
      }
    },

    selectTerm: function (termId, syncSidebar) {
      const self = this;
      const app = gonrinApp();
      self.selectedTermId = termId || null;
      self.quotaDrafts = {};
      if (syncSidebar !== false && self.selectedTermId) {
        sessionStorage.setItem('datn_selected_term_id', self.selectedTermId);
        if (app && app._updateSidebarTermDisplay && app._cachedTerms) {
          app._updateSidebarTermDisplay(app._cachedTerms);
        }
      }
      self.populateForm();
      self.renderTermsTable();
      self.renderWeeksPreview();
      self.loadTermOverview();
      self.loadMilestoneSchedule();
    },

    onRouteLeave: function () { this._closed = true; this._msReqSeq = (this._msReqSeq || 0) + 1; },

    renderMilestoneSchedule: function (config) {
      const app = gonrinApp();
      const gates = config ? config.gates : [{code:'G1',name:'Đề cương'},{code:'G2',name:'Kiểm tra giữa kỳ'},{code:'G3',name:'Nộp quyển'}];
      this.$('#settings-ms-fields').html(gates.map(function (gate) {
        const code = app.escapeHtml(gate.code);
        return '<section class="v3-settings-ms-gate"><h4>' + code + ' · ' + app.escapeHtml(gate.name) + '</h4>' +
          '<label for="cfg-ms-' + code + '-start">Ngày mở</label><input class="v3-input" id="cfg-ms-' + code + '-start" type="date" required value="' + app.escapeHtml(gate.start_date || '') + '">' +
          '<label for="cfg-ms-' + code + '-end">Hạn nộp</label><input class="v3-input" id="cfg-ms-' + code + '-end" type="date" required value="' + app.escapeHtml(gate.deadline_date || '') + '"></section>';
      }).join(''));
      this.$('#cfg-ms-reason').val('');
      this.$('#settings-ms-editor').prop('disabled', !config);
      this.milestoneDirty = false;
    },

    loadMilestoneSchedule: function () {
      const self = this, termId = self.selectedTermId;
      const sequence = self._msReqSeq = (self._msReqSeq || 0) + 1;
      self.milestoneConfig = null;
      self.renderMilestoneSchedule(null);
      self.$('#settings-active-term-badge-milestones').text(termId ? self.getSelectedTermLabel() : 'Chưa chọn đợt');
      self.$('#settings-ms-status').removeClass('v3-text-danger').text(termId ? 'Đang tải lịch mốc…' : 'Chọn một đợt cụ thể để thiết lập lịch mốc.');
      if (!termId) return;
      $.getJSON('/api/v1/datn/milestones/config', {term_id:termId}).done(function (response) {
        if (self._closed || sequence !== self._msReqSeq || termId !== self.selectedTermId) return;
        self.milestoneConfig = response.data;
        self.renderMilestoneSchedule(response.data);
        self.$('#settings-ms-status').text(response.data.configured ? 'Đã có lịch mốc cho đợt này.' : 'Chưa thiết lập lịch mốc cho đợt này.');
      }).fail(function (xhr) {
        if (!self._closed && sequence === self._msReqSeq) self.$('#settings-ms-status').addClass('v3-text-danger').text((xhr.responseJSON || {}).error_message || 'Không tải được lịch mốc. Bấm Tải lại lịch mốc để thử lại.');
      });
    },

    saveMilestoneSchedule: function () {
      const self = this, termId = self.selectedTermId, config = self.milestoneConfig;
      const rejected = () => $.Deferred().reject().promise();
      if (!termId || !config || self._msSaving) return rejected();
      const map = self.getCollapsedSections(); map.milestones = false; self.syncCollapseUI(map);
      if (!self.$('#settings-milestone-form')[0].reportValidity()) return rejected();
      const gates = ['G1','G2','G3'].map(code => ({code:code,start_date:self.$('#cfg-ms-'+code+'-start').val(),deadline_date:self.$('#cfg-ms-'+code+'-end').val()}));
      let previous = '';
      for (const gate of gates) {
        if (gate.start_date > gate.deadline_date || gate.deadline_date < previous) {
          self.$('#settings-ms-status').addClass('v3-text-danger').text('Ngày mở không được sau hạn nộp; hạn G1, G2, G3 phải theo thứ tự tăng dần.');
          return rejected();
        }
        previous = gate.deadline_date;
      }
      const sequence = self._msReqSeq;
      self._msSaving = true;
      self.$('#settings-ms-editor').prop('disabled', true);
      self.$('#settings-ms-status').removeClass('v3-text-danger').text('Đang lưu lịch mốc…');
      return $.ajax({url:'/api/v1/datn/milestones/config',method:'POST',contentType:'application/json',data:JSON.stringify({term_id:termId,config_revision:config.config_revision,gates:gates,reason:String(self.$('#cfg-ms-reason').val() || '').trim()})})
        .done(function (response) {
          if (self._closed || sequence !== self._msReqSeq || termId !== self.selectedTermId) return;
          self.milestoneConfig = response.data;
          self.renderMilestoneSchedule(response.data);
          self.$('#settings-ms-status').text('Đã lưu lịch mốc cho ' + self.getSelectedTermLabel() + '.');
          gonrinApp().showToast('Đã lưu lịch mốc G1–G3.', 'success');
        }).fail(function (xhr) {
          if (!self._closed && sequence === self._msReqSeq) self.$('#settings-ms-status').addClass('v3-text-danger').text((xhr.responseJSON || {}).error_message || 'Không lưu được lịch mốc.');
        }).always(function () {
          self._msSaving = false;
          if (!self._closed && sequence === self._msReqSeq) self.$('#settings-ms-editor').prop('disabled', false);
        });
    },

    loadTermOverview: function () {
      const self = this;
      self._ovReqSeq = (self._ovReqSeq || 0) + 1;
      const reqSeq = self._ovReqSeq;
      const qs = self.selectedTermId ? ('?term_id=' + encodeURIComponent(self.selectedTermId)) : '';
      self.$('#settings-lecturer-stats-tbody').html(
        '<tr><td colspan="6" class="v3-text-center v3-text-muted"><i class="fa-solid fa-circle-notch fa-spin"></i> Đang tải chỉ tiêu GVHD theo đợt...</td></tr>'
      );
      $.getJSON('/api/v1/datn/overview' + qs).done(function (ov) {
        if (reqSeq !== self._ovReqSeq) return;
        self.lecturers = (ov && ov.lecturers) || [];
        self.quotaDrafts = {};
        self.quotasPage = 1;
        self.renderLecturerStats();
      }).fail(function () {
        if (reqSeq !== self._ovReqSeq) return;
        self.lecturers = [];
        self.renderLecturerStats();
      });
    },

    loadData: function () {
      const self = this;
      const app = gonrinApp();

      $.when(
        $.getJSON('/api/v1/system_settings'),
        $.getJSON('/api/v1/datn/terms'),
        $.getJSON('/api/v1/datn/defense/config')
      ).done(function (settRes, termsRes, defCfgRes) {
        if (settRes && settRes[0] && settRes[0].settings) {
          $.extend(self.settings, settRes[0].settings);
          app.systemSettings = $.extend({}, self.settings);
          try {
            localStorage.setItem('datn_system_settings', JSON.stringify(self.settings));
          } catch (e) {}
        }
        if (defCfgRes && defCfgRes[0] && defCfgRes[0].config) {
          self.defenseConfig = defCfgRes[0].config;
          self.defenseConfigVersion = defCfgRes[0].config_version || '';
        }
        self.terms = (termsRes && termsRes[0] && termsRes[0].terms) || [];
        if (self.terms.length > 0) {
          const hasCur = self.selectedTermId && self.terms.some(function (t) { return String(t.id) === String(self.selectedTermId); });
          if (!hasCur) {
            const savedSidebarTerm = sessionStorage.getItem('datn_selected_term_id') || '';
            const matchSaved = savedSidebarTerm && self.terms.find(function (t) { return String(t.id) === String(savedSidebarTerm); });
            self.selectedTermId = matchSaved ? matchSaved.id : self.terms[0].id;
          }
        } else {
          self.selectedTermId = null;
        }
        self.quotaDrafts = {};
        self.populateForm();
        self.populateDefenseConfig();
        self.renderTermsTable();
        self.renderWeeksPreview();
        self.loadTermOverview();
        self.loadMilestoneSchedule();
      }).fail(function () {
        self.populateForm();
        self.populateDefenseConfig();
        self.renderTermsTable();
        self.renderWeeksPreview();
        self.loadTermOverview();
        self.loadMilestoneSchedule();
      });
    },

    populateForm: function () {
      const self = this;
      const t = self.getSelectedTerm();
      const mt = (t && t.max_topics_per_gvhd) || self.settings.max_topics_per_gvhd || 5;
      const mst = (t && t.max_students_per_topic) || self.settings.max_students_per_topic || 2;
      const msg = (t && t.max_students_per_gvhd) || self.settings.max_students_per_gvhd || 8;
      const lockEnabled = (t && typeof t.lock_weekly_after_deadline === 'boolean')
        ? t.lock_weekly_after_deadline
        : (typeof self.settings.lock_weekly_after_deadline === 'boolean' ? self.settings.lock_weekly_after_deadline : true);
      self.$('#cfg-max-topics').val(mt);
      self.$('#cfg-max-students-topic').val(mst);
      self.$('#cfg-max-students-gvhd').val(msg);
      self.$('#cfg-lock-weekly-deadline').prop('checked', lockEnabled);

      const lbl = self.getSelectedTermLabel();
      self.$('#settings-active-term-badge-limits').text(lbl);
      self.$('#settings-active-term-badge-quotas').text(lbl);
    },

    updateDefenseWeightsBadge: function () {
      const wg = parseFloat(this.$('#cfg-def-wg').val()) || 0;
      const wp = parseFloat(this.$('#cfg-def-wp').val()) || 0;
      const wh = parseFloat(this.$('#cfg-def-wh').val()) || 0;
      this.$('#cfg-defense-weights-badge').text('GVHD ' + wg + '% • GVPB ' + wp + '% • HĐ ' + wh + '%');
    },

    renderDefenseCloRow: function (idx, cloCode, name, pct) {
      const app = gonrinApp();
      return (
        '<tr class="cfg-def-clo-row">' +
          '<td class="v3-text-muted v3-font-600 cfg-def-clo-stt">' + (idx + 1) + '</td>' +
          '<td><input type="text" class="v3-input cfg-def-clo-code" value="' + app.escapeHtml(cloCode || ('CLO' + (idx + 1))) + '"></td>' +
          '<td><input type="text" class="v3-input cfg-def-clo-name" value="' + app.escapeHtml(name || '') + '" placeholder="Nhập tên tiêu chí đánh giá chuẩn đầu ra..."></td>' +
          '<td><input type="number" min="0.01" max="100" step="0.01" class="v3-input cfg-def-clo-w" value="' + pct + '"></td>' +
          '<td class="v3-row-actions-cell"><button type="button" class="v3-btn v3-btn-outline-danger v3-btn-sm btn-cfg-del-clo" title="Xóa CLO"><i class="fa-regular fa-trash-can"></i></button></td>' +
        '</tr>'
      );
    },

    renumberDefenseCloRows: function () {
      this.$('#cfg-def-clo-tbody tr').each(function (i) {
        $(this).find('.cfg-def-clo-stt').text(i + 1);
      });
    },

    addDefenseCloRow: function () {
      const $tbody = this.$('#cfg-def-clo-tbody');
      const idx = $tbody.find('tr').length;
      $tbody.append(this.renderDefenseCloRow(idx, 'CLO' + (idx + 1), '', 20));
    },

    populateDefenseConfig: function () {
      const self = this;
      const cfg = self.defenseConfig || { weights: { gvhd: 0.3, pb: 0.3, hd: 0.4 }, discrepancy_threshold: 2.0, rubric_criteria: [] };
      const w = cfg.weights || { gvhd: 0.3, pb: 0.3, hd: 0.4 };
      self.$('#cfg-def-wg').val(Number(((w.gvhd == null ? 0.3 : w.gvhd) * 100).toFixed(2)));
      self.$('#cfg-def-wp').val(Number(((w.pb == null ? 0.3 : w.pb) * 100).toFixed(2)));
      self.$('#cfg-def-wh').val(Number(((w.hd == null ? 0.4 : w.hd) * 100).toFixed(2)));
      self.$('#cfg-defense-version-label').text(self.defenseConfigVersion || 'Chưa tải phiên bản');
      self.$('#cfg-def-thresh').val(cfg.discrepancy_threshold || 2.0);
      self.updateDefenseWeightsBadge();

      const criteria = Array.isArray(cfg.rubric_criteria) ? cfg.rubric_criteria : [];
      const rowsHtml = criteria.map(function (c, i) {
        return self.renderDefenseCloRow(i, c.clo || ('CLO' + (i + 1)), c.name || '', Number(((c.weight == null ? 0.25 : c.weight) * 100).toFixed(2)));
      }).join('');
      self.$('#cfg-def-clo-tbody').html(rowsHtml);
    },

    buildDefenseConfigPayload: function () {
      const self = this;
      const criteria = [];
      self.$('#cfg-def-clo-tbody tr').each(function (idx) {
        const clo = String($(this).find('.cfg-def-clo-code').val() || ('CLO' + (idx + 1))).trim();
        const name = String($(this).find('.cfg-def-clo-name').val() || '').trim();
        const w = parseFloat($(this).find('.cfg-def-clo-w').val()) || 25;
        if (name) {
          criteria.push({ id: 'clo' + (idx + 1), clo: clo, name: name, weight: w / 100.0 });
        }
      });
      return {
        weights: {
          gvhd: (parseFloat(self.$('#cfg-def-wg').val()) || 0) / 100.0,
          pb: (parseFloat(self.$('#cfg-def-wp').val()) || 0) / 100.0,
          hd: (parseFloat(self.$('#cfg-def-wh').val()) || 0) / 100.0
        },
        discrepancy_threshold: parseFloat(self.$('#cfg-def-thresh').val()) || 2.0,
        rubric_criteria: criteria
      };
    },

    saveDefenseConfig: function (silent) {
      const self = this;
      const app = gonrinApp();
      const payload = self.buildDefenseConfigPayload();
      const $btn = self.$('#btn-save-defense-config');
      if (!silent) {
        $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang lưu...');
      }
      return $.ajax({
        url: '/api/v1/datn/defense/config',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify(payload)
      }).done(function (res) {
        if (res && res.config) {
          self.defenseConfig = res.config;
          self.defenseConfigVersion = res.config_version || '';
          self.populateDefenseConfig();
        }
        if (!silent && app && app.showToast) {
          app.showToast((res && res.message) || 'Đã lưu cấu hình Trọng số & Rubric OBE!');
        }
      }).fail(function (xhr) {
        const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu cấu hình Rubric OBE.';
        if (!silent && app && app.showPopup) {
          app.showPopup({ title: 'Lỗi lưu Rubric OBE', message: app.escapeHtml(msg), type: 'error' });
        }
      }).always(function () {
        if (!silent) {
          $btn.prop('disabled', false).html('<i class="fa-solid fa-check"></i> Lưu Rubric OBE');
        }
      });
    },

    renderTermsTable: function () {
      const self = this;
      const app = gonrinApp();
      const $tbody = self.$('#settings-terms-tbody');
      const $badge = self.$('#settings-weeks-badge');

      $badge.text(self.terms.length + ' đợt ĐATN');

      if (!self.terms || self.terms.length === 0) {
        $tbody.html('<tr><td colspan="7" class="v3-text-center v3-text-muted">Chưa có đợt ĐATN nào. Bấm "+ Tạo Đợt ĐATN mới" để thêm đợt theo Năm học &amp; Khóa.</td></tr>');
        self.$('#settings-terms-pagination-footer').empty();
        return;
      }

      const pgTerms = app.paginateList(self.terms, self.termsPage, self.termsPageSize);
      self.termsPage = pgTerms.page;

      const rowsHtml = pgTerms.items.map(function (t, idx) {
        const isSelected = String(t.id) === String(self.selectedTermId);
        const startVN = t.start_date ? app.formatDateVN(t.start_date, false) : 'Chưa đặt';
        const endVN = t.end_date ? app.formatDateVN(t.end_date, false) : 'Chưa đặt';
        const wkCount = t.week_count || (t.weeks ? t.weeks.length : 0);

        return (
          '<tr class="v3-pointer-row term-preview-row' + (isSelected ? ' is-selected' : '') + '" data-term-id="' + app.escapeHtml(t.id) + '">' +
            '<td class="v3-text-muted v3-font-600">' + (pgTerms.startIdx + idx + 1) + '</td>' +
            '<td><span class="v3-badge v3-badge-blue">' + app.escapeHtml(t.academic_year || 'Chưa gán') + '</span></td>' +
            '<td><span class="v3-badge v3-badge-cohort">' + app.escapeHtml(t.cohort || '—') + '</span></td>' +
            '<td><strong>' + app.escapeHtml(t.batch || '—') + '</strong></td>' +
            '<td>' +
              '<span class="v3-text-12">' + app.escapeHtml(startVN) + ' → ' + app.escapeHtml(endVN) + '</span>' +
              (wkCount ? ' <span class="v3-badge v3-badge-gray">' + wkCount + ' tuần</span>' : '') +
            '</td>' +
            '<td><span class="v3-badge v3-badge-gray">' + (t.project_count || 0) + ' đề tài</span></td>' +
            '<td class="v3-row-actions-cell">' +
              '<div class="v3-flex v3-gap-6 v3-align-center">' +
                '<button type="button" class="v3-btn v3-btn-eye btn-edit-term" data-id="' + app.escapeHtml(t.id) + '" title="Chỉnh sửa đợt"><i class="fa-regular fa-pen-to-square"></i></button>' +
                '<button type="button" class="v3-btn v3-btn-trash btn-del-term" data-id="' + app.escapeHtml(t.id) + '" title="Xóa cấu hình đợt"><i class="fa-regular fa-trash-can"></i></button>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');

      $tbody.html(rowsHtml);

      app.renderPaginationFooter(self.$('#settings-terms-pagination-footer'), {
        total: pgTerms.total,
        page: pgTerms.page,
        pageSize: pgTerms.pageSize,
        totalPages: pgTerms.totalPages,
        itemLabel: 'đợt',
        onPageChange: function (nextPage) {
          self.termsPage = nextPage;
          self.renderTermsTable();
        },
        onPageSizeChange: function (nextSize) {
          self.termsPageSize = nextSize;
          self.termsPage = 1;
          self.renderTermsTable();
        }
      });

      $tbody.find('.term-preview-row').off('click').on('click', function () {
        const nextTid = $(this).attr('data-term-id');
        if (String(nextTid) === String(self.selectedTermId)) return;
        self.selectTerm(nextTid, true);
      });

      $tbody.find('.btn-edit-term').off('click').on('click', function (e) {
        e.stopPropagation();
        const tid = $(this).attr('data-id');
        const found = (self.terms || []).find(function (item) { return String(item.id) === String(tid); });
        if (found) self.openTermModal(found);
      });

      $tbody.find('.btn-del-term').off('click').on('click', function (e) {
        e.stopPropagation();
        const tid = $(this).attr('data-id');
        const found = (self.terms || []).find(function (item) { return String(item.id) === String(tid); });
        if (!found) return;
        app.showConfirm({
          title: 'Xóa cấu hình đợt ĐATN',
          message: 'Xóa đợt <strong>' + app.escapeHtml(found.cohort + ' • ' + found.batch + ' • ' + found.academic_year) + '</strong>? Các đề tài đã tồn tại sẽ vẫn được giữ nguyên.',
          type: 'danger',
          confirmText: 'Xóa đợt',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/terms/' + encodeURIComponent(tid),
              type: 'DELETE',
              success: function (res) {
                app.showToast((res && res.message) || 'Đã xóa cấu hình đợt ĐATN.');
                self.loadData();
                if (app && app.refreshSidebarContext) app.refreshSidebarContext();
              },
              error: function (xhr) {
                const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể xóa đợt ĐATN.';
                app.showPopup({ title: 'Lỗi xóa đợt', message: app.escapeHtml(msg), type: 'error' });
              }
            });
          }
        });
      });
    },

    renderWeeksPreview: function () {
      const self = this;
      const app = gonrinApp();
      const $box = self.$('#cfg-weeks-preview');
      const term = (self.terms || []).find(function (t) { return String(t.id) === String(self.selectedTermId); }) || (self.terms && self.terms[0]);

      if (!term || !term.start_date || !term.end_date) {
        $box.html('<div class="v3-text-muted v3-text-12"><i class="fa-regular fa-clock"></i> Chọn một đợt ĐATN ở bảng trên hoặc tạo đợt mới để xem lịch chia tuần chi tiết của riêng đợt đó.</div>');
        return;
      }

      const weeks = app.computeTermWeeks(term.start_date, term.end_date);
      if (weeks.length === 0) {
        $box.html('<div class="v3-text-danger v3-text-12"><i class="fa-solid fa-triangle-exclamation"></i> Khoảng thời gian đợt không hợp lệ.</div>');
        return;
      }

      const collapsedMap = self.getCollapsedSections ? self.getCollapsedSections() : {};
      const weeksCollapsed = !!collapsedMap.weeks_preview;
      const summaryHtml =
        '<button type="button" class="v3-week-preview-summary v3-week-preview-toggle" aria-expanded="' + (!weeksCollapsed ? 'true' : 'false') + '" title="Bấm để ẩn / hiện lịch chia 12 tuần">' +
          '<i class="fa-solid fa-chevron-down v3-settings-chevron"></i>' +
          '<i class="fa-regular fa-calendar-check v3-text-primary"></i>' +
          '<span>Lịch chia <strong>' + weeks.length + ' tuần</strong> của <strong>' + app.escapeHtml(term.cohort + ' • ' + term.batch + ' • Năm học ' + term.academic_year) + '</strong> (' + app.escapeHtml(app.formatDateVN(term.start_date, true)) + ' → ' + app.escapeHtml(app.formatDateVN(term.end_date, true)) + ')</span>' +
        '</button>';
      const pills = weeks.map(function (w) {
        return (
          '<div class="v3-week-preview-pill' + (w.isCurrent ? ' is-current' : '') + '">' +
            '<strong>Tuần ' + w.week + '</strong>' +
            '<span>' + app.escapeHtml(w.label || w.short_label) + '</span>' +
          '</div>'
        );
      }).join('');
      $box.toggleClass('is-collapsed', weeksCollapsed).html(summaryHtml + '<div class="v3-week-preview-grid">' + pills + '</div>');
      $box.find('.v3-week-preview-toggle').off('click').on('click', function () {
        const m = self.getCollapsedSections();
        m.weeks_preview = !m.weeks_preview;
        self.saveCollapsedSections(m);
        const nowCol = !!m.weeks_preview;
        $box.toggleClass('is-collapsed', nowCol);
        $(this).attr('aria-expanded', nowCol ? 'false' : 'true');
      });
    },

    openTermModal: function (existingTerm) {
      const self = this;
      const app = gonrinApp();
      const isEdit = !!existingTerm;
      const todayIso = new Date().toISOString().slice(0, 10);
      const initStart = (existingTerm && existingTerm.start_date) || todayIso;
      const initEnd = (existingTerm && existingTerm.end_date) || self.addDaysIso(initStart, 83);
      const initYear = (existingTerm && existingTerm.academic_year) || self.inferAcademicYear(initStart);
      const initCohort = (existingTerm && existingTerm.cohort) || '';
      const initBatch = (existingTerm && existingTerm.batch) || '';

      $('#modal-manage-term').remove();
      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-manage-term">' +
          '<div class="v3-modal-dialog v3-modal-dialog-md">' +
            '<div class="v3-modal-header">' +
              '<div class="v3-modal-title">' +
                '<i class="fa-regular fa-calendar-plus v3-text-primary"></i> ' + (isEdit ? 'Chỉnh sửa Đợt ĐATN' : 'Tạo Đợt ĐATN mới') +
              '</div>' +
              '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-term-modal">&times;</button>' +
            '</div>' +
            '<div class="v3-modal-body">' +
              '<div class="v3-alert-box-info v3-mb-12">' +
                '<i class="fa-solid fa-circle-info"></i> ' +
                (isEdit
                  ? 'Thay đổi mốc thời gian riêng cho đợt này. Các đợt và khóa khác sẽ hoàn toàn không bị ảnh hưởng.'
                  : 'Tạo một đợt ĐATN mới hoàn toàn độc lập theo Năm học và Khóa, với mốc thời gian riêng. Không ghi đè lên các đợt cũ.') +
              '</div>' +
              '<div class="v3-grid-form-3col">' +
                '<div class="form-group">' +
                  '<label for="term-modal-year">Năm học *</label>' +
                  '<input type="text" id="term-modal-year" class="v3-input" placeholder="VD: 2026-2027" value="' + app.escapeHtml(initYear) + '">' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="term-modal-cohort">Khóa học *</label>' +
                  '<input type="text" id="term-modal-cohort" class="v3-input" placeholder="VD: K16, K17, K18" value="' + app.escapeHtml(initCohort) + '">' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="term-modal-batch">Tên đợt *</label>' +
                  '<input type="text" id="term-modal-batch" class="v3-input" placeholder="VD: Đợt 1, Đợt 2" value="' + app.escapeHtml(initBatch) + '">' +
                '</div>' +
              '</div>' +
              '<div class="v3-grid-form-2col v3-mt-12">' +
                '<div class="form-group">' +
                  '<label for="term-modal-start">Ngày bắt đầu *</label>' +
                  '<input type="date" id="term-modal-start" class="v3-input" value="' + app.escapeHtml(initStart) + '">' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="term-modal-end">Ngày kết thúc dự kiến *</label>' +
                  '<input type="date" id="term-modal-end" class="v3-input" value="' + app.escapeHtml(initEnd) + '">' +
                '</div>' +
              '</div>' +
              (isEdit && existingTerm.project_count > 0
                ? '<div class="form-group v3-mt-12">' +
                    '<label class="v3-checkbox-inline">' +
                      '<input type="checkbox" id="term-modal-apply-projs" checked> ' +
                      '<span>Cập nhật mốc thời gian mới cho <strong>' + existingTerm.project_count + ' đề tài</strong> thuộc riêng đợt này</span>' +
                    '</label>' +
                  '</div>'
                : '') +
            '</div>' +
            '<div class="v3-modal-footer">' +
              '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-term-modal">Hủy</button>' +
              '<button type="button" class="v3-btn v3-btn-primary" id="btn-submit-term-modal"><i class="fa-solid fa-check"></i> ' + (isEdit ? 'Lưu thay đổi' : 'Tạo đợt mới') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );

      $('body').append(modalHtml);

      $('#term-modal-start').on('change', function () {
        const sVal = $(this).val();
        if (sVal) {
          $('#term-modal-end').val(self.addDaysIso(sVal, 83));
          if (!isEdit) {
            $('#term-modal-year').val(self.inferAcademicYear(sVal));
          }
        }
      });

      $('#btn-close-term-modal, #btn-cancel-term-modal').on('click', function () {
        $('#modal-manage-term').remove();
      });

      $('#btn-submit-term-modal').on('click', function () {
        const payload = {
          academic_year: ($('#term-modal-year').val() || '').trim(),
          cohort: ($('#term-modal-cohort').val() || '').trim(),
          batch: ($('#term-modal-batch').val() || '').trim(),
          start_date: ($('#term-modal-start').val() || '').trim(),
          end_date: ($('#term-modal-end').val() || '').trim(),
          apply_to_term_projects: $('#term-modal-apply-projs').is(':checked')
        };
        if (!payload.cohort || !payload.batch || !payload.start_date) {
          app.showToast('Vui lòng nhập đầy đủ Khóa học, Tên đợt và Ngày bắt đầu.', 'warning');
          return;
        }
        const $btn = $(this);
        $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang lưu...');
        $.ajax({
          url: isEdit ? ('/api/v1/datn/terms/' + encodeURIComponent(existingTerm.id)) : '/api/v1/datn/terms',
          type: isEdit ? 'PUT' : 'POST',
          contentType: 'application/json',
          data: JSON.stringify(payload),
          success: function (res) {
            $('#modal-manage-term').remove();
            if (res && res.term && res.term.id) {
              self.selectedTermId = res.term.id;
            }
            app.showToast((res && res.message) || 'Đã lưu đợt ĐATN thành công!');
            self.loadData();
            if (app && app.refreshSidebarContext) app.refreshSidebarContext();
          },
          error: function (xhr) {
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu đợt ĐATN.';
            app.showPopup({ title: 'Lỗi lưu đợt ĐATN', message: app.escapeHtml(msg), type: 'error' });
            $btn.prop('disabled', false).html('<i class="fa-solid fa-check"></i> ' + (isEdit ? 'Lưu thay đổi' : 'Tạo đợt mới'));
          }
        });
      });
    },

    getDefaultLimits: function () {
      const mt = parseInt(this.$('#cfg-max-topics').val(), 10);
      const ms = parseInt(this.$('#cfg-max-students-gvhd').val(), 10);
      return {
        maxTopics: (!isNaN(mt) && mt >= 1) ? mt : (this.settings.max_topics_per_gvhd || 5),
        maxStudents: (!isNaN(ms) && ms >= 1) ? ms : (this.settings.max_students_per_gvhd || 8)
      };
    },

    getEffectiveRowQuota: function (l) {
      const defaults = this.getDefaultLimits();
      const draft = this.quotaDrafts[l.id];
      if (draft) {
        if (draft.reset) {
          return { maxTopics: defaults.maxTopics, maxStudents: defaults.maxStudents, isCustom: false };
        }
        return { maxTopics: draft.maxTopics, maxStudents: draft.maxStudents, isCustom: true };
      }
      if (l.has_custom_quota) {
        return {
          maxTopics: l.max_topics || defaults.maxTopics,
          maxStudents: l.max_students || defaults.maxStudents,
          isCustom: true
        };
      }
      return { maxTopics: defaults.maxTopics, maxStudents: defaults.maxStudents, isCustom: false };
    },

    buildStatusBadgeHtml: function (tCount, maxTopics, sCount, maxStudents, isCustom) {
      const isFull = tCount >= maxTopics || sCount >= maxStudents;
      const badge = isFull
        ? '<span class="v3-badge v3-badge-danger">Đã đủ chỉ tiêu</span>'
        : '<span class="v3-badge v3-badge-success">Còn nhận ' + Math.max(0, maxTopics - tCount) + ' ĐT • ' + Math.max(0, maxStudents - sCount) + ' SV</span>';
      const customNote = isCustom
        ? ' <span class="v3-badge v3-badge-purple" title="Đang dùng chỉ tiêu riêng">Riêng</span>'
        : '';
      return badge + customNote;
    },

    renderLecturerStats: function () {
      const self = this;
      const app = gonrinApp();
      const $tbody = self.$('#settings-lecturer-stats-tbody');

      let filtered = self.lecturers || [];
      if (self.searchQuery) {
        const q = self.searchQuery.toLowerCase();
        filtered = filtered.filter(function (l) {
          return (l.name && l.name.toLowerCase().indexOf(q) !== -1) ||
                 (l.employee_no && l.employee_no.toLowerCase().indexOf(q) !== -1) ||
                 (l.work_location && l.work_location.toLowerCase().indexOf(q) !== -1);
        });
      }

      if (filtered.length === 0) {
        $tbody.html('<tr><td colspan="6" class="v3-text-center v3-text-muted">Không tìm thấy giảng viên hướng dẫn phù hợp</td></tr>');
        self.$('#settings-quotas-pagination-footer').empty();
        return;
      }

      const pgQuotas = app.paginateList(filtered, self.quotasPage, self.quotasPageSize);
      self.quotasPage = pgQuotas.page;

      const rowsHtml = pgQuotas.items.map(function (l, idx) {
        const tCount = l.topic_count || 0;
        const sCount = l.student_count || 0;
        const q = self.getEffectiveRowQuota(l);
        const resetBtn = q.isCustom
          ? ' <button type="button" class="v3-btn v3-btn-icon-xs btn-reset-lec-quota" data-id="' + app.escapeHtml(l.id) + '" title="Đưa về mặc định chung"><i class="fa-solid fa-rotate-left"></i></button>'
          : '';

        return (
          '<tr data-lec-id="' + app.escapeHtml(l.id) + '">' +
            '<td class="v3-text-muted v3-font-600">' + (pgQuotas.startIdx + idx + 1) + '</td>' +
            '<td><strong>' + app.escapeHtml(l.name) + '</strong>' + (l.employee_no ? ' <span class="v3-badge v3-badge-code">' + app.escapeHtml(l.employee_no) + '</span>' : '') + '</td>' +
            '<td>' + app.escapeHtml(l.work_location || 'Chưa cập nhật') + '</td>' +
            '<td>' +
              '<div class="v3-quota-cell">' +
                '<strong class="v3-text-primary">' + tCount + '</strong> / ' +
                '<input type="number" min="1" max="50" class="v3-input v3-quota-input cfg-lec-max-topics" data-id="' + app.escapeHtml(l.id) + '" value="' + q.maxTopics + '">' +
                '<span class="v3-text-muted v3-text-11">đề tài</span>' +
              '</div>' +
            '</td>' +
            '<td>' +
              '<div class="v3-quota-cell">' +
                '<strong class="v3-text-success">' + sCount + '</strong> / ' +
                '<input type="number" min="1" max="100" class="v3-input v3-quota-input cfg-lec-max-students" data-id="' + app.escapeHtml(l.id) + '" value="' + q.maxStudents + '">' +
                '<span class="v3-text-muted v3-text-11">SV</span>' +
              '</div>' +
            '</td>' +
            '<td class="v3-lec-status-cell">' +
              '<div class="v3-flex v3-gap-6 v3-align-center v3-flex-wrap">' +
                self.buildStatusBadgeHtml(tCount, q.maxTopics, sCount, q.maxStudents, q.isCustom) +
                resetBtn +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');

      $tbody.html(rowsHtml);

      app.renderPaginationFooter(self.$('#settings-quotas-pagination-footer'), {
        total: pgQuotas.total,
        page: pgQuotas.page,
        pageSize: pgQuotas.pageSize,
        totalPages: pgQuotas.totalPages,
        itemLabel: 'giảng viên',
        onPageChange: function (nextPage) {
          self.quotasPage = nextPage;
          self.renderLecturerStats();
        },
        onPageSizeChange: function (nextSize) {
          self.quotasPageSize = nextSize;
          self.quotasPage = 1;
          self.renderLecturerStats();
        }
      });

      $tbody.find('.cfg-lec-max-topics, .cfg-lec-max-students').off('input change').on('input change', function () {
        const lid = $(this).attr('data-id');
        const $tr = $(this).closest('tr');
        const lec = (self.lecturers || []).find(function (item) { return String(item.id) === String(lid); });
        if (!lec) return;
        const defaults = self.getDefaultLimits();
        let mt = parseInt($tr.find('.cfg-lec-max-topics').val(), 10);
        let ms = parseInt($tr.find('.cfg-lec-max-students').val(), 10);
        if (isNaN(mt) || mt < 1) mt = defaults.maxTopics;
        if (isNaN(ms) || ms < 1) ms = defaults.maxStudents;
        self.quotaDrafts[lid] = { maxTopics: mt, maxStudents: ms, reset: false };
        const statusHtml = self.buildStatusBadgeHtml(lec.topic_count || 0, mt, lec.student_count || 0, ms, true);
        $tr.find('.v3-lec-status-cell').html(
          '<div class="v3-flex v3-gap-6 v3-align-center v3-flex-wrap">' +
            statusHtml +
            ' <button type="button" class="v3-btn v3-btn-icon-xs btn-reset-lec-quota" data-id="' + app.escapeHtml(lid) + '" title="Đưa về mặc định chung"><i class="fa-solid fa-rotate-left"></i></button>' +
          '</div>'
        );
        self.bindResetButtons($tbody);
      });

      self.bindResetButtons($tbody);
    },

    bindResetButtons: function ($tbody) {
      const self = this;
      $tbody.find('.btn-reset-lec-quota').off('click').on('click', function () {
        const lid = $(this).attr('data-id');
        const defaults = self.getDefaultLimits();
        self.quotaDrafts[lid] = { maxTopics: defaults.maxTopics, maxStudents: defaults.maxStudents, reset: true };
        self.renderLecturerStats();
      });
    },

    buildQuotaPayloadList: function () {
      const self = this;
      const list = [];
      Object.keys(self.quotaDrafts).forEach(function (lid) {
        const d = self.quotaDrafts[lid];
        if (d.reset) {
          list.push({ lecturer_id: lid, reset: true });
        } else {
          list.push({
            lecturer_id: lid,
            max_topics: Math.max(1, parseInt(d.maxTopics, 10) || 1),
            max_students: Math.max(1, parseInt(d.maxStudents, 10) || 1)
          });
        }
      });
      return list;
    },

    saveLecturerQuotasOnly: function () {
      const self = this;
      const app = gonrinApp();
      const quotasPayload = self.buildQuotaPayloadList();
      if (quotasPayload.length === 0) {
        app.showToast('Chưa có thay đổi chỉ tiêu GVHD nào để lưu.');
        return;
      }

      const payload = { quotas: quotasPayload };
      if (self.selectedTermId) payload.term_id = self.selectedTermId;

      const $btn = self.$('#btn-save-lecturer-quotas');
      $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang lưu...');
      $.ajax({
        url: '/api/v1/datn/lecturer-quotas',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify(payload),
        success: function (res) {
          app.showToast((res && res.message) || ('Đã lưu chỉ tiêu GVHD cho ' + self.getSelectedTermLabel() + '!'));
          self.loadTermOverview();
        },
        error: function (xhr) {
          const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu chỉ tiêu GVHD.';
          app.showPopup({ title: 'Lỗi lưu chỉ tiêu', message: app.escapeHtml(msg), type: 'error' });
        },
        complete: function () {
          $btn.prop('disabled', false).html('<i class="fa-solid fa-check"></i> Lưu chỉ tiêu GVHD');
        }
      });
    },

    saveSettings: function () {
      const self = this;
      if (self.milestoneDirty) { self.saveMilestoneSchedule().done(function () { if (!self._closed) self.saveSettings(); }); return; }
      const app = gonrinApp();

      let maxTopics = parseInt(self.$('#cfg-max-topics').val(), 10) || 5;
      let maxStudentsTopic = parseInt(self.$('#cfg-max-students-topic').val(), 10) || 2;
      let maxStudentsGvhd = parseInt(self.$('#cfg-max-students-gvhd').val(), 10) || 8;
      if (maxTopics < 1) maxTopics = 1;
      if (maxStudentsTopic < 1) maxStudentsTopic = 1;
      if (maxStudentsGvhd < 1) maxStudentsGvhd = 1;

      const quotasPayload = self.buildQuotaPayloadList();
      const $btn = self.$('#btn-save-settings-page');
      $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang lưu...');

      const lockWeekly = self.$('#cfg-lock-weekly-deadline').is(':checked');
      const settingsPayload = {
        max_topics_per_gvhd: maxTopics,
        max_students_per_topic: maxStudentsTopic,
        max_students_per_gvhd: maxStudentsGvhd,
        lock_weekly_after_deadline: lockWeekly
      };
      if (self.selectedTermId) {
        settingsPayload.term_id = self.selectedTermId;
      } else {
        self.settings.max_topics_per_gvhd = maxTopics;
        self.settings.max_students_per_topic = maxStudentsTopic;
        self.settings.max_students_per_gvhd = maxStudentsGvhd;
        self.settings.lock_weekly_after_deadline = lockWeekly;
      }

      $.ajax({
        url: '/api/v1/system_settings',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify(settingsPayload),
        success: function (res) {
          if (res && res.settings) {
            $.extend(self.settings, res.settings);
          }
          app.systemSettings = $.extend({}, self.settings);
          try {
            localStorage.setItem('datn_system_settings', JSON.stringify(self.settings));
          } catch (e) {}

          const termLabel = self.getSelectedTermLabel();
          const finishToast = function () {
            app.showToast('Đã lưu quy định, chỉ tiêu GVHD & Rubric OBE cho ' + termLabel + '!');
            self.loadData();
          };

          const saveDefenseAndFinish = function () {
            self.saveDefenseConfig(true).always(finishToast);
          };

          if (quotasPayload.length > 0) {
            const qBody = { quotas: quotasPayload };
            if (self.selectedTermId) qBody.term_id = self.selectedTermId;
            $.ajax({
              url: '/api/v1/datn/lecturer-quotas',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify(qBody),
              success: saveDefenseAndFinish,
              error: function (xhr) {
                const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Đã lưu quy định đợt nhưng lỗi khi lưu chỉ tiêu riêng từng GVHD.';
                app.showPopup({ title: 'Lỗi lưu chỉ tiêu GVHD', message: app.escapeHtml(msg), type: 'error' });
              }
            });
          } else {
            saveDefenseAndFinish();
          }
        },
        error: function (xhr) {
          const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu thiết lập quy định.';
          app.showPopup({ title: 'Lỗi lưu thiết lập', message: app.escapeHtml(msg), type: 'error' });
        },
        complete: function () {
          $btn.prop('disabled', false).html('<i class="fa-solid fa-floppy-disk"></i> Lưu tất cả thiết lập');
        }
      });
    }
  });
});
