define(function (require) {
  "use strict";

  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');
  var template = require('text!./tpl/projects.html');

  return Gonrin.View.extend({
    template: template,
    filterStatus: 'all',
    filterType: 'individual',
    filterCohort: 'all',
    filterBatch: 'all',
    searchQuery: '',
    currentPage: 1,
    pageSize: 10,
    sortField: '',
    sortDir: '',
    colFilters: {},
    selectedIds: {},
    viewMode: 'kanban', // 'kanban', 'list', 'graph'
    chartType: 'bar',   // 'bar', 'line', 'doughnut'
    graphGroupBy: 'status', // 'status', 'gvhd', 'batch'
    graphPage: 1,
    graphPageSize: 12,
    chartInstance: null,
    projects: [],
    employees: [],
    terms: [],
    tasks: [],
    tasksByProject: {},
    weeklyReportsByProject: {},
    filterYear: 'all',
    settings: {
      max_topics_per_gvhd: 5,
      max_students_per_topic: 2,
      max_students_per_gvhd: 8,
      term_name: '',
      term_start_date: '',
      term_end_date: ''
    },

    render: function () {
      var self = this;
      self.$el.html(self.template);
      self.detailProjectId = null;
      self.selectedIds = {};
      self.colFilters = {};
      self.searchQuery = '';
      self.currentPage = 1;
      self.approvalMode = !!(self.viewData && self.viewData.mode === 'approval');

      self.viewMode = self.approvalMode
        ? (localStorage.getItem('datn_project_approval_view_mode') || 'grid')
        : (localStorage.getItem('datn_project_view_mode') || 'kanban');
      self.chartType = localStorage.getItem('datn_project_chart_type') || 'bar';
      self.graphGroupBy = localStorage.getItem('datn_project_graph_group') || 'status';
      self.graphPage = 1;

      self.$('#projects-view-switcher .v3-view-btn').removeClass('active');
      self.$('#projects-view-switcher .v3-view-btn[data-view="' + self.viewMode + '"]').addClass('active');
      self.$('#projects-view-switcher .v3-view-btn[data-view="graph"]').toggleClass('v3-hidden', self.approvalMode);

      self.$('#projects-view-switcher .v3-view-btn').off('click').on('click', function () {
        var mode = $(this).attr('data-view');
        self.switchViewMode(mode);
      });

      if (self.approvalMode) {
        self.filterType = 'pending';
        self.$('#projects-type-tabs').addClass('v3-hidden');
        self.$('#projects-approval-tabs').removeClass('v3-hidden');
        self.$('#projects-approval-tabs .v3-underline-tab').removeClass('active');
        self.$('#projects-approval-tabs .v3-underline-tab[data-type="pending"]').addClass('active');
        self.$('#projects-approval-tabs .v3-underline-tab').off('click').on('click', function () {
          const nextType = $(this).attr('data-type');
          self.filterType = nextType;
          self.currentPage = 1;
          self.selectedIds = {};
          self.$('#projects-approval-tabs .v3-underline-tab').removeClass('active');
          $(this).addClass('active');
          self.updateKpi();
          self.renderList();
        });
      } else {
        self.filterType = 'individual';
        self.$('#projects-approval-tabs').addClass('v3-hidden');
        self.$('#projects-type-tabs').removeClass('v3-hidden');
        self.$('#projects-type-tabs .v3-underline-tab').removeClass('active');
        self.$('#projects-type-tabs .v3-underline-tab[data-type="' + self.filterType + '"]').addClass('active');
        self.$('#projects-type-tabs .v3-underline-tab').off('click').on('click', function () {
          const nextType = $(this).attr('data-type');
          self.filterType = nextType;
          self.currentPage = 1;
          self.selectedIds = {};
          self.$('#projects-type-tabs .v3-underline-tab').removeClass('active');
          $(this).addClass('active');
          self.updateKpi();
          self.renderList();
        });
      }

      self.loadSettings(function () {
        self.applyRoleToolbar();
      });

      self.$('#btn-create-project').on('click', function () {
        self.openCreateModal();
      });

      self.$('#btn-import-projects').off('click').on('click', function () {
        self.openImportProjectsModal();
      });

      self.$('#btn-bulk-approve-projects').off('click').on('click', function () {
        const pendingIds = Object.keys(self.selectedIds || {}).filter(function (k) {
          if (!self.selectedIds[k]) return false;
          const proj = (self.projects || []).find(function (p) { return String(p.id) === String(k); });
          return proj && self.classifyProjectStage(proj).isPending;
        });
        if (pendingIds.length === 0) return;
        self.bulkApproveProjects(pendingIds);
      });

      self.$('#btn-bulk-delete-projects').off('click').on('click', function () {
        const ids = Object.keys(self.selectedIds || {}).filter(function (k) { return self.selectedIds[k]; });
        if (ids.length === 0) return;
        const app = gonrinApp();
        if (ids.length === 1) {
          const singleProj = (self.projects || []).find(function (p) { return String(p.id) === String(ids[0]); });
          const singleName = singleProj && singleProj.name ? ('<strong>' + app.escapeHtml(singleProj.name) + '</strong>') : 'đề tài đã chọn';
          self.bulkDeleteProjects(
            ids,
            'Xóa đề tài',
            'Bạn có chắc chắn muốn xóa đề tài ' + singleName + ' khỏi hệ thống? Thao tác này không thể hoàn tác.'
          );
          return;
        }
        self.bulkDeleteProjects(
          ids,
          'Xóa nhiều đề tài',
          'Bạn có chắc chắn muốn xóa <strong>' + ids.length + '</strong> đề tài đã chọn khỏi hệ thống? Thao tác này không thể hoàn tác.'
        );
      });

      self.loadData();
      return this;
    },

    onGlobalSearch: function (query) {
      this.searchQuery = query || '';
      this.currentPage = 1;
      this.renderList();
    },

    switchToPendingTab: function () {
      const self = this;
      self.detailProjectId = null;
      self.filterType = 'pending';
      self.currentPage = 1;
      self.$('#projects-type-tabs .v3-underline-tab').removeClass('active');
      self.$('#tab-projects-pending').addClass('active');
      self.updateKpi();
      self.renderList();
    },

    switchViewMode: function (mode) {
      var self = this;
      self.viewMode = mode;
      self.currentPage = 1;
      if (self.approvalMode) {
        localStorage.setItem('datn_project_approval_view_mode', mode);
      } else {
        localStorage.setItem('datn_project_view_mode', mode);
      }
      self.$('#projects-view-switcher .v3-view-btn').removeClass('active');
      self.$('#projects-view-switcher .v3-view-btn[data-view="' + mode + '"]').addClass('active');
      self.renderList();
    },

    loadSettings: function (cb) {
      var self = this;
      try {
        var raw = localStorage.getItem('datn_system_settings');
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            $.extend(self.settings, parsed);
          }
        }
      } catch (e) { }

      $.getJSON('/api/v1/system_settings').done(function (res) {
        if (res && res.settings) {
          $.extend(self.settings, res.settings);
          localStorage.setItem('datn_system_settings', JSON.stringify(self.settings));
        }
        if (typeof cb === 'function') cb();
      }).fail(function () {
        if (typeof cb === 'function') cb();
      });
    },

    applyRoleToolbar: function () {
      var self = this;
      var isStudent = window.App && window.App.isStudent && window.App.isStudent();
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var isAdmin = window.App && window.App.isAdmin && window.App.isAdmin();
      var currUser = (window.App && window.App.backendUser) || {};

      if (isStudent) {
        self.$('#btn-create-project').hide();
        self.$('#btn-import-projects').hide();
        self.$('#btn-bulk-approve-projects').addClass('v3-hidden');
        self.$('#btn-bulk-delete-projects').addClass('v3-hidden');
        self.$('#btn-delete-all-projects').hide();
        self.$('#projects-filter-status').hide();
        self.$('#tab-projects-pending').hide();
        if (self.filterType === 'pending') {
          self.filterType = 'individual';
          self.$('#projects-type-tabs .v3-underline-tab').removeClass('active');
          self.$('#projects-type-tabs .v3-underline-tab[data-type="individual"]').addClass('active');
        }
        self.$('.v3-student-readonly-note').remove();
      } else if (isLecturer) {
        self.$('#btn-import-projects').hide();
        self.$('#btn-bulk-approve-projects').addClass('v3-hidden');
        self.$('#btn-bulk-delete-projects').addClass('v3-hidden');
        self.$('#btn-delete-all-projects').hide();
        self.$('#tab-projects-pending').show();
        self.$('#btn-create-project').show().html('<i class="fa-solid fa-paper-plane"></i> Đề xuất Đề tài mới');
        self.$('#projects-filter-status').show();
        self.$('.v3-student-readonly-note').remove();
      } else if (self.approvalMode) {
        self.$('#btn-import-projects').hide();
        self.$('#btn-delete-all-projects').hide();
        self.$('#btn-create-project').hide();
        self.updateBulkBar();
        self.$('#projects-filter-status').hide();
        self.$('.v3-student-readonly-note').remove();
      } else {
        self.$('#btn-import-projects').show();
        self.$('#btn-delete-all-projects').show();
        self.updateBulkBar();
        self.$('#btn-create-project').show().html('<i class="fa-solid fa-plus"></i> Tạo Đề tài mới');
        self.$('#projects-filter-status').show();
        self.$('.v3-student-readonly-note').remove();
      }
    },

    loadData: function () {
      var self = this;
      var app = gonrinApp();
      var currUser = (window.App && window.App.backendUser) || {};
      var uid = currUser.employee_id || currUser.id || '';
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var initTermId = (app && typeof app.getSelectedTermId === 'function') ? app.getSelectedTermId() : '';
      var ovParams = [isLecturer ? ('lecturer_id=' + encodeURIComponent(uid)) : ('student_id=' + encodeURIComponent(uid))];
      if (isLecturer && initTermId) {
        ovParams.push('term_id=' + encodeURIComponent(initTermId));
      }
      var overviewQs = '?' + ovParams.join('&');

      if (!self.projects || self.projects.length === 0) {
        self.$('#projects-content-area').html(
          '<div class="v3-card"><div class="v3-empty-state"><i class="fa-solid fa-circle-notch fa-spin empty-icon v3-text-primary"></i><div class="empty-title">Đang tải danh sách đề tài...</div></div></div>'
        );
      }

      const safeTasksReq = $.Deferred();
      gonrinApp().fetchAllPages('/api/v1/task?results_per_page=1000')
        .done(function (res) { safeTasksReq.resolve([res]); })
        .fail(function () { safeTasksReq.resolve([{ objects: [] }]); });

      const safeWeeklyReq = $.Deferred();
      $.getJSON('/api/v1/datn/weekly-reports')
        .done(function (res) { safeWeeklyReq.resolve([res]); })
        .fail(function () { safeWeeklyReq.resolve([{ objects: [] }]); });

      $.when(
        gonrinApp().fetchAllPages('/api/v1/project?results_per_page=1000'),
        gonrinApp().fetchAllPages('/api/v1/employee?results_per_page=1000'),
        $.getJSON('/api/v1/system_settings'),
        $.getJSON('/api/v1/datn/overview' + overviewQs),
        $.getJSON('/api/v1/datn/terms'),
        safeTasksReq.promise(),
        safeWeeklyReq.promise()
      ).done(function (projRes, empRes, settRes, ovRes, termsRes, taskRes, weeklyRes) {
        const appRef = gonrinApp();
        if (appRef && appRef.currentView && appRef.currentView !== self) return;
        self.projects = (projRes[0] && projRes[0].objects) || [];
        self.employees = (empRes[0] && empRes[0].objects) || [];
        self.tasks = (taskRes && taskRes[0] && taskRes[0].objects) || [];
        self.tasksByProject = {};
        self.tasks.forEach(function (t) {
          if (!t || !t.project_id) return;
          const pid = String(t.project_id);
          if (!self.tasksByProject[pid]) self.tasksByProject[pid] = [];
          self.tasksByProject[pid].push(t);
        });
        self.weeklyReportsByProject = {};
        const wrObjs = (weeklyRes && weeklyRes[0] && weeklyRes[0].objects) || [];
        wrObjs.forEach(function (rep) {
          if (!rep || !rep.project_id) return;
          const pid = String(rep.project_id);
          const wk = parseInt(rep.week, 10);
          if (!self.weeklyReportsByProject[pid]) self.weeklyReportsByProject[pid] = {};
          if (wk >= 1) self.weeklyReportsByProject[pid][wk] = rep;
        });
        self.myRegistration = (ovRes && ovRes[0] && ovRes[0].my_registration) || null;
        self.myTerm = (ovRes && ovRes[0] && ovRes[0].my_term) || null;
        if (appRef && window.App && window.App.isStudent && window.App.isStudent()) {
          appRef.studentTerm = self.myTerm;
        }
        self.myManagedStudents = (ovRes && ovRes[0] && ovRes[0].my_students) || [];
        self.myPendingRequests = (ovRes && ovRes[0] && ovRes[0].my_pending_requests) || [];
        self.myQuota = (ovRes && ovRes[0] && ovRes[0].my_quota) || null;
        self.terms = (termsRes && termsRes[0] && termsRes[0].terms) || [];
        if (settRes && settRes[0] && settRes[0].settings) {
          $.extend(self.settings, settRes[0].settings);
          localStorage.setItem('datn_system_settings', JSON.stringify(self.settings));
        }

        // If student has an approved project, sync active project in sessionStorage; otherwise clear stale state
        if (window.App && window.App.isStudent && window.App.isStudent()) {
          if (self.myRegistration && self.myRegistration.status === 'approved' && self.myRegistration.project_id) {
            sessionStorage.setItem('datn_active_project_id', self.myRegistration.project_id);
            if (self.myRegistration.project_name) {
              sessionStorage.setItem('datn_active_project_name', self.myRegistration.project_name);
              $('#sidebar-project-name').text(self.myRegistration.project_name);
            }
          } else {
            sessionStorage.removeItem('datn_active_project_id');
            sessionStorage.removeItem('datn_active_project_name');
          }
        }

        self.applyRoleToolbar();
        self.renderPendingRequestsBanner();
        self.syncFilterFromSidebarTerm();
        const activeTerm = self.getActiveTermObj();
        if (isLecturer && activeTerm && String(activeTerm.id) !== String(initTermId)) {
          self.refreshTermQuota(activeTerm.id);
        }
        self.updateKpi();
        if (self.detailProjectId) {
          self.openProjectDetailModal(self.detailProjectId);
        } else {
          self.renderList();
        }
        if (appRef && appRef.refreshNotifications) appRef.refreshNotifications();
      }).fail(function () {
        self.projects = [];
        self.employees = [];
        self.myRegistration = null;
        self.myManagedStudents = [];
        self.myPendingRequests = [];
        self.myQuota = null;
        self.terms = [];
        self.applyRoleToolbar();
        self.renderPendingRequestsBanner();
        self.syncFilterFromSidebarTerm();
        self.updateKpi();
        self.renderList();
      });
    },

    syncFilterFromSidebarTerm: function () {
      const self = this;
      const app = gonrinApp();
      const isStudent = !!(window.App && window.App.isStudent && window.App.isStudent());
      if (self.approvalMode) {
        self.filterYear = 'all';
        self.filterCohort = 'all';
        self.filterBatch = 'all';
        return;
      }
      if (isStudent) {
        const stuTerm = self.myTerm || (app && app.studentTerm) || null;
        if (stuTerm) {
          self.filterYear = stuTerm.academic_year || 'all';
          self.filterCohort = stuTerm.cohort || 'all';
          self.filterBatch = stuTerm.batch || 'all';
        } else {
          self.filterYear = 'all';
          self.filterCohort = 'all';
          self.filterBatch = 'all';
        }
        return;
      }
      const savedId = sessionStorage.getItem('datn_selected_term_id') || '';
      if (savedId === '__all__') {
        self.filterYear = 'all';
        self.filterCohort = 'all';
        self.filterBatch = 'all';
        return;
      }
      const activeTerm = (app && typeof app.getSelectedTerm === 'function')
        ? app.getSelectedTerm(self.terms)
        : ((self.terms || []).find(function (t) { return String(t.id) === String(savedId); }) || null);
      if (activeTerm) {
        self.filterYear = activeTerm.academic_year || 'all';
        self.filterCohort = activeTerm.cohort || 'all';
        self.filterBatch = activeTerm.batch || 'all';
      } else {
        self.filterYear = 'all';
        self.filterCohort = 'all';
        self.filterBatch = 'all';
      }
    },

    getScopedProjects: function () {
      var self = this;
      var isStudent = window.App && window.App.isStudent && window.App.isStudent();
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var currUser = (window.App && window.App.backendUser) || {};
      var currId = currUser.employee_id || currUser.id || '';
      var currName = (currUser.name || currUser.display_name || '').toLowerCase().trim();

      var list = (self.projects || []).filter(function (p) {
        return localStorage.getItem('datn_deleted_' + p.id) !== 'true';
      });

      if (isLecturer) {
        // GVHD chỉ thấy đề tài của chính mình + đề tài mở chưa có GVHD (ẩn đề tài của GVHD khác)
        list = list.filter(function (p) {
          var meta = self.getProjectMeta(p);
          if (!meta.hasGvhd) {
            return !meta.isRejected;
          }
          var isMine = false;
          if (meta.gvhdList && meta.gvhdList.length > 0) {
            isMine = meta.gvhdList.some(function (g) {
              return (currId && String(g.employee_id) === String(currId)) ||
                (currName && g.employee_name && g.employee_name.toLowerCase().trim() === currName);
            });
          }
          if (!isMine && currId && p.author_id && String(p.author_id) === String(currId)) {
            isMine = true;
          }
          if (!isMine && currName && p.manager && p.manager.toLowerCase().indexOf(currName) !== -1) {
            isMine = true;
          }
          return isMine;
        });
      } else if (isStudent) {
        list = list.filter(function (p) {
          var stNum = Number(p.status);
          return stNum !== 0 && stNum !== 4;
        });
      }

      return list;
    },

    getActiveTermObj: function () {
      const self = this;
      if (!self.terms || self.terms.length === 0) return null;
      if (self.filterYear === 'all' && self.filterCohort === 'all' && self.filterBatch === 'all') return null;
      return self.terms.find(function (t) {
        const yOk = !t.academic_year || self.filterYear === 'all' || String(t.academic_year).toLowerCase() === String(self.filterYear).toLowerCase();
        const cOk = !t.cohort || self.filterCohort === 'all' || String(t.cohort).toLowerCase() === String(self.filterCohort).toLowerCase();
        const bOk = !t.batch || self.filterBatch === 'all' || String(t.batch).toLowerCase() === String(self.filterBatch).toLowerCase();
        return yOk && cOk && bOk;
      }) || null;
    },

    findTermObjForProject: function (p) {
      const self = this;
      if (!p || !self.terms || self.terms.length === 0) return null;
      const py = self.getYearKey(p);
      const pc = self.getCohortKey(p);
      const pb = self.getBatchKey(p);
      return self.terms.find(function (t) {
        const yOk = !t.academic_year || String(t.academic_year).toLowerCase() === String(py).toLowerCase();
        const cOk = !t.cohort || String(t.cohort).toLowerCase() === String(pc).toLowerCase();
        const bOk = !t.batch || String(t.batch).toLowerCase() === String(pb).toLowerCase();
        return yOk && cOk && bOk;
      }) || null;
    },

    getEffectiveTermLimits: function (termObj) {
      const self = this;
      const t = termObj || self.getActiveTermObj();
      const baseMaxTopics = (t && t.max_topics_per_gvhd) || self.settings.max_topics_per_gvhd || 5;
      const baseMaxSvTopic = (t && t.max_students_per_topic) || self.settings.max_students_per_topic || 2;
      const baseMaxSvGvhd = (t && t.max_students_per_gvhd) || self.settings.max_students_per_gvhd || 8;
      const quotaMatchesTerm = self.myQuota && (
        (!t && !self.myQuota.term_id) ||
        (t && self.myQuota.term_id && String(self.myQuota.term_id) === String(t.id))
      );
      return {
        maxTopics: (quotaMatchesTerm && self.myQuota.max_topics) || baseMaxTopics,
        maxStudentsTopic: baseMaxSvTopic,
        maxStudentsGvhd: (quotaMatchesTerm && self.myQuota.max_students) || baseMaxSvGvhd
      };
    },

    refreshTermQuota: function (termId) {
      const self = this;
      const isLecturer = !!(window.App && window.App.isLecturer && window.App.isLecturer());
      if (!isLecturer) return;
      const currUser = (window.App && window.App.backendUser) || {};
      const uid = currUser.employee_id || currUser.id || '';
      if (!uid) return;
      const qs = '?lecturer_id=' + encodeURIComponent(uid) + (termId ? ('&term_id=' + encodeURIComponent(termId)) : '');
      $.getJSON('/api/v1/datn/overview' + qs).done(function (ov) {
        if (ov && ov.my_quota) {
          self.myQuota = ov.my_quota;
        }
        if (ov && ov.my_students) {
          self.myManagedStudents = ov.my_students;
        }
        if (ov && Array.isArray(ov.my_pending_requests)) {
          self.myPendingRequests = ov.my_pending_requests;
          self.renderPendingRequestsBanner();
          self.renderList();
        }
      });
    },

    projectMatchesTermScope: function (p, scopeTerm) {
      const self = this;
      if (scopeTerm) {
        if (scopeTerm.academic_year && String(self.getYearKey(p)).toLowerCase() !== String(scopeTerm.academic_year).toLowerCase()) return false;
        if (scopeTerm.cohort && String(self.getCohortKey(p)).toLowerCase() !== String(scopeTerm.cohort).toLowerCase()) return false;
        if (scopeTerm.batch && String(self.getBatchKey(p)).toLowerCase() !== String(scopeTerm.batch).toLowerCase()) return false;
        return true;
      }
      return self.matchesYear(p) && self.matchesCohort(p) && self.matchesBatch(p);
    },

    getLecturerTopicCount: function (gvhdId, gvhdName, scopeTerm) {
      var self = this;
      var count = 0;
      self.projects.forEach(function (p) {
        if (localStorage.getItem('datn_deleted_' + p.id) === 'true') return;
        if (Number(p.status) === 4) return;
        if (!self.projectMatchesTermScope(p, scopeTerm)) return;

        var isAssigned = false;
        if (p.members && p.members.length > 0) {
          isAssigned = p.members.some(function (m) {
            return (m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1)) &&
              (m.employee_id === gvhdId || (gvhdName && m.employee_name && m.employee_name.toLowerCase() === gvhdName.toLowerCase()));
          });
        }
        if (!isAssigned && p.manager && gvhdName) {
          isAssigned = p.manager.toLowerCase().indexOf(gvhdName.toLowerCase()) !== -1;
        }
        if (isAssigned) count++;
      });
      return count;
    },

    getLecturerStudentCount: function (gvhdId, gvhdName, scopeTerm) {
      var self = this;
      var studentSet = {};
      self.projects.forEach(function (p) {
        if (localStorage.getItem('datn_deleted_' + p.id) === 'true') return;
        if (Number(p.status) === 4) return;
        if (!self.projectMatchesTermScope(p, scopeTerm)) return;

        var isAssigned = false;
        if (p.members && p.members.length > 0) {
          isAssigned = p.members.some(function (m) {
            return (m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1)) &&
              (m.employee_id === gvhdId || (gvhdName && m.employee_name && m.employee_name.toLowerCase() === gvhdName.toLowerCase()));
          });
        }
        if (!isAssigned && p.manager && gvhdName) {
          isAssigned = p.manager.toLowerCase().indexOf(gvhdName.toLowerCase()) !== -1;
        }

        if (isAssigned && p.members) {
          p.members.forEach(function (m) {
            if (m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1)) {
              studentSet[m.employee_id || m.employee_name] = true;
            }
          });
        }
      });
      return Object.keys(studentSet).length;
    },

    getCohortKey: function (p) {
      if (p && p.client_name && String(p.client_name).trim()) {
        return String(p.client_name).trim();
      }
      // Fallback: infer cohort from linked student's class or MSSV if available in self.employees
      const self = this;
      const members = (p && p.members) || [];
      const stuMem = members.find(function (m) {
        return m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1);
      });
      if (stuMem) {
        const emp = (self.employees || []).find(function (e) {
          return String(e.id) === String(stuMem.employee_id);
        });
        const cls = (emp && emp.work_location) ? String(emp.work_location) : '';
        const mCls = cls.match(/(?:^|[^\d])(\d{2})(?:\s*[-–_]|\s*$|\s+[A-Za-z0-9])/);
        if (mCls && parseInt(mCls[1], 10) >= 10) {
          return 'K' + mCls[1];
        }
        const stuNo = String(stuMem.employee_no || (emp && emp.employee_no) || '').replace(/\D/g, '');
        if (stuNo.length >= 6) {
          const pref = parseInt(stuNo.slice(0, 2), 10);
          if (pref >= 10) return 'K' + pref;
        }
      }
      return '__none__';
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

    getYearKey: function (p) {
      if (p && p.product_name && String(p.product_name).trim()) {
        return String(p.product_name).trim();
      }
      if (p && p.start_date) {
        const num = Number(p.start_date);
        if (num && !isNaN(num)) {
          const d = new Date(num > 1000000000000 ? num : num * 1000);
          if (!isNaN(d.getTime())) {
            const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            return this.inferAcademicYear(iso);
          }
        }
      }
      return '__none__';
    },

    matchesYear: function (p) {
      if (!this.filterYear || this.filterYear === 'all') return true;
      return this.getYearKey(p) === this.filterYear;
    },

    populateYearFilter: function () {
      const self = this;
      const app = gonrinApp();
      const $sel = self.$('#projects-filter-year');
      if (!$sel.length) return;
      const allScoped = self.getScopedProjects();
      const counts = {};
      allScoped.forEach(function (p) {
        const key = self.getYearKey(p);
        counts[key] = (counts[key] || 0) + 1;
      });
      (self.terms || []).forEach(function (t) {
        if (t && t.academic_year && counts[t.academic_year] === undefined) {
          counts[t.academic_year] = 0;
        }
      });
      const keys = Object.keys(counts).filter(function (k) { return k !== '__none__'; }).sort(function (a, b) {
        return b.localeCompare(a, 'vi', { numeric: true, sensitivity: 'base' });
      });
      let optsHtml = '<option value="all">Tất cả năm học (' + allScoped.length + ')</option>';
      keys.forEach(function (k) {
        optsHtml += '<option value="' + app.escapeHtml(k) + '">Năm học ' + app.escapeHtml(k) + ' (' + counts[k] + ')</option>';
      });
      if (counts.__none__) {
        optsHtml += '<option value="__none__">Chưa gán năm học (' + counts.__none__ + ')</option>';
      }
      if (self.filterYear !== 'all' && counts[self.filterYear] === undefined) {
        self.filterYear = 'all';
      }
      $sel.html(optsHtml).val(self.filterYear);
    },

    matchesCohort: function (p) {
      if (!this.filterCohort || this.filterCohort === 'all') return true;
      return this.getCohortKey(p) === this.filterCohort;
    },

    populateCohortFilter: function () {
      const self = this;
      const app = gonrinApp();
      const $sel = self.$('#projects-filter-cohort');
      if (!$sel.length) return;
      const allScoped = self.getScopedProjects().filter(function (p) {
        return self.matchesYear(p);
      });
      const counts = {};
      allScoped.forEach(function (p) {
        const key = self.getCohortKey(p);
        counts[key] = (counts[key] || 0) + 1;
      });
      (self.terms || []).forEach(function (t) {
        if (!t || !t.cohort) return;
        if (self.filterYear !== 'all' && t.academic_year !== self.filterYear) return;
        if (counts[t.cohort] === undefined) counts[t.cohort] = 0;
      });
      const keys = Object.keys(counts).filter(function (k) { return k !== '__none__'; }).sort(function (a, b) {
        return a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
      });
      let optsHtml = '<option value="all">Tất cả các khóa (' + allScoped.length + ')</option>';
      keys.forEach(function (k) {
        optsHtml += '<option value="' + app.escapeHtml(k) + '">' + app.escapeHtml(k) + ' (' + counts[k] + ')</option>';
      });
      if (counts.__none__) {
        optsHtml += '<option value="__none__">Chưa gán khóa (' + counts.__none__ + ')</option>';
      }
      if (self.filterCohort !== 'all' && counts[self.filterCohort] === undefined) {
        self.filterCohort = 'all';
      }
      $sel.html(optsHtml).val(self.filterCohort);
    },

    formatProjectDate: function (tsVal) {
      if (!tsVal) return '';
      const num = Number(tsVal);
      if (!num || isNaN(num)) return '';
      const ms = num > 1000000000000 ? num : num * 1000;
      const d = new Date(ms);
      if (isNaN(d.getTime())) return '';
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return dd + '/' + mm + '/' + yyyy;
    },

    addDaysIso: function (isoStr, days) {
      if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return '';
      const parts = isoStr.split('-').map(function (v) { return parseInt(v, 10); });
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + (days || 0)));
      return d.toISOString().slice(0, 10);
    },

    getBatchKey: function (p) {
      return (p && p.client_no ? String(p.client_no).trim() : '') || '__none__';
    },

    matchesBatch: function (p) {
      if (!this.filterBatch || this.filterBatch === 'all') return true;
      return this.getBatchKey(p) === this.filterBatch;
    },

    populateBatchFilter: function () {
      const self = this;
      const app = gonrinApp();
      const $sel = self.$('#projects-filter-batch');
      if (!$sel.length) return;
      const allScoped = self.getScopedProjects().filter(function (p) {
        return self.matchesYear(p) && self.matchesCohort(p);
      });
      const counts = {};
      allScoped.forEach(function (p) {
        const key = self.getBatchKey(p);
        counts[key] = (counts[key] || 0) + 1;
      });
      (self.terms || []).forEach(function (t) {
        if (!t || !t.batch) return;
        if (self.filterYear !== 'all' && t.academic_year !== self.filterYear) return;
        if (self.filterCohort !== 'all' && t.cohort !== self.filterCohort) return;
        if (counts[t.batch] === undefined) counts[t.batch] = 0;
      });
      const keys = Object.keys(counts).filter(function (k) { return k !== '__none__'; }).sort(function (a, b) {
        return a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
      });
      let optsHtml = '<option value="all">Tất cả các đợt (' + allScoped.length + ')</option>';
      keys.forEach(function (k) {
        optsHtml += '<option value="' + app.escapeHtml(k) + '">' + app.escapeHtml(k) + ' (' + counts[k] + ')</option>';
      });
      if (counts.__none__) {
        optsHtml += '<option value="__none__">Chưa phân đợt (' + counts.__none__ + ')</option>';
      }
      if (self.filterBatch !== 'all' && counts[self.filterBatch] === undefined) {
        self.filterBatch = 'all';
      }
      $sel.html(optsHtml).val(self.filterBatch);
    },

    getTodayIsoDate: function () {
      const now = new Date();
      return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    },

    getProjectStartIsoDate: function (p) {
      if (p && p.start_date) {
        const num = Number(p.start_date);
        if (num && !isNaN(num)) {
          const d = new Date(num > 1000000000000 ? num : num * 1000);
          if (!isNaN(d.getTime())) {
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          }
        }
      }
      if (p && this.terms && this.terms.length > 0) {
        const coh = this.getCohortKey(p);
        const bat = this.getBatchKey(p);
        const matchTerm = this.terms.find(function (t) {
          return t.cohort === coh && t.batch === bat && t.start_date;
        });
        if (matchTerm) return String(matchTerm.start_date).slice(0, 10);
      }
      return (this.settings && this.settings.term_start_date) ? String(this.settings.term_start_date).slice(0, 10) : '';
    },

    getTaskWeekNumber: function (t) {
      if (!t) return 1;
      if (t.week) return parseInt(t.week, 10) || 1;
      if (t.tags && t.tags.week) return parseInt(t.tags.week, 10) || 1;
      if (t.component_name && /Tuần\s*(\d+)/i.test(t.component_name)) {
        return parseInt(RegExp.$1, 10) || 1;
      }
      if (t.ordinal !== undefined && t.ordinal !== null) {
        const w = Math.floor(parseInt(t.ordinal, 10) / 10);
        if (w >= 1 && w <= 12) return w;
      }
      return 1;
    },

    getProjectWeeklyProgress: function (p) {
      const self = this;
      const totalWeeks = 12;
      const pid = String((p && p.id) || '');
      const projTasks = (self.tasksByProject && self.tasksByProject[pid]) || [];
      const milestones = {
        1: 'Khảo sát & Đề cương chi tiết',
        2: 'Khảo sát & Đề cương chi tiết',
        3: 'Thiết kế Kiến trúc & Cơ sở dữ liệu',
        4: 'Thiết kế Kiến trúc & Cơ sở dữ liệu',
        5: 'Phát triển Backend API & Nghiệp vụ',
        6: 'Phát triển Backend API & Nghiệp vụ',
        7: 'Phát triển Giao diện Frontend',
        8: 'Phát triển Giao diện Frontend',
        9: 'Kiểm thử Chức năng & Tối ưu',
        10: 'Kiểm thử Chức năng & Tối ưu',
        11: 'Viết Khóa luận & Chuẩn bị Slide',
        12: 'Hoàn thiện & Bảo vệ Hội đồng'
      };

      const tasksByWeek = {};
      let totalTasks = 0;
      let doneTasks = 0;
      projTasks.forEach(function (t) {
        const w = Math.max(1, Math.min(totalWeeks, self.getTaskWeekNumber(t)));
        if (!tasksByWeek[w]) tasksByWeek[w] = [];
        tasksByWeek[w].push(t);
        totalTasks++;
        if (t.status === 3 || t.status === 4 || t.status === 'done') doneTasks++;
      });

      const weeks = [];
      let approvedWeeks = 0;
      let submittedWeeks = 0;
      let needsWorkWeeks = 0;
      let activeWeeks = 0;
      let scoreSum = 0;

      for (let w = 1; w <= totalWeeks; w++) {
        let journal = (pid && self.weeklyReportsByProject && self.weeklyReportsByProject[pid] && self.weeklyReportsByProject[pid][w]) || null;
        if (!journal && pid) {
          try {
            const raw = localStorage.getItem('datn_journal_' + pid + '_week_' + w);
            if (raw) journal = JSON.parse(raw);
          } catch (e) { }
        }

        const wTasks = tasksByWeek[w] || [];
        const wDone = wTasks.filter(function (t) {
          return t.status === 3 || t.status === 4 || t.status === 'done';
        }).length;

        const hasJournalContent = !!(journal && (
          (journal.goal && journal.goal.trim()) ||
          (journal.result && journal.result.trim()) ||
          (journal.issues && journal.issues.trim()) ||
          (journal.github && journal.github.trim()) ||
          (journal.docs && journal.docs.trim())
        ));
        const evalStatus = (journal && journal.evalStatus) || '';
        let status = 'empty';
        let statusLabel = 'Chưa thực hiện';

        if (evalStatus === 'excellent') {
          status = 'approved';
          statusLabel = '★ Xuất sắc';
          approvedWeeks++;
          activeWeeks++;
          scoreSum += 1;
        } else if (evalStatus === 'passed') {
          status = 'approved';
          statusLabel = '✓ Đã duyệt';
          approvedWeeks++;
          activeWeeks++;
          scoreSum += 1;
        } else if (evalStatus === 'needs_work') {
          status = 'needs_work';
          statusLabel = '⚠ Cần sửa';
          needsWorkWeeks++;
          activeWeeks++;
          scoreSum += 0.25;
        } else if (wTasks.length > 0 && wDone === wTasks.length) {
          status = 'approved';
          statusLabel = '✓ Xong việc';
          approvedWeeks++;
          activeWeeks++;
          scoreSum += 1;
        } else if (hasJournalContent || wTasks.length > 0) {
          status = 'submitted';
          statusLabel = hasJournalContent ? 'Chờ duyệt' : ('Đang làm (' + wDone + '/' + wTasks.length + ')');
          submittedWeeks++;
          activeWeeks++;
          scoreSum += wTasks.length > 0 ? Math.max(0.35, wDone / wTasks.length) : 0.5;
        }

        weeks.push({
          week: w,
          milestone: milestones[w] || ('Tuần ' + w),
          status: status,
          statusLabel: statusLabel,
          journal: journal,
          hasJournalContent: hasJournalContent,
          tasks: wTasks,
          doneTasks: wDone
        });
      }

      const rawPct = activeWeeks === 0
        ? 0
        : Math.min(100, Math.max(1, Math.round((scoreSum / totalWeeks) * 100)));

      return {
        totalWeeks: totalWeeks,
        weeks: weeks,
        approvedWeeks: approvedWeeks,
        submittedWeeks: submittedWeeks,
        needsWorkWeeks: needsWorkWeeks,
        activeWeeks: activeWeeks,
        totalTasks: totalTasks,
        doneTasks: doneTasks,
        progressPct: rawPct
      };
    },

    classifyProjectStage: function (p) {
      const stNum = Number(p.status);
      const isPending = (stNum === 0);
      const isRejected = (stNum === 4);
      const isCompleted = (stNum === 2 || stNum === 3);

      const hasGvhd = (p.members && p.members.some(function (m) {
        return m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1);
      })) || (p.manager && p.manager !== 'Chưa chỉ định' && p.manager !== 'Chờ GVHD nhận' && p.manager.trim() !== '');

      const hasStudent = !!(p.members && p.members.some(function (m) {
        return !(m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1));
      }));

      const startIso = this.getProjectStartIsoDate(p);
      const todayIso = this.getTodayIsoDate();
      const isFutureStart = !!(startIso && startIso > todayIso);

      let stage = 'in_progress';
      if (isPending) stage = 'pending';
      else if (isRejected) stage = 'rejected';
      else if (isCompleted) stage = 'completed';
      else if (!hasGvhd || !hasStudent || p.status === 0 || isFutureStart) stage = 'open';

      return {
        isPending: isPending,
        isRejected: isRejected,
        isCompleted: isCompleted,
        hasGvhd: hasGvhd,
        hasStudent: hasStudent,
        isFutureStart: isFutureStart,
        stage: stage
      };
    },

    updateKpi: function () {
      var self = this;
      const allScoped = self.getScopedProjects().filter(function (p) {
        return self.matchesYear(p) && self.matchesCohort(p) && self.matchesBatch(p);
      });
      let individualCount = 0;
      let groupCount = 0;
      let pendingCount = 0;
      let rejectedCount = 0;
      allScoped.forEach(function (p) {
        if (self.getTopicType(p) === 'group') groupCount++;
        else individualCount++;
        const stg = self.classifyProjectStage(p).stage;
        if (stg === 'pending') pendingCount++;
        else if (stg === 'rejected') rejectedCount++;
      });
      self.$('#type-count-individual').text(individualCount);
      self.$('#type-count-group').text(groupCount);
      self.$('#type-count-pending').text(pendingCount);
      self.$('#type-count-rejected').text(rejectedCount);
      self.$('#tab-projects-pending').toggleClass('has-pending', pendingCount > 0);

      var activeProjects = allScoped;
      if (self.filterType === 'pending' || self.filterType === 'rejected') {
        activeProjects = allScoped.filter(function (p) { return self.classifyProjectStage(p).stage === self.filterType; });
      } else if (self.filterType && self.filterType !== 'all') {
        activeProjects = allScoped.filter(function (p) { return self.getTopicType(p) === self.filterType; });
      }
      self.$('#projects-count-badge').text(activeProjects.length + ' đề tài');
    },

    getTopicType: function (p) {
      const raw = p && p.client_type ? String(p.client_type).toLowerCase() : '';
      if (raw === 'individual' || raw === 'group') return raw;
      const desc = p && p.description ? String(p.description).toLowerCase() : '';
      if (desc.indexOf('đề tài nhóm') !== -1 || desc.indexOf('theo nhóm') !== -1) {
        return 'group';
      }
      const studentCnt = (p && p.members) ? p.members.filter(function (m) {
        return m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1);
      }).length : 0;
      return studentCnt > 1 ? 'group' : 'individual';
    },

    getGroupTopicLabel: function (p) {
      const desc = p && p.description ? String(p.description) : '';
      const m = desc.match(/đề\s*tài\s*nhóm\s*:\s*([^|]+)/i);
      return m && m[1] ? m[1].trim() : '';
    },

    getFilteredProjects: function () {
      const self = this;
      let list = self.getScopedProjects().filter(function (p) {
        return self.matchesYear(p) && self.matchesCohort(p) && self.matchesBatch(p);
      });

      if (self.filterType === 'pending' || self.filterType === 'rejected') {
        list = list.filter(function (p) {
          return self.classifyProjectStage(p).stage === self.filterType;
        });
      } else if (self.filterType !== 'all') {
        list = list.filter(function (p) {
          return self.getTopicType(p) === self.filterType;
        });
      }

      if (self.filterStatus !== 'all') {
        list = list.filter(function (p) {
          const st = self.classifyProjectStage(p);
          return st.stage === self.filterStatus;
        });
      }

      if (self.searchQuery) {
        var q = self.searchQuery.toLowerCase();
        list = list.filter(function (p) {
          var nameMatch = p.name && p.name.toLowerCase().indexOf(q) !== -1;
          var codeMatch = p.code && p.code.toLowerCase().indexOf(q) !== -1;
          var managerMatch = p.manager && p.manager.toLowerCase().indexOf(q) !== -1;
          var memberMatch = false;
          if (p.members) {
            memberMatch = p.members.some(function (m) {
              return (m.employee_name && m.employee_name.toLowerCase().indexOf(q) !== -1) ||
                (m.employee_no && m.employee_no.toLowerCase().indexOf(q) !== -1);
            });
          }
          return nameMatch || codeMatch || managerMatch || memberMatch;
        });
      }

      if (self.colFilters && typeof self.colFilters === 'object') {
        const qName = String(self.colFilters.name_search || '').trim().toLowerCase();
        const normalizeStudent = value => String(value || '').trim().toLowerCase()
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
        const qStudent = normalizeStudent(self.colFilters.student_search);
        const fGvhd = Array.isArray(self.colFilters.gvhd) ? self.colFilters.gvhd : [];
        const fStu = Array.isArray(self.colFilters.student_state) ? self.colFilters.student_state : [];
        const fSt = Array.isArray(self.colFilters.status) ? self.colFilters.status : [];
        const fProg = Array.isArray(self.colFilters.progress) ? self.colFilters.progress : [];
        if (qName) {
          list = list.filter(function (p) {
            return (p.name && p.name.toLowerCase().indexOf(qName) !== -1) ||
              (p.code && p.code.toLowerCase().indexOf(qName) !== -1);
          });
        }
        if (fGvhd.length > 0) {
          list = list.filter(function (p) {
            const m = p._meta || self.getProjectMeta(p);
            const gName = (m.gvhdList && m.gvhdList[0] && m.gvhdList[0].employee_name) || p.manager || 'Chưa phân công';
            return fGvhd.indexOf(String(gName).trim()) !== -1;
          });
        }
        if (qStudent) {
          list = list.filter(function (p) {
            const meta = p._meta || self.getProjectMeta(p);
            return (meta.studentList || []).some(student =>
              normalizeStudent(student.employee_name).includes(qStudent) ||
              normalizeStudent(student.employee_no).includes(qStudent));
          });
        }
        if (fStu.length > 0) {
          list = list.filter(function (p) {
            const m = p._meta || self.getProjectMeta(p);
            const hasStu = !!(m.studentList && m.studentList.length > 0);
            return fStu.indexOf(hasStu ? 'has_student' : 'no_student') !== -1;
          });
        }
        if (fSt.length > 0) {
          list = list.filter(function (p) {
            return fSt.indexOf(self.classifyProjectStage(p).stage) !== -1;
          });
        }
        if (fProg.length > 0) {
          list = list.filter(function (p) {
            const pct = (p._meta || self.getProjectMeta(p)).progressPct || 0;
            const pk = pct === 0 ? 'zero' : (pct >= 50 ? 'high' : 'mid');
            return fProg.indexOf(pk) !== -1;
          });
        }
      }

      // Always pin pending-approval topics to the top so Admin/GVHD spot them immediately
      const pendingFirst = [];
      const restItems = [];
      list.forEach(function (p) {
        if (self.classifyProjectStage(p).stage === 'pending') pendingFirst.push(p);
        else restItems.push(p);
      });
      return pendingFirst.concat(restItems);
    },

    updateBulkBar: function () {
      const self = this;
      const isAdmin = window.App && window.App.isAdmin && window.App.isAdmin();
      if (!isAdmin) return;
      const projMap = {};
      (self.projects || []).forEach(function (p) { projMap[p.id] = p; });
      let cnt = 0;
      let pendingSelCnt = 0;
      Object.keys(self.selectedIds || {}).forEach(function (id) {
        if (self.selectedIds[id] && projMap[id]) {
          cnt++;
          if (self.classifyProjectStage(projMap[id]).isPending) pendingSelCnt++;
        } else {
          delete self.selectedIds[id];
        }
      });
      self.$('#proj-selected-count').text(cnt);
      self.$('#btn-bulk-delete-projects').toggleClass('v3-hidden', cnt === 0);
      self.$('#proj-selected-pending-count').text(pendingSelCnt);
      self.$('#btn-bulk-approve-projects').toggleClass('v3-hidden', pendingSelCnt === 0);
    },

    renderList: function () {
      const self = this;
      const list = self.getFilteredProjects();
      self.updateBulkBar();

      var container = self.$('#projects-content-area');
      if (list.length === 0) {
        const isStudentEmpty = !!(window.App && window.App.isStudent && window.App.isStudent());
        const stuTermObj = isStudentEmpty ? (self.myTerm || (gonrinApp() && gonrinApp().studentTerm) || null) : null;
        const stuTermLbl = stuTermObj ? [stuTermObj.cohort, stuTermObj.batch].filter(Boolean).join(' • ') : '';
        const isPendingTab = self.filterType === 'pending';
        const isRejectedTab = self.filterType === 'rejected';
        const isApprovalEmpty = isPendingTab || isRejectedTab || isStudentEmpty;
        const emptyTitle = isPendingTab
          ? 'Không có đề tài nào đang chờ duyệt'
          : (isRejectedTab
            ? 'Không có đề tài nào bị từ chối'
            : (isStudentEmpty && stuTermLbl ? ('Đợt ' + stuTermLbl + ' chưa có đề tài công bố') : 'Không tìm thấy Đề tài nào'));
        const emptyDesc = isPendingTab
          ? 'Tất cả đề tài đề xuất trong bộ lọc hiện tại đã được xử lý.'
          : (isRejectedTab
            ? 'Chưa có đề tài nào bị từ chối trong bộ lọc hiện tại.'
            : (isStudentEmpty
              ? (stuTermLbl
                ? 'Hiện chưa có đề tài nào được công bố trong đợt ' + stuTermLbl + '. Bạn có thể vào mục "Chọn Giảng viên HD" để đăng ký trực tiếp theo GVHD hoặc chờ Admin công bố đề tài.'
                : 'Hiện chưa có đề tài nào phù hợp trong danh mục này.')
              : 'Không có đề tài nào phù hợp với giai đoạn này. Bấm nút phía trên để tạo hoặc đề xuất đề tài mới.'));
        container.html(
          '<div class="v3-card v3-empty-card">' +
          '<div class="v3-empty-state-olatelink">' +
          '<div class="olatelink-circle-wrap">' +
          '<i class="' + (isPendingTab ? 'fa-regular fa-circle-check' : (isRejectedTab ? 'fa-solid fa-ban' : 'fa-regular fa-file-lines')) + ' olatelink-file-icon"></i>' +
          (isApprovalEmpty ? '' : '<div class="olatelink-plus-badge"><i class="fa-solid fa-plus"></i></div>') +
          '</div>' +
          '<div class="empty-title">' + emptyTitle + '</div>' +
          '<div class="empty-desc">' + emptyDesc + '</div>' +
          (self.colFilters && (self.colFilters.name_search || self.colFilters.student_search || (self.colFilters.gvhd && self.colFilters.gvhd.length) || (self.colFilters.student_state && self.colFilters.student_state.length) || (self.colFilters.status && self.colFilters.status.length) || (self.colFilters.progress && self.colFilters.progress.length))
            ? '<div class="v3-mt-12"><button type="button" class="v3-btn v3-btn-outline v3-btn-sm" id="btn-proj-clear-col-filters"><i class="fa-solid fa-rotate-left"></i> Xóa bộ lọc cột</button></div>'
            : '') +
          '</div>' +
          '</div>'
        );
        container.find('#btn-proj-clear-col-filters').off('click').on('click', function () {
          self.colFilters = {};
          self.currentPage = 1;
          self.renderList();
        });
        return;
      }

      var isStudent = !!(window.App && window.App.isStudent && window.App.isStudent());
      var activeId = null;
      if (isStudent) {
        if (self.myRegistration && self.myRegistration.status === 'approved' && self.myRegistration.project_id) {
          activeId = self.myRegistration.project_id;
        }
      } else {
        activeId = sessionStorage.getItem('datn_active_project_id') || null;
      }

      if (self.viewMode === 'list') {
        self.renderTableView(list, activeId, container);
      } else if (self.viewMode === 'graph') {
        self.renderGraphView(list, container);
      } else if (self.viewMode === 'grid') {
        self.renderGridView(list, activeId, container);
      } else {
        self.renderKanbanView(list, activeId, container);
      }

      // Click anywhere on a compact Kanban card to open full project detail
      container.find('.v3-kanban-card-compact').off('click').on('click', function (e) {
        if ($(e.target).closest('button, a, input').length) return;
        const id = $(this).attr('data-id');
        if (id) self.openProjectDetailModal(id);
      });

      // Event handlers across Kanban and Table views
      container.find('.btn-project-detail').off('click').on('click', function (e) {
        e.stopPropagation();
        const id = $(this).attr('data-id');
        self.openProjectDetailModal(id);
      });

      container.find('.btn-activate-project').off('click').on('click', function () {
        var id = $(this).attr('data-id');
        var name = $(this).attr('data-name');
        self.activateProject(id, name);
      });

      container.find('.btn-del-project').off('click').on('click', function () {
        var id = $(this).attr('data-id');
        var name = $(this).attr('data-name');
        self.deleteProject(id, name);
      });

      container.find('#proj-select-all-page').off('change').on('change', function () {
        const checked = $(this).is(':checked');
        $(this).prop('indeterminate', false);
        list.forEach(function (item) {
          if (checked) self.selectedIds[item.id] = true;
          else delete self.selectedIds[item.id];
        });
        container.find('.proj-select-cb').each(function () {
          $(this).prop('checked', checked);
          $(this).closest('tr, .v3-kanban-card').toggleClass('is-selected', checked);
        });
        self.updateBulkBar();
      });

      container.find('.proj-select-cb').off('click change').on('click', function (e) {
        e.stopPropagation();
      }).on('change', function () {
        const pid = $(this).attr('data-id');
        const checked = $(this).is(':checked');
        $(this).closest('tr, .v3-kanban-card').toggleClass('is-selected', checked);
        if (checked) self.selectedIds[pid] = true;
        else delete self.selectedIds[pid];
        const allChecked = list.length > 0 && list.every(function (item) {
          return !!(self.selectedIds && self.selectedIds[item.id]);
        });
        const someChecked = list.some(function (item) {
          return !!(self.selectedIds && self.selectedIds[item.id]);
        });
        container.find('#proj-select-all-page')
          .prop('checked', allChecked)
          .prop('indeterminate', someChecked && !allChecked);
        self.updateBulkBar();
      });

      container.find('.btn-approve-project').off('click').on('click', function () {
        var id = $(this).attr('data-id');
        var name = $(this).attr('data-name');
        self.approveProject(id, name);
      });

      container.find('.btn-reject-project').off('click').on('click', function () {
        var id = $(this).attr('data-id');
        var name = $(this).attr('data-name');
        self.rejectProject(id, name);
      });

      container.find('.btn-claim-project').off('click').on('click', function () {
        var id = $(this).attr('data-id');
        var name = $(this).attr('data-name');
        self.claimProject(id, name);
      });

      container.find('.btn-proj-approve-sv').off('click').on('click', function (e) {
        e.stopPropagation();
        self.reviewStudentRegistration($(this).attr('data-sid'), $(this).attr('data-sname'), 'approve');
      });

      container.find('.btn-proj-reject-sv').off('click').on('click', function (e) {
        e.stopPropagation();
        self.reviewStudentRegistration($(this).attr('data-sid'), $(this).attr('data-sname'), 'reject');
      });

      container.find('.btn-student-register-topic').off('click').on('click', function () {
        var id = $(this).attr('data-id');
        var name = $(this).attr('data-name');
        var gvhd = $(this).attr('data-gvhd') || 'GVHD';
        window.App.showConfirm({
          title: 'Đăng ký Đề tài Đồ án',
          message: 'Gửi yêu cầu đăng ký đề tài <strong>' + name + '</strong>? Đề tài này do GVHD <strong>' + gvhd + '</strong> phụ trách — khi thầy/cô duyệt, bạn sẽ chính thức đi theo hướng dẫn của GVHD này.',
          type: 'info',
          confirmText: 'Gửi đăng ký',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/request',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({ project_id: id }),
              success: function (res) {
                window.App.showPopup({ title: 'Đã gửi yêu cầu', message: (res && res.message) || 'Đã gửi yêu cầu tới GVHD duyệt!', type: 'success' });
                self.loadData();
                const app = gonrinApp();
                if (app && app.refreshNotifications) app.refreshNotifications();
              },
              error: function (xhr) {
                var msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể gửi đăng ký đề tài.';
                window.App.showPopup({ title: 'Không thể đăng ký', message: msg, type: 'error' });
              }
            });
          }
        });
      });

      container.find('.btn-student-cancel-reg').off('click').on('click', function () {
        window.App.showConfirm({
          title: 'Hủy yêu cầu đăng ký',
          message: 'Bạn có chắc chắn muốn hủy yêu cầu đăng ký đang chờ GVHD duyệt?',
          type: 'warning',
          confirmText: 'Hủy yêu cầu',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/cancel',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({}),
              success: function () {
                window.App.showToast('Đã hủy yêu cầu đăng ký.');
                self.loadData();
                const app = gonrinApp();
                if (app && app.refreshNotifications) app.refreshNotifications();
              }
            });
          }
        });
      });
    },

    getProjectMeta: function (p) {
      var self = this;
      const stageInfo = self.classifyProjectStage(p);
      var isPending = stageInfo.isPending;
      var isRejected = stageInfo.isRejected;
      var isCompleted = stageInfo.isCompleted;
      var hasGvhd = stageInfo.hasGvhd;
      const isFutureStart = stageInfo.isFutureStart;
      const stage = stageInfo.stage;

      // Find GVHD and Student members
      var gvhdList = [];
      var studentList = [];

      if (p.members && p.members.length > 0) {
        p.members.forEach(function (m) {
          if (m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1)) {
            gvhdList.push(m);
          } else {
            studentList.push(m);
          }
        });
      }

      var gvhdDisplay = '';
      if (gvhdList.length > 0) {
        gvhdDisplay = gvhdList.map(function (g) { return g.employee_name + (g.employee_no ? ' (' + g.employee_no + ')' : ''); }).join(', ');
      } else if (p.manager && p.manager !== 'Chưa chỉ định' && p.manager !== 'Chờ GVHD nhận' && p.manager.trim() !== '') {
        gvhdDisplay = p.manager;
      } else {
        gvhdDisplay = '<span class="v3-badge v3-badge-purple"><i class="fa-solid fa-hand-point-up"></i> Chờ GVHD vào nhận</span>';
      }

      const pendingStudents = (self.myPendingRequests || []).filter(function (req) {
        return req.project_id && String(req.project_id) === String(p.id);
      });
      const app = gonrinApp();

      var studentDisplay = '';
      if (studentList.length > 0) {
        studentDisplay = studentList.map(function (s) {
          return '<span class="v3-badge v3-badge-success v3-mr-4"><i class="fa-solid fa-user-graduate"></i> ' + app.escapeHtml(s.employee_name) + (s.employee_no ? ' (' + app.escapeHtml(s.employee_no) + ')' : '') + '</span>';
        }).join(' ');
      } else if (pendingStudents.length === 0) {
        studentDisplay = '<span class="v3-text-muted">Chưa gán sinh viên</span>';
      }

      if (pendingStudents.length > 0) {
        const pendingBadges = pendingStudents.map(function (ps) {
          return '<span class="v3-badge v3-badge-warning v3-mr-4" title="Sinh viên đang chờ bạn duyệt tham gia đề tài này"><i class="fa-regular fa-clock"></i> Chờ duyệt: ' + app.escapeHtml(ps.student_name || '') + (ps.student_no ? ' (' + app.escapeHtml(ps.student_no) + ')' : '') + '</span>';
        }).join(' ');
        studentDisplay = studentDisplay ? (studentDisplay + '<div class="v3-mt-4">' + pendingBadges + '</div>') : pendingBadges;
      }

      // Real progress based on 12-week reports & PostgreSQL tasks
      const weeklyInfo = self.getProjectWeeklyProgress(p);
      var statusBadge = '';
      var progressPct = weeklyInfo.progressPct;
      var progressBarCls = 'v3-bar-blue';

      if (isPending) {
        statusBadge = '<span class="v3-badge v3-badge-warning"><i class="fa-solid fa-clock"></i> Chờ duyệt</span>';
        progressPct = 0;
        progressBarCls = 'v3-bar-orange';
      } else if (isRejected) {
        statusBadge = '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-ban"></i> Bị từ chối</span>';
        progressPct = 0;
        progressBarCls = 'v3-bar-red';
      } else if (isCompleted) {
        statusBadge = '<span class="v3-badge v3-badge-success"><i class="fa-solid fa-circle-check"></i> Đã hoàn thành</span>';
        progressPct = 100;
        progressBarCls = 'v3-bar-green';
      } else if (!hasGvhd) {
        statusBadge = '<span class="v3-badge v3-badge-purple"><i class="fa-solid fa-bullhorn"></i> Đề tài mở</span>';
        progressPct = weeklyInfo.progressPct;
        progressBarCls = 'v3-bar-blue';
      } else if (!stageInfo.hasStudent || isFutureStart) {
        statusBadge = '<span class="v3-badge v3-badge-purple"><i class="fa-regular fa-clock"></i> Chưa bắt đầu</span>';
        progressPct = weeklyInfo.progressPct;
        progressBarCls = 'v3-bar-blue';
      } else {
        statusBadge = '<span class="v3-badge v3-badge-blue"><i class="fa-solid fa-spinner fa-spin-pulse"></i> Đang thực hiện</span>';
        progressPct = weeklyInfo.progressPct;
        progressBarCls = progressPct >= 100 ? 'v3-bar-green' : 'v3-bar-blue';
      }

      const topicType = self.getTopicType(p);
      const maxTopicStudents = topicType === 'individual' ? 1 : (self.settings.max_students_per_topic || 2);
      const groupLabel = topicType === 'group' ? self.getGroupTopicLabel(p) : '';
      const topicTypeBadge = topicType === 'group'
        ? '<span class="v3-badge v3-badge-group"><i class="fa-solid fa-users"></i> Nhóm' + (groupLabel ? ': ' + gonrinApp().escapeHtml(groupLabel) : '') + '</span>'
        : '<span class="v3-badge v3-badge-individual"><i class="fa-solid fa-user"></i> Cá nhân</span>';

      const cohortKey = self.getCohortKey(p);
      const cohortLabel = cohortKey !== '__none__' ? cohortKey : '';
      const cohortBadge = cohortLabel
        ? '<span class="v3-badge v3-badge-cohort"><i class="fa-solid fa-graduation-cap"></i> ' + gonrinApp().escapeHtml(cohortLabel) + '</span>'
        : '';
      const startDateText = self.formatProjectDate(p.start_date);
      const startDateBadge = startDateText
        ? '<span class="v3-badge v3-badge-date" title="Ngày bắt đầu làm ĐATN"><i class="fa-regular fa-calendar"></i> BĐ: ' + gonrinApp().escapeHtml(startDateText) + '</span>'
        : '';

      return {
        isPending: isPending,
        isRejected: isRejected,
        isCompleted: isCompleted,
        hasGvhd: hasGvhd,
        isFutureStart: isFutureStart,
        stage: stage,
        gvhdList: gvhdList,
        studentList: studentList,
        pendingStudents: pendingStudents,
        gvhdDisplay: gvhdDisplay,
        studentDisplay: studentDisplay,
        statusBadge: statusBadge,
        topicType: topicType,
        maxTopicStudents: maxTopicStudents,
        topicTypeBadge: topicTypeBadge,
        cohortLabel: cohortLabel,
        cohortBadge: cohortBadge,
        startDateText: startDateText,
        startDateBadge: startDateBadge,
        weeklyInfo: weeklyInfo,
        progressPct: progressPct,
        progressBarCls: progressBarCls
      };
    },

    renderKanbanView: function (list, activeId, container) {
      var self = this;
      var isStudent = window.App && window.App.isStudent && window.App.isStudent();
      var canQuickAdd = !isStudent && !self.approvalMode;

      var pendingList = [];
      var openList = [];
      var inProgressList = [];
      var completedList = [];
      var rejectedList = [];

      list.forEach(function (p) {
        var meta = self.getProjectMeta(p);
        p._meta = meta;

        if (meta.stage === 'pending') {
          pendingList.push(p);
        } else if (meta.stage === 'rejected') {
          rejectedList.push(p);
        } else if (meta.stage === 'completed') {
          completedList.push(p);
        } else if (meta.stage === 'open') {
          openList.push(p);
        } else {
          inProgressList.push(p);
        }
      });

      var cols = [
        {
          id: 'open',
          cls: 'v3-kanban-col-open',
          title: 'Chưa bắt đầu',
          items: openList
        },
        {
          id: 'in_progress',
          cls: 'v3-kanban-col-progress',
          title: 'Đang thực hiện',
          items: inProgressList
        },
        {
          id: 'completed',
          cls: 'v3-kanban-col-done',
          title: 'Hoàn thành',
          items: completedList
        }
      ];

      if (!isStudent || pendingList.length > 0) {
        cols.push({
          id: 'pending',
          cls: 'v3-kanban-col-pending',
          title: 'Chờ duyệt',
          items: pendingList
        });
      }

      cols.push({
        id: 'rejected',
        cls: 'v3-kanban-col-rejected',
        title: 'Từ chối',
        items: rejectedList
      });

      if (self.filterType === 'pending' || self.filterType === 'rejected') {
        cols = cols.filter(function (c) { return c.id === self.filterType; });
      } else if (self.filterStatus !== 'all') {
        cols = cols.filter(function (c) { return c.id === self.filterStatus; });
      }

      var INITIAL_LIMIT = 25;
      var colOverflowMap = {};
      var html = '<div class="v3-kanban-board" style="--v3-kanban-cols: ' + cols.length + ';">';
      cols.forEach(function (col) {
        var quickAddBtn = canQuickAdd
          ? '<button type="button" class="v3-btn-icon-sm btn-kanban-quick-add" title="Tạo / đề xuất đề tài mới"><i class="fa-solid fa-plus"></i></button>'
          : '';
        html += '<div class="v3-kanban-col ' + col.cls + '" data-col-id="' + col.id + '">';
        html += '  <div class="v3-kanban-col-header">';
        html += '    <div class="v3-kanban-col-title">' + col.title + '</div>';
        html += '    <div class="v3-flex v3-gap-8 v3-align-center">';
        html += '      <span class="v3-kanban-col-count">' + col.items.length + '</span>';
        html += quickAddBtn;
        html += '    </div>';
        html += '  </div>';
        html += '  <div class="v3-kanban-cards">';
        if (col.items.length === 0) {
          html += '    <div class="v3-kanban-empty">Chưa có đề tài nào</div>';
        } else {
          var visibleItems = col.items.slice(0, INITIAL_LIMIT);
          visibleItems.forEach(function (p) {
            html += self.renderCompactKanbanCard(p, p.id === activeId, p._meta);
          });
          if (col.items.length > INITIAL_LIMIT) {
            var remain = col.items.length - INITIAL_LIMIT;
            colOverflowMap[col.id] = col.items.slice(INITIAL_LIMIT);
            html += '<button type="button" class="v3-kanban-more-btn" data-col-id="' + col.id + '">Xem thêm ' + remain + ' đề tài</button>';
          }
        }
        html += '  </div>';
        html += '</div>';
      });
      html += '</div>';

      container.html(html);

      container.find('.btn-kanban-quick-add').off('click').on('click', function (e) {
        e.stopPropagation();
        self.openCreateModal();
      });

      container.find('.v3-kanban-more-btn').off('click').on('click', function (e) {
        e.stopPropagation();
        var $btn = $(this);
        var cid = $btn.attr('data-col-id');
        var extra = colOverflowMap[cid] || [];
        if (extra.length > 0) {
          var moreHtml = extra.map(function (p) {
            return self.renderCompactKanbanCard(p, p.id === activeId, p._meta);
          }).join('');
          $btn.replaceWith(moreHtml);
          // Re-bind card action handlers on newly inserted cards
          self.bindKanbanExtraCardEvents(container);
        } else {
          $btn.remove();
        }
      });
    },

    renderCompactKanbanCard: function (p, isActive, meta) {
      var self = this;
      var app = gonrinApp();
      if (!meta) meta = self.getProjectMeta(p);

      var isStudent = !!(window.App && window.App.isStudent && window.App.isStudent());
      var isLecturer = !!(window.App && window.App.isLecturer && window.App.isLecturer());
      var isAdmin = !!(window.App && window.App.isAdmin && window.App.isAdmin());
      var currUser = (window.App && window.App.backendUser) || {};
      var isStudentActive = false;
      var myRegCard = self.myRegistration || null;
      if (isStudent) {
        var myIdCard = (currUser && (currUser.employee_id || currUser.id)) || '';
        var inMembersCard = meta.studentList && meta.studentList.some(function (s) {
          return String(s.employee_id) === String(myIdCard);
        });
        isStudentActive = !!(inMembersCard || (myRegCard && myRegCard.status === 'approved' && String(myRegCard.project_id) === String(p.id)));
      }

      var gvhdName = (meta.gvhdList && meta.gvhdList.length > 0)
        ? (meta.gvhdList[0].employee_name || '')
        : ((p.manager && p.manager !== 'Chưa chỉ định' && p.manager !== 'Chờ GVHD nhận') ? p.manager : '');
      var gvhdText = gvhdName || 'Chưa có GVHD';

      var studentCount = (meta.studentList && meta.studentList.length) || 0;
      var pendingStuCount = (meta.pendingStudents && meta.pendingStudents.length) || 0;
      var svText = 'Chưa có SV';
      var svLineClass = 'v3-kcard-person is-sv' + (studentCount === 0 ? ' is-muted' : '');
      if (studentCount === 1) {
        var st0 = meta.studentList[0];
        svText = (st0.employee_name || '1 sinh viên') + (st0.employee_no ? (' (' + st0.employee_no + ')') : '');
      } else if (studentCount > 1) {
        svText = (meta.studentList[0].employee_name || 'Sinh viên') + ' +' + (studentCount - 1) + ' SV';
      } else if (pendingStuCount > 0) {
        var ps0 = meta.pendingStudents[0];
        svText = 'Chờ duyệt: ' + (ps0.student_name || '1 sinh viên') + (pendingStuCount > 1 ? (' +' + (pendingStuCount - 1)) : '');
        svLineClass = 'v3-kcard-person is-sv is-pending-sv';
      }

      var termTagParts = [meta.cohortLabel || '', p.client_no || ''].filter(Boolean);
      var termTagHtml = termTagParts.length > 0
        ? '<span class="v3-kcard-term-tag">' + app.escapeHtml(termTagParts.join(' • ')) + '</span>'
        : '';

      var startDateStr = self.formatProjectDate(p.start_date) || '';
      var pct = Math.max(0, Math.min(100, Number(meta.progressPct) || 0));

      var descClean = String(p.description || '').trim();
      var descHtml = descClean
        ? '<div class="v3-kcard-desc" title="' + app.escapeHtml(descClean) + '">' + app.escapeHtml(descClean) + '</div>'
        : '';

      var quickIconsHtml = (
        '<div class="v3-kcard-icons">' +
        '<button type="button" class="v3-kcard-icon-btn btn-project-detail" data-id="' + app.escapeHtml(p.id) + '" title="Xem chi tiết đề tài"><i class="fa-regular fa-eye"></i></button>' +
        (isAdmin
          ? '<button type="button" class="v3-kcard-icon-btn is-danger btn-del-project" data-id="' + app.escapeHtml(p.id) + '" data-name="' + app.escapeHtml(p.name) + '" title="Xóa đề tài"><i class="fa-regular fa-trash-can"></i></button>'
          : '') +
        '</div>'
      );

      var actionsHtml = '';
      if (meta.isPending && isAdmin) {
        actionsHtml = (
          '<div class="v3-kcard-actions">' +
          '<button type="button" class="v3-btn v3-btn-xs v3-btn-success btn-approve-project" data-id="' + app.escapeHtml(p.id) + '" data-name="' + app.escapeHtml(p.name) + '"><i class="fa-solid fa-check"></i> Duyệt</button>' +
          '<button type="button" class="v3-btn v3-btn-xs v3-btn-outline-danger btn-reject-project" data-id="' + app.escapeHtml(p.id) + '" data-name="' + app.escapeHtml(p.name) + '"><i class="fa-solid fa-ban"></i> Từ chối</button>' +
          '</div>'
        );
      } else if (meta.isRejected && isAdmin) {
        actionsHtml = (
          '<div class="v3-kcard-actions">' +
          '<button type="button" class="v3-btn v3-btn-xs v3-btn-success btn-approve-project" data-id="' + app.escapeHtml(p.id) + '" data-name="' + app.escapeHtml(p.name) + '"><i class="fa-solid fa-rotate-left"></i> Duyệt lại</button>' +
          '</div>'
        );
      } else if (!meta.isPending && !meta.isRejected && isStudent) {
        var isPendingHere = myRegCard && myRegCard.status === 'pending' && String(myRegCard.project_id) === String(p.id);
        var hasOtherActive = myRegCard && (myRegCard.status === 'approved' || myRegCard.status === 'pending') && !isStudentActive && !isPendingHere;
        var isTopicFull = studentCount >= (meta.maxTopicStudents || 1);
        if (isPendingHere) {
          actionsHtml = '<div class="v3-kcard-actions"><span class="v3-badge v3-badge-warning"><i class="fa-regular fa-clock"></i> Chờ GVHD duyệt</span></div>';
        } else if (!isStudentActive && !hasOtherActive && meta.hasGvhd && !isTopicFull) {
          actionsHtml = (
            '<div class="v3-kcard-actions">' +
            '<button type="button" class="v3-btn v3-btn-xs v3-btn-primary btn-student-register-topic" data-id="' + app.escapeHtml(p.id) + '" data-name="' + app.escapeHtml(p.name) + '" data-gvhd="' + app.escapeHtml(gvhdName || 'GVHD') + '"><i class="fa-solid fa-paper-plane"></i> Đăng ký đề tài</button>' +
            '</div>'
          );
        }
      } else if (!meta.isPending && !meta.isRejected && isLecturer && !meta.hasGvhd) {
        actionsHtml = (
          '<div class="v3-kcard-actions">' +
          '<button type="button" class="v3-btn v3-btn-xs v3-btn-primary btn-claim-project" data-id="' + app.escapeHtml(p.id) + '" data-name="' + app.escapeHtml(p.name) + '"><i class="fa-solid fa-handshake"></i> Nhận hướng dẫn</button>' +
          '</div>'
        );
      }

      var wkInfo = meta.weeklyInfo || { totalWeeks: 12, approvedWeeks: 0, activeWeeks: 0, weeks: [] };
      var weekStripHtml = '<div class="v3-kcard-week-strip" title="Tiến độ 12 tuần: ' + wkInfo.approvedWeeks + ' tuần đạt, ' + wkInfo.activeWeeks + '/' + wkInfo.totalWeeks + ' tuần có hoạt động">';
      for (var wi = 0; wi < (wkInfo.weeks.length || 12); wi++) {
        var wkObj = wkInfo.weeks[wi] || { week: wi + 1, status: 'empty', statusLabel: 'Chưa thực hiện' };
        weekStripHtml += '<span class="v3-wk-seg is-' + wkObj.status + '" title="Tuần ' + wkObj.week + ': ' + app.escapeHtml(wkObj.statusLabel) + '"></span>';
      }
      weekStripHtml += '</div>';

      return (
        '<div class="v3-kanban-card v3-kanban-card-compact' + (isStudentActive ? ' active-card' : '') + (meta.isPending ? ' v3-card-pending' : '') + '" data-id="' + app.escapeHtml(p.id) + '" title="Nhấn để xem chi tiết đề tài">' +
        '<div class="v3-kcard-head">' +
        '<div class="v3-kcard-head-left">' +
        '<span class="v3-badge v3-badge-code">' + app.escapeHtml(p.code || 'DATN') + '</span>' +
        termTagHtml +
        (isStudentActive ? '<span class="v3-badge v3-badge-active"><i class="fa-solid fa-star"></i> Của tôi</span>' : '') +
        '</div>' +
        quickIconsHtml +
        '</div>' +
        '<div class="v3-kcard-title">' + app.escapeHtml(p.name || '') + '</div>' +
        descHtml +
        '<div class="v3-kcard-people-box">' +
        '<div class="v3-kcard-person' + (!gvhdName ? ' is-muted' : '') + '" title="GVHD: ' + app.escapeHtml(gvhdText) + '">' +
        '<i class="fa-solid fa-chalkboard-user"></i>' +
        '<span><strong>GVHD:</strong> ' + app.escapeHtml(gvhdText) + '</span>' +
        '</div>' +
        '<div class="' + svLineClass + '" title="SV: ' + app.escapeHtml(svText) + '">' +
        '<i class="fa-solid fa-user-graduate"></i>' +
        '<span><strong>SV:</strong> ' + app.escapeHtml(svText) + '</span>' +
        '</div>' +
        '</div>' +
        '<div class="v3-kcard-foot-meta">' +
        '<span class="v3-kcard-date">' +
        (startDateStr ? ('<i class="fa-regular fa-calendar"></i> ' + app.escapeHtml(startDateStr)) : '<i class="fa-regular fa-clock"></i> Chưa đặt ngày') +
        '</span>' +
        '<span class="v3-kcard-pct' + (pct >= 100 ? ' is-done' : '') + '">' + wkInfo.approvedWeeks + '/' + wkInfo.totalWeeks + ' tuần • ' + pct + '%</span>' +
        '</div>' +
        weekStripHtml +
        actionsHtml +
        '</div>'
      );
    },

    bindKanbanExtraCardEvents: function (container) {
      var self = this;
      container.find('.v3-kanban-card-compact').off('click').on('click', function (e) {
        if ($(e.target).closest('button, a, input').length) return;
        var id = $(this).attr('data-id');
        if (id) self.openProjectDetailModal(id);
      });
      container.find('.btn-project-detail').off('click').on('click', function (e) {
        e.stopPropagation();
        self.openProjectDetailModal($(this).attr('data-id'));
      });
      container.find('.btn-del-project').off('click').on('click', function (e) {
        e.stopPropagation();
        self.deleteProject($(this).attr('data-id'), $(this).attr('data-name'));
      });
      container.find('.btn-approve-project').off('click').on('click', function (e) {
        e.stopPropagation();
        self.approveProject($(this).attr('data-id'), $(this).attr('data-name'));
      });
      container.find('.btn-reject-project').off('click').on('click', function (e) {
        e.stopPropagation();
        self.rejectProject($(this).attr('data-id'), $(this).attr('data-name'));
      });
      container.find('.btn-claim-project').off('click').on('click', function (e) {
        e.stopPropagation();
        self.claimProject($(this).attr('data-id'), $(this).attr('data-name'));
      });
      container.find('.btn-student-register-topic').off('click').on('click', function (e) {
        e.stopPropagation();
        self.studentRegisterTopic($(this).attr('data-id'), $(this).attr('data-name'), $(this).attr('data-gvhd'));
      });
    },

    renderGridView: function (list, activeId, container) {
      var self = this;
      const app = gonrinApp();
      const pg = app.paginateList(list, self.currentPage, self.pageSize);
      self.currentPage = pg.page;
      var html = '<div class="v3-grid-projects">' + pg.items.map(function (p) {
        return self.renderKanbanCard(p, p.id === activeId);
      }).join('') + '</div>' +
        '<div class="v3-grid-pagi-card" id="projects-grid-pagination-footer"></div>';
      container.html(html);
      app.renderPaginationFooter(container.find('#projects-grid-pagination-footer'), {
        total: pg.total,
        page: pg.page,
        pageSize: pg.pageSize,
        totalPages: pg.totalPages,
        itemLabel: 'đề tài',
        onPageChange: function (nextPage) {
          self.currentPage = nextPage;
          self.renderList();
        },
        onPageSizeChange: function (nextSize) {
          self.pageSize = nextSize;
          self.currentPage = 1;
          self.renderList();
        }
      });
    },

    renderKanbanCard: function (p, isActive, meta) {
      var self = this;
      const app = gonrinApp();
      if (!meta) meta = self.getProjectMeta(p);

      var isStudent = window.App && window.App.isStudent && window.App.isStudent();
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var isAdmin = window.App && window.App.isAdmin && window.App.isAdmin();
      var currUser = (window.App && window.App.backendUser) || {};
      var isStudentActive = false;
      if (isStudent) {
        var myRegCard = self.myRegistration || null;
        var myIdCard = (currUser && (currUser.employee_id || currUser.id)) || '';
        var inMembersCard = meta.studentList && meta.studentList.some(function (s) { return String(s.employee_id) === String(myIdCard); });
        isStudentActive = !!(inMembersCard || (myRegCard && myRegCard.status === 'approved' && String(myRegCard.project_id) === String(p.id)));
      }

      var delBtn = isAdmin ? (
        '<div class="v3-flex v3-gap-6">' +
        (!meta.isRejected ? '<button class="v3-btn v3-btn-icon-danger btn-reject-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Từ chối đề tài này"><i class="fa-solid fa-ban"></i></button>' : '') +
        '<button class="v3-btn v3-btn-trash btn-del-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Xóa đề tài"><i class="fa-regular fa-trash-can"></i></button>' +
        '</div>'
      ) : '';

      var footerContent = '';

      if (meta.isPending) {
        if (isAdmin) {
          footerContent = (
            '<div class="v3-flex v3-gap-6 v3-w-full v3-justify-between v3-align-center">' +
            '<button class="v3-btn v3-btn-sm v3-btn-success btn-approve-project" data-id="' + p.id + '" data-name="' + p.name + '"><i class="fa-solid fa-check"></i> Duyệt</button>' +
            '<button class="v3-btn v3-btn-sm v3-btn-danger btn-reject-project" data-id="' + p.id + '" data-name="' + p.name + '"><i class="fa-solid fa-ban"></i> Từ chối</button>' +
            '</div>'
          );
        } else {
          footerContent = '<span class="v3-badge v3-badge-warning">Chờ phê duyệt</span>';
        }
      } else if (meta.isRejected) {
        if (isAdmin) {
          footerContent = (
            '<div class="v3-flex v3-gap-6 v3-w-full v3-justify-between v3-align-center">' +
            '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-ban"></i> Bị từ chối</span>' +
            '<button class="v3-btn v3-btn-sm v3-btn-success btn-approve-project" data-id="' + p.id + '" data-name="' + p.name + '"><i class="fa-solid fa-rotate-left"></i> Phê duyệt lại</button>' +
            '</div>'
          );
        } else {
          footerContent = '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-ban"></i> Bị từ chối</span>';
        }
      } else {
        var actionBtns = '';
        var studentIsApprovedHere = false;
        if (isStudent) {
          var myReg = self.myRegistration || null;
          var myId = (currUser && (currUser.employee_id || currUser.id)) || '';
          var inMembers = meta.studentList && meta.studentList.some(function (s) { return String(s.employee_id) === String(myId); });
          studentIsApprovedHere = inMembers || (myReg && myReg.status === 'approved' && String(myReg.project_id) === String(p.id));
          var isPendingHere = myReg && myReg.status === 'pending' && String(myReg.project_id) === String(p.id);
          var hasOtherActiveReg = myReg && (myReg.status === 'approved' || myReg.status === 'pending') && !studentIsApprovedHere && !isPendingHere;
          const isTopicFull = (meta.studentList ? meta.studentList.length : 0) >= meta.maxTopicStudents;
          var gvhdPlain = (meta.gvhdList && meta.gvhdList.length > 0) ? meta.gvhdList[0].employee_name : (p.manager || 'GVHD');

          if (studentIsApprovedHere) {
            actionBtns = '';
          } else if (isPendingHere) {
            actionBtns = '<span class="v3-badge v3-badge-warning"><i class="fa-regular fa-clock"></i> Chờ GVHD duyệt</span> ' +
              '<button class="v3-btn v3-btn-sm v3-btn-outline-danger btn-student-cancel-reg"><i class="fa-solid fa-xmark"></i> Hủy</button>';
          } else if (!meta.hasGvhd) {
            actionBtns = '<button class="v3-btn v3-btn-sm v3-btn-outline" disabled><i class="fa-regular fa-clock"></i> Chờ GVHD nhận</button>';
          } else if (isTopicFull) {
            actionBtns = '<button class="v3-btn v3-btn-sm v3-btn-outline" disabled><i class="fa-solid fa-ban"></i> Đủ SV (' + meta.studentList.length + '/' + meta.maxTopicStudents + ')</button>';
          } else if (hasOtherActiveReg) {
            actionBtns = '<button class="v3-btn v3-btn-sm v3-btn-outline" disabled>Đã đăng ký đề tài/GV khác</button>';
          } else {
            actionBtns = '<button class="v3-btn v3-btn-sm v3-btn-primary btn-student-register-topic" data-id="' + p.id + '" data-name="' + p.name + '" data-gvhd="' + gvhdPlain + '"><i class="fa-solid fa-paper-plane"></i> Đăng ký đề tài này</button>';
          }
        }

        var claimBtn = '';
        if (!meta.hasGvhd && isLecturer) {
          var currEmp = self.employees.find(function (e) {
            return (currUser.employee_id && e.id === currUser.employee_id) ||
              (currUser.id && e.id === currUser.id) ||
              (currUser.email && e.email && e.email.toLowerCase() === currUser.email.toLowerCase());
          }) || { id: currUser.employee_id || currUser.id || '', name: currUser.name || currUser.display_name || '' };

          var pTermObj = self.findTermObjForProject(p);
          var pScope = pTermObj || { academic_year: self.getYearKey(p), cohort: self.getCohortKey(p), batch: self.getBatchKey(p) };
          var pLimits = self.getEffectiveTermLimits(pTermObj);
          var maxLecTopics = pLimits.maxTopics;
          var currTopics = self.getLecturerTopicCount(currEmp.id, currEmp.name, pScope);
          if (currTopics >= maxLecTopics) {
            claimBtn = '<button class="v3-btn v3-btn-sm v3-btn-outline" disabled title="Đã đạt chỉ tiêu tối đa ' + maxLecTopics + ' đề tài"><i class="fa-solid fa-ban"></i> Đủ (' + currTopics + '/' + maxLecTopics + ')</button>';
          } else {
            claimBtn = '<button class="v3-btn v3-btn-sm v3-btn-primary btn-claim-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Nhận đề tài này"><i class="fa-solid fa-handshake"></i> Nhận hướng dẫn</button>';
          }
        }

        var adminRejectBtn = isAdmin ? (
          '<button class="v3-btn v3-btn-sm v3-btn-outline-danger btn-reject-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Từ chối đề tài này"><i class="fa-solid fa-ban"></i> Từ chối</button>'
        ) : '';

        var rightLinks = '';
        if (isStudent) {
          rightLinks = studentIsApprovedHere ? (
            '<div class="v3-flex v3-gap-6">' +
            '<a href="#weekly" class="v3-btn v3-btn-sm v3-btn-primary"><i class="fa-solid fa-book-bookmark"></i> Báo Cáo Tuần</a>' +
            '</div>'
          ) : '';
        } else if (claimBtn || adminRejectBtn) {
          rightLinks = (
            '<div class="v3-flex v3-gap-6">' +
            claimBtn +
            adminRejectBtn +
            '</div>'
          );
        }

        if (actionBtns || rightLinks) {
          var footerJustifyCls = (actionBtns && rightLinks) ? 'v3-justify-between' : 'v3-justify-end';
          footerContent = (
            '<div class="v3-flex v3-gap-6 v3-w-full ' + footerJustifyCls + ' v3-align-center">' +
            actionBtns +
            rightLinks +
            '</div>'
          );
        }
      }

      const isGridAdminCheck = isAdmin && self.viewMode === 'grid';
      const isCardChecked = isGridAdminCheck && !!(self.selectedIds && self.selectedIds[p.id]);
      const cardCheckboxHtml = isGridAdminCheck
        ? ('<input type="checkbox" class="v3-row-checkbox proj-select-cb" data-id="' + p.id + '" title="Chọn đề tài này"' + (isCardChecked ? ' checked' : '') + '>')
        : '';

      return (
        '<div class="v3-kanban-card ' + (isStudentActive ? 'active-card' : '') + (meta.isPending ? ' v3-card-pending' : '') + (isCardChecked ? ' is-selected' : '') + '">' +
        '<div class="v3-kanban-card-top">' +
        '<div class="v3-flex v3-gap-6 v3-align-center v3-flex-wrap">' +
        cardCheckboxHtml +
        '<span class="v3-badge v3-badge-code">' + (p.code || 'DATN') + '</span>' +
        meta.topicTypeBadge +
        meta.cohortBadge +
        (p.client_no ? '<span class="v3-badge v3-badge-gray">' + gonrinApp().escapeHtml(p.client_no) + '</span>' : '') +
        meta.startDateBadge +
        meta.statusBadge +
        (isStudentActive ? '<span class="v3-badge v3-badge-active"><i class="fa-solid fa-star"></i> Đề tài của tôi</span>' : '') +
        '</div>' +
        '<div class="v3-flex v3-gap-4 v3-align-center">' +
        '<button type="button" class="v3-btn v3-btn-eye btn-project-detail" data-id="' + app.escapeHtml(p.id) + '" title="Xem chi tiết đề tài" aria-label="Xem chi tiết đề tài"><i class="fa-regular fa-eye"></i></button>' +
        delBtn +
        '</div>' +
        '</div>' +
        '<div class="v3-kanban-card-title">' + p.name + '</div>' +
        '<div class="v3-kanban-card-desc">' + (p.description || 'Chưa có mô tả chi tiết') + '</div>' +
        '<div class="v3-kanban-card-meta">' +
        '<div><i class="fa-solid fa-chalkboard-user v3-text-primary"></i> <strong>GVHD:</strong> ' + meta.gvhdDisplay + '</div>' +
        '<div><i class="fa-solid fa-user-graduate v3-text-success"></i> <strong>SV:</strong> ' + meta.studentDisplay + '</div>' +
        '</div>' +
        '<div class="v3-project-progress-wrap">' +
        '<div class="v3-project-progress-info">' +
        '<span>Tiến độ thực hiện (' + ((meta.weeklyInfo && meta.weeklyInfo.approvedWeeks) || 0) + '/' + ((meta.weeklyInfo && meta.weeklyInfo.totalWeeks) || 12) + ' tuần)</span>' +
        '<span class="v3-project-progress-pct">' + meta.progressPct + '%</span>' +
        '</div>' +
        '<div class="v3-milestone-bar-wrap">' +
        '<div class="v3-milestone-bar ' + meta.progressBarCls + '" style="width:' + meta.progressPct + '%;"></div>' +
        '</div>' +
        '</div>' +
        (footerContent ? ('<div class="v3-kanban-card-footer">' + footerContent + '</div>') : '') +
        '</div>'
      );
    },

    renderTableView: function (list, activeId, container) {
      var self = this;
      const app = gonrinApp();
      var isStudent = window.App && window.App.isStudent && window.App.isStudent();
      var isAdmin = window.App && window.App.isAdmin && window.App.isAdmin();

      const sortedList = app.sortItems(list, self.sortField, self.sortDir, function (p, key) {
        const meta = p._meta || self.getProjectMeta(p);
        p._meta = meta;
        if (key === 'name') return p.name || '';
        if (key === 'gvhd') {
          const g = (meta.gvhdList && meta.gvhdList[0] && meta.gvhdList[0].employee_name) || p.manager || '';
          return app.viNameSortKey(g);
        }
        if (key === 'student') {
          const s = (meta.studentList && meta.studentList[0] && meta.studentList[0].employee_name) || '';
          return app.viNameSortKey(s);
        }
        if (key === 'status') {
          const order = { pending: 1, open: 2, in_progress: 3, completed: 4, rejected: 5 };
          return order[meta.stage] || 9;
        }
        if (key === 'progress') return meta.progressPct;
        return '';
      });

      const pg = app.paginateList(sortedList, self.currentPage, self.pageSize);
      self.currentPage = pg.page;

      const allFilteredChecked = isAdmin && sortedList.length > 0 && sortedList.every(function (item) {
        return !!(self.selectedIds && self.selectedIds[item.id]);
      });
      const someFilteredChecked = isAdmin && sortedList.some(function (item) {
        return !!(self.selectedIds && self.selectedIds[item.id]);
      });

      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      const scopedForColOpts = self.getScopedProjects().filter(function (p) {
        return self.matchesYear(p) && self.matchesCohort(p) && self.matchesBatch(p);
      });
      const colGvhdOpts = app.buildDistinctFilterOptions(scopedForColOpts, function (p) {
        const m = p._meta || self.getProjectMeta(p);
        return (m.gvhdList && m.gvhdList[0] && m.gvhdList[0].employee_name) || p.manager || '';
      }, 'Chưa phân công');
      const colStuOpts = [
        { value: 'has_student', label: 'Đã có sinh viên', dotCls: 'is-green' },
        { value: 'no_student', label: 'Chưa có sinh viên', dotCls: 'is-gray' }
      ];
      const colStatusOpts = [
        { value: 'pending', label: 'Chờ duyệt đề tài', dotCls: 'is-yellow' },
        { value: 'open', label: 'Sẵn sàng đăng ký', dotCls: 'is-green' },
        { value: 'in_progress', label: 'Đang thực hiện', dotCls: 'is-green' },
        { value: 'completed', label: 'Hoàn thành', dotCls: 'is-green' },
        { value: 'rejected', label: 'Bị từ chối', dotCls: 'is-red' }
      ];
      const colProgOpts = [
        { value: 'high', label: 'Đạt ≥ 50%', dotCls: 'is-green' },
        { value: 'mid', label: 'Từ 1% – 49%', dotCls: 'is-yellow' },
        { value: 'zero', label: 'Chưa đạt (0%)', dotCls: 'is-gray' }
      ];

      var html = '<div class="v3-table-container">';
      html += '<div class="v3-table-scroll">';
      html += '<table class="v3-table-projects v3-tbl-fixed ' + (isAdmin ? 'v3-tbl-projects-admin' : 'v3-tbl-projects-user') + '">';
      html += '  <thead>';
      html += '    <tr>';
      if (isAdmin) {
        html += '      <th class="v3-col-check"><input type="checkbox" class="v3-row-checkbox" id="proj-select-all-page" title="Chọn tất cả ' + sortedList.length + ' đề tài đang lọc"' + (allFilteredChecked ? ' checked' : '') + '></th>';
      }
      html += '      <th class="v3-col-stt">#</th>';
      html += app.renderAntTh({ label: 'Tên Đề Án / Dự Án', sortKey: 'name', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'name_search', filterType: 'search', filterPlaceholder: 'Tìm mã hoặc tên đề tài...', activeSearch: self.colFilters.name_search || '' });
      html += app.renderAntTh({ label: 'Người Phụ Trách', sortKey: 'gvhd', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'gvhd', filterOptions: colGvhdOpts, activeFilters: self.colFilters.gvhd || [] });
      html += app.renderAntTh({ label: 'Sinh Viên Thực Hiện', sortKey: 'student', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'student_state', filterOptions: colStuOpts, activeFilters: self.colFilters.student_state || [], filterSearchKey: 'student_search', filterPlaceholder: 'Tìm tên sinh viên hoặc MSSV...', activeSearch: self.colFilters.student_search || '' });
      html += app.renderAntTh({ label: 'Trạng Thái', sortKey: 'status', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'status', filterOptions: colStatusOpts, activeFilters: self.colFilters.status || [], extraClass: 'v3-text-center' });
      html += app.renderAntTh({ label: 'Tiến Độ', sortKey: 'progress', activeField: self.sortField, activeDir: self.sortDir, filterKey: 'progress', filterOptions: colProgOpts, activeFilters: self.colFilters.progress || [] });
      html += '      <th class="v3-text-right">Thao Tác</th>';
      html += '    </tr>';
      html += '  </thead>';
      html += '  <tbody>';

      pg.items.forEach(function (p, idx) {
        var meta = self.getProjectMeta(p);
        var isStudentActive = false;
        if (isStudent) {
          var myRegRow = self.myRegistration || null;
          var currUserRow = (window.App && window.App.backendUser) || {};
          var myIdRow = currUserRow.employee_id || currUserRow.id || '';
          var inMemRow = meta.studentList && meta.studentList.some(function (s) { return String(s.employee_id) === String(myIdRow); });
          isStudentActive = !!(inMemRow || (myRegRow && myRegRow.status === 'approved' && String(myRegRow.project_id) === String(p.id)));
        }

        var actionBtns = '<button type="button" class="v3-btn v3-btn-eye btn-project-detail" data-id="' + app.escapeHtml(p.id) + '" title="Xem chi tiết đề tài" aria-label="Xem chi tiết đề tài"><i class="fa-regular fa-eye"></i></button> ';
        if (meta.isPending) {
          if (isAdmin) {
            actionBtns += '<button class="v3-btn v3-btn-sm v3-btn-success btn-approve-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Phê duyệt"><i class="fa-solid fa-check"></i> Duyệt</button> ';
            actionBtns += '<button type="button" class="v3-btn v3-btn-ban btn-reject-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Từ chối đề tài" aria-label="Từ chối đề tài"><i class="fa-solid fa-ban"></i></button>';
          } else {
            actionBtns += '<span class="v3-badge v3-badge-warning">Chờ duyệt</span>';
          }
        } else if (meta.isRejected) {
          if (isAdmin) {
            actionBtns += '<button class="v3-btn v3-btn-sm v3-btn-success btn-approve-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Phê duyệt lại"><i class="fa-solid fa-rotate-left"></i> Phê duyệt lại</button>';
          } else {
            actionBtns += '<span class="v3-badge v3-badge-danger">Bị từ chối</span>';
          }
        } else {
          if (isStudent) {
            var myRegT = self.myRegistration || null;
            var currUserT = (window.App && window.App.backendUser) || {};
            var myIdT = currUserT.employee_id || currUserT.id || '';
            var inMemT = meta.studentList && meta.studentList.some(function (s) { return String(s.employee_id) === String(myIdT); });
            var approvedHereT = inMemT || (myRegT && myRegT.status === 'approved' && String(myRegT.project_id) === String(p.id));
            var pendingHereT = myRegT && myRegT.status === 'pending' && String(myRegT.project_id) === String(p.id);
            var otherRegT = myRegT && (myRegT.status === 'approved' || myRegT.status === 'pending') && !approvedHereT && !pendingHereT;
            const topicFullT = (meta.studentList ? meta.studentList.length : 0) >= meta.maxTopicStudents;
            var gvhdPlainT = (meta.gvhdList && meta.gvhdList.length > 0) ? meta.gvhdList[0].employee_name : (p.manager || 'GVHD');

            if (approvedHereT) {
              actionBtns += '<a href="#weekly" class="v3-btn v3-btn-sm v3-btn-primary"><i class="fa-solid fa-book-bookmark"></i> Báo Cáo</a> ';
            } else if (pendingHereT) {
              actionBtns += '<span class="v3-badge v3-badge-warning"><i class="fa-regular fa-clock"></i> Chờ GVHD duyệt</span> ';
              actionBtns += '<button class="v3-btn v3-btn-sm v3-btn-outline-danger btn-student-cancel-reg"><i class="fa-solid fa-xmark"></i> Hủy</button> ';
            } else if (!meta.hasGvhd) {
              actionBtns += '<button class="v3-btn v3-btn-sm v3-btn-outline" disabled>Chờ GVHD nhận</button> ';
            } else if (topicFullT) {
              actionBtns += '<button class="v3-btn v3-btn-sm v3-btn-outline" disabled>Đủ SV</button> ';
            } else if (otherRegT) {
              actionBtns += '<button class="v3-btn v3-btn-sm v3-btn-outline" disabled>Đã ĐK khác</button> ';
            } else {
              actionBtns += '<button class="v3-btn v3-btn-sm v3-btn-primary btn-student-register-topic" data-id="' + p.id + '" data-name="' + p.name + '" data-gvhd="' + gvhdPlainT + '"><i class="fa-solid fa-paper-plane"></i> Đăng ký</button> ';
            }
          }
          if (isAdmin) {
            actionBtns += '<button type="button" class="v3-btn v3-btn-ban btn-reject-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Từ chối đề tài" aria-label="Từ chối đề tài"><i class="fa-solid fa-ban"></i></button> ';
          }
          if (!isStudent) {
            if (meta.pendingStudents && meta.pendingStudents.length > 0) {
              const firstPend = meta.pendingStudents[0];
              actionBtns += '<button type="button" class="v3-btn v3-btn-sm v3-btn-success btn-proj-approve-sv" data-sid="' + app.escapeHtml(firstPend.student_id) + '" data-sname="' + app.escapeHtml(firstPend.student_name || '') + '" title="Duyệt sinh viên tham gia đề tài"><i class="fa-solid fa-check"></i> Duyệt SV</button> ';
            }
          }
          if (isAdmin) {
            actionBtns += '<button class="v3-btn v3-btn-sm v3-btn-trash btn-del-project" data-id="' + p.id + '" data-name="' + p.name + '" title="Xóa đề tài"><i class="fa-regular fa-trash-can"></i></button>';
          }
        }

        var barColor = '#226bda';
        if (meta.progressPct === 100) barColor = '#10b981';
        else if (meta.progressPct === 0) barColor = '#cbd5e1';
        else if (meta.isRejected) barColor = '#ef4444';

        const isChecked = isAdmin && !!(self.selectedIds && self.selectedIds[p.id]);
        html += '<tr class="' + (isStudentActive ? 'active-row' : '') + (meta.isPending ? ' v3-row-pending' : '') + (isChecked ? ' is-selected' : '') + '">';
        if (isAdmin) {
          html += '  <td class="v3-col-check"><input type="checkbox" class="v3-row-checkbox proj-select-cb" data-id="' + p.id + '"' + (isChecked ? ' checked' : '') + '></td>';
        }
        html += '  <td style="text-align: center; color: #94a3b8; font-weight: 600;">' + (pg.startIdx + idx + 1) + '</td>';
        const rowTermParts = [meta.cohortLabel || '', p.client_no || ''].filter(Boolean);
        const rowStartStr = self.formatProjectDate(p.start_date) || '';
        html += '  <td>';
        html += '    <div class="v3-proj-row-title">' + app.escapeHtml(p.name || '') + '</div>';
        html += '    <div class="v3-proj-row-meta">';
        html += '      <span class="v3-badge v3-badge-code">' + app.escapeHtml(p.code || 'DATN') + '</span>';
        if (self.approvalMode && meta.topicTypeBadge) html += meta.topicTypeBadge;
        if (self.approvalMode) html += '<span class="v3-sim-slot" data-sim-pid="' + p.id + '"></span>';
        if (rowTermParts.length) html += '<span class="v3-proj-row-tag">' + app.escapeHtml(rowTermParts.join(' • ')) + '</span>';
        if (rowStartStr) html += '<span class="v3-proj-row-date"><i class="fa-regular fa-calendar"></i> ' + app.escapeHtml(rowStartStr) + '</span>';
        if (isStudentActive) html += '<span class="v3-badge v3-badge-active"><i class="fa-solid fa-star"></i> Đề tài của tôi</span>';
        html += '    </div>';
        html += '  </td>';
        html += '  <td>' + meta.gvhdDisplay + '</td>';
        html += '  <td>' + meta.studentDisplay + '</td>';
        html += '  <td style="text-align: center; white-space: nowrap;">' + meta.statusBadge + '</td>';
        var wkApproved = (meta.weeklyInfo && meta.weeklyInfo.approvedWeeks) || 0;
        var wkSubmitted = (meta.weeklyInfo && meta.weeklyInfo.submittedWeeks) || 0;
        var wkTotal = (meta.weeklyInfo && meta.weeklyInfo.totalWeeks) || 12;
        var wkTblLabel = (wkApproved === 0 && wkSubmitted > 0)
          ? (wkSubmitted + '/' + wkTotal + 't nộp • ' + meta.progressPct + '%')
          : (wkApproved + '/' + wkTotal + 't • ' + meta.progressPct + '%');
        var wkTblTip = wkApproved + '/' + wkTotal + ' tuần đạt' + (wkSubmitted > 0 ? (' • ' + wkSubmitted + ' tuần đã nộp chờ duyệt') : '');
        html += '  <td>';
        html += '    <div class="v3-table-progress-wrap" title="' + wkTblTip + '">';
        html += '      <div class="v3-table-progress-bar">';
        html += '        <div class="v3-table-progress-val" style="width: ' + meta.progressPct + '%; background: ' + barColor + ';"></div>';
        html += '      </div>';
        html += '      <span style="font-weight: 600; font-size: 12px; color: #475569; white-space: nowrap;">' + wkTblLabel + '</span>';
        html += '    </div>';
        html += '  </td>';
        html += '  <td style="text-align: right; white-space: nowrap;">' + actionBtns + '</td>';
        html += '</tr>';
      });

      html += '  </tbody>';
      html += '</table>';
      html += '</div>';
      html += '<div id="projects-pagination-footer"></div>';
      html += '</div>';

      container.html(html);
      if (self.approvalMode && pg.items && pg.items.length > 0) {
        self.loadApprovalSimilarityBadges(container, pg.items.map(function (it) { return it.id; }));
      }
      if (isAdmin && someFilteredChecked && !allFilteredChecked) {
        container.find('#proj-select-all-page').prop('indeterminate', true);
      }
      app.renderPaginationFooter(container.find('#projects-pagination-footer'), {
        total: pg.total,
        page: pg.page,
        pageSize: pg.pageSize,
        totalPages: pg.totalPages,
        itemLabel: 'đề tài',
        onPageChange: function (nextPage) {
          self.currentPage = nextPage;
          self.renderList();
        },
        onPageSizeChange: function (nextSize) {
          self.pageSize = nextSize;
          self.currentPage = 1;
          self.renderList();
        }
      });

      app.bindAntTable(container, {
        state: self,
        sortFieldKey: 'sortField',
        sortDirKey: 'sortDir',
        filtersKey: 'colFilters',
        pageKey: 'currentPage',
        onChange: function () {
          self.renderList();
        }
      });
    },

    buildGraphSeries: function (list, groupBy) {
      const self = this;
      const app = gonrinApp();
      const palette = ['#2563eb', '#ff5722', '#10b981', '#8b5cf6', '#f59e0b', '#06b6d4', '#ec4899', '#6366f1', '#14b8a6', '#f97316', '#84cc16', '#64748b'];

      if (groupBy === 'gvhd') {
        const map = {};
        list.forEach(function (p) {
          const m = p._meta || self.getProjectMeta(p);
          let key = 'Chưa phân công GVHD';
          if (m.gvhdList && m.gvhdList.length > 0 && m.gvhdList[0].employee_name) {
            key = m.gvhdList[0].employee_name.trim();
          } else if (p.manager && p.manager !== 'Chưa chỉ định' && p.manager !== 'Chờ GVHD nhận' && p.manager.trim() !== '') {
            key = p.manager.split(',')[0].trim();
          }
          if (!map[key]) {
            map[key] = { label: key, count: 0, sumPct: 0 };
          }
          map[key].count++;
          map[key].sumPct += m.progressPct;
        });

        const sorted = Object.keys(map).map(function (k) {
          const g = map[k];
          return {
            label: g.label,
            count: g.count,
            avgPct: g.count ? Math.round(g.sumPct / g.count) : 0
          };
        }).sort(function (a, b) {
          if (b.count !== a.count) return b.count - a.count;
          return a.label.localeCompare(b.label, 'vi');
        });

        const pg = app.paginateList(sorted, self.graphPage, self.graphPageSize);
        self.graphPage = pg.page;
        return {
          labels: pg.items.map(function (it) {
            return it.label.length > 22 ? it.label.slice(0, 20) + '...' : it.label;
          }),
          fullLabels: pg.items.map(function (it) { return it.label; }),
          counts: pg.items.map(function (it) { return it.count; }),
          avgPcts: pg.items.map(function (it) { return it.avgPct; }),
          colors: pg.items.map(function (_it, i) { return palette[i % palette.length]; }),
          pagination: pg,
          itemLabel: 'giảng viên'
        };
      }

      if (groupBy === 'batch') {
        const map = {};
        list.forEach(function (p) {
          const m = p._meta || self.getProjectMeta(p);
          const rawKey = self.getBatchKey(p);
          const label = rawKey === '__none__' ? 'Chưa phân đợt' : rawKey;
          if (!map[label]) {
            map[label] = { label: label, count: 0, sumPct: 0 };
          }
          map[label].count++;
          map[label].sumPct += m.progressPct;
        });

        const sorted = Object.keys(map).sort(function (a, b) {
          if (a === 'Chưa phân đợt') return 1;
          if (b === 'Chưa phân đợt') return -1;
          return a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
        }).map(function (k) {
          const g = map[k];
          return {
            label: g.label,
            count: g.count,
            avgPct: g.count ? Math.round(g.sumPct / g.count) : 0
          };
        });

        return {
          labels: sorted.map(function (it) { return it.label; }),
          fullLabels: sorted.map(function (it) { return it.label; }),
          counts: sorted.map(function (it) { return it.count; }),
          avgPcts: sorted.map(function (it) { return it.avgPct; }),
          colors: sorted.map(function (_it, i) { return palette[i % palette.length]; }),
          pagination: null,
          itemLabel: 'đợt'
        };
      }

      if (groupBy === 'cohort') {
        const map = {};
        list.forEach(function (p) {
          const m = p._meta || self.getProjectMeta(p);
          const rawKey = self.getCohortKey(p);
          const label = rawKey === '__none__' ? 'Chưa gán khóa' : rawKey;
          if (!map[label]) {
            map[label] = { label: label, count: 0, sumPct: 0 };
          }
          map[label].count++;
          map[label].sumPct += m.progressPct;
        });

        const sorted = Object.keys(map).sort(function (a, b) {
          if (a === 'Chưa gán khóa') return 1;
          if (b === 'Chưa gán khóa') return -1;
          return a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
        }).map(function (k) {
          const g = map[k];
          return {
            label: g.label,
            count: g.count,
            avgPct: g.count ? Math.round(g.sumPct / g.count) : 0
          };
        });

        return {
          labels: sorted.map(function (it) { return it.label; }),
          fullLabels: sorted.map(function (it) { return it.label; }),
          counts: sorted.map(function (it) { return it.count; }),
          avgPcts: sorted.map(function (it) { return it.avgPct; }),
          colors: sorted.map(function (_it, i) { return palette[i % palette.length]; }),
          pagination: null,
          itemLabel: 'khóa'
        };
      }

      // Default: 'status' (fixed 5 status/progress buckets for any scale)
      const buckets = [
        { key: 'pending', label: 'Chờ duyệt', color: '#f59e0b', count: 0, sumPct: 0 },
        { key: 'open', label: 'Chưa bắt đầu / Đề tài mở', color: '#8b5cf6', count: 0, sumPct: 0 },
        { key: 'in_progress', label: 'Đang thực hiện', color: '#2563eb', count: 0, sumPct: 0 },
        { key: 'completed', label: 'Hoàn thành', color: '#10b981', count: 0, sumPct: 0 },
        { key: 'rejected', label: 'Từ chối', color: '#ef4444', count: 0, sumPct: 0 }
      ];
      const byKey = {};
      buckets.forEach(function (b) { byKey[b.key] = b; });

      list.forEach(function (p) {
        const m = p._meta || self.getProjectMeta(p);
        const bucketKey = m.stage || 'in_progress';
        if (byKey[bucketKey]) {
          byKey[bucketKey].count++;
          byKey[bucketKey].sumPct += m.progressPct;
        }
      });

      return {
        labels: buckets.map(function (b) { return b.label; }),
        fullLabels: buckets.map(function (b) { return b.label; }),
        counts: buckets.map(function (b) { return b.count; }),
        avgPcts: buckets.map(function (b) { return b.count ? Math.round(b.sumPct / b.count) : 0; }),
        colors: buckets.map(function (b) { return b.color; }),
        pagination: null,
        itemLabel: 'nhóm trạng thái'
      };
    },

    renderGraphView: function (list, container) {
      const self = this;
      const app = gonrinApp();
      if (self.chartInstance) {
        try { self.chartInstance.destroy(); } catch (e) { }
        self.chartInstance = null;
      }

      const type = self.chartType || 'bar';
      const groupBy = self.graphGroupBy || 'status';
      const total = list.length;

      list.forEach(function (p) {
        if (!p._meta) {
          p._meta = self.getProjectMeta(p);
        }
      });

      const series = self.buildGraphSeries(list, groupBy);
      const measureTitleMap = {
        status: 'Phân bổ Đề tài theo Trạng thái / Tiến độ',
        gvhd: 'Số lượng Đề tài theo Giảng viên hướng dẫn',
        cohort: 'Số lượng Đề tài theo Khóa sinh viên',
        batch: 'Số lượng Đề tài theo Đợt ĐATN'
      };
      const measureTitle = measureTitleMap[groupBy] || measureTitleMap.status;

      let html = '<div class="v3-graph-dashboard">';

      html += '  <div class="v3-graph-main-card">';
      html += '    <div class="v3-graph-toolbar">';
      html += '      <div class="v3-graph-measure-label">';
      html += '        <i class="fa-solid fa-chart-simple v3-text-primary"></i>';
      html += '        <span>' + app.escapeHtml(measureTitle) + ' <strong>(' + total + ' đề tài)</strong></span>';
      html += '      </div>';
      html += '      <div class="v3-graph-controls">';
      html += '        <select class="v3-select" id="graph-group-by">';
      html += '          <option value="status"' + (groupBy === 'status' ? ' selected' : '') + '>Theo Trạng thái / Tiến độ</option>';
      html += '          <option value="gvhd"' + (groupBy === 'gvhd' ? ' selected' : '') + '>Theo Giảng viên HD</option>';
      html += '          <option value="cohort"' + (groupBy === 'cohort' ? ' selected' : '') + '>Theo Khóa</option>';
      html += '          <option value="batch"' + (groupBy === 'batch' ? ' selected' : '') + '>Theo Đợt ĐATN</option>';
      html += '        </select>';
      html += '        <div class="v3-graph-type-group" id="graph-type-switcher">';
      html += '          <button type="button" class="v3-graph-sub-btn ' + (type === 'bar' ? 'active' : '') + '" data-type="bar"><i class="fa-solid fa-chart-column"></i> Biểu đồ Cột</button>';
      html += '          <button type="button" class="v3-graph-sub-btn ' + (type === 'line' ? 'active' : '') + '" data-type="line"><i class="fa-solid fa-chart-line"></i> Biểu đồ Đường</button>';
      html += '          <button type="button" class="v3-graph-sub-btn ' + (type === 'doughnut' ? 'active' : '') + '" data-type="doughnut"><i class="fa-solid fa-chart-pie"></i> Biểu đồ Tròn</button>';
      html += '        </div>';
      html += '      </div>';
      html += '    </div>';
      html += '    <div class="v3-graph-canvas-wrap">';
      html += '      <canvas id="v3-projects-chart-canvas"></canvas>';
      html += '    </div>';
      html += '    <div id="projects-graph-pagination-footer"></div>';
      html += '  </div>';
      html += '</div>';

      container.html(html);

      container.find('#graph-group-by').off('change').on('change', function () {
        const nextGroup = $(this).val() || 'status';
        self.graphGroupBy = nextGroup;
        self.graphPage = 1;
        try {
          localStorage.setItem('datn_project_graph_group', nextGroup);
        } catch (e) { }
        self.renderGraphView(list, container);
      });

      container.find('#graph-type-switcher .v3-graph-sub-btn').off('click').on('click', function () {
        const subType = $(this).attr('data-type');
        self.chartType = subType;
        try {
          localStorage.setItem('datn_project_chart_type', subType);
        } catch (e) { }
        self.renderGraphView(list, container);
      });

      if (series.pagination && series.pagination.total > 0) {
        app.renderPaginationFooter(container.find('#projects-graph-pagination-footer'), {
          total: series.pagination.total,
          page: series.pagination.page,
          pageSize: series.pagination.pageSize,
          totalPages: series.pagination.totalPages,
          pageSizeOptions: [8, 12, 16, 24],
          itemLabel: series.itemLabel,
          onPageChange: function (nextPage) {
            self.graphPage = nextPage;
            self.renderGraphView(list, container);
          },
          onPageSizeChange: function (nextSize) {
            self.graphPageSize = nextSize;
            self.graphPage = 1;
            self.renderGraphView(list, container);
          }
        });
      }

      setTimeout(function () {
        const canvas = document.getElementById('v3-projects-chart-canvas');
        if (!canvas || !window.Chart) return;
        const ctx = canvas.getContext('2d');
        const tooltipCallbacks = {
          title: function (tooltipItems) {
            if (!tooltipItems || !tooltipItems.length) return '';
            const idx = tooltipItems[0].index;
            return series.fullLabels[idx] || '';
          },
          label: function (tooltipItem) {
            const idx = tooltipItem.index;
            const cnt = series.counts[idx] || 0;
            const pctShare = total > 0 ? Math.round((cnt / total) * 100) : 0;
            const avgPct = series.avgPcts[idx] || 0;
            return [
              'Số lượng: ' + cnt + ' đề tài (' + pctShare + '%)',
              'Tiến độ trung bình: ' + avgPct + '%'
            ];
          }
        };

        let chartConfig;
        if (type === 'doughnut') {
          chartConfig = {
            type: 'doughnut',
            data: {
              labels: series.labels,
              datasets: [{
                data: series.counts,
                backgroundColor: series.colors,
                borderWidth: 2,
                borderColor: '#ffffff'
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              legend: {
                position: 'bottom',
                labels: { fontColor: '#475569', fontSize: 12.5, padding: 16 }
              },
              tooltips: { callbacks: tooltipCallbacks }
            }
          };
        } else if (type === 'line') {
          chartConfig = {
            type: 'line',
            data: {
              labels: series.labels,
              datasets: [{
                label: 'Số lượng đề tài',
                data: series.counts,
                borderColor: '#226bda',
                backgroundColor: 'rgba(34, 107, 218, 0.1)',
                borderWidth: 3,
                pointBackgroundColor: series.colors,
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 6,
                pointHoverRadius: 8,
                fill: true,
                tension: 0.25
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              legend: { display: false },
              scales: {
                yAxes: [{
                  ticks: {
                    beginAtZero: true,
                    precision: 0
                  },
                  gridLines: { color: '#f1f5f9' },
                  scaleLabel: {
                    display: true,
                    labelString: 'Số lượng đề tài',
                    fontColor: '#64748b',
                    fontSize: 12
                  }
                }],
                xAxes: [{
                  gridLines: { display: false },
                  ticks: { fontColor: '#475569', fontSize: 12 }
                }]
              },
              tooltips: { callbacks: tooltipCallbacks }
            }
          };
        } else {
          chartConfig = {
            type: 'bar',
            data: {
              labels: series.labels,
              datasets: [{
                label: 'Số lượng đề tài',
                data: series.counts,
                backgroundColor: series.colors,
                borderWidth: 0,
                borderRadius: 6,
                maxBarThickness: 56
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              legend: { display: false },
              scales: {
                yAxes: [{
                  ticks: {
                    beginAtZero: true,
                    precision: 0
                  },
                  gridLines: { color: '#f1f5f9' },
                  scaleLabel: {
                    display: true,
                    labelString: 'Số lượng đề tài',
                    fontColor: '#64748b',
                    fontSize: 12
                  }
                }],
                xAxes: [{
                  gridLines: { display: false },
                  ticks: {
                    fontColor: '#475569',
                    fontSize: 12
                  }
                }]
              },
              tooltips: { callbacks: tooltipCallbacks }
            }
          };
        }

        self.chartInstance = new window.Chart(ctx, chartConfig);
      }, 50);
    },

    renderProjectCard: function (p, isActive) {
      var self = this;
      var meta = self.getProjectMeta(p);
      return self.renderKanbanCard(p, isActive, meta);
    },

    activateProject: function (id, name) {
      var self = this;
      sessionStorage.setItem('datn_active_project_id', id);
      sessionStorage.setItem('datn_active_project_name', name);
      if (window.App && window.App.isStudent && window.App.isStudent()) {
        $('#sidebar-project-name').text(name);
      }

      if (window.App && window.App.showToast) {
        window.App.showToast('Đã chọn đề tài: ' + name);
      }
      self.renderList();
    },

    applyTermSelection: function (term) {
      const self = this;
      if (self.approvalMode) return;
      if (self.detailProjectId) {
        self.detailProjectId = null;
        self.$('.v3-underline-tabs-bar').removeClass('v3-hidden');
        self.$('#projects-pending-requests-banner').removeClass('v3-hidden');
      }
      if (!term) {
        self.filterYear = 'all';
        self.filterCohort = 'all';
        self.filterBatch = 'all';
      } else {
        self.filterYear = term.academic_year || 'all';
        self.filterCohort = term.cohort || 'all';
        self.filterBatch = term.batch || 'all';
      }
      self.selectedIds = {};
      self.colFilters = {};
      self.currentPage = 1;
      self.graphPage = 1;
      self.refreshTermQuota(term && term.id ? term.id : '');
      self.updateKpi();
      self.renderList();
    },

    deleteProject: function (id, name) {
      var self = this;
      window.App.showConfirm({
        title: 'Xóa đề tài',
        message: 'Bạn có chắc chắn muốn xóa đề tài <strong>' + name + '</strong> khỏi hệ thống?',
        type: 'danger',
        confirmText: 'Xóa đề tài',
        onConfirm: function () {
          localStorage.setItem('datn_deleted_' + id, 'true');
          localStorage.removeItem('datn_approval_' + id);
          delete self.selectedIds[id];
          if (window.App && window.App.showToast) {
            window.App.showToast('Đã xóa đề tài: ' + name);
          }
          self.loadData();
          $.ajax({
            url: '/api/v1/project/' + id,
            type: 'DELETE'
          });
        }
      });
    },

    bulkDeleteProjects: function (ids, title, message) {
      const self = this;
      const app = gonrinApp();
      window.App.showConfirm({
        title: title || 'Xóa hàng loạt đề tài',
        message: message,
        type: 'danger',
        confirmText: 'Xác nhận xóa',
        onConfirm: function () {
          $.ajax({
            url: '/api/v1/project/bulk_delete',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({ ids: ids }),
            success: function (res) {
              ids.forEach(function (id) {
                localStorage.removeItem('datn_deleted_' + id);
                localStorage.removeItem('datn_approval_' + id);
                delete self.selectedIds[id];
              });
              const cnt = (res && typeof res.deleted_count === 'number') ? res.deleted_count : ids.length;
              if (app && app.showToast) {
                app.showToast('Đã xóa thành công ' + cnt + ' đề tài.');
              }
              self.currentPage = 1;
              self.loadData();
            },
            error: function (xhr) {
              const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể xóa danh sách đề tài.';
              app.showPopup({ title: 'Lỗi xóa dữ liệu', message: app.escapeHtml(msg), type: 'error' });
            }
          });
        }
      });
    },

    approveProject: function (id, name) {
      var self = this;
      localStorage.removeItem('datn_approval_' + id);
      var proj = self.projects.find(function (p) { return p.id === id; });
      if (proj) proj.status = 1;
      self.updateKpi();
      if (self.detailProjectId && String(self.detailProjectId) === String(id)) {
        self.openProjectDetailModal(id);
      } else {
        self.renderList();
      }
      $.ajax({
        url: '/api/v1/project/' + id,
        type: 'PUT',
        contentType: 'application/json',
        data: JSON.stringify({ status: 1 }),
        success: function (res) {
          if (window.App && window.App.showToast) {
            var mailNote = (res && res.email_queued) ? ' và đã gửi email thông báo tới GVHD!' : '!';
            window.App.showToast('✓ Đã phê duyệt và công bố đề tài "' + name + '"' + mailNote);
          }
          var app = gonrinApp();
          if (app && app.refreshNotifications) app.refreshNotifications();
        },
        error: function () {
          if (window.App && window.App.showToast) {
            window.App.showToast('Không thể phê duyệt đề tài lúc này.', 'error');
          }
          self.loadData();
        }
      });
    },

    bulkApproveProjects: function (ids) {
      const self = this;
      if (!ids || ids.length === 0) return;
      window.App.showConfirm({
        title: 'Phê duyệt hàng loạt',
        message: 'Phê duyệt và công bố <strong>' + ids.length + '</strong> đề tài chờ duyệt đã chọn? Hệ thống sẽ tự động gửi email thông báo cho từng GVHD tương ứng.',
        type: 'info',
        confirmText: 'Duyệt tất cả (' + ids.length + ')',
        onConfirm: function () {
          let doneCount = 0;
          let failCount = 0;
          const reqs = ids.map(function (id) {
            return $.ajax({
              url: '/api/v1/project/' + id,
              type: 'PUT',
              contentType: 'application/json',
              data: JSON.stringify({ status: 1 })
            }).done(function () {
              doneCount++;
              localStorage.removeItem('datn_approval_' + id);
              const proj = (self.projects || []).find(function (p) { return String(p.id) === String(id); });
              if (proj) proj.status = 1;
              delete self.selectedIds[id];
            }).fail(function () {
              failCount++;
            });
          });
          $.when.apply($, reqs).always(function () {
            self.updateKpi();
            self.renderList();
            const app = gonrinApp();
            if (app && app.refreshNotifications) app.refreshNotifications();
            if (window.App && window.App.showToast) {
              if (failCount === 0) {
                window.App.showToast('✓ Đã phê duyệt ' + doneCount + ' đề tài và gửi email thông báo cho GVHD!');
              } else {
                window.App.showToast('Đã phê duyệt ' + doneCount + '/' + ids.length + ' đề tài (' + failCount + ' lỗi).', 'warning');
              }
            }
          });
        }
      });
    },

    rejectProject: function (id, name) {
      var self = this;
      window.App.showConfirm({
        title: 'Từ chối đề tài',
        message: 'Bạn có chắc chắn muốn <strong>TỪ CHỐI</strong> đề tài <strong>' + name + '</strong>?',
        type: 'danger',
        confirmText: 'Từ chối',
        onConfirm: function () {
          localStorage.removeItem('datn_approval_' + id);
          var proj = self.projects.find(function (p) { return p.id === id; });
          if (proj) proj.status = 4;
          self.updateKpi();
          if (self.detailProjectId && String(self.detailProjectId) === String(id)) {
            self.openProjectDetailModal(id);
          } else {
            self.renderList();
          }
          $.ajax({
            url: '/api/v1/project/' + id,
            type: 'PUT',
            contentType: 'application/json',
            data: JSON.stringify({ status: 4 }),
            success: function (res) {
              if (window.App && window.App.showToast) {
                var mailNote = (res && res.email_queued) ? ' và đã gửi email thông báo tới GVHD.' : '.';
                window.App.showToast('✕ Đã từ chối đề tài "' + name + '"' + mailNote);
              }
              var app = gonrinApp();
              if (app && app.refreshNotifications) app.refreshNotifications();
            },
            error: function () {
              self.loadData();
            }
          });
        }
      });
    },

    claimProject: function (id, name) {
      var self = this;
      var currUser = (window.App && window.App.backendUser) || {};

      // Match lecturer from employee list
      var currentEmp = self.employees.find(function (e) {
        return (currUser.employee_id && e.id === currUser.employee_id) ||
          (currUser.id && e.id === currUser.id) ||
          (currUser.email && e.email && e.email.toLowerCase() === currUser.email.toLowerCase());
      });

      if (!currentEmp) {
        currentEmp = { id: currUser.employee_id || currUser.id || '', name: currUser.name || currUser.display_name || 'Giảng viên' };
      }

      // Check GVHD quota limit strictly within this project's own Đợt
      var proj = self.projects.find(function (p) { return p.id === id; });
      var projTermObj = self.findTermObjForProject(proj);
      var projScope = projTermObj || (proj ? { academic_year: self.getYearKey(proj), cohort: self.getCohortKey(proj), batch: self.getBatchKey(proj) } : null);
      var effLimits = self.getEffectiveTermLimits(projTermObj);
      var maxLecTopics = effLimits.maxTopics;
      var maxLecStudents = effLimits.maxStudentsGvhd;
      var currTopics = self.getLecturerTopicCount(currentEmp.id, currentEmp.name, projScope);
      if (currTopics >= maxLecTopics) {
        window.App.showPopup({ title: 'Đạt giới hạn đề tài', message: 'Không thể nhận thêm đề tài: Bạn đang hướng dẫn ' + currTopics + '/' + maxLecTopics + ' đề tài trong đợt này.', type: 'warning' });
        return;
      }

      // Check student quota limit within this project's own Đợt
      var currStudents = self.getLecturerStudentCount(currentEmp.id, currentEmp.name, projScope);
      var projStudentCount = 0;
      if (proj && proj.members) {
        projStudentCount = proj.members.filter(function (m) {
          return m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1);
        }).length;
      }
      if (currStudents + projStudentCount > maxLecStudents) {
        window.App.showPopup({ title: 'Vượt chỉ tiêu sinh viên', message: 'Không thể nhận đề tài: Đề tài này có ' + projStudentCount + ' sinh viên, vượt quá tổng chỉ tiêu sinh viên tối đa (' + maxLecStudents + ' SV/GVHD) do Admin thiết lập.', type: 'warning' });
        return;
      }

      var assignGvhd = $.ajax({
        url: '/api/v1/projects_employees',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
          project_id: id,
          employee_id: currentEmp.id,
          role_name: 'Giảng viên hướng dẫn',
          role_code: 'lecturer',
          tenant_id: 'default'
        })
      });

      var updateProj = $.ajax({
        url: '/api/v1/project/' + id,
        type: 'PUT',
        contentType: 'application/json',
        data: JSON.stringify({
          manager: currentEmp.name,
          author_id: currentEmp.id
        })
      });

      $.when(assignGvhd, updateProj).always(function () {
        if (window.App && window.App.showToast) {
          window.App.showToast('Bạn (' + currentEmp.name + ') đã nhận hướng dẫn đề tài "' + name + '" thành công (' + (currTopics + 1) + '/' + maxLecTopics + ' đề tài)!');
        }
        self.activateProject(id, name);
        self.loadData();
      });
    },

    loadApprovalSimilarityBadges: function (container, projectIds) {
      if (!projectIds || !projectIds.length) return;
      const app = gonrinApp();
      $.ajax({
        url: '/api/v1/datn/projects/batch-similarity',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({ project_ids: projectIds })
      }).done(function (res) {
        if (!res || res.error_code !== 0 || !res.results) return;
        Object.keys(res.results).forEach(function (pid) {
          const info = res.results[pid];
          const $slot = container.find('.v3-sim-slot[data-sim-pid="' + pid + '"]');
          if (!$slot.length || !info) return;
          const pct = info.max_score_pct || 0;
          const lvl = info.level || 'green';
          const top = info.top_match;
          let label = 'TF-IDF: ' + pct + '%';
          let tip = 'Độ tương đồng TF-IDF tối đa ' + pct + '%';
          if (top && top.code) {
            label = 'TF-IDF: ' + pct + '% (' + top.code + ')';
            tip = 'Giống nhất với ' + top.code + ': ' + (top.name || '') + ' (' + pct + '%)';
          }
          tip += '. Điểm tương đồng văn bản, không phải xác suất trùng. Mức xanh vẫn cần xem các đề tài gợi ý.';
          $slot.html(
            '<span class="v3-sim-badge is-' + app.escapeHtml(lvl) + '" title="' + app.escapeHtml(tip) + '">' +
              '<i class="fa-solid fa-magnifying-glass-chart"></i> ' + app.escapeHtml(label) +
            '</span>'
          );
        });
      });
    },

    openCreateModal: function () {
      var self = this;
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var isAdmin = window.App && window.App.isAdmin && window.App.isAdmin();
      var currUser = (window.App && window.App.backendUser) || {};
      var app = gonrinApp();

      var lecturers = self.employees.filter(function (e) {
        return e.nick_name === 'lecturer' || (e.description && e.description.toLowerCase().indexOf('giảng viên') !== -1);
      });
      var assignedStudentIds = {};
      var activeProjectMap = {};
      (self.projects || []).forEach(function (p) {
        if (!p || localStorage.getItem('datn_deleted_' + p.id) === 'true' || Number(p.status) === 4) return;
        activeProjectMap[String(p.id)] = true;
        if (p.members && p.members.length > 0) {
          p.members.forEach(function (m) {
            var isStuMem = m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1);
            if (isStuMem && m.employee_id) {
              assignedStudentIds[String(m.employee_id)] = true;
            }
          });
        }
      });

      var isStudentUnassigned = function (s) {
        if (!s || !s.id) return false;
        if (assignedStudentIds[String(s.id)]) return false;
        if (s.project_id && (Object.keys(activeProjectMap).length === 0 || activeProjectMap[String(s.project_id)])) {
          return false;
        }
        var reg = s.tags && s.tags.registration;
        if (reg && reg.status === 'approved' && reg.project_id && (Object.keys(activeProjectMap).length === 0 || activeProjectMap[String(reg.project_id)])) {
          return false;
        }
        return true;
      };

      var rawStudents = isLecturer
        ? (self.myManagedStudents || []).slice()
        : self.employees.filter(function (e) {
          return e.nick_name === 'student' || (e.description && e.description.toLowerCase().indexOf('sinh viên') !== -1);
        });
      var students = rawStudents.filter(isStudentUnassigned);

      // Find current logged in lecturer if lecturer
      var activeTermObj = self.getActiveTermObj();
      var activeLimits = self.getEffectiveTermLimits(activeTermObj);
      var currentLecturer = null;
      if (isLecturer) {
        currentLecturer = lecturers.find(function (l) {
          return (currUser.employee_id && l.id === currUser.employee_id) ||
            (currUser.id && l.id === currUser.id) ||
            (currUser.email && l.email && l.email.toLowerCase() === currUser.email.toLowerCase());
        }) || (currUser.id ? { id: currUser.employee_id || currUser.id, name: currUser.name || currUser.display_name || 'Giảng viên' } : null);

        // Check if lecturer reached maximum topics allowed strictly in the active Đợt (skip pre-block if viewing "Tất cả các đợt" so they can pick an open term inside the modal)
        if (currentLecturer && activeTermObj) {
          var maxLecTopicsCreate = activeLimits.maxTopics;
          var currTopics = self.getLecturerTopicCount(currentLecturer.id, currentLecturer.name, activeTermObj);
          if (currTopics >= maxLecTopicsCreate) {
            var termNote = [activeTermObj.cohort, activeTermObj.batch].filter(Boolean).join(' • ');
            window.App.showPopup({ title: 'Đạt giới hạn đề tài', message: 'Bạn đang hướng dẫn ' + currTopics + '/' + maxLecTopicsCreate + ' đề tài trong ' + app.escapeHtml(termNote || 'đợt này') + '. Vui lòng chuyển sang đợt khác hoặc liên hệ Admin.', type: 'warning' });
            return;
          }
        }
      }

      var gvOpts = isLecturer
        ? ''
        : lecturers.map(function (l) {
          var isSelected = (currentLecturer && l.id === currentLecturer.id) ? ' selected' : '';
          return '<option value="' + app.escapeHtml(l.id) + '"' + isSelected + '>' + app.escapeHtml(l.name) + (l.employee_no ? ' - ' + app.escapeHtml(l.employee_no) : '') + (l.work_location ? ' - ' + app.escapeHtml(l.work_location) : '') + '</option>';
        }).join('');

      var svDropdownOpts = students.map(function (s) {
        return '<option value="' + app.escapeHtml(s.id) + '" data-name="' + app.escapeHtml(s.name) + '" data-no="' + app.escapeHtml(s.employee_no || '') + '">' + app.escapeHtml(s.name) + (s.employee_no ? ' - ' + app.escapeHtml(s.employee_no) : '') + (s.work_location ? ' - ' + app.escapeHtml(s.work_location) : '') + '</option>';
      }).join('');
      var svPlaceholderOpt = isLecturer
        ? (students.length > 0
          ? '-- Chọn Sinh viên chưa có đề tài --'
          : (rawStudents.length > 0 ? '-- Tất cả SV bạn hướng dẫn đã có đề tài --' : '-- Chưa có sinh viên nào chưa có đề tài --'))
        : (students.length > 0 ? '-- Chọn Sinh viên chưa có đề tài --' : '-- Không còn sinh viên nào chưa có đề tài --');

      var modalTitle = isLecturer
        ? '<i class="fa-solid fa-paper-plane v3-text-primary"></i> Đề Xuất Đề Tài Đồ Án Mới'
        : '<i class="fa-solid fa-folder-plus v3-text-primary"></i> Tạo Đề Tài Đồ Án Tốt Nghiệp Mới';

      var modalBanner = isLecturer
        ? '<div class="v3-alert-box-info"><i class="fa-solid fa-circle-info"></i> Đề tài do GVHD đề xuất sẽ được gửi lên Ban chủ nhiệm Khoa / Admin xem xét và phê duyệt trước khi chính thức công bố. Quy định: Tối đa ' + self.settings.max_students_per_topic + ' SV/đề tài nhóm.</div>'
        : '<div class="v3-alert-box-info"><i class="fa-solid fa-circle-info"></i> <strong>Đề tài mở:</strong> Admin có thể để trống GVHD để tung ra các đề tài cho Giảng viên tự do vào chọn nhận hướng dẫn. Quy định: Tối đa ' + self.settings.max_students_per_topic + ' SV/đề tài nhóm.</div>';

      var gvhdFirstOpt = isLecturer
        ? '<option value="' + app.escapeHtml(currentLecturer ? currentLecturer.id : '') + '" selected>' + app.escapeHtml(currentLecturer ? currentLecturer.name : 'Tôi') + '</option>'
        : '<option value="">-- Để trống --</option>';

      var submitBtnText = isLecturer
        ? '<i class="fa-solid fa-paper-plane"></i> Gửi Đề Xuất Đề Tài'
        : '<i class="fa-solid fa-check"></i> Lưu & Công bố Đề tài';

      var modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-create-project">' +
        '<div class="v3-modal-dialog" style="max-width: 620px;">' +
        '<div class="v3-modal-header">' +
        '<div class="v3-modal-title">' + modalTitle + '</div>' +
        '<button class="v3-btn v3-btn-transparent v3-modal-btn-close" id="btn-close-project-modal">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
        modalBanner +
        '<div class="form-group">' +
        '<div class="v3-flex-between v3-mb-4">' +
        '<label for="new-proj-name">Tên Đề tài Đồ án *</label>' +
        '<button type="button" class="v3-btn v3-btn-outline v3-btn-sm" id="btn-check-proj-similarity"><i class="fa-solid fa-magnifying-glass-chart"></i> Kiểm tra trùng (TF-IDF)</button>' +
        '</div>' +
        '<input type="text" id="new-proj-name" class="v3-input" placeholder="Ví dụ: Nghiên cứu và Xây dựng Hệ thống Quản lý Chuỗi Cung ứng">' +
        '<div id="proj-similarity-box" class="v3-hidden"></div>' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Loại Đề tài *</label>' +
        '<div class="v3-topic-type-selector" id="new-proj-type-selector">' +
        '<button type="button" class="v3-topic-type-option active" data-type="individual">' +
        '<i class="fa-solid fa-user"></i>' +
        '<div>' +
        '<div class="v3-topic-type-opt-title">Đề tài Cá nhân</div>' +
        '<div class="v3-topic-type-opt-sub">Tối đa 1 sinh viên thực hiện</div>' +
        '</div>' +
        '</button>' +
        '<button type="button" class="v3-topic-type-option" data-type="group">' +
        '<i class="fa-solid fa-users"></i>' +
        '<div>' +
        '<div class="v3-topic-type-opt-title">Đề tài Theo nhóm</div>' +
        '<div class="v3-topic-type-opt-sub">Tối đa ' + self.settings.max_students_per_topic + ' sinh viên / nhóm</div>' +
        '</div>' +
        '</button>' +
        '</div>' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-proj-term-preset"><i class="fa-regular fa-calendar-days v3-text-primary"></i> Chọn Đợt ĐATN có sẵn</label>' +
        '<select id="new-proj-term-preset" class="v3-select v3-w-full">' +
        '<option value="">-- Nhập thủ công hoặc chọn từ danh sách Đợt --</option>' +
        (self.terms || []).map(function (t) {
          const isMatch = (self.filterCohort === t.cohort && self.filterBatch === t.batch && (self.filterYear === 'all' || self.filterYear === t.academic_year));
          return '<option value="' + app.escapeHtml(t.id) + '"' + (isMatch ? ' selected' : '') + '>' + app.escapeHtml(t.academic_year + ' • ' + t.cohort + ' • ' + t.batch + (t.start_date ? (' • BĐ: ' + app.formatDateVN(t.start_date, false)) : '')) + '</option>';
        }).join('') +
        '</select>' +
        '</div>' +
        '<div class="v3-grid-form-3col">' +
        '<div class="form-group">' +
        '<label for="new-proj-code">Mã Đề tài</label>' +
        '<input type="text" id="new-proj-code" class="v3-input v3-input-readonly" value="Đang sinh mã..." readonly>' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-proj-year">Năm học</label>' +
        '<input type="text" id="new-proj-year" class="v3-input" placeholder="VD: 2026-2027" value="' + app.escapeHtml((self.filterYear && self.filterYear !== 'all' && self.filterYear !== '__none__') ? self.filterYear : self.inferAcademicYear((self.settings && self.settings.term_start_date) || '')) + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-proj-term">Khóa học</label>' +
        '<input type="text" id="new-proj-term" class="v3-input" placeholder="VD: K17" value="' + (self.filterCohort && self.filterCohort !== 'all' && self.filterCohort !== '__none__' ? app.escapeHtml(self.filterCohort) : 'K17') + '">' +
        '</div>' +
        '</div>' +
        '<div class="v3-grid-form-3col">' +
        '<div class="form-group">' +
        '<label for="new-proj-batch">Đợt ĐATN</label>' +
        '<input type="text" id="new-proj-batch" class="v3-input" placeholder="VD: Đợt 1" value="' + (self.filterBatch && self.filterBatch !== 'all' && self.filterBatch !== '__none__' ? app.escapeHtml(self.filterBatch) : 'Đợt 1') + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-proj-start-date">Ngày bắt đầu</label>' +
        '<input type="date" id="new-proj-start-date" class="v3-input" value="' + app.escapeHtml((self.settings && self.settings.term_start_date) || '2026-12-06') + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-proj-end-date">Ngày kết thúc</label>' +
        '<input type="date" id="new-proj-end-date" class="v3-input" value="' + app.escapeHtml((self.settings && self.settings.term_end_date) || self.addDaysIso((self.settings && self.settings.term_start_date) || '2026-12-06', 83)) + '">' +
        '</div>' +
        '</div>' +
        '<div class="form-group">' +
        '<label><i class="fa-solid fa-chalkboard-user v3-text-primary"></i> Giảng viên Hướng dẫn</label>' +
        '<select id="new-proj-gvhd" class="v3-select v3-w-full"' + (isLecturer ? ' disabled' : '') + '>' +
        gvhdFirstOpt +
        gvOpts +
        '</select>' +
        '<div class="v3-field-hint">' +
        (isLecturer ? 'GVHD đề xuất đề tài này sẽ trực tiếp phụ trách sau khi được phê duyệt.' : 'Để trống nếu muốn tung đề tài mở cho GVHD tự vào nhận.') +
        '</div>' +
        '</div>' +
        '<div class="form-group">' +
        '<label id="student-picker-label"><i class="fa-solid fa-user-graduate v3-text-success"></i> Sinh viên Thực hiện — Tối đa 1 SV</label>' +
        '<select id="modal-select-student-picker" class="v3-select v3-w-full">' +
        '<option value="">' + svPlaceholderOpt + '</option>' +
        svDropdownOpts +
        '</select>' +
        '<div class="v3-student-chips" id="selected-students-container">' +
        '<span class="v3-text-muted v3-text-12" id="no-student-placeholder">Chưa gán sinh viên nào.</span>' +
        '</div>' +
        '<div class="v3-field-hint">' +
        'Đã chọn: <strong id="student-count-badge" class="v3-text-success">0</strong> / <span id="student-max-badge">1</span> sinh viên' +
        '</div>' +
        '</div>' +
        '<div class="form-group">' +
        '<label>Mục tiêu & Đề cương tóm tắt</label>' +
        '<textarea id="new-proj-desc" class="v3-textarea" rows="3" placeholder="Mục tiêu nghiên cứu, phạm vi đồ án, công nghệ dự kiến sử dụng trong 12 tuần..."></textarea>' +
        '</div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
        '<button class="v3-btn v3-btn-outline" id="btn-cancel-project-modal">Hủy</button>' +
        '<button class="v3-btn v3-btn-primary" id="btn-submit-project">' +
        submitBtnText +
        '</button>' +
        '</div>' +
        '</div>' +
        '</div>'
      );

      $('body').append(modalHtml);

      // Fetch next sequential topic code preview from backend
      $.getJSON('/api/v1/project/next_code').done(function (res) {
        if (res && res.code) {
          $('#new-proj-code').val(res.code);
        }
      }).fail(function () {
        $('#new-proj-code').val('Tự động sinh khi lưu');
      });

      // Topic type & selected students state
      let selectedTopicType = 'individual';
      let selectedStudents = [];

      function getCurrentMaxStudents() {
        return selectedTopicType === 'individual' ? 1 : (self.settings.max_students_per_topic || 2);
      }

      function syncTopicTypeUI() {
        const maxSv = getCurrentMaxStudents();
        $('#student-max-badge').text(maxSv);
        if (selectedTopicType === 'individual') {
          $('#student-picker-label').html('<i class="fa-solid fa-user-graduate v3-text-success"></i> Sinh viên Thực hiện — Tối đa 1 SV');
          if (selectedStudents.length > 1) {
            selectedStudents = selectedStudents.slice(0, 1);
            renderStudentChips();
          }
        } else {
          $('#student-picker-label').html('<i class="fa-solid fa-users v3-text-success"></i> Sinh viên Thực hiện — Tối đa ' + maxSv + ' SV');
        }
      }

      function renderStudentChips() {
        const app = gonrinApp();
        const container = $('#selected-students-container');
        if (selectedStudents.length === 0) {
          container.html('<span class="v3-text-muted v3-text-12" id="no-student-placeholder">Chưa gán sinh viên nào.</span>');
        } else {
          container.empty();
          selectedStudents.forEach(function (s) {
            const chip = $(
              '<span class="v3-student-chip">' +
              '<i class="fa-solid fa-graduation-cap"></i> ' + app.escapeHtml(s.name) + (s.employee_no ? ' (' + app.escapeHtml(s.employee_no) + ')' : '') +
              '<button type="button" class="v3-student-chip-del" data-id="' + app.escapeHtml(s.id) + '" title="Gỡ sinh viên này">&times;</button>' +
              '</span>'
            );
            chip.find('.v3-student-chip-del').on('click', function () {
              const delId = $(this).attr('data-id');
              selectedStudents = selectedStudents.filter(function (st) { return st.id !== delId; });
              renderStudentChips();
            });
            container.append(chip);
          });
        }
        $('#student-count-badge').text(selectedStudents.length);
      }

      $('#new-proj-type-selector .v3-topic-type-option').on('click', function () {
        selectedTopicType = $(this).attr('data-type');
        $('#new-proj-type-selector .v3-topic-type-option').removeClass('active');
        $(this).addClass('active');
        syncTopicTypeUI();
      });

      // Immediately add student upon selecting from dropdown (no extra button click needed)
      $('#modal-select-student-picker').on('change', function () {
        const app = gonrinApp();
        const selectElem = $(this);
        const sId = selectElem.val();
        if (!sId) return;

        const isAlreadyAdded = selectedStudents.some(function (st) { return st.id === sId; });
        if (isAlreadyAdded) {
          app.showPopup({ title: 'Trùng sinh viên', message: 'Sinh viên này đã có trong danh sách đề tài.', type: 'warning' });
          selectElem.val('');
          return;
        }

        const opt = selectElem.find('option:selected');
        const sName = opt.attr('data-name') || opt.text();
        const sNo = opt.attr('data-no') || '';
        const maxSv = getCurrentMaxStudents();

        if (selectedTopicType === 'individual') {
          // Individual topic: replace existing student smoothly when user picks another
          selectedStudents = [{ id: sId, name: sName, employee_no: sNo }];
        } else {
          if (selectedStudents.length >= maxSv) {
            app.showPopup({ title: 'Vượt giới hạn nhóm', message: 'Đề tài nhóm chỉ được tối đa ' + maxSv + ' sinh viên theo quy định của Admin.', type: 'warning' });
            selectElem.val('');
            return;
          }
          selectedStudents.push({ id: sId, name: sName, employee_no: sNo });
        }

        renderStudentChips();
        selectElem.val('');
      });

      $('#new-proj-term-preset').on('change', function () {
        const tid = $(this).val();
        const found = (self.terms || []).find(function (t) { return String(t.id) === String(tid); });
        if (found) {
          if (found.academic_year) $('#new-proj-year').val(found.academic_year);
          if (found.cohort) $('#new-proj-term').val(found.cohort);
          if (found.batch) $('#new-proj-batch').val(found.batch);
          if (found.start_date) $('#new-proj-start-date').val(found.start_date);
          if (found.end_date) $('#new-proj-end-date').val(found.end_date);
        }
      });
      if ($('#new-proj-term-preset').val()) {
        $('#new-proj-term-preset').trigger('change');
      }
      $('#new-proj-start-date').on('change', function () {
        const sVal = $(this).val();
        if (sVal) {
          $('#new-proj-end-date').val(self.addDaysIso(sVal, 83));
        }
      });

      $('#btn-close-project-modal, #btn-cancel-project-modal').on('click', function () {
        $('#modal-create-project').remove();
      });

      const runTopicSimilarityCheck = function () {
        const titleVal = ($('#new-proj-name').val() || '').trim();
        const descVal = ($('#new-proj-desc').val() || '').trim();
        const $box = $('#proj-similarity-box');
        if (titleVal.length < 4 && descVal.length < 6) {
          $box.addClass('v3-hidden').empty();
          return;
        }
        $box.removeClass('v3-hidden is-green is-yellow is-red').addClass('v3-sim-box')
          .html('<i class="fa-solid fa-spinner fa-spin"></i> Đang đối chiếu TF-IDF với kho đề tài...');

        $.ajax({
          url: '/api/v1/datn/projects/check-similarity',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({ title: titleVal, description: descVal, top_k: 5 })
        }).done(function (res) {
          if (!res || res.error_code !== 0) {
            $box.addClass('v3-hidden');
            return;
          }
          const lvl = res.level || 'green';
          const pct = res.max_score_pct || 0;
          const matches = res.matches || [];
          const headMsg = lvl === 'red'
            ? ('Tương đồng cao — cần rà soát (' + pct + '%)')
            : (lvl === 'yellow' ? ('Cần đối chiếu thêm (' + pct + '%)') : ('Chưa vượt ngưỡng cảnh báo (' + pct + '%)'));
          const thresholds = res.thresholds || {};
          const policyNote = 'Điểm tương đồng văn bản, không phải xác suất trùng. Mức xanh không loại trừ đề tài trùng; hãy đối chiếu các gợi ý bên dưới.' +
            (thresholds.yellow_min_pct !== undefined ? (' Ngưỡng rà soát: ' + thresholds.yellow_min_pct + '%; tương đồng cao: ' + thresholds.red_min_pct + '%.') : '');

          const itemsHtml = matches.length
            ? ('<div class="v3-sim-list">' + matches.map(function (m) {
                const termsTxt = (m.shared_terms && m.shared_terms.length) ? (' • Từ chung: ' + m.shared_terms.join(', ')) : '';
                return '<div class="v3-sim-item">' +
                  '<div><strong>' + app.escapeHtml(m.code) + '</strong>: ' + app.escapeHtml(m.name) +
                  '<div class="v3-text-11 v3-text-muted">' + app.escapeHtml(m.term_label) + ' • GVHD: ' + app.escapeHtml(m.manager) + app.escapeHtml(termsTxt) + '</div></div>' +
                  '<span class="v3-sim-pct is-' + app.escapeHtml(m.level) + '">' + m.similarity_pct + '%</span>' +
                '</div>';
              }).join('') + '</div>')
            : '<div class="v3-text-11">Không phát hiện đề tài tương đồng đáng kể trong ' + (res.corpus_size || 0) + ' đề tài.</div>';

          $box.removeClass('is-green is-yellow is-red').addClass('is-' + lvl).html(
            '<div class="v3-sim-head"><span><i class="fa-solid fa-shield-halved"></i> ' + headMsg + '</span>' +
            '<span class="v3-text-11">' + (res.corpus_size || 0) + ' ĐT • ' + (res.elapsed_ms || 0) + 'ms</span></div>' +
            '<div class="v3-text-11 v3-mt-6">' + app.escapeHtml(policyNote) + '</div>' +
            itemsHtml
          );
        }).fail(function () {
          $box.addClass('v3-hidden');
        });
      };

      let simTimer = null;
      $('#new-proj-name, #new-proj-desc').on('input', function () {
        if (simTimer) clearTimeout(simTimer);
        simTimer = setTimeout(runTopicSimilarityCheck, 450);
      });
      $('#btn-check-proj-similarity').on('click', runTopicSimilarityCheck);

      $('#btn-submit-project').on('click', function () {
        const app = gonrinApp();
        const name = $('#new-proj-name').val().trim();
        const gvhdId = isLecturer ? (currentLecturer ? currentLecturer.id : '') : $('#new-proj-gvhd').val();
        const desc = $('#new-proj-desc').val().trim();

        if (!name) {
          app.showPopup({ title: 'Thiếu thông tin', message: 'Vui lòng nhập Tên Đề tài Đồ án.', type: 'warning' });
          return;
        }

        const gvhdObj = lecturers.find(function (l) { return l.id === gvhdId; });
        const targetStatus = isLecturer ? 0 : 1; // 0: Pending, 1: Approved / Active
        const yearInput = ($('#new-proj-year').val() || '').trim();
        const cohortInput = ($('#new-proj-term').val() || '').trim();
        const batchInput = ($('#new-proj-batch').val() || '').trim();
        const startIsoInput = ($('#new-proj-start-date').val() || '').trim();
        const endIsoInput = ($('#new-proj-end-date').val() || '').trim();

        if (isLecturer && currentLecturer) {
          const submitYear = yearInput || (startIsoInput ? self.inferAcademicYear(startIsoInput) : '');
          const submitTermObj = (self.terms || []).find(function (t) {
            const yOk = !t.academic_year || !submitYear || String(t.academic_year).toLowerCase() === String(submitYear).toLowerCase();
            const cOk = !t.cohort || !cohortInput || String(t.cohort).toLowerCase() === String(cohortInput).toLowerCase();
            const bOk = !t.batch || !batchInput || String(t.batch).toLowerCase() === String(batchInput).toLowerCase();
            return yOk && cOk && bOk;
          }) || null;
          const submitScope = submitTermObj || { academic_year: submitYear, cohort: cohortInput, batch: batchInput };
          const submitLimits = self.getEffectiveTermLimits(submitTermObj);
          const submitCurrTopics = self.getLecturerTopicCount(currentLecturer.id, currentLecturer.name, submitScope);
          if (submitCurrTopics >= submitLimits.maxTopics) {
            const lbl = [cohortInput, batchInput].filter(Boolean).join(' • ') || 'đợt đã chọn';
            app.showPopup({ title: 'Đạt giới hạn đề tài', message: 'Bạn đang hướng dẫn ' + submitCurrTopics + '/' + submitLimits.maxTopics + ' đề tài trong ' + app.escapeHtml(lbl) + '. Không thể đề xuất thêm trong đợt này.', type: 'warning' });
            return;
          }
        }
        const startTsVal = startIsoInput ? Math.floor(new Date(startIsoInput + 'T00:00:00').getTime() / 1000) : null;
        const endTsVal = endIsoInput
          ? Math.floor(new Date(endIsoInput + 'T00:00:00').getTime() / 1000)
          : (startTsVal ? (startTsVal + 83 * 86400) : null);

        const projPayload = {
          name: name,
          code: 'AUTO',
          client_type: selectedTopicType,
          product_name: yearInput || (startIsoInput ? self.inferAcademicYear(startIsoInput) : null),
          client_name: cohortInput || null,
          client_no: batchInput || null,
          start_date: startTsVal,
          end_date: endTsVal,
          author_id: gvhdId || null,
          manager: gvhdObj ? gvhdObj.name : (isLecturer ? (currentLecturer ? currentLecturer.name : 'GVHD') : 'Chờ GVHD nhận'),
          description: desc,
          status: targetStatus,
          tenant_id: 'default'
        };

        // Step 1: Create Project
        $.ajax({
          url: '/api/v1/project',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify(projPayload),
          success: function (createdProj) {
            var newProjId = createdProj.id;

            // Step 2: Assign GVHD if selected
            var deferreds = [];

            if (gvhdId) {
              deferreds.push(
                $.ajax({
                  url: '/api/v1/projects_employees',
                  type: 'POST',
                  contentType: 'application/json',
                  data: JSON.stringify({
                    project_id: newProjId,
                    employee_id: gvhdId,
                    role_name: 'Giảng viên hướng dẫn',
                    role_code: 'lecturer',
                    tenant_id: 'default'
                  })
                })
              );
            }

            // Step 3: Assign all selected Students (supports multiple students per topic)
            if (selectedStudents && selectedStudents.length > 0) {
              selectedStudents.forEach(function (stu) {
                deferreds.push(
                  $.ajax({
                    url: '/api/v1/projects_employees',
                    type: 'POST',
                    contentType: 'application/json',
                    data: JSON.stringify({
                      project_id: newProjId,
                      employee_id: stu.id,
                      role_name: 'Sinh viên thực hiện',
                      role_code: 'student',
                      tenant_id: 'default'
                    })
                  })
                );
              });
            }

            $.when.apply($, deferreds).always(function () {
              $('#modal-create-project').remove();
              const assignedCode = createdProj && createdProj.code ? ('[' + app.escapeHtml(createdProj.code) + '] ') : '';

              if (isLecturer) {
                if (app && app.showToast) {
                  app.showToast('Đã gửi đề xuất đề tài ' + assignedCode + '"' + app.escapeHtml(name) + '" thành công! Vui lòng chờ Khoa/Admin phê duyệt.');
                }
              } else {
                self.activateProject(newProjId, name);
                if (app && app.showToast) {
                  app.showToast('Khởi tạo đề tài ' + assignedCode + '"' + app.escapeHtml(name) + '" thành công với ' + selectedStudents.length + ' sinh viên!');
                }
              }

              self.loadData();
            });
          },
          error: function (xhr) {
            var msg = 'Không thể tạo đề tài. ';
            if (xhr.responseJSON && xhr.responseJSON.error_message) {
              msg += xhr.responseJSON.error_message;
            }
            window.App.showPopup({ title: 'Lỗi tạo đề tài', message: msg, type: 'error' });
          }
        });
      });
    },

    renderPendingRequestsBanner: function () {
      const self = this;
      const app = gonrinApp();
      const $wrap = self.$('#projects-pending-requests-banner');
      if ($wrap.length === 0) return;

      const isLecturer = app && app.isLecturer && app.isLecturer();
      const isAdmin = app && app.isAdmin && app.isAdmin();
      const list = self.myPendingRequests || [];

      if ((!isLecturer && !isAdmin) || list.length === 0) {
        $wrap.empty();
        return;
      }

      const rowsHtml = list.map(function (req, idx) {
        const svCode = req.student_no ? (' (' + app.escapeHtml(req.student_no) + ')') : '';
        const svClass = req.student_location ? (' • ' + app.escapeHtml(req.student_location)) : '';
        const topicTxt = req.project_name
          ? ('xin vào <strong>' + (req.project_code ? app.escapeHtml(req.project_code) + ' — ' : '') + app.escapeHtml(req.project_name) + '</strong>')
          : 'xin theo bạn hướng dẫn';
        return (
          '<div class="v3-pending-reg-row">' +
          '<div class="v3-pending-reg-info">' +
          '<span class="v3-badge v3-badge-warning v3-text-11"><i class="fa-regular fa-clock"></i> ' + (idx === 0 ? ('Chờ duyệt (' + list.length + ')') : 'Chờ duyệt') + '</span>' +
          '<span class="v3-pending-reg-text"><strong>' + app.escapeHtml(req.student_name || 'Sinh viên') + '</strong>' + svCode + svClass + ' — ' + topicTxt + '</span>' +
          '</div>' +
          '<div class="v3-pending-reg-btns">' +
          '<button type="button" class="v3-btn v3-btn-xs v3-btn-success btn-proj-approve-sv" data-sid="' + app.escapeHtml(req.student_id) + '" data-sname="' + app.escapeHtml(req.student_name || '') + '"><i class="fa-solid fa-check"></i> Duyệt</button>' +
          '<button type="button" class="v3-btn v3-btn-xs v3-btn-outline-danger btn-proj-reject-sv" data-sid="' + app.escapeHtml(req.student_id) + '" data-sname="' + app.escapeHtml(req.student_name || '') + '"><i class="fa-solid fa-xmark"></i> Từ chối</button>' +
          (idx === 0 ? '<a href="#students" class="v3-pending-reg-link" title="Mở danh sách Sinh viên hướng dẫn">Xem tất cả <i class="fa-solid fa-arrow-right"></i></a>' : '') +
          '</div>' +
          '</div>'
        );
      }).join('');

      $wrap.html('<div class="v3-pending-reg-banner">' + rowsHtml + '</div>');

      $wrap.find('.btn-proj-approve-sv').off('click').on('click', function () {
        self.reviewStudentRegistration($(this).attr('data-sid'), $(this).attr('data-sname'), 'approve');
      });
      $wrap.find('.btn-proj-reject-sv').off('click').on('click', function () {
        self.reviewStudentRegistration($(this).attr('data-sid'), $(this).attr('data-sname'), 'reject');
      });
    },

    reviewStudentRegistration: function (studentId, studentName, action, topicLabel) {
      const self = this;
      const app = gonrinApp();
      const isApprove = action === 'approve';
      let resolvedTopic = (topicLabel || '').trim();
      if (!resolvedTopic && Array.isArray(self.myPendingRequests)) {
        const matchedReq = self.myPendingRequests.find(function (r) {
          return String(r.student_id) === String(studentId);
        });
        if (matchedReq && matchedReq.project_name) {
          resolvedTopic = (matchedReq.project_code ? (matchedReq.project_code + ' — ') : '') + matchedReq.project_name;
        }
      }
      const confirmMsg = resolvedTopic
        ? (isApprove
            ? ('Bạn đồng ý duyệt sinh viên <strong>' + app.escapeHtml(studentName || 'này') + '</strong> tham gia đề tài <strong>' + app.escapeHtml(resolvedTopic) + '</strong>?')
            : ('Bạn có chắc muốn từ chối yêu cầu tham gia đề tài <strong>' + app.escapeHtml(resolvedTopic) + '</strong> của sinh viên <strong>' + app.escapeHtml(studentName || 'này') + '</strong>?'))
        : (isApprove
            ? ('Bạn đồng ý duyệt và tiếp nhận sinh viên <strong>' + app.escapeHtml(studentName || 'này') + '</strong> theo bạn hướng dẫn ĐATN?')
            : ('Bạn có chắc muốn từ chối yêu cầu hướng dẫn ĐATN của sinh viên <strong>' + app.escapeHtml(studentName || 'này') + '</strong>?'));
      app.showConfirm({
        title: isApprove ? 'Duyệt nhận sinh viên' : 'Từ chối yêu cầu đăng ký',
        message: confirmMsg,
        type: isApprove ? 'info' : 'danger',
        confirmText: isApprove ? 'Duyệt nhận' : 'Từ chối',
        onConfirm: function () {
          $.ajax({
            url: '/api/v1/datn/registration/review',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({ student_id: studentId, action: action }),
            success: function (res) {
              app.showToast(app.escapeHtml((res && res.message) || (isApprove ? 'Đã duyệt sinh viên thành công!' : 'Đã từ chối yêu cầu.')));
              self.loadData();
              if (app && app.refreshNotifications) app.refreshNotifications();
            },
            error: function (xhr) {
              const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể xử lý yêu cầu.';
              app.showPopup({ title: 'Lỗi xử lý', message: app.escapeHtml(msg), type: 'error' });
            }
          });
        }
      });
    },

    openImportProjectsModal: function () {
      const self = this;
      const app = gonrinApp();
      const templateUrl = '/api/v1/project/import_template';
      let selectedFileName = '';
      let selectedFileB64 = '';

      const defaultStartIso = (self.settings && self.settings.term_start_date) ? self.settings.term_start_date : '2026-11-30';
      const defaultEndIso = (self.settings && self.settings.term_end_date) ? self.settings.term_end_date : self.addDaysIso(defaultStartIso, 83);

      $('#modal-import-projects').remove();
      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-import-projects">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
        '<div class="v3-modal-title">' +
        '<i class="fa-solid fa-file-import v3-text-primary"></i> Import danh sách Đề tài ĐATN' +
        '</div>' +
        '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-import-proj-modal">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
        '<div class="v3-import-template-bar">' +
        '<div>' +
        '<div class="v3-font-600 v3-text-13">Hỗ trợ bảng phân công Đề tài – GVHD – Sinh viên</div>' +
        '<div class="v3-text-12 v3-text-muted">Tự nhận diện cột: STT, Đợt, Khóa, Mã SV, Họ và tên, Lớp, Tên Đề tài, GVHD 1/2, SĐT & Email GVHD, Đơn vị, Ngày bắt đầu, Ghi chú.</div>' +
        '</div>' +
        '<a href="' + templateUrl + '" class="v3-btn v3-btn-sm v3-btn-outline" download>' +
        '<i class="fa-solid fa-download"></i> Tải file mẫu' +
        '</a>' +
        '</div>' +

        '<div class="v3-import-settings-box">' +
        '<div class="v3-import-settings-title"><i class="fa-regular fa-calendar-days v3-text-primary"></i> Chọn Đợt ĐATN áp dụng cho danh sách Import (không ảnh hưởng đợt cũ)</div>' +
        '<div class="form-group">' +
        '<label for="import-proj-term-preset">Chọn nhanh Đợt ĐATN đã tạo</label>' +
        '<select id="import-proj-term-preset" class="v3-select v3-w-full">' +
        '<option value="">-- Nhập thủ công hoặc chọn từ danh sách Đợt --</option>' +
        (self.terms || []).map(function (t) {
          const isMatch = (self.filterCohort === t.cohort && self.filterBatch === t.batch && (self.filterYear === 'all' || self.filterYear === t.academic_year));
          return '<option value="' + app.escapeHtml(t.id) + '"' + (isMatch ? ' selected' : '') + '>' + app.escapeHtml(t.academic_year + ' • ' + t.cohort + ' • ' + t.batch + (t.start_date ? (' • ' + app.formatDateVN(t.start_date, false) + ' → ' + app.formatDateVN(t.end_date || '', false)) : '')) + '</option>';
        }).join('') +
        '</select>' +
        '</div>' +
        '<div class="v3-grid-form-3col">' +
        '<div class="form-group">' +
        '<label for="import-proj-year">Năm học</label>' +
        '<input type="text" id="import-proj-year" class="v3-input" placeholder="VD: 2026-2027" value="' + app.escapeHtml((self.filterYear && self.filterYear !== 'all' && self.filterYear !== '__none__') ? self.filterYear : self.inferAcademicYear(defaultStartIso)) + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="import-proj-cohort">Khóa học</label>' +
        '<input type="text" id="import-proj-cohort" class="v3-input" placeholder="VD: K17" value="' + app.escapeHtml((self.filterCohort && self.filterCohort !== 'all' && self.filterCohort !== '__none__') ? self.filterCohort : '') + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="import-proj-batch">Đợt thực hiện</label>' +
        '<input type="text" id="import-proj-batch" class="v3-input" placeholder="VD: Đợt 1" value="' + app.escapeHtml((self.filterBatch && self.filterBatch !== 'all' && self.filterBatch !== '__none__') ? self.filterBatch : '') + '">' +
        '</div>' +
        '</div>' +
        '<div class="v3-grid-form-2col">' +
        '<div class="form-group">' +
        '<label for="import-proj-start-date">Ngày bắt đầu làm ĐATN *</label>' +
        '<input type="date" id="import-proj-start-date" class="v3-input" value="' + app.escapeHtml(defaultStartIso) + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="import-proj-end-date">Ngày kết thúc dự kiến</label>' +
        '<input type="date" id="import-proj-end-date" class="v3-input" value="' + app.escapeHtml(defaultEndIso) + '">' +
        '</div>' +
        '</div>' +
        '<label class="v3-import-checkbox-row">' +
        '<input type="checkbox" id="chk-import-sync-schedule" checked>' +
        '<span>Tự lưu đợt này vào danh sách Đợt ĐATN nếu chưa tồn tại</span>' +
        '</label>' +
        '</div>' +

        '<input type="file" id="import-projects-file" accept=".xlsx,.xls,.csv" class="visually-hidden">' +
        '<label for="import-projects-file" class="v3-dropzone" id="import-proj-dropzone">' +
        '<i class="fa-solid fa-cloud-arrow-up v3-dropzone-icon"></i>' +
        '<div class="v3-dropzone-title" id="import-proj-dropzone-title">Kéo thả file Excel / CSV vào đây hoặc bấm để chọn file</div>' +
        '<div class="v3-dropzone-sub" id="import-proj-dropzone-sub">Hỗ trợ .xlsx, .xls, .csv (tự bỏ qua các dòng tiêu đề phía trên bảng)</div>' +
        '</label>' +

        '<label class="v3-import-checkbox-row">' +
        '<input type="checkbox" id="chk-import-proj-send-email">' +
        '<span>Gửi email kích hoạt tài khoản tự động cho các GVHD mới được tạo (nếu có Email)</span>' +
        '</label>' +

        '<div id="import-proj-result-box" class="v3-hidden"></div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
        '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-import-proj-modal">Đóng</button>' +
        '<button type="button" class="v3-btn v3-btn-primary" id="btn-run-import-proj" disabled>' +
        '<i class="fa-solid fa-file-import"></i> Bắt đầu Import' +
        '</button>' +
        '</div>' +
        '</div>' +
        '</div>'
      );

      $('body').append(modalHtml);

      $('#import-proj-term-preset').on('change', function () {
        const tid = $(this).val();
        const found = (self.terms || []).find(function (t) { return String(t.id) === String(tid); });
        if (found) {
          if (found.academic_year) $('#import-proj-year').val(found.academic_year);
          if (found.cohort) $('#import-proj-cohort').val(found.cohort);
          if (found.batch) $('#import-proj-batch').val(found.batch);
          if (found.start_date) $('#import-proj-start-date').val(found.start_date);
          if (found.end_date) $('#import-proj-end-date').val(found.end_date);
        }
      });
      if ($('#import-proj-term-preset').val()) {
        $('#import-proj-term-preset').trigger('change');
      }

      $('#import-proj-start-date').on('change', function () {
        const sVal = $(this).val();
        if (sVal) {
          $('#import-proj-end-date').val(self.addDaysIso(sVal, 83));
          $('#import-proj-year').val(self.inferAcademicYear(sVal));
        }
      });

      function handlePickedFile(file) {
        if (!file) return;
        const lower = (file.name || '').toLowerCase();
        if (!lower.endsWith('.xlsx') && !lower.endsWith('.xls') && !lower.endsWith('.csv')) {
          app.showPopup({ title: 'Định dạng không hỗ trợ', message: 'Vui lòng chọn tệp Excel (.xlsx, .xls) hoặc CSV (.csv).', type: 'warning' });
          return;
        }
        const reader = new FileReader();
        reader.onload = function (ev) {
          selectedFileName = file.name;
          selectedFileB64 = ev.target.result || '';
          const sizeKb = Math.max(1, Math.round(file.size / 1024));
          $('#import-proj-dropzone').addClass('has-file');
          $('#import-proj-dropzone-title').text(file.name);
          $('#import-proj-dropzone-sub').text('Dung lượng: ' + sizeKb + ' KB — Sẵn sàng import danh sách đề tài');
          $('#btn-run-import-proj').prop('disabled', false);
          $('#import-proj-result-box').addClass('v3-hidden').empty();
        };
        reader.onerror = function () {
          app.showPopup({ title: 'Lỗi đọc file', message: 'Không thể đọc tệp từ máy tính.', type: 'error' });
        };
        reader.readAsDataURL(file);
      }

      $('#import-projects-file').on('change', function (e) {
        const file = e.target.files && e.target.files[0];
        handlePickedFile(file);
      });

      const $dz = $('#import-proj-dropzone');
      $dz.on('dragover dragenter', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $dz.addClass('is-dragover');
      });
      $dz.on('dragleave dragend drop', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $dz.removeClass('is-dragover');
      });
      $dz.on('drop', function (e) {
        const dt = e.originalEvent && e.originalEvent.dataTransfer;
        const file = dt && dt.files && dt.files[0];
        handlePickedFile(file);
      });

      $('#btn-close-import-proj-modal, #btn-cancel-import-proj-modal').on('click', function () {
        $('#modal-import-projects').remove();
      });

      $('#btn-run-import-proj').on('click', function () {
        if (!selectedFileB64) return;
        const $btn = $(this);
        $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang import...');

        $.ajax({
          url: '/api/v1/project/import',
          type: 'POST',
          contentType: 'application/json',
          data: JSON.stringify({
            file_name: selectedFileName,
            file_base64: selectedFileB64,
            default_academic_year: ($('#import-proj-year').val() || '').trim(),
            default_cohort: ($('#import-proj-cohort').val() || '').trim(),
            default_batch: ($('#import-proj-batch').val() || '').trim(),
            default_start_date: ($('#import-proj-start-date').val() || '').trim(),
            default_end_date: ($('#import-proj-end-date').val() || '').trim(),
            sync_term_schedule: $('#chk-import-sync-schedule').is(':checked'),
            send_email: $('#chk-import-proj-send-email').is(':checked')
          }),
          success: function (res) {
            const createdCnt = (res && res.created_count) || 0;
            const createdLecCnt = (res && res.created_lecturers_count) || 0;
            const createdStuCnt = (res && res.created_students_count) || 0;
            const skippedCnt = (res && res.skipped_count) || 0;
            const errRows = (res && res.errors) || [];

            if (createdCnt > 0) {
              self.loadData();
            }

            const extraNotes = [];
            if (createdLecCnt > 0) extraNotes.push('tạo mới <strong>' + createdLecCnt + '</strong> GVHD');
            if (createdStuCnt > 0) extraNotes.push('tạo mới <strong>' + createdStuCnt + '</strong> Sinh viên');
            const linkedNote = extraNotes.length > 0
              ? '<div class="v3-text-12 v3-mt-4">Đồng bộ thành viên: Đã ' + extraNotes.join(', ') + ' và tự động gán vào từng đề tài.</div>'
              : '';

            let errHtml = '';
            if (errRows.length > 0) {
              const items = errRows.slice(0, 12).map(function (er) {
                return '<li>Dòng ' + er.row + (er.name ? (' (' + app.escapeHtml(er.name) + ')') : '') + ': ' + app.escapeHtml(er.reason) + '</li>';
              }).join('');
              errHtml = '<ul class="v3-import-err-list">' + items + '</ul>';
            }

            const summaryCls = createdCnt > 0 ? 'v3-alert-success' : 'v3-alert-warning';
            $('#import-proj-result-box')
              .removeClass('v3-hidden')
              .html(
                '<div class="v3-alert-box-info ' + summaryCls + ' v3-mt-12">' +
                '<i class="fa-solid ' + (createdCnt > 0 ? 'fa-circle-check' : 'fa-triangle-exclamation') + '"></i>' +
                '<div>' +
                '<strong>Hoàn tất Import:</strong> Đã thêm thành công <strong>' + createdCnt + '</strong> đề tài' +
                (skippedCnt > 0 ? (', bỏ qua <strong>' + skippedCnt + '</strong> dòng lỗi/trùng.') : '.') +
                linkedNote +
                errHtml +
                '</div>' +
                '</div>'
              );

            if (createdCnt > 0 && skippedCnt === 0) {
              app.showToast('Đã import thành công ' + createdCnt + ' đề tài ĐATN!');
              setTimeout(function () {
                $('#modal-import-projects').remove();
              }, 1100);
            } else {
              $btn.prop('disabled', false).html('<i class="fa-solid fa-file-import"></i> Import lại');
            }
          },
          error: function (xhr) {
            $btn.prop('disabled', false).html('<i class="fa-solid fa-file-import"></i> Bắt đầu Import');
            const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể import danh sách đề tài.';
            app.showPopup({ title: 'Lỗi Import Đề tài', message: app.escapeHtml(msg), type: 'error' });
          }
        });
      });
    },

    openBatchScheduleModal: function () {
      const self = this;
      const app = gonrinApp();
      const selectedList = Object.keys(self.selectedIds || {}).filter(function (k) { return self.selectedIds[k]; });
      const todayIso = self.getTodayIsoDate();
      const initStart = todayIso;
      const initEnd = self.addDaysIso(initStart, 83);
      const initYear = self.inferAcademicYear(initStart);
      let activeTab = selectedList.length > 0 ? 'assign' : 'create';

      const termOptsHtml = (self.terms || []).map(function (t) {
        const rangeStr = (t.start_date ? app.formatDateVN(t.start_date, false) : '?') + ' → ' + (t.end_date ? app.formatDateVN(t.end_date, false) : '?');
        return '<option value="' + app.escapeHtml(t.id) + '">' + app.escapeHtml(t.academic_year + ' • ' + t.cohort + ' • ' + t.batch + ' • ' + rangeStr) + '</option>';
      }).join('');

      $('#modal-batch-schedule-proj').remove();
      const modalHtml = (
        '<div class="v3-modal-backdrop" id="modal-batch-schedule-proj">' +
        '<div class="v3-modal-dialog v3-modal-dialog-md">' +
        '<div class="v3-modal-header">' +
        '<div class="v3-modal-title">' +
        '<i class="fa-regular fa-calendar-plus v3-text-primary"></i> Tạo Đợt ĐATN mới &amp; Chuyển Đợt' +
        '</div>' +
        '<button type="button" class="v3-btn v3-btn-transparent" id="btn-close-batch-sched-modal">&times;</button>' +
        '</div>' +
        '<div class="v3-modal-body">' +
        '<div class="v3-underline-tabs v3-mb-12" id="term-modal-tabs">' +
        '<button type="button" class="v3-underline-tab' + (activeTab === 'create' ? ' active' : '') + '" data-tab="create">' +
        '<i class="fa-solid fa-plus"></i> Tạo Đợt mới độc lập' +
        '</button>' +
        '<button type="button" class="v3-underline-tab' + (activeTab === 'assign' ? ' active' : '') + '" data-tab="assign">' +
        '<i class="fa-solid fa-arrows-turn-right"></i> Chuyển đề tài đã chọn <span class="v3-underline-tab-count">' + selectedList.length + '</span>' +
        '</button>' +
        '</div>' +

        '<div id="term-tab-pane-create"' + (activeTab === 'create' ? '' : ' class="v3-hidden"') + '>' +
        '<div class="v3-alert-box-info v3-mb-12">' +
        '<i class="fa-solid fa-circle-info"></i>' +
        '<div>Tạo một đợt ĐATN độc lập mới theo <strong>Năm học &amp; Khóa</strong> với mốc thời gian riêng. <strong>Hoàn toàn không thay đổi các đề tài hay đợt cũ.</strong></div>' +
        '</div>' +
        '<div class="v3-grid-form-3col">' +
        '<div class="form-group">' +
        '<label for="new-term-year">Năm học *</label>' +
        '<input type="text" id="new-term-year" class="v3-input" placeholder="VD: 2026-2027" value="' + app.escapeHtml(initYear) + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-term-cohort">Khóa học *</label>' +
        '<input type="text" id="new-term-cohort" class="v3-input" placeholder="VD: K16, K17, K18">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-term-batch">Tên đợt *</label>' +
        '<input type="text" id="new-term-batch" class="v3-input" placeholder="VD: Đợt 1, Đợt 2">' +
        '</div>' +
        '</div>' +
        '<div class="v3-grid-form-2col v3-mt-12">' +
        '<div class="form-group">' +
        '<label for="new-term-start">Ngày bắt đầu *</label>' +
        '<input type="date" id="new-term-start" class="v3-input" value="' + app.escapeHtml(initStart) + '">' +
        '</div>' +
        '<div class="form-group">' +
        '<label for="new-term-end">Ngày kết thúc *</label>' +
        '<input type="date" id="new-term-end" class="v3-input" value="' + app.escapeHtml(initEnd) + '">' +
        '</div>' +
        '</div>' +
        '</div>' +

        '<div id="term-tab-pane-assign"' + (activeTab === 'assign' ? '' : ' class="v3-hidden"') + '>' +
        (selectedList.length === 0
          ? '<div class="v3-alert-box-info v3-alert-warning">' +
          '<i class="fa-solid fa-triangle-exclamation"></i>' +
          '<div>Bạn chưa tick chọn đề tài nào. Hãy đánh dấu checkbox ở các đề tài cụ thể cần chuyển đợt — hệ thống sẽ <strong>không</strong> tự ghi đè toàn bộ các đợt cũ.</div>' +
          '</div>'
          : '<div class="v3-alert-box-info v3-mb-12">' +
          '<i class="fa-solid fa-circle-info"></i>' +
          '<div>Chỉ cập nhật cho <strong>' + selectedList.length + ' đề tài</strong> bạn đã đánh dấu checkbox. Các đề tài khác vẫn giữ nguyên đợt và ngày cũ.</div>' +
          '</div>' +
          '<div class="form-group">' +
          '<label for="assign-target-term">Chọn Đợt ĐATN đích *</label>' +
          '<select id="assign-target-term" class="v3-select v3-w-full">' +
          '<option value="">-- Chọn Đợt ĐATN muốn chuyển tới --</option>' +
          termOptsHtml +
          '</select>' +
          '</div>') +
        '</div>' +
        '</div>' +
        '<div class="v3-modal-footer">' +
        '<button type="button" class="v3-btn v3-btn-outline" id="btn-cancel-batch-sched-modal">Đóng</button>' +
        '<button type="button" class="v3-btn v3-btn-primary" id="btn-save-batch-sched">' +
        (activeTab === 'create'
          ? '<i class="fa-solid fa-plus"></i> Tạo đợt mới'
          : '<i class="fa-solid fa-check"></i> Chuyển ' + selectedList.length + ' đề tài') +
        '</button>' +
        '</div>' +
        '</div>' +
        '</div>'
      );

      $('body').append(modalHtml);

      function syncModalFooterBtn() {
        const $btn = $('#btn-save-batch-sched');
        if (activeTab === 'create') {
          $btn.prop('disabled', false).html('<i class="fa-solid fa-plus"></i> Tạo đợt mới');
        } else {
          $btn.prop('disabled', selectedList.length === 0).html('<i class="fa-solid fa-check"></i> Chuyển ' + selectedList.length + ' đề tài');
        }
      }
      syncModalFooterBtn();

      $('#term-modal-tabs .v3-underline-tab').on('click', function () {
        activeTab = $(this).attr('data-tab');
        $('#term-modal-tabs .v3-underline-tab').removeClass('active');
        $(this).addClass('active');
        $('#term-tab-pane-create').toggleClass('v3-hidden', activeTab !== 'create');
        $('#term-tab-pane-assign').toggleClass('v3-hidden', activeTab !== 'assign');
        syncModalFooterBtn();
      });

      $('#new-term-start').on('change', function () {
        const sVal = $(this).val();
        if (sVal) {
          $('#new-term-end').val(self.addDaysIso(sVal, 83));
          $('#new-term-year').val(self.inferAcademicYear(sVal));
        }
      });

      $('#btn-close-batch-sched-modal, #btn-cancel-batch-sched-modal').on('click', function () {
        $('#modal-batch-schedule-proj').remove();
      });

      $('#btn-save-batch-sched').on('click', function () {
        const $btn = $(this);
        if (activeTab === 'create') {
          const payload = {
            academic_year: ($('#new-term-year').val() || '').trim(),
            cohort: ($('#new-term-cohort').val() || '').trim(),
            batch: ($('#new-term-batch').val() || '').trim(),
            start_date: ($('#new-term-start').val() || '').trim(),
            end_date: ($('#new-term-end').val() || '').trim()
          };
          if (!payload.cohort || !payload.batch || !payload.start_date) {
            app.showToast('Vui lòng nhập đầy đủ Khóa học, Tên đợt và Ngày bắt đầu.', 'warning');
            return;
          }
          $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang tạo...');
          $.ajax({
            url: '/api/v1/datn/terms',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify(payload),
            success: function (res) {
              $('#modal-batch-schedule-proj').remove();
              const created = res && res.term;
              if (created) {
                self.filterYear = created.academic_year || 'all';
                self.filterCohort = created.cohort || 'all';
                self.filterBatch = created.batch || 'all';
              }
              app.showToast((res && res.message) || 'Đã tạo đợt ĐATN mới thành công!');
              self.loadData();
            },
            error: function (xhr) {
              syncModalFooterBtn();
              const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể tạo đợt ĐATN mới.';
              app.showPopup({ title: 'Lỗi tạo đợt mới', message: app.escapeHtml(msg), type: 'error' });
            }
          });
        } else {
          if (selectedList.length === 0) return;
          const targetTermId = $('#assign-target-term').val();
          const targetTerm = (self.terms || []).find(function (t) { return String(t.id) === String(targetTermId); });
          if (!targetTerm) {
            app.showToast('Vui lòng chọn Đợt ĐATN muốn chuyển tới.', 'warning');
            return;
          }
          $btn.prop('disabled', true).html('<i class="fa-solid fa-circle-notch fa-spin"></i> Đang chuyển...');
          $.ajax({
            url: '/api/v1/project/bulk_update_schedule',
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify({
              ids: selectedList,
              academic_year: targetTerm.academic_year,
              cohort: targetTerm.cohort,
              batch: targetTerm.batch,
              start_date: targetTerm.start_date,
              end_date: targetTerm.end_date,
              sync_term_schedule: false
            }),
            success: function (res) {
              const cnt = (res && typeof res.updated_count === 'number') ? res.updated_count : selectedList.length;
              $('#modal-batch-schedule-proj').remove();
              self.selectedIds = {};
              app.showToast('Đã chuyển ' + cnt + ' đề tài sang ' + targetTerm.cohort + ' • ' + targetTerm.batch + ' • ' + targetTerm.academic_year + '!');
              self.loadData();
            },
            error: function (xhr) {
              syncModalFooterBtn();
              const msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể chuyển đợt cho đề tài.';
              app.showPopup({ title: 'Lỗi chuyển đợt', message: app.escapeHtml(msg), type: 'error' });
            }
          });
        }
      });
    },

    closeProjectDetailPage: function () {
      const self = this;
      self.detailProjectId = null;
      self.$('.v3-underline-tabs-bar').removeClass('v3-hidden');
      self.$('#projects-pending-requests-banner').removeClass('v3-hidden');
      self.renderList();
    },

    openProjectDetailModal: function (projectId) {
      const self = this;
      const app = gonrinApp();
      const isAdmin = !!(window.App && window.App.isAdmin && window.App.isAdmin());
      const isLecturer = !!(window.App && window.App.isLecturer && window.App.isLecturer());
      const isStudent = !!(window.App && window.App.isStudent && window.App.isStudent());
      const p = (self.projects || []).find(function (item) {
        return String(item.id) === String(projectId);
      });
      if (!p) return;

      self.detailProjectId = String(p.id);
      self.$('.v3-underline-tabs-bar').addClass('v3-hidden');
      self.$('#projects-pending-requests-banner').addClass('v3-hidden');

      const meta = self.getProjectMeta(p);
      const startText = self.formatProjectDate(p.start_date) || 'Chưa thiết lập';
      const endText = self.formatProjectDate(p.end_date) || 'Chưa thiết lập';
      const cohortText = meta.cohortLabel || 'Chưa phân khóa';
      const batchText = p.client_no || 'Chưa phân đợt';
      const yearText = self.getYearKey(p) === '__none__' ? 'Chưa phân năm học' : self.getYearKey(p);
      const unitText = p.location || 'Đại học Đại Nam';

      const empById = {};
      (self.employees || []).forEach(function (e) { empById[String(e.id)] = e; });

      function getInitials(fullName) {
        const cleaned = String(fullName || '')
          .replace(/^(PGS\.?\s*TS\.?|GS\.?\s*TS\.?|TS\.?|ThS\.?|KS\.?|CN\.?)\s+/i, '')
          .trim();
        const parts = cleaned.split(/\s+/).filter(Boolean);
        if (parts.length === 0) return 'U';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }

      function toDateObj(tsVal) {
        if (!tsVal) return null;
        const num = Number(tsVal);
        if (!num || isNaN(num)) return null;
        const d = new Date(num > 1000000000000 ? num : num * 1000);
        return isNaN(d.getTime()) ? null : d;
      }

      // Compute timeline status (week progress / days countdown)
      const startDt = toDateObj(p.start_date);
      const endDt = toDateObj(p.end_date);
      let timelineLabel = 'Chưa thiết lập khung thời gian';
      let timelineSub = '';
      let timelinePct = 0;
      let durationLabel = '';
      if (startDt && endDt && endDt > startDt) {
        const totalDays = Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / 86400000) + 1);
        const totalWeeks = Math.max(1, Math.round(totalDays / 7));
        durationLabel = totalWeeks + ' tuần';
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const sMs = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate()).getTime();
        const eMs = new Date(endDt.getFullYear(), endDt.getMonth(), endDt.getDate()).getTime();
        if (todayStart < sMs) {
          const daysLeft = Math.ceil((sMs - todayStart) / 86400000);
          timelineLabel = 'Sắp bắt đầu';
          timelineSub = 'Còn ' + daysLeft + ' ngày đến ngày khởi động';
          timelinePct = 0;
        } else if (todayStart > eMs) {
          timelineLabel = 'Đã kết thúc khung thời gian';
          timelineSub = totalWeeks + ' / ' + totalWeeks + ' tuần';
          timelinePct = 100;
        } else {
          const elapsedDays = Math.floor((todayStart - sMs) / 86400000);
          const currWeek = Math.min(totalWeeks, Math.floor(elapsedDays / 7) + 1);
          timelinePct = Math.min(100, Math.max(4, Math.round(((todayStart - sMs) / Math.max(1, eMs - sMs)) * 100)));
          timelineLabel = 'Đang ở Tuần ' + currWeek + ' / ' + totalWeeks;
          timelineSub = 'Đã qua ' + elapsedDays + ' ngày thực hiện';
        }
      }

      // Parse structured description metadata vs narrative notes
      const rawDesc = String(p.description || '').trim();
      const descMetaChips = [];
      const descProseParts = [];
      if (rawDesc) {
        if (rawDesc.indexOf('|') !== -1) {
          rawDesc.split('|').forEach(function (seg) {
            const s = seg.trim();
            if (!s) return;
            const m = s.match(/^([^:]{2,32}):\s*(.+)$/);
            if (m) {
              const k = m[1].trim();
              const v = m[2].trim();
              const kLower = k.toLowerCase();
              if (kLower === 'đợt' && batchText && v.toLowerCase() === batchText.toLowerCase()) return;
              if (kLower === 'ghi chú' || kLower === 'mô tả') {
                descProseParts.push(v);
              } else {
                descMetaChips.push({ key: k, val: v });
              }
            } else {
              descProseParts.push(s);
            }
          });
        } else {
          descProseParts.push(rawDesc);
        }
      }

      let descHtml = '';
      if (descMetaChips.length > 0) {
        descHtml += '<div class="v3-pd-meta-chips">' + descMetaChips.map(function (c) {
          return (
            '<div class="v3-pd-meta-chip">' +
            '<span class="v3-pd-meta-chip-k">' + app.escapeHtml(c.key) + '</span>' +
            '<span class="v3-pd-meta-chip-v">' + app.escapeHtml(c.val) + '</span>' +
            '</div>'
          );
        }).join('') + '</div>';
      }
      if (descProseParts.length > 0) {
        descHtml += '<div class="v3-pd-prose">' + app.escapeHtml(descProseParts.join('\n')) + '</div>';
      }
      if (!descHtml) {
        descHtml = '<div class="v3-pd-empty-note"><i class="fa-regular fa-note-sticky"></i> Chưa có mô tả chi tiết cho đề tài này.</div>';
      }

      // Build GVHD cards
      let gvhdListResolved = [];
      if (meta.gvhdList && meta.gvhdList.length > 0) {
        gvhdListResolved = meta.gvhdList.map(function (g) {
          const emp = empById[String(g.employee_id)] || {};
          return {
            name: g.employee_name || emp.name || 'GVHD',
            role: g.role_name || 'Giảng viên hướng dẫn',
            email: emp.email || '',
            phone: emp.mobile_phone_number || '',
            unit: emp.work_location || ''
          };
        });
      } else if (p.manager && p.manager !== 'Chưa chỉ định' && p.manager !== 'Chờ GVHD nhận' && p.manager.trim() !== '') {
        const mgrLower = p.manager.toLowerCase().trim();
        const foundEmp = (self.employees || []).find(function (e) {
          return e.name && e.name.toLowerCase().trim() === mgrLower;
        }) || {};
        gvhdListResolved.push({
          name: p.manager,
          role: 'Giảng viên hướng dẫn',
          email: foundEmp.email || '',
          phone: foundEmp.mobile_phone_number || '',
          unit: foundEmp.work_location || ''
        });
      }

      let gvhdRows = '';
      if (gvhdListResolved.length > 0) {
        gvhdRows = gvhdListResolved.map(function (g) {
          let contactHtml = '';
          if (g.email) contactHtml += '<a class="v3-pd-contact-line" href="mailto:' + app.escapeHtml(g.email) + '"><i class="fa-regular fa-envelope"></i> ' + app.escapeHtml(g.email) + '</a>';
          if (g.phone) contactHtml += '<span class="v3-pd-contact-line"><i class="fa-solid fa-phone"></i> ' + app.escapeHtml(g.phone) + '</span>';
          if (g.unit) contactHtml += '<span class="v3-pd-contact-line"><i class="fa-regular fa-building"></i> ' + app.escapeHtml(g.unit) + '</span>';
          return (
            '<div class="v3-pd-person">' +
            '<div class="v3-pd-avatar v3-pd-avatar-gvhd">' + app.escapeHtml(getInitials(g.name)) + '</div>' +
            '<div class="v3-pd-person-body">' +
            '<div class="v3-pd-person-name">' + app.escapeHtml(g.name) + '</div>' +
            '<div class="v3-pd-person-role">' + app.escapeHtml(g.role) + '</div>' +
            (contactHtml ? '<div class="v3-pd-person-contacts">' + contactHtml + '</div>' : '') +
            '</div>' +
            '</div>'
          );
        }).join('');
      } else {
        gvhdRows = '<div class="v3-pd-empty-slot"><i class="fa-solid fa-user-plus"></i> Chờ giảng viên hướng dẫn tiếp nhận</div>';
      }

      // Build Student cards
      let stuRows = '';
      if (meta.studentList && meta.studentList.length > 0) {
        stuRows = meta.studentList.map(function (s) {
          const emp = empById[String(s.employee_id)] || {};
          const stuNo = s.employee_no || emp.employee_no || '';
          const stuClass = emp.work_location || '';
          const stuEmail = emp.email || (emp.tags && emp.tags.profile && emp.tags.profile.student_email) || '';
          const stuPhone = emp.mobile_phone_number || '';
          let pillsHtml = '';
          if (stuNo) pillsHtml += '<span class="v3-pd-stu-pill"><i class="fa-regular fa-id-badge"></i> ' + app.escapeHtml(stuNo) + '</span>';
          if (stuClass) pillsHtml += '<span class="v3-pd-stu-pill"><i class="fa-solid fa-users-rectangle"></i> ' + app.escapeHtml(stuClass) + '</span>';
          let contactHtml = '';
          if (!isStudent && stuEmail) contactHtml += '<a class="v3-pd-contact-line" href="mailto:' + app.escapeHtml(stuEmail) + '"><i class="fa-regular fa-envelope"></i> ' + app.escapeHtml(stuEmail) + '</a>';
          if (!isStudent && stuPhone) contactHtml += '<span class="v3-pd-contact-line"><i class="fa-solid fa-phone"></i> ' + app.escapeHtml(stuPhone) + '</span>';
          return (
            '<div class="v3-pd-person">' +
            '<div class="v3-pd-avatar v3-pd-avatar-stu">' + app.escapeHtml(getInitials(s.employee_name || 'SV')) + '</div>' +
            '<div class="v3-pd-person-body">' +
            '<div class="v3-pd-person-name">' + app.escapeHtml(s.employee_name || 'Sinh viên') + '</div>' +
            (pillsHtml ? '<div class="v3-pd-stu-pills">' + pillsHtml + '</div>' : '') +
            (contactHtml ? '<div class="v3-pd-person-contacts">' + contactHtml + '</div>' : '') +
            '</div>' +
            '</div>'
          );
        }).join('');
      } else {
        stuRows = '<div class="v3-pd-empty-slot"><i class="fa-solid fa-user-graduate"></i> Chưa có sinh viên thực hiện đề tài này</div>';
      }

      // Pending student registration requests for this project (GVHD/Admin)
      if (!isStudent && meta.pendingStudents && meta.pendingStudents.length > 0) {
        stuRows += '<div class="v3-pd-pending-stu-wrap">' +
          '<div class="v3-pd-pending-stu-head"><i class="fa-regular fa-clock"></i> Đang chờ duyệt tham gia (' + meta.pendingStudents.length + ')</div>' +
          meta.pendingStudents.map(function (ps) {
            return (
              '<div class="v3-pd-pending-stu-row">' +
              '<div>' +
              '<div class="v3-pd-person-name">' + app.escapeHtml(ps.student_name || 'Sinh viên') + '</div>' +
              (ps.student_no ? '<div class="v3-text-11 v3-text-muted">MSSV: ' + app.escapeHtml(ps.student_no) + '</div>' : '') +
              '</div>' +
              '<div class="v3-flex v3-gap-6">' +
              '<button type="button" class="v3-btn v3-btn-sm v3-btn-success btn-detail-approve-sv" data-sid="' + app.escapeHtml(ps.student_id) + '" data-sname="' + app.escapeHtml(ps.student_name || '') + '"><i class="fa-solid fa-check"></i> Duyệt</button>' +
              '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline-danger btn-detail-reject-sv" data-sid="' + app.escapeHtml(ps.student_id) + '" data-sname="' + app.escapeHtml(ps.student_name || '') + '"><i class="fa-solid fa-xmark"></i></button>' +
              '</div>' +
              '</div>'
            );
          }).join('') +
          '</div>';
      }

      // Top bar role actions
      let topActionHtml = '';
      if (isAdmin) {
        if (meta.isPending) {
          topActionHtml += '<button type="button" class="v3-btn v3-btn-sm v3-btn-success" id="btn-detail-approve"><i class="fa-solid fa-check"></i> Duyệt đề tài</button>';
          topActionHtml += '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline-danger" id="btn-detail-reject"><i class="fa-solid fa-ban"></i> Từ chối</button>';
        } else if (meta.isRejected) {
          topActionHtml += '<button type="button" class="v3-btn v3-btn-sm v3-btn-success" id="btn-detail-approve"><i class="fa-solid fa-rotate-left"></i> Phê duyệt lại</button>';
        }
        topActionHtml += '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline" id="btn-detail-edit-schedule"><i class="fa-regular fa-calendar-check"></i> Chuyển Đợt / Khóa</button>';
        topActionHtml += '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline-danger" id="btn-detail-delete"><i class="fa-regular fa-trash-can"></i> Xóa đề tài</button>';
      } else if (isLecturer && !meta.hasGvhd) {
        topActionHtml += '<button type="button" class="v3-btn v3-btn-sm v3-btn-primary" id="btn-detail-claim"><i class="fa-solid fa-handshake"></i> Nhận hướng dẫn</button>';
      } else if (isStudent) {
        const reg = self.myRegistration;
        const approvedHere = reg && reg.status === 'approved' && reg.project_id === p.id;
        const pendingHere = reg && reg.status === 'pending' && reg.project_id === p.id;
        const otherActive = reg && (reg.status === 'approved' || reg.status === 'pending') && reg.project_id !== p.id;
        const isTopicFull = meta.studentList.length >= meta.maxTopicStudents;
        if (approvedHere) {
          topActionHtml += '<a href="#weekly" class="v3-btn v3-btn-sm v3-btn-primary"><i class="fa-solid fa-book-bookmark"></i> Báo Cáo Tuần</a>';
        } else if (pendingHere) {
          topActionHtml += '<span class="v3-badge v3-badge-warning"><i class="fa-regular fa-clock"></i> Chờ GVHD duyệt</span>';
          topActionHtml += '<button type="button" class="v3-btn v3-btn-sm v3-btn-outline-danger" id="btn-detail-stu-cancel"><i class="fa-solid fa-xmark"></i> Hủy đăng ký</button>';
        } else if (meta.hasGvhd && !isTopicFull && !otherActive) {
          topActionHtml += '<button type="button" class="v3-btn v3-btn-sm v3-btn-primary" id="btn-detail-stu-register"><i class="fa-solid fa-paper-plane"></i> Đăng ký đề tài này</button>';
        }
      }

      // Circular SVG Progress Ring calculations
      const wkInfoDetail = meta.weeklyInfo || self.getProjectWeeklyProgress(p);
      const pct = Math.max(0, Math.min(100, Number(meta.progressPct) || 0));
      const ringRadius = 32;
      const ringCircum = 2 * Math.PI * ringRadius;
      const ringOffset = ringCircum * (1 - pct / 100);
      let ringStroke = '#226bda';
      let ringCaption = wkInfoDetail.approvedWeeks + '/' + wkInfoDetail.totalWeeks + ' tuần đạt';
      if (meta.isPending) { ringStroke = '#f59e0b'; ringCaption = 'Chờ phê duyệt'; }
      else if (meta.isRejected) { ringStroke = '#ef4444'; ringCaption = 'Bị từ chối'; }
      else if (meta.isCompleted) { ringStroke = '#10b981'; ringCaption = 'Đã hoàn thành'; }
      else if (pct === 0) { ringStroke = '#94a3b8'; ringCaption = '0/' + wkInfoDetail.totalWeeks + ' tuần thực hiện'; }

      // Build Weekly Breakdown Card ("Tiến độ & Công việc đã làm qua 12 tuần")
      const buildWeeklyItemsHtml = function (selectedWeekNum) {
        const targetWeeks = selectedWeekNum
          ? wkInfoDetail.weeks.filter(function (w) { return w.week === selectedWeekNum; })
          : wkInfoDetail.weeks.filter(function (w) { return w.status !== 'empty'; });

        if (targetWeeks.length === 0) {
          return (
            '<div class="v3-pd-wk-empty">' +
            '<i class="fa-regular fa-calendar-check"></i> ' +
            (selectedWeekNum
              ? ('Tuần ' + selectedWeekNum + ' chưa có báo cáo hay công việc nào được ghi nhận.')
              : 'Chưa có báo cáo tuần hay công việc nào được thực hiện. Khi sinh viên cập nhật Nhật ký 12 Tuần hoặc hoàn thành công việc, tiến độ từng tuần sẽ tự động hiển thị tại đây.') +
            '</div>'
          );
        }

        return targetWeeks.map(function (w) {
          const j = w.journal || {};
          const badgeCls = w.status === 'approved'
            ? 'v3-badge-success'
            : (w.status === 'needs_work' ? 'v3-badge-warning' : (w.status === 'submitted' ? 'v3-badge-info' : 'v3-badge-gray'));

          let bodyRows = '';
          if (j.goal && j.goal.trim()) {
            bodyRows += '<div class="v3-pd-wk-row"><span class="k">Mục tiêu:</span><span class="v">' + app.escapeHtml(j.goal.trim()) + '</span></div>';
          }
          if (j.result && j.result.trim()) {
            bodyRows += '<div class="v3-pd-wk-row"><span class="k">Đã làm:</span><span class="v">' + app.escapeHtml(j.result.trim()) + '</span></div>';
          }
          if (j.issues && j.issues.trim()) {
            bodyRows += '<div class="v3-pd-wk-row"><span class="k">Khó khăn:</span><span class="v">' + app.escapeHtml(j.issues.trim()) + '</span></div>';
          }
          if (w.tasks && w.tasks.length > 0) {
            bodyRows += '<div class="v3-pd-wk-tasks">' + w.tasks.map(function (t) {
              const tDone = t.status === 3 || t.status === 4 || t.status === 'done';
              return (
                '<div class="v3-pd-wk-task' + (tDone ? ' is-done' : '') + '">' +
                '<i class="' + (tDone ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle') + '"></i>' +
                '<span>' + app.escapeHtml(t.name || t.title || 'Công việc') + '</span>' +
                '</div>'
              );
            }).join('') + '</div>';
          }
          const linkParts = [];
          if (j.github && /^https?:\/\//i.test(j.github.trim())) {
            linkParts.push('<a class="v3-pd-wk-link" href="' + app.escapeHtml(j.github.trim()) + '" target="_blank" rel="noopener"><i class="fa-brands fa-github"></i> GitHub</a>');
          }
          if (j.docs && /^https?:\/\//i.test(j.docs.trim())) {
            linkParts.push('<a class="v3-pd-wk-link" href="' + app.escapeHtml(j.docs.trim()) + '" target="_blank" rel="noopener"><i class="fa-regular fa-file-lines"></i> Tài liệu</a>');
          }
          if (linkParts.length) {
            bodyRows += '<div class="v3-pd-wk-links">' + linkParts.join('') + '</div>';
          }
          if (j.evalFeedback && j.evalFeedback.trim()) {
            bodyRows += '<div class="v3-pd-wk-feedback"><i class="fa-solid fa-comment-dots"></i> <strong>Nhận xét GVHD:</strong> ' + app.escapeHtml(j.evalFeedback.trim()) + '</div>';
          }
          if (!bodyRows) {
            bodyRows = '<div class="v3-text-muted v3-text-12">Chưa có nội dung chi tiết cho tuần này.</div>';
          }

          return (
            '<div class="v3-pd-wk-item is-' + w.status + '">' +
            '<div class="v3-pd-wk-item-head">' +
            '<div><strong>Tuần ' + w.week + '</strong> <span class="v3-pd-wk-ms">— ' + app.escapeHtml(w.milestone) + '</span></div>' +
            '<span class="v3-badge ' + badgeCls + '">' + app.escapeHtml(w.statusLabel) + '</span>' +
            '</div>' +
            '<div class="v3-pd-wk-item-body">' + bodyRows + '</div>' +
            '</div>'
          );
        }).join('');
      };

      const weekPillsHtml = wkInfoDetail.weeks.map(function (w) {
        return (
          '<button type="button" class="v3-pd-wk-pill is-' + w.status + '" data-wk="' + w.week + '" title="Tuần ' + w.week + ': ' + app.escapeHtml(w.statusLabel) + '">' +
          'T' + w.week +
          '</button>'
        );
      }).join('');

      const weeklyCardHtml = (
        '<div class="v3-pd-card">' +
        '<div class="v3-pd-card-head">' +
        '<div class="v3-pd-card-title"><i class="fa-solid fa-list-check v3-text-primary"></i> Tiến độ & Công việc đã làm qua 12 tuần</div>' +
        '<span class="v3-pd-count-chip">' + wkInfoDetail.approvedWeeks + '/' + wkInfoDetail.totalWeeks + ' tuần đạt' + (wkInfoDetail.totalTasks > 0 ? (' • ' + wkInfoDetail.doneTasks + '/' + wkInfoDetail.totalTasks + ' việc') : '') + '</span>' +
        '</div>' +
        '<div class="v3-pd-wk-pills-bar" id="pd-wk-pills-bar">' + weekPillsHtml + '</div>' +
        '<div class="v3-pd-wk-legend">' +
        '<span><i class="dot is-approved"></i> Đạt / Xong</span>' +
        '<span><i class="dot is-submitted"></i> Đã nộp / Đang làm</span>' +
        '<span><i class="dot is-needs_work"></i> Cần sửa</span>' +
        '<span><i class="dot is-empty"></i> Chưa thực hiện</span>' +
        '</div>' +
        '<div class="v3-pd-wk-list" id="pd-wk-list">' + buildWeeklyItemsHtml(null) + '</div>' +
        '</div>'
      );

      // Quick navigation shortcuts for this project
      const showShortcuts = !isStudent || (self.myRegistration && self.myRegistration.status === 'approved' && String(self.myRegistration.project_id) === String(p.id));
      const shortcutsHtml = showShortcuts
        ? (
          '<div class="v3-pd-card">' +
          '<div class="v3-pd-card-head">' +
          '<div class="v3-pd-card-title"><i class="fa-solid fa-bolt v3-text-primary"></i> Truy cập nhanh theo đề tài này</div>' +
          '</div>' +
          '<div class="v3-pd-shortcuts">' +
          '<button type="button" class="v3-pd-shortcut-btn" data-go="tasks">' +
          '<div class="v3-pd-shortcut-icon icon-blue"><i class="fa-solid fa-list-check"></i></div>' +
          '<div><div class="v3-pd-shortcut-title">Quản lý Công việc</div><div class="v3-pd-shortcut-sub">Xem & giao đầu việc</div></div>' +
          '<i class="fa-solid fa-chevron-right v3-pd-shortcut-arrow"></i>' +
          '</button>' +
          '<button type="button" class="v3-pd-shortcut-btn" data-go="weekly">' +
          '<div class="v3-pd-shortcut-icon icon-orange"><i class="fa-solid fa-book-bookmark"></i></div>' +
          '<div><div class="v3-pd-shortcut-title">Nhật ký 12 Tuần</div><div class="v3-pd-shortcut-sub">Theo dõi báo cáo tuần</div></div>' +
          '<i class="fa-solid fa-chevron-right v3-pd-shortcut-arrow"></i>' +
          '</button>' +
          (!isStudent ? (
            '<button type="button" class="v3-pd-shortcut-btn" data-go="review">' +
            '<div class="v3-pd-shortcut-icon icon-green"><i class="fa-solid fa-clipboard-check"></i></div>' +
            '<div><div class="v3-pd-shortcut-title">Duyệt Báo cáo</div><div class="v3-pd-shortcut-sub">Nhận xét & chấm tiến độ</div></div>' +
            '<i class="fa-solid fa-chevron-right v3-pd-shortcut-arrow"></i>' +
            '</button>'
          ) : '') +
          '</div>' +
          '</div>'
        )
        : '';

      const pageHtml = (
        '<div class="v3-pd-page">' +
        '<div class="v3-pd-topbar">' +
        '<div class="v3-pd-topbar-left">' +
        '<button type="button" class="v3-btn v3-btn-outline v3-btn-back" id="btn-back-to-projects">' +
        '<i class="fa-solid fa-arrow-left"></i> Quay lại' +
        '</button>' +
        '<div class="v3-pd-breadcrumb">' +
        '<span>' + (self.approvalMode ? 'Duyệt Đề tài' : 'Danh mục Đề tài') + '</span>' +
        '<i class="fa-solid fa-chevron-right"></i>' +
        '<strong>' + app.escapeHtml(p.code || 'DATN') + '</strong>' +
        '</div>' +
        '</div>' +
        (topActionHtml ? '<div class="v3-pd-topbar-actions">' + topActionHtml + '</div>' : '') +
        '</div>' +

        '<div class="v3-pd-hero">' +
        '<div class="v3-pd-hero-main">' +
        '<div class="v3-pd-badges">' +
        '<span class="v3-badge v3-badge-code">' + app.escapeHtml(p.code || 'DATN') + '</span>' +
        meta.topicTypeBadge +
        meta.cohortBadge +
        (p.client_no ? '<span class="v3-badge v3-badge-gray">' + app.escapeHtml(p.client_no) + '</span>' : '') +
        meta.statusBadge +
        '</div>' +
        '<h2 class="v3-pd-title">' + app.escapeHtml(p.name || '') + '</h2>' +
        '<div class="v3-pd-hero-meta">' +
        '<span class="v3-pd-hero-meta-item"><i class="fa-regular fa-calendar"></i> ' + app.escapeHtml(startText) + ' → ' + app.escapeHtml(endText) + (durationLabel ? ' • ' + app.escapeHtml(durationLabel) : '') + '</span>' +
        '<span class="v3-pd-hero-meta-item"><i class="fa-solid fa-graduation-cap"></i> Năm học ' + app.escapeHtml(yearText) + '</span>' +
        '<span class="v3-pd-hero-meta-item"><i class="fa-regular fa-building"></i> ' + app.escapeHtml(unitText) + '</span>' +
        '</div>' +
        '</div>' +
        '<div class="v3-pd-ring-card">' +
        '<div class="v3-pd-ring-wrap">' +
        '<svg class="v3-pd-ring-svg" viewBox="0 0 76 76">' +
        '<circle class="v3-pd-ring-track" cx="38" cy="38" r="' + ringRadius + '"></circle>' +
        '<circle class="v3-pd-ring-fill" cx="38" cy="38" r="' + ringRadius + '" style="stroke:' + ringStroke + '; stroke-dasharray:' + ringCircum.toFixed(2) + '; stroke-dashoffset:' + ringOffset.toFixed(2) + ';"></circle>' +
        '</svg>' +
        '<div class="v3-pd-ring-val">' + pct + '%</div>' +
        '</div>' +
        '<div class="v3-pd-ring-label">Tiến độ thực hiện</div>' +
        '<div class="v3-pd-ring-sub">' + app.escapeHtml(ringCaption) + '</div>' +
        '</div>' +
        '</div>' +

        '<div class="v3-pd-grid">' +
        '<div class="v3-pd-col-main">' +
        '<div class="v3-pd-card">' +
        '<div class="v3-pd-card-head">' +
        '<div class="v3-pd-card-title"><i class="fa-regular fa-calendar-check v3-text-primary"></i> Thông tin Đợt & Lịch thực hiện</div>' +
        '<span class="v3-pd-timeline-pill">' + app.escapeHtml(timelineLabel) + '</span>' +
        '</div>' +
        '<div class="v3-pd-stat-tiles">' +
        '<div class="v3-pd-stat-tile">' +
        '<div class="v3-pd-tile-lbl">Năm học</div>' +
        '<div class="v3-pd-tile-val">' + app.escapeHtml(yearText) + '</div>' +
        '</div>' +
        '<div class="v3-pd-stat-tile">' +
        '<div class="v3-pd-tile-lbl">Khóa & Đợt ĐATN</div>' +
        '<div class="v3-pd-tile-val">' + app.escapeHtml(cohortText + ' • ' + batchText) + '</div>' +
        '</div>' +
        '<div class="v3-pd-stat-tile">' +
        '<div class="v3-pd-tile-lbl">Ngày bắt đầu</div>' +
        '<div class="v3-pd-tile-val">' + app.escapeHtml(startText) + '</div>' +
        '</div>' +
        '<div class="v3-pd-stat-tile">' +
        '<div class="v3-pd-tile-lbl">Kết thúc dự kiến</div>' +
        '<div class="v3-pd-tile-val">' + app.escapeHtml(endText) + '</div>' +
        '</div>' +
        '</div>' +
        '<div class="v3-pd-timeline-box">' +
        '<div class="v3-pd-timeline-row">' +
        '<span><i class="fa-regular fa-clock"></i> ' + app.escapeHtml(timelineSub || 'Khung thời gian triển khai đồ án') + '</span>' +
        '<strong>' + timelinePct + '%</strong>' +
        '</div>' +
        '<div class="v3-pd-timeline-bar"><div class="v3-pd-timeline-bar-fill" style="width:' + timelinePct + '%;"></div></div>' +
        '</div>' +
        '</div>' +

        weeklyCardHtml +
        '</div>' +

        '<div class="v3-pd-col-side">' +
        '<div class="v3-pd-card">' +
        '<div class="v3-pd-card-head">' +
        '<div class="v3-pd-card-title"><i class="fa-solid fa-chalkboard-user v3-text-primary"></i> Giảng viên hướng dẫn</div>' +
        '<span class="v3-pd-count-chip">' + gvhdListResolved.length + ' GVHD</span>' +
        '</div>' +
        '<div class="v3-pd-person-list">' + gvhdRows + '</div>' +
        '</div>' +

        '<div class="v3-pd-card">' +
        '<div class="v3-pd-card-head">' +
        '<div class="v3-pd-card-title"><i class="fa-solid fa-user-graduate v3-text-success"></i> Sinh viên thực hiện</div>' +
        '<span class="v3-pd-count-chip chip-green">' + (meta.studentList ? meta.studentList.length : 0) + ' / ' + meta.maxTopicStudents + ' SV</span>' +
        '</div>' +
        '<div class="v3-pd-person-list">' + stuRows + '</div>' +
        '</div>' +
        '<div class="v3-pd-card">' +
        '<div class="v3-pd-card-head">' +
        '<div class="v3-pd-card-title"><i class="fa-regular fa-file-lines v3-text-primary"></i> Mô tả & Ghi chú chi tiết</div>' +
        '</div>' +
        descHtml +
        '</div>' +
        shortcutsHtml +
        '</div>' +
        '</div>' +
        '</div>'
      );

      const $area = self.$('#projects-content-area');
      $area.html(pageHtml);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      $area.find('#btn-back-to-projects').off('click').on('click', function () {
        self.closeProjectDetailPage();
      });

      let selectedDetailWeek = null;
      $area.find('#pd-wk-pills-bar .v3-pd-wk-pill').off('click').on('click', function () {
        const wkNum = parseInt($(this).attr('data-wk'), 10);
        if (selectedDetailWeek === wkNum) {
          selectedDetailWeek = null;
          $area.find('#pd-wk-pills-bar .v3-pd-wk-pill').removeClass('is-selected');
        } else {
          selectedDetailWeek = wkNum;
          $area.find('#pd-wk-pills-bar .v3-pd-wk-pill').removeClass('is-selected');
          $(this).addClass('is-selected');
        }
        $area.find('#pd-wk-list').html(buildWeeklyItemsHtml(selectedDetailWeek));
      });

      $area.find('.v3-pd-shortcut-btn').off('click').on('click', function () {
        const targetRoute = $(this).attr('data-go');
        sessionStorage.setItem('datn_active_project_id', p.id);
        sessionStorage.setItem('datn_active_project_name', p.name || '');
        if (targetRoute && app && app.getRouter) {
          app.getRouter().navigate(targetRoute, { trigger: true });
        }
      });

      $area.find('.btn-detail-approve-sv').off('click').on('click', function () {
        self.reviewStudentRegistration($(this).attr('data-sid'), $(this).attr('data-sname'), 'approve');
      });

      $area.find('.btn-detail-reject-sv').off('click').on('click', function () {
        self.reviewStudentRegistration($(this).attr('data-sid'), $(this).attr('data-sname'), 'reject');
      });

      $area.find('#btn-detail-edit-schedule').off('click').on('click', function () {
        self.selectedIds = {};
        self.selectedIds[p.id] = true;
        self.openBatchScheduleModal();
      });

      $area.find('#btn-detail-approve').off('click').on('click', function () {
        self.approveProject(p.id, p.name);
      });

      $area.find('#btn-detail-reject').off('click').on('click', function () {
        self.rejectProject(p.id, p.name);
      });

      $area.find('#btn-detail-delete').off('click').on('click', function () {
        self.closeProjectDetailPage();
        self.deleteProject(p.id, p.name);
      });

      $area.find('#btn-detail-claim').off('click').on('click', function () {
        self.claimProject(p.id, p.name);
      });

      $area.find('#btn-detail-stu-register').off('click').on('click', function () {
        var gvhdPlain = (meta.gvhdList && meta.gvhdList.length > 0) ? meta.gvhdList[0].employee_name : (p.manager || 'GVHD');
        app.showConfirm({
          title: 'Đăng ký Đề tài Đồ án',
          message: 'Gửi yêu cầu đăng ký đề tài <strong>' + app.escapeHtml(p.name) + '</strong>? Đề tài này do GVHD <strong>' + app.escapeHtml(gvhdPlain) + '</strong> phụ trách.',
          type: 'info',
          confirmText: 'Gửi đăng ký',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/request',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({ project_id: p.id }),
              success: function (res) {
                app.showPopup({ title: 'Đã gửi yêu cầu', message: app.escapeHtml((res && res.message) || 'Đã gửi yêu cầu tới GVHD duyệt!'), type: 'success' });
                self.closeProjectDetailPage();
                self.loadData();
                if (app && app.refreshNotifications) app.refreshNotifications();
              },
              error: function (xhr) {
                var msg = (xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể gửi đăng ký đề tài.';
                app.showPopup({ title: 'Không thể đăng ký', message: app.escapeHtml(msg), type: 'error' });
              }
            });
          }
        });
      });

      $area.find('#btn-detail-stu-cancel').off('click').on('click', function () {
        app.showConfirm({
          title: 'Hủy yêu cầu đăng ký',
          message: 'Bạn có chắc chắn muốn hủy yêu cầu đăng ký đang chờ GVHD duyệt?',
          type: 'warning',
          confirmText: 'Hủy yêu cầu',
          onConfirm: function () {
            $.ajax({
              url: '/api/v1/datn/registration/cancel',
              type: 'POST',
              contentType: 'application/json',
              data: JSON.stringify({}),
              success: function () {
                app.showToast('Đã hủy yêu cầu đăng ký.');
                self.closeProjectDetailPage();
                self.loadData();
                if (app && app.refreshNotifications) app.refreshNotifications();
              }
            });
          }
        });
      });
    }
  });
});
