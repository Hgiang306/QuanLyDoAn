define(function (require) {
  "use strict";

  var $ = require('jquery'),
      _ = require('underscore'),
      Gonrin = require('gonrin');
  var template = require('text!./tpl/report.html');
  var ReminderModal = require('app/common/ReminderModal');

  var MILESTONES = [
    { id: 1, name: 'GĐ 1: Khảo sát & Đề cương', weeks: 'Tuần 1 - 2', startW: 1, endW: 2 },
    { id: 2, name: 'GĐ 2: Kiến trúc & Database', weeks: 'Tuần 3 - 4', startW: 3, endW: 4 },
    { id: 3, name: 'GĐ 3: Phát triển Backend API', weeks: 'Tuần 5 - 6', startW: 5, endW: 6 },
    { id: 4, name: 'GĐ 4: Phát triển Frontend UI', weeks: 'Tuần 7 - 8', startW: 7, endW: 8 },
    { id: 5, name: 'GĐ 5: Kiểm thử & Đóng gói', weeks: 'Tuần 9 - 10', startW: 9, endW: 10 },
    { id: 6, name: 'GĐ 6: Viết Khóa luận & Bảo vệ', weeks: 'Tuần 11 - 12', startW: 11, endW: 12 }
  ];

  return Gonrin.View.extend({
    template: template,
    projects: [],
    tasks: [],
    weeklyReports: [],
    overdueList: [],
    selectedOverduePids: {},
    minOverdueWeeks: 1,
    terms: [],
    activeTerm: null,
    quickStatsWeek: null,
    selectedProjectId: '__all__',
    donutChart: null,
    overduePage: 1,
    overduePageSize: 10,
    overdueSortField: '',
    overdueSortDir: '',
    colFilters: {},

    events: {
      'change #report-project-select': 'onProjectChange',
      'click #btn-report-export-excel': 'onExportExcel',
      'click #btn-report-export-pdf': 'onExportPdf',
      'change #report-overdue-min': 'onOverdueMinChange',
      'click #btn-report-remind-selected': 'onRemindSelected',
      'change #chk-overdue-all': 'onToggleOverdueAll',
      'change .chk-overdue-row': 'onToggleOverdueRow',
      'click .v3-overdue-row': 'onOpenReviewProject'
    },

    render: function () {
      var self = this;
      self.$el.html(self.template);
      self.minOverdueWeeks = parseInt(self.$('#report-overdue-min').val(), 10) || 1;
      self.loadData();
      return this;
    },

    remove: function () {
      if (this.donutChart && typeof this.donutChart.destroy === 'function') {
        this.donutChart.destroy();
        this.donutChart = null;
      }
      return Gonrin.View.prototype.remove.apply(this, arguments);
    },

    safeGetJson: function (url) {
      var dfd = $.Deferred();
      const request = /^\/api\/v1\/(project|employee|task)(\?|$)/.test(url)
        ? gonrinApp().fetchAllPages(url) : $.getJSON(url);
      request.done(function (res) {
        dfd.resolve(res);
      }).fail(function (xhr) {
        const app = gonrinApp();
        if (app && app.showToast) app.showToast('Không tải được dữ liệu. Vui lòng thử lại.', 'error');
        dfd.reject(xhr);
      });
      return dfd.promise();
    },

    loadData: function () {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;

      $.when(
        self.safeGetJson('/api/v1/project?results_per_page=1000'),
        self.safeGetJson('/api/v1/task?results_per_page=1000'),
        self.safeGetJson('/api/v1/datn/weekly-reports'),
        self.safeGetJson('/api/v1/datn/terms')
      ).done(function (projRes, taskRes, weeklyRes, termsRes) {
        if (app && app.currentView && app.currentView !== self) return;

        self.projects = (projRes && projRes.objects) || [];
        self.tasks = (taskRes && taskRes.objects) || [];
        self.weeklyReports = (weeklyRes && weeklyRes.objects) || [];
        self.extensionsByProject = (weeklyRes && weeklyRes.extensions) || {};
        self.serverClockOffsetMs = ((weeklyRes && weeklyRes.server_now) || Math.floor(Date.now() / 1000)) * 1000 - Date.now();
        self.terms = (termsRes && termsRes.terms) || [];

        self.activeTerm = (app && typeof app.getSelectedTerm === 'function')
          ? app.getSelectedTerm(self.terms)
          : null;

        self.renderProjectDropdown();
        self.renderReport();
        self.loadOverdueStudents();
      });
    },

    applyTermSelection: function (term) {
      var self = this;
      self.activeTerm = term || null;
      self.quickStatsWeek = null;
      self.selectedOverduePids = {};
      self.overduePage = 1;
      self.colFilters = {};
      self.renderProjectDropdown();
      self.renderReport();
      self.loadOverdueStudents();
    },

    onProjectChange: function (e) {
      this.selectedProjectId = $(e.currentTarget).val() || '__all__';
      this.overduePage = 1;
      this.renderReport();
      this.renderOverduePanel();
    },

    onOverdueMinChange: function (e) {
      this.minOverdueWeeks = parseInt($(e.currentTarget).val(), 10) || 1;
      this.selectedOverduePids = {};
      this.overduePage = 1;
      this.loadOverdueStudents();
    },

    loadOverdueStudents: function () {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var params = ['min_overdue=' + encodeURIComponent(self.minOverdueWeeks || 1)];
      if (self.activeTerm && self.activeTerm.id) {
        params.push('term_id=' + encodeURIComponent(self.activeTerm.id));
      }
      self.safeGetJson('/api/v1/datn/overdue-students?' + params.join('&')).done(function (res) {
        if (app && app.currentView && app.currentView !== self) return;
        self.overdueList = (res && res.objects) || [];
        self.renderOverduePanel();
      });
    },

    getVisibleOverdueList: function () {
      var self = this;
      var list = self.overdueList || [];
      if (self.selectedProjectId && self.selectedProjectId !== '__all__') {
        list = list.filter(function (it) {
          return String(it.project_id) === String(self.selectedProjectId);
        });
      }
      return list;
    },

    syncOverdueRemindBtn: function () {
      var self = this;
      var visible = self.getVisibleOverdueList();
      var cnt = visible.filter(function (it) {
        return !!self.selectedOverduePids[String(it.project_id)];
      }).length;
      self.$('#btn-report-remind-selected')
        .prop('disabled', cnt === 0)
        .html('<i class="fa-solid fa-paper-plane"></i> Gửi nhắc nhở (' + cnt + ')');
      var allChecked = visible.length > 0 && cnt === visible.length;
      self.$('#chk-overdue-all').prop('checked', allChecked);
    },

    onToggleOverdueAll: function (e) {
      var self = this;
      var checked = $(e.currentTarget).is(':checked');
      self.selectedOverduePids = {};
      if (checked) {
        self.getVisibleOverdueList().forEach(function (it) {
          self.selectedOverduePids[String(it.project_id)] = true;
        });
      }
      self.$('.chk-overdue-row').prop('checked', checked);
      self.syncOverdueRemindBtn();
    },

    onToggleOverdueRow: function (e) {
      e.stopPropagation();
      var $chk = $(e.currentTarget);
      var pid = String($chk.attr('data-pid') || '');
      if ($chk.is(':checked')) this.selectedOverduePids[pid] = true;
      else delete this.selectedOverduePids[pid];
      this.syncOverdueRemindBtn();
    },

    openReminderForItems: function (items) {
      var self = this;
      var termLbl = self.activeTerm
        ? ((self.activeTerm.cohort ? (self.activeTerm.cohort + ' • ') : '') + (self.activeTerm.batch || ''))
        : '';
      ReminderModal.open({
        items: items,
        termId: (self.activeTerm && self.activeTerm.id) ? String(self.activeTerm.id) : '',
        termLabel: termLbl,
        onSuccess: function () {
          self.selectedOverduePids = {};
          self.loadOverdueStudents();
        }
      });
    },

    onRemindSelected: function () {
      var self = this;
      var selected = self.getVisibleOverdueList().filter(function (it) {
        return !!self.selectedOverduePids[String(it.project_id)];
      });
      self.openReminderForItems(selected);
    },

    onRemindSingle: function (e) {
      var pid = String($(e.currentTarget).attr('data-pid') || '');
      var item = (this.overdueList || []).find(function (it) { return String(it.project_id) === pid; });
      if (item) this.openReminderForItems([item]);
    },

    onOpenReviewProject: function (e) {
      if (e && e.target && $(e.target).closest('input, label, button, a, .v3-col-check').length) return;
      var pid = String($(e.currentTarget).attr('data-pid') || '');
      if (!pid) return;
      sessionStorage.setItem('datn_target_project_id', pid);
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      if (app && app.getRouter && app.getRouter()) {
        app.getRouter().navigate('review', { trigger: true });
      } else {
        window.location.hash = 'review';
      }
    },

    formatReminderTime: function (ts) {
      if (!ts) return 'Chưa nhắc';
      var d = new Date(Number(ts) * 1000);
      if (isNaN(d.getTime())) return 'Chưa nhắc';
      return String(d.getHours()).padStart(2, '0') + ':' +
        String(d.getMinutes()).padStart(2, '0') + ' • ' +
        String(d.getDate()).padStart(2, '0') + '/' +
        String(d.getMonth() + 1).padStart(2, '0');
    },

    renderOverduePanel: function () {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      var baseList = self.getVisibleOverdueList();
      var fOvLec = Array.isArray(self.colFilters.ov_lec) ? self.colFilters.ov_lec : [];
      var fOvType = Array.isArray(self.colFilters.ov_type) ? self.colFilters.ov_type : [];
      var fOvRem = Array.isArray(self.colFilters.ov_rem) ? self.colFilters.ov_rem : [];

      var list = baseList.filter(function (it) {
        if (fOvLec.length > 0 && fOvLec.indexOf(String(it.lecturer || 'Chưa chỉ định')) === -1) return false;
        if (fOvType.length > 0) {
          var hasMiss = !!(it.missing_overdue_weeks && it.missing_overdue_weeks.length);
          var hasNw = !!(it.needs_work_weeks && it.needs_work_weeks.length);
          var matched = (fOvType.indexOf('missing') !== -1 && hasMiss) || (fOvType.indexOf('needs_work') !== -1 && hasNw);
          if (!matched) return false;
        }
        if (fOvRem.length > 0) {
          var rk = it.last_reminded_at ? 'reminded' : 'unreminded';
          if (fOvRem.indexOf(rk) === -1) return false;
        }
        return true;
      });
      if (self.overdueSortField && app && typeof app.sortItems === 'function') {
        list = app.sortItems(list, self.overdueSortField, self.overdueSortDir, function (it, key) {
          if (key === 'student') return app.viNameSortKey(it.students || '');
          if (key === 'project') return (it.code || '') + ' ' + (it.name || '');
          if (key === 'overdue') return (it.missing_overdue_weeks ? it.missing_overdue_weeks.length : 0) + (it.needs_work_weeks ? it.needs_work_weeks.length : 0);
          if (key === 'reminded') return Number(it.last_reminded_at || 0);
          return '';
        });
      }
      self.$('#report-overdue-count').text(list.length + ' đề tài trễ hạn');

      var $wrap = self.$('#report-overdue-container');
      if (list.length === 0) {
        var emptyTitle = (self.minOverdueWeeks > 1)
          ? ('Không có sinh viên nào trễ từ ' + self.minOverdueWeeks + ' tuần trở lên')
          : 'Không có sinh viên nào trễ hạn';
        var emptyDesc = (self.minOverdueWeeks > 1)
          ? 'Thử chọn lại bộ lọc "Trễ từ 1 tuần" để xem các đề tài mới trễ 1 tuần.'
          : 'Tất cả sinh viên thuộc phạm vi đang xem đều đang nộp đúng hạn (hoặc chưa tới hạn tuần).';
        $wrap.html(
          '<div class="v3-empty-state v3-p-empty">' +
            '<i class="fa-regular fa-circle-check empty-icon v3-text-success v3-text-32"></i>' +
            '<div class="empty-title v3-text-13">' + emptyTitle + '</div>' +
            '<div class="empty-desc">' + emptyDesc + '</div>' +
            ((fOvLec.length || fOvType.length || fOvRem.length)
              ? '<div class="v3-mt-10"><button type="button" class="v3-btn v3-btn-outline v3-btn-sm btn-ov-clear-col-filters"><i class="fa-solid fa-rotate-left"></i> Xóa bộ lọc cột</button></div>'
              : '') +
          '</div>'
        );
        $wrap.find('.btn-ov-clear-col-filters').on('click', function () {
          self.colFilters.ov_lec = []; self.colFilters.ov_type = []; self.colFilters.ov_rem = [];
          self.overduePage = 1; self.renderOverduePanel();
        });
        self.syncOverdueRemindBtn();
        return;
      }

      var pg = app && typeof app.paginateList === 'function'
        ? app.paginateList(list, self.overduePage, self.overduePageSize)
        : { items: list, total: list.length, page: 1, pageSize: list.length || 10, totalPages: 1, startIdx: 0 };
      self.overduePage = pg.page;

      var rowsHtml = pg.items.map(function (it) {
        var pid = String(it.project_id);
        var checked = self.selectedOverduePids[pid] ? ' checked' : '';
        var fmtWeeks = function (arr) {
          if (!Array.isArray(arr) || !arr.length) return '';
          var nums = arr.map(function (x) { return parseInt(x, 10); }).filter(function (n) { return !isNaN(n); });
          if (!nums.length) return '';
          var isConsec = nums.length >= 3 && nums.every(function (n, idx) { return idx === 0 || n === nums[idx - 1] + 1; });
          if (isConsec) return 'T' + nums[0] + '–T' + nums[nums.length - 1] + ' (' + nums.length + 't)';
          return 'T' + nums.join(', T');
        };
        var badges = [];
        if (it.missing_overdue_weeks && it.missing_overdue_weeks.length) {
          var fullMissing = 'Chưa nộp T' + it.missing_overdue_weeks.join(', T');
          badges.push('<span class="v3-badge v3-badge-danger" title="' + _.escape(fullMissing) + '">Chưa nộp ' + fmtWeeks(it.missing_overdue_weeks) + '</span>');
        }
        if (it.needs_work_weeks && it.needs_work_weeks.length) {
          var fullNw = 'Cần sửa T' + it.needs_work_weeks.join(', T');
          badges.push('<span class="v3-badge v3-badge-warning" title="' + _.escape(fullNw) + '">Cần sửa ' + fmtWeeks(it.needs_work_weeks) + '</span>');
        }
        var remInfo = it.last_reminded_at
          ? ('<span class="v3-text-12">' + _.escape(self.formatReminderTime(it.last_reminded_at)) + '</span>' +
             (it.last_reminded_by ? ('<div class="v3-text-11 v3-text-muted">' + _.escape(it.last_reminded_by) + '</div>') : ''))
          : '<span class="v3-text-12 v3-text-muted">Chưa nhắc</span>';

        return (
          '<tr class="v3-pointer-row v3-overdue-row" data-pid="' + _.escape(pid) + '" title="Nhấn để xem chi tiết báo cáo tuần">' +
            '<td class="v3-col-check"><input type="checkbox" class="chk-overdue-row" data-pid="' + _.escape(pid) + '"' + checked + '></td>' +
            '<td>' +
              '<div class="v3-title-12">' + _.escape(it.students || 'Chưa gán SV') + '</div>' +
              (it.classes && it.classes !== '—' ? ('<div class="v3-text-11 v3-text-muted">Lớp: ' + _.escape(it.classes) + '</div>') : '') +
            '</td>' +
            '<td>' +
              '<div class="v3-title-12">' + _.escape(it.code) + ' — ' + _.escape(it.name) + '</div>' +
              '<div class="v3-text-11 v3-text-muted">GVHD: ' + _.escape(it.lecturer || 'Chưa chỉ định') + ' • Đạt ' + it.pct + '%</div>' +
            '</td>' +
            '<td><div class="v3-overdue-badges">' + badges.join('') + '</div></td>' +
            '<td>' + remInfo + '</td>' +
          '</tr>'
        );
      }).join('');

      var ovLecOpts = app && app.buildDistinctFilterOptions
        ? app.buildDistinctFilterOptions(baseList, function (it) { return it.lecturer || ''; }, 'Chưa chỉ định')
        : [];
      var ovTypeOpts = [
        { value: 'missing', label: 'Chưa nộp quá hạn', dotCls: 'is-red', count: baseList.filter(function (it) { return !!(it.missing_overdue_weeks && it.missing_overdue_weeks.length); }).length },
        { value: 'needs_work', label: 'Cần sửa lại', dotCls: 'is-yellow', count: baseList.filter(function (it) { return !!(it.needs_work_weeks && it.needs_work_weeks.length); }).length }
      ];
      var ovRemOpts = [
        { value: 'reminded', label: 'Đã gửi nhắc nhở', dotCls: 'is-green', count: baseList.filter(function (it) { return !!it.last_reminded_at; }).length },
        { value: 'unreminded', label: 'Chưa nhắc', dotCls: 'is-gray', count: baseList.filter(function (it) { return !it.last_reminded_at; }).length }
      ];

      $wrap.html(
        '<div class="v3-table-wrap">' +
          '<table class="v3-table v3-tbl-fixed v3-tbl-report-overdue">' +
            '<thead>' +
              '<tr>' +
                '<th><input type="checkbox" id="chk-overdue-all" title="Chọn tất cả"></th>' +
                app.renderAntTh({ label: 'Sinh viên', sortKey: 'student', activeField: self.overdueSortField, activeDir: self.overdueSortDir }) +
                app.renderAntTh({ label: 'Đề tài & GVHD', sortKey: 'project', activeField: self.overdueSortField, activeDir: self.overdueSortDir, filterKey: 'ov_lec', filterOptions: ovLecOpts, activeFilters: fOvLec }) +
                app.renderAntTh({ label: 'Tuần trễ / Cần sửa', sortKey: 'overdue', activeField: self.overdueSortField, activeDir: self.overdueSortDir, filterKey: 'ov_type', filterOptions: ovTypeOpts, activeFilters: fOvType }) +
                app.renderAntTh({ label: 'Nhắc gần nhất', sortKey: 'reminded', activeField: self.overdueSortField, activeDir: self.overdueSortDir, filterKey: 'ov_rem', filterOptions: ovRemOpts, activeFilters: fOvRem }) +
              '</tr>' +
            '</thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div id="report-overdue-pagination-footer"></div>'
      );
      if (app && typeof app.bindAntTable === 'function') {
        app.bindAntTable($wrap, {
          state: self,
          sortFieldKey: 'overdueSortField',
          sortDirKey: 'overdueSortDir',
          filtersKey: 'colFilters',
          pageKey: 'overduePage',
          onChange: function () { self.renderOverduePanel(); }
        });
      }
      if (app && typeof app.renderPaginationFooter === 'function') {
        app.renderPaginationFooter($wrap.find('#report-overdue-pagination-footer'), {
          total: pg.total,
          page: pg.page,
          pageSize: pg.pageSize,
          totalPages: pg.totalPages,
          itemLabel: 'sinh viên',
          onPageChange: function (nextPage) {
            self.overduePage = nextPage;
            self.renderOverduePanel();
          },
          onPageSizeChange: function (nextSize) {
            self.overduePageSize = nextSize;
            self.overduePage = 1;
            self.renderOverduePanel();
          }
        });
      }
      self.syncOverdueRemindBtn();
    },

    buildProgressExportUrl: function (endpoint) {
      var params = [];
      if (this.activeTerm && this.activeTerm.id) {
        params.push('term_id=' + encodeURIComponent(this.activeTerm.id));
      }
      if (this.selectedProjectId && this.selectedProjectId !== '__all__') {
        params.push('project_id=' + encodeURIComponent(this.selectedProjectId));
      }
      return endpoint + (params.length ? ('?' + params.join('&')) : '');
    },

    onExportExcel: function () {
      window.location.href = this.buildProgressExportUrl('/api/v1/datn/export-progress');
    },

    onExportPdf: function () {
      window.location.href = this.buildProgressExportUrl('/api/v1/datn/export-progress-pdf');
    },

    getScopedProjects: function () {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var list = (self.projects || []).filter(function (p) {
        if (!p || !p.id) return false;
        if (localStorage.getItem('datn_deleted_' + p.id) === 'true') return false;
        return true;
      });

      if (app && typeof app.filterProjectsForCurrentUser === 'function') {
        list = app.filterProjectsForCurrentUser(list);
      }

      if (self.activeTerm && app && typeof app.projectMatchesTerm === 'function') {
        list = list.filter(function (p) {
          return app.projectMatchesTerm(p, self.activeTerm);
        });
      }

      return list;
    },

    projectHasStudents: function (p) {
      if (!p || !Array.isArray(p.members)) return false;
      return p.members.some(function (m) {
        return m && (
          m.role_code === 'student' ||
          (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1)
        );
      });
    },

    getActivityIndex: function () {
      var self = this;
      var byProj = {};

      (self.tasks || []).forEach(function (t, idx) {
        if (!t || !t.project_id) return;
        var pid = String(t.project_id);
        if (!byProj[pid]) byProj[pid] = { tasks: [], reportsByWeek: {}, reportCount: 0 };
        byProj[pid].tasks.push({ task: t, idx: idx });
      });

      (self.weeklyReports || []).forEach(function (r) {
        if (!r || !r.project_id) return;
        var pid = String(r.project_id);
        var w = parseInt(r.week, 10);
        if (isNaN(w) || w < 1 || w > 12) return;
        if (!byProj[pid]) byProj[pid] = { tasks: [], reportsByWeek: {}, reportCount: 0 };
        if (!byProj[pid].reportsByWeek[w]) byProj[pid].reportCount++;
        byProj[pid].reportsByWeek[w] = r;
      });

      return byProj;
    },

    isTrackableProject: function (p, activityByProj) {
      if (!p || !p.id) return false;
      var stNum = Number(p.status);
      if (stNum === 0 || stNum === 4) return false; // Exclude pending proposals & rejected topics
      if (stNum === 2 || stNum === 3) return true;  // Completed topics
      if (this.projectHasStudents(p)) return true;
      var act = activityByProj && activityByProj[String(p.id)];
      return !!(act && (act.tasks.length > 0 || act.reportCount > 0));
    },

    getTrackableProjects: function (activityByProj) {
      var self = this;
      var scoped = self.getScopedProjects();
      return scoped.filter(function (p) {
        return self.isTrackableProject(p, activityByProj);
      });
    },

    renderProjectDropdown: function () {
      var self = this;
      var $select = self.$('#report-project-select');
      if ($select.length === 0) return;

      var activityByProj = self.getActivityIndex();
      var trackable = self.getTrackableProjects(activityByProj);

      var sorted = trackable.slice().sort(function (a, b) {
        var actA = activityByProj[String(a.id)];
        var actB = activityByProj[String(b.id)];
        var scoreA = actA ? (actA.tasks.length + actA.reportCount) : 0;
        var scoreB = actB ? (actB.tasks.length + actB.reportCount) : 0;
        if (scoreA !== scoreB) return scoreB - scoreA;
        return String(a.code || a.name || '').localeCompare(String(b.code || b.name || ''), 'vi', { numeric: true });
      });

      var hasSelected = sorted.some(function (p) {
        return String(p.id) === String(self.selectedProjectId);
      });
      if (self.selectedProjectId !== '__all__' && !hasSelected) {
        self.selectedProjectId = '__all__';
      }

      var opts = ['<option value="__all__">Tất cả đồ án có SV (' + sorted.length + ')</option>'];
      sorted.forEach(function (p) {
        var pid = String(p.id);
        var act = activityByProj[pid];
        var label = (p.code ? (p.code + ' — ') : '') + (p.name || 'Đồ án không tên');
        var repCnt = act ? act.reportCount : 0;
        var taskCnt = act ? act.tasks.length : 0;
        if (repCnt > 0 || taskCnt > 0) {
          var parts = [];
          if (repCnt > 0) parts.push(repCnt + '/12 tuần');
          if (taskCnt > 0) parts.push(taskCnt + ' task');
          label += ' (' + parts.join(', ') + ')';
        } else {
          label += ' (Chưa nộp)';
        }
        opts.push('<option value="' + _.escape(pid) + '">' + _.escape(label) + '</option>');
      });

      $select.html(opts.join(''));
      $select.val(self.selectedProjectId);
    },

    getReportNowSec: function () {
      return Math.floor((Date.now() + (this.serverClockOffsetMs || 0)) / 1000);
    },

    getTodayIsoDate: function () {
      return new Date((this.getReportNowSec() + 7 * 3600) * 1000).toISOString().slice(0, 10);
    },

    getTermForProject: function (p) {
      var self = this;
      if (self.activeTerm) return self.activeTerm;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      if (!p || !app || typeof app.projectMatchesTerm !== 'function') return null;
      return (self.terms || []).find(function (t) {
        return app.projectMatchesTerm(p, t);
      }) || null;
    },

    getProjectWeekEndDates: function (p) {
      var term = this.getTermForProject(p);
      var map = {};
      if (term && Array.isArray(term.weeks) && term.weeks.length > 0) {
        term.weeks.forEach(function (wk) {
          if (wk && wk.week && wk.end_date) {
            map[parseInt(wk.week, 10)] = String(wk.end_date).slice(0, 10);
          }
        });
        return map;
      }

      var startIso = (term && term.start_date) ? String(term.start_date).slice(0, 10) : '';
      if (!startIso && p && p.start_date) {
        var num = Number(p.start_date);
        if (num && !isNaN(num)) {
          var sd = new Date(num > 1000000000000 ? num : num * 1000);
          if (!isNaN(sd.getTime())) {
            startIso = sd.getFullYear() + '-' +
              String(sd.getMonth() + 1).padStart(2, '0') + '-' +
              String(sd.getDate()).padStart(2, '0');
          }
        }
      }
      if (!startIso) return map;

      var base = new Date(startIso + 'T00:00:00');
      if (isNaN(base.getTime())) return map;
      for (var w = 1; w <= 12; w++) {
        var endD = new Date(base.getTime() + ((w * 7) - 1) * 86400000);
        map[w] = endD.getFullYear() + '-' +
          String(endD.getMonth() + 1).padStart(2, '0') + '-' +
          String(endD.getDate()).padStart(2, '0');
      }
      return map;
    },

    getTaskWeek: function (t, idx) {
      if (!t) return 1;
      var w = null;
      if (t.week) w = parseInt(t.week, 10);
      else if (t.tags && t.tags.week) w = parseInt(t.tags.week, 10);
      else if (t.component_name && /Tuần\s*(\d+)/i.test(t.component_name)) {
        w = parseInt(RegExp.$1, 10);
      } else if (t.code && t.code.indexOf('-') !== -1) {
        var num = parseInt(t.code.split('-')[1], 10);
        if (!isNaN(num) && num >= 1 && num <= 6) {
          w = num * 2 - 1;
        }
      } else if (t.ordinal !== undefined && t.ordinal !== null) {
        var oIdx = Math.floor(parseInt(t.ordinal, 10) / 10);
        if (!isNaN(oIdx) && oIdx >= 0 && oIdx < 6) {
          w = oIdx * 2 + 1;
        }
      }
      if (!w || isNaN(w)) {
        w = ((idx || 0) % 6) * 2 + 1;
      }
      return Math.max(1, Math.min(12, w));
    },

    getTaskDueTimestamp: function (t) {
      if (!t) return null;
      if (t.end_time) {
        var num = Number(t.end_time);
        if (!isNaN(num) && num > 0) {
          return num > 1000000000000 ? Math.floor(num / 1000) : num;
        }
      }
      var dueStr = t.due_date || (t.tags && t.tags.due_date) || '';
      if (dueStr) {
        var parsed = new Date(String(dueStr).slice(0, 10) + 'T23:59:59');
        if (!isNaN(parsed.getTime())) {
          return Math.floor(parsed.getTime() / 1000);
        }
      }
      return null;
    },

    classifyTaskBucket: function (t, nowSec) {
      var st = t && t.status;
      if (st === 'done' || st === 3 || st === 4) return 'completed';
      if (st === 'overdue') return 'overdue';
      var dueSec = this.getTaskDueTimestamp(t);
      if (dueSec && nowSec > dueSec) return 'overdue';
      if (st === 'in_progress' || st === 2 || st === 'review' || st === 5) return 'in_progress';
      return 'not_started';
    },

    hasReportBody: function (r) {
      return !!(r && (
        (r.goal && r.goal.trim()) ||
        (r.result && r.result.trim()) ||
        (r.issues && r.issues.trim()) ||
        (r.github && r.github.trim()) ||
        (r.docs && r.docs.trim()) ||
        (r.video && r.video.trim())
      ));
    },

    evaluateProjectWeek: function (p, w, report, weekTasks, weekEndIso, nowSec) {
      var stNum = Number(p.status);
      if (stNum === 2 || stNum === 3) {
        return { bucket: 'completed', reason: 'project_completed' };
      }

      if (report && this.hasReportBody(report)) {
        var ev = report.evalStatus || 'pending';
        if (ev === 'passed' || ev === 'excellent') {
          return { bucket: 'completed', reason: 'report_approved' };
        }
        if (ev === 'needs_work') {
          return { bucket: 'overdue', reason: 'report_needs_work' };
        }
        return { bucket: 'in_progress', reason: 'report_pending' };
      }

      const extensions = (this.extensionsByProject || {})[String(p.id)] || {};
      const extension = extensions[w] || (report && report.extension) || {};
      const originalDeadline = weekEndIso ? Date.parse(weekEndIso + 'T23:59:59+07:00') / 1000 : 0;
      const deadline = Math.max(originalDeadline || 0, Number(extension.extended_until) || 0);
      const isOverdue = deadline > 0 && nowSec > deadline;

      if (weekTasks && weekTasks.length > 0) {
        var buckets = weekTasks.map(function (entry) {
          return this.classifyTaskBucket(entry.task, nowSec);
        }, this);
        if (buckets.every(function (b) { return b === 'completed'; })) {
          return { bucket: 'completed', reason: 'tasks_done' };
        }
        if (buckets.indexOf('overdue') !== -1) {
          return { bucket: 'overdue', reason: 'task_overdue' };
        }
        if (buckets.indexOf('in_progress') !== -1 || buckets.indexOf('completed') !== -1) {
          return { bucket: 'in_progress', reason: 'tasks_in_progress' };
        }
        if (isOverdue) {
          return { bucket: 'overdue', reason: 'week_missing_overdue' };
        }
        return { bucket: 'not_started', reason: 'tasks_todo' };
      }

      if (isOverdue) {
        return { bucket: 'overdue', reason: 'week_missing_overdue' };
      }
      return { bucket: 'not_started', reason: 'week_upcoming' };
    },

    buildReportData: function () {
      var self = this;
      var scopedAll = self.getScopedProjects();
      var activityByProj = self.getActivityIndex();
      var trackableProjects = scopedAll.filter(function (p) {
        return self.isTrackableProject(p, activityByProj);
      });

      var targetProjects = self.selectedProjectId === '__all__'
        ? trackableProjects
        : trackableProjects.filter(function (p) { return String(p.id) === String(self.selectedProjectId); });

      const nowSec = self.getReportNowSec();
      var items = [];
      var submittedReportWeeks = 0;
      var missingOverdueWeeks = 0;
      var taskLinkedCount = 0;

      targetProjects.forEach(function (p) {
        var pid = String(p.id);
        var act = activityByProj[pid] || { tasks: [], reportsByWeek: {}, reportCount: 0 };
        var weekEndDates = self.getProjectWeekEndDates(p);
        var tasksByWeek = {};

        act.tasks.forEach(function (entry) {
          taskLinkedCount++;
          var tw = self.getTaskWeek(entry.task, entry.idx);
          if (!tasksByWeek[tw]) tasksByWeek[tw] = [];
          tasksByWeek[tw].push(entry);
        });

        for (var w = 1; w <= 12; w++) {
          var rep = act.reportsByWeek[w] || null;
          if (rep && self.hasReportBody(rep)) submittedReportWeeks++;
          var evalRes = self.evaluateProjectWeek(
            p,
            w,
            rep,
            tasksByWeek[w] || [],
            weekEndDates[w] || '',
            nowSec
          );
          if (evalRes.reason === 'week_missing_overdue') missingOverdueWeeks++;
          items.push({
            projectId: pid,
            week: w,
            bucket: evalRes.bucket,
            reason: evalRes.reason
          });
        }
      });

      return {
        scopedTotal: scopedAll.length,
        trackableCount: trackableProjects.length,
        targetProjects: targetProjects,
        items: items,
        submittedReportWeeks: submittedReportWeeks,
        missingOverdueWeeks: missingOverdueWeeks,
        taskLinkedCount: taskLinkedCount
      };
    },

    renderReport: function () {
      var self = this;
      var data = self.buildReportData();
      var items = data.items;
      var total = items.length;
      var completed = 0;

      items.forEach(function (it) {
        if (it.bucket === 'completed') completed++;
      });

      var rate = total > 0 ? Math.round((completed / total) * 100) : 0;
      self.$('#report-rate-text').text(rate + '%');

      var scopeLabel = self.activeTerm
        ? ((self.activeTerm.cohort ? (self.activeTerm.cohort + ' • ') : '') + (self.activeTerm.batch || 'Đợt ĐATN'))
        : 'Tất cả các đợt';
      self.$('#report-source-note').text(
        scopeLabel + ' • ' + data.targetProjects.length + '/' + data.scopedTotal + ' đồ án có SV • Đã nộp ' + data.submittedReportWeeks + '/' + total + ' tuần'
      );

      self.renderWeekQuickStats();
      self.renderDonut(rate);
      self.renderMilestones(items);
    },

    renderWeekQuickStats: function () {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      var $slot = self.$('#report-week-quick-slot');
      if ($slot.length === 0 || !app || typeof app.renderWeekQuickStatsWidget !== 'function') return;

      var activityByProj = self.getActivityIndex();
      var reportsByProj = {};
      Object.keys(activityByProj).forEach(function (pid) {
        reportsByProj[pid] = activityByProj[pid].reportsByWeek || {};
      });

      app.renderWeekQuickStatsWidget($slot, {
        term: self.activeTerm,
        projects: self.getScopedProjects(),
        reportsByProject: reportsByProj,
        tasks: self.tasks || [],
        selectedWeek: self.quickStatsWeek,
        todayIso: self.getTodayIsoDate(),
        showReportLink: false,
        onWeekChange: function (newWeek) {
          self.quickStatsWeek = newWeek;
          self.renderWeekQuickStats();
        }
      });
    },

    renderDonut: function (rate) {
      var self = this;
      var ctx = self.$('#reportRateDonut')[0];
      if (self.donutChart && typeof self.donutChart.destroy === 'function') {
        self.donutChart.destroy();
        self.donutChart = null;
      }
      if (ctx && window.Chart) {
        self.donutChart = new Chart(ctx, {
          type: 'doughnut',
          data: {
            datasets: [{
              data: rate > 0 ? [rate, 100 - rate] : [0, 100],
              backgroundColor: ['#226bda', '#f1f5f9'],
              borderWidth: 0
            }]
          },
          options: {
            cutoutPercentage: 80,
            responsive: true,
            maintainAspectRatio: false,
            tooltips: { enabled: false }
          }
        });
      }
    },

    renderMilestones: function (items) {
      var self = this;

      var html = MILESTONES.map(function (m) {
        var mItems = (items || []).filter(function (it) {
          return it.week >= m.startW && it.week <= m.endW;
        });

        var doneItems = mItems.filter(function (it) { return it.bucket === 'completed'; });
        var inProgItems = mItems.filter(function (it) { return it.bucket === 'in_progress'; });
        var overdueItems = mItems.filter(function (it) { return it.bucket === 'overdue'; });

        var total = mItems.length;
        var progress = total > 0 ? Math.round((doneItems.length / total) * 100) : 0;
        var hasIssueOnly = (progress === 0 && inProgItems.length === 0 && overdueItems.length > 0);
        var progressCls = progress === 100
          ? 'v3-text-success'
          : (hasIssueOnly ? 'v3-text-danger' : (progress > 0 ? 'v3-text-primary' : 'v3-text-muted'));
        var barColorCls = progress === 100
          ? 'v3-bar-green'
          : (progress > 0 || inProgItems.length > 0 ? 'v3-bar-orange' : 'v3-bar-gray');
        var pctWidth = Math.round(progress / 5) * 5;
        if (pctWidth > 100) pctWidth = 100;

        var statusInfo;
        if (total === 0) {
          statusInfo = 'Chưa có đồ án có SV';
        } else if (progress === 100) {
          statusInfo = 'Hoàn thành (' + doneItems.length + '/' + total + ')';
        } else {
          var parts = [doneItems.length + '/' + total + ' đạt'];
          if (inProgItems.length > 0) parts.push(inProgItems.length + ' chờ duyệt');
          if (overdueItems.length > 0) parts.push(overdueItems.length + ' quá hạn');
          if (inProgItems.length === 0 && overdueItems.length === 0 && doneItems.length === 0) {
            statusInfo = 'Chưa tới hạn (' + total + ' tuần)';
          } else {
            statusInfo = parts.join(' • ');
          }
        }

        return (
          '<div class="v3-milestone-item">' +
            '<div class="v3-milestone-header">' +
              '<span>' + m.name + ' <span class="v3-milestone-sub">(' + m.weeks + ' • ' + statusInfo + ')</span></span>' +
              '<span class="' + progressCls + '">' + progress + '%</span>' +
            '</div>' +
            '<div class="v3-milestone-bar-wrap">' +
              '<div class="v3-milestone-bar ' + barColorCls + ' v3-w-pct-' + pctWidth + '"></div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      self.$('#report-milestones-container').html(html);
    }
  });
});
