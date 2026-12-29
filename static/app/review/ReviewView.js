define(function (require) {
  "use strict";

  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');
  var template = require('text!./tpl/review.html');
  var ReminderModal = require('app/common/ReminderModal');

  var weekMilestoneMap = {
    1: 'GĐ 1: Khảo sát & Đề cương chi tiết',
    2: 'GĐ 1: Khảo sát & Đề cương chi tiết',
    3: 'GĐ 2: Thiết kế Kiến trúc & Cơ sở dữ liệu',
    4: 'GĐ 2: Thiết kế Kiến trúc & Cơ sở dữ liệu',
    5: 'GĐ 3: Phát triển Backend API & Nghiệp vụ',
    6: 'GĐ 3: Phát triển Backend API & Nghiệp vụ',
    7: 'GĐ 4: Phát triển Giao diện Người dùng Web Frontend',
    8: 'GĐ 4: Phát triển Giao diện Người dùng Web Frontend',
    9: 'GĐ 5: Kiểm thử Chức năng & Tối ưu Đóng gói',
    10: 'GĐ 5: Kiểm thử Chức năng & Tối ưu Đóng gói',
    11: 'GĐ 6: Viết Khóa luận & Chuẩn bị Slide Báo cáo',
    12: 'GĐ 6: Viết Khóa luận & Bảo vệ trước Hội đồng'
  };

  return Gonrin.View.extend({
    template: template,
    selectedWeek: 1,
    activeProjectId: null,
    projects: [],
    filteredProjects: [],
    reportsByProject: {},
    pendingByPid: {},
    submittedByPid: {},
    needsWorkByPid: {},
    studentFilter: 'all',
    studentSearch: '',
    showUnassigned: false,
    viewMode: 'directory',
    viewRevisionMode: 'auto',
    currentPage: 1,
    pageSize: 10,
    sortField: '',
    sortDir: '',
    colFilters: {},

    render: function () {
      var self = this;
      self.viewMode = 'directory';
      self.currentPage = 1;
      self.sortField = '';
      self.sortDir = '';
      self.colFilters = {};
      self.$el.html(self.template);
      self.bindEvents();
      self.loadData();
      return this;
    },

    remove: function () {
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      if (app && typeof app.closeAntFilterPopover === 'function') app.closeAntFilterPopover();
      return Gonrin.View.prototype.remove.apply(this, arguments);
    },

    getProjStudents: function (p) {
      if (!p) return [];
      return (p.members || []).filter(function (m) {
        return m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1);
      });
    },

    getInitials: function (name) {
      var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
      if (parts.length === 0) return 'SV';
      if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    },

    applyTermSelection: function () {
      var self = this;
      var app = window.gonrinApp ? window.gonrinApp() : window.App;
      if (app && typeof app.closeAntFilterPopover === 'function') app.closeAntFilterPopover();
      self.activeProjectId = null;
      self.viewMode = 'directory';
      self.currentPage = 1;
      self.sortField = '';
      self.sortDir = '';
      self.colFilters = {};
      sessionStorage.removeItem('datn_active_project_id');
      self.loadData();
    },

    syncViewMode: function () {
      var self = this;
      var isDetail = (self.viewMode === 'detail' && !!self.activeProjectId);
      self.$('#review-directory-view').toggleClass('v3-hidden', isDetail);
      self.$('#review-detail-view').toggleClass('v3-hidden', !isDetail);
    },

    getActiveProjectId: function () {
      return this.activeProjectId || sessionStorage.getItem('datn_active_project_id') || 'default';
    },

    getReportData: function (projectId, weekNum) {
      var pid = String(projectId || this.getActiveProjectId());
      var w = parseInt(weekNum, 10);
      if (this.reportsByProject && this.reportsByProject[pid] && this.reportsByProject[pid][w]) {
        return this.reportsByProject[pid][w];
      }
      var key = 'datn_journal_' + pid + '_week_' + w;
      var jStr = localStorage.getItem(key);
      if (jStr) {
        try { return JSON.parse(jStr); } catch (e) { }
      }
      return null;
    },

    loadData: function () {
      var self = this;
      var app = gonrinApp();
      var targetPid = sessionStorage.getItem('datn_target_project_id') || '';
      if (targetPid) {
        sessionStorage.removeItem('datn_target_project_id');
      }
      var targetWkRaw = sessionStorage.getItem('datn_target_week') || '';
      var hasExplicitWeek = false;
      var targetWk = parseInt(targetWkRaw, 10);
      if (targetWk >= 1 && targetWk <= 24) {
        self.selectedWeek = targetWk;
        hasExplicitWeek = true;
        sessionStorage.removeItem('datn_target_week');
      }

      app.loadTermSchedule(function (schedule) {
        self.termSchedule = schedule;
        if (schedule && schedule.weeks && schedule.weeks.length > 0 && self.selectedWeek > schedule.weeks.length) {
          self.selectedWeek = 1;
        }

        var projDef = $.Deferred();
        gonrinApp().fetchAllPages('/api/v1/project?results_per_page=500').done(function (res) {
          projDef.resolve((res && res.objects) || []);
        }).fail(function () { projDef.resolve([]); });

        var repDef = $.Deferred();
        $.getJSON('/api/v1/datn/weekly-reports').done(function (res) {
          self.extensionsByProject = (res && res.extensions) || {};
          self.milestonesByProject = (res && res.milestones) || {};
          self.lockWeeklyAfterDeadline = (res && typeof res.lock_weekly_after_deadline === 'boolean') ? res.lock_weekly_after_deadline : true;
          self.termLockMap = (res && res.term_locks) || {};
          self.serverNow = (res && res.server_now) || Math.floor(Date.now() / 1000);
          self.serverClockOffsetMs = self.serverNow * 1000 - Date.now();
          repDef.resolve((res && res.objects) || []);
        }).fail(function () { repDef.resolve([]); });

        $.when(projDef, repDef).done(function (projList, repList) {
          var rawProjs = projList || [];
          var scopedProjs = (app && typeof app.filterProjectsForCurrentUser === 'function')
            ? app.filterProjectsForCurrentUser(rawProjs)
            : rawProjs;

          self.reportsByProject = {};
          var pendingByPid = {};
          var submittedByPid = {};
          var needsWorkByPid = {};
          var totalPendingAll = 0;

          (repList || []).forEach(function (rep) {
            var pid = String(rep.project_id || 'default');
            var wk = parseInt(rep.week, 10);
            if (!self.reportsByProject[pid]) self.reportsByProject[pid] = {};
            if (wk >= 1) {
              self.reportsByProject[pid][wk] = rep;
              var hasBody = !!(rep.goal || rep.result || rep.issues || rep.github || rep.docs || rep.video);
              if (hasBody) {
                submittedByPid[pid] = (submittedByPid[pid] || 0) + 1;
                var ev = rep.evalStatus || 'pending';
                if (ev === 'pending') {
                  pendingByPid[pid] = (pendingByPid[pid] || 0) + 1;
                } else if (ev === 'needs_work') {
                  needsWorkByPid[pid] = (needsWorkByPid[pid] || 0) + 1;
                }
              }
              try {
                localStorage.setItem('datn_journal_' + pid + '_week_' + wk, JSON.stringify(rep));
              } catch (e) { }
            }
          });

          var activeTerm = (app && typeof app.getSelectedTerm === 'function') ? app.getSelectedTerm() : null;
          var displayProjs = scopedProjs.slice();
          if (activeTerm) {
            displayProjs = scopedProjs.filter(function (p) {
              var pidStr = String(p.id);
              return app.projectMatchesTerm(p, activeTerm) || (targetPid && pidStr === String(targetPid));
            });
          }

          displayProjs.sort(function (a, b) {
            var pa = pendingByPid[String(a.id)] || 0;
            var pb = pendingByPid[String(b.id)] || 0;
            if (pb !== pa) return pb - pa;
            var sa = submittedByPid[String(a.id)] || 0;
            var sb = submittedByPid[String(b.id)] || 0;
            if (sb !== sa) return sb - sa;
            var ma = self.getProjStudents(a).length;
            var mb = self.getProjStudents(b).length;
            if (mb !== ma) return mb - ma;
            return String(a.code || a.name || '').localeCompare(String(b.code || b.name || ''), 'vi', { numeric: true });
          });

          self.projects = displayProjs;
          self.pendingByPid = pendingByPid;
          self.submittedByPid = submittedByPid;
          self.needsWorkByPid = needsWorkByPid;

          var assignedProjs = [];
          var unassignedProjs = [];
          displayProjs.forEach(function (p) {
            var pidStr = String(p.id);
            totalPendingAll += (pendingByPid[pidStr] || 0);
            if (self.getProjStudents(p).length > 0 || (submittedByPid[pidStr] || 0) > 0) {
              assignedProjs.push(p);
            } else {
              unassignedProjs.push(p);
            }
          });

          if (totalPendingAll > 0) {
            self.$('#review-pending-total-badge').text(totalPendingAll + ' báo cáo chờ duyệt').removeClass('v3-hidden');
          } else {
            self.$('#review-pending-total-badge').addClass('v3-hidden');
          }

          self.updateFilterCounts();

          if (displayProjs.length === 0) {
            self.activeProjectId = null;
            self.viewMode = 'directory';
            sessionStorage.removeItem('datn_active_project_id');
            self.$('#review-project-badge').text('ĐATN');
          } else {
            var matched = null;
            if (targetPid) {
              matched = displayProjs.find(function (p) { return String(p.id) === String(targetPid); }) || null;
              if (matched) {
                self.studentFilter = 'all';
              }
            }
            if (matched) {
              self.viewMode = 'detail';
              self.activeProjectId = String(matched.id);
            } else {
              var fallbackProj = displayProjs.find(function (p) { return (pendingByPid[String(p.id)] || 0) > 0; }) ||
                assignedProjs[0] ||
                displayProjs[0];
              if (self.viewMode !== 'detail') {
                self.viewMode = 'directory';
              }
              var curMatch = self.activeProjectId
                ? displayProjs.find(function (p) { return String(p.id) === String(self.activeProjectId); })
                : null;
              self.activeProjectId = curMatch ? String(curMatch.id) : (fallbackProj ? String(fallbackProj.id) : null);
            }
            if (self.activeProjectId) {
              var activeProjObj = displayProjs.find(function (p) { return String(p.id) === String(self.activeProjectId); });
              sessionStorage.setItem('datn_active_project_id', self.activeProjectId);
              self.$('#review-project-badge').text((activeProjObj && activeProjObj.code) || 'ĐATN');
              if (!hasExplicitWeek) {
                self.pickBestWeekForProject(self.activeProjectId);
              }
            }
          }

          self.syncViewMode();
          self.renderStudentsList();
          self.renderActiveStudentStrip();
          self.renderWeeksList();
          self.renderWeekDetail();
        });
      });
    },

    pickBestWeekForProject: function (projectId) {
      var self = this;
      var pid = String(projectId || self.getActiveProjectId());
      var map = (self.reportsByProject && self.reportsByProject[pid]) || {};
      var wks = Object.keys(map).map(function (k) { return parseInt(k, 10); }).filter(Boolean).sort(function (a, b) { return a - b; });
      if (wks.length === 0) return;
      var cur = map[self.selectedWeek];
      if (cur && (cur.goal || cur.result || cur.issues || cur.github || cur.docs)) return;
      var firstPending = wks.find(function (w) {
        var r = map[w];
        return r && (r.goal || r.result || r.issues || r.github || r.docs) && (r.evalStatus || 'pending') === 'pending';
      });
      var firstSub = wks.find(function (w) {
        var r = map[w];
        return r && (r.goal || r.result || r.issues || r.github || r.docs);
      });
      if (firstPending) self.selectedWeek = firstPending;
      else if (firstSub) self.selectedWeek = firstSub;
    },

    parseTsMs: function (val) {
      if (!val) return null;
      var s = String(val).trim();
      if (!s) return null;
      if (/^\d+(\.\d+)?$/.test(s)) {
        var n = Number(s);
        return n > 1e12 ? n : (n * 1000);
      }
      var d = new Date(s);
      var ms = d.getTime();
      return isNaN(ms) ? null : ms;
    },

    getProjectScheduleWeeks: function (p) {
      var self = this;
      var app = gonrinApp();
      var activeTerm = (app && typeof app.getSelectedTerm === 'function') ? app.getSelectedTerm() : null;
      if (activeTerm && activeTerm.start_date && activeTerm.end_date && typeof app.computeTermWeeks === 'function') {
        var tw = app.computeTermWeeks(activeTerm.start_date, activeTerm.end_date);
        if (tw && tw.length) return tw;
      }
      if (p && p.start_date && p.end_date && typeof app.computeTermWeeks === 'function') {
        var toIso = function (v) {
          if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
          var ms = self.parseTsMs(v);
          if (!ms) return '';
          var dt = new Date(ms);
          var pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
          return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
        };
        var sIso = toIso(p.start_date);
        var eIso = toIso(p.end_date);
        if (sIso && eIso) {
          var pw = app.computeTermWeeks(sIso, eIso);
          if (pw && pw.length) return pw;
        }
      }
      return (self.termSchedule && self.termSchedule.weeks) || [];
    },

    getProjectMetrics: function (p) {
      var self = this;
      var pidStr = String(p.id);
      var map = (self.reportsByProject && self.reportsByProject[pidStr]) || {};
      var weeks = self.getProjectScheduleWeeks(p);
      var totalWeeks = weeks.length || 12;
      const nowMs = self.getReviewNowMs();
      var lateWeeks = [];
      var overdueWeeks = [];
      var missingEvidenceWeeks = [];
      var currentWeekInfo = null;
      var latestSubWeek = 0;
      var latestSubMs = 0;

      for (var i = 0; i < weeks.length; i++) {
        var wk = weeks[i];
        if (wk.isCurrent) currentWeekInfo = wk;
        var rep = map[wk.week];
        var hasBody = !!(rep && (rep.goal || rep.result || rep.issues || rep.github || rep.docs || rep.video));
        const extension = self.getWeekExtension(pidStr, wk.week);
        const deadlineMs = Math.max(self.parseWeekDeadlineTs(wk.end_date),
          Number(extension && extension.extended_until) || 0) * 1000;
        if (hasBody) {
          var subMs = self.parseTsMs(rep.submittedAt || rep.submitted_at || rep.updatedAt);
          if (wk.week >= latestSubWeek) {
            latestSubWeek = wk.week;
            if (subMs) latestSubMs = subMs;
          }
          if (deadlineMs && subMs && subMs > deadlineMs) {
            lateWeeks.push(wk.week);
          }
          if (gonrinApp().getWeeklyEvidenceError(rep)) {
            missingEvidenceWeeks.push(wk.week);
          }
        } else if (deadlineMs && !isNaN(deadlineMs) && nowMs > deadlineMs) {
          overdueWeeks.push(wk.week);
        }
      }

      var subCnt = self.submittedByPid[pidStr] || 0;
      var pendCnt = self.pendingByPid[pidStr] || 0;
      var nwCnt = self.needsWorkByPid[pidStr] || 0;
      var approvedCnt = 0;
      Object.keys(map).forEach(function (k) {
        var r = map[k];
        if (r && (r.goal || r.result || r.issues || r.github || r.docs || r.video) && (r.evalStatus === 'passed' || r.evalStatus === 'excellent')) {
          approvedCnt += 1;
        }
      });

      var trafficLight = 'gray';
      const gates = (self.milestonesByProject || {})[pidStr] || [];
      const overdueGates = gates.filter(g => Number(g.deadline_ts) > 0 && nowMs > Number(g.deadline_ts) * 1000
        && (g.status === 'not_submitted' || g.status === 'needs_revision'));
      const pendingGates = gates.filter(g => g.status === 'pending' || g.status === 'needs_revision');
      if (overdueWeeks.length > 0 || overdueGates.length > 0) trafficLight = 'red';
      else if (lateWeeks.length > 0 || nwCnt > 0 || missingEvidenceWeeks.length > 0 || pendingGates.length > 0) trafficLight = 'yellow';
      else if (subCnt > 0) trafficLight = 'green';

      return {
        totalWeeks: totalWeeks,
        subCnt: subCnt,
        pendCnt: pendCnt,
        nwCnt: nwCnt,
        approvedCnt: approvedCnt,
        pct: Math.min(100, Math.round((approvedCnt / Math.max(1, totalWeeks)) * 100)),
        subPct: Math.min(100, Math.round((subCnt / Math.max(1, totalWeeks)) * 100)),
        lateWeeks: lateWeeks,
        overdueWeeks: overdueWeeks,
        overdueGates: overdueGates,
        pendingGates: pendingGates,
        missingEvidenceWeeks: missingEvidenceWeeks,
        trafficLight: trafficLight,
        isLateOrOverdue: lateWeeks.length > 0 || overdueWeeks.length > 0 || overdueGates.length > 0,
        currentWeekInfo: currentWeekInfo,
        latestSubWeek: latestSubWeek,
        latestSubMs: latestSubMs
      };
    },

    updateFilterCounts: function () {
      var self = this;
      var base = (self.projects || []).filter(function (p) {
        var pidStr = String(p.id);
        return self.getProjStudents(p).length > 0 || (self.submittedByPid[pidStr] || 0) > 0;
      });
      var pendCnt = base.filter(function (p) { return (self.pendingByPid[String(p.id)] || 0) > 0; }).length;
      var subCnt = base.filter(function (p) { return (self.submittedByPid[String(p.id)] || 0) > 0; }).length;
      var lateCnt = base.filter(function (p) { return self.getProjectMetrics(p).isLateOrOverdue; }).length;
      var redCnt = base.filter(function (p) { return self.getProjectMetrics(p).trafficLight === 'red'; }).length;
      var yellowCnt = base.filter(function (p) { return self.getProjectMetrics(p).trafficLight === 'yellow'; }).length;
      var greenCnt = base.filter(function (p) { return self.getProjectMetrics(p).trafficLight === 'green'; }).length;
      var $sel = self.$('#review-status-filter');
      if ($sel.length) {
        $sel.find('option[value="all"]').text('Tất cả (' + base.length + ')');
        $sel.find('option[value="pending"]').text('Chờ duyệt (' + pendCnt + ')');
        $sel.find('option[value="submitted"]').text('Đã nộp (' + subCnt + ')');
        $sel.find('option[value="late"]').text('Nộp muộn / Quá hạn (' + lateCnt + ')');
        $sel.find('option[value="red"]').text('🔴 Đỏ • Quá hạn (' + redCnt + ')');
        $sel.find('option[value="yellow"]').text('🟡 Vàng • Trễ nhẹ / Thiếu link (' + yellowCnt + ')');
        $sel.find('option[value="green"]').text('🟢 Xanh • Đủ minh chứng (' + greenCnt + ')');
        $sel.val(self.studentFilter || 'all');
        if ($sel[0] && typeof $sel[0]._v3SyncDropdown === 'function') {
          $sel[0]._v3SyncDropdown();
        }
      }
    },

    renderStudentsList: function () {
      var self = this;
      var app = gonrinApp();
      var $list = self.$('#review-students-list');
      if (!$list.length) return;

      if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
      var base = (self.projects || []).filter(function (p) {
        var pidStr = String(p.id);
        return self.getProjStudents(p).length > 0 || (self.submittedByPid[pidStr] || 0) > 0;
      });
      var countsByColor = { red: 0, yellow: 0, green: 0, gray: 0 };
      var countsByEval = { pending: 0, needs_work: 0, approved: 0, none: 0 };
      var getEvalKey = function (met) {
        if (met.pendCnt > 0) return 'pending';
        if (met.nwCnt > 0) return 'needs_work';
        if (met.subCnt > 0) return 'approved';
        return 'none';
      };
      base.forEach(function (p) {
        var met = self.getProjectMetrics(p);
        var tl = met.trafficLight || 'gray';
        countsByColor[tl] = (countsByColor[tl] || 0) + 1;
        var ek = getEvalKey(met);
        countsByEval[ek] = (countsByEval[ek] || 0) + 1;
      });

      var colTraffic = Array.isArray(self.colFilters.traffic) ? self.colFilters.traffic : [];
      var activeColors = colTraffic.length > 0
        ? colTraffic.slice()
        : ((['red', 'yellow', 'green'].indexOf(self.studentFilter) !== -1) ? [self.studentFilter] : []);
      var colGvhd = Array.isArray(self.colFilters.gvhd) ? self.colFilters.gvhd : [];
      var colEval = Array.isArray(self.colFilters.eval) ? self.colFilters.eval : [];
      var qStudent = String(self.colFilters.student_search || '').trim().toLowerCase();
      var hasAnyFilter = !!qStudent || activeColors.length > 0 || colGvhd.length > 0 || colEval.length > 0 || (self.studentFilter && self.studentFilter !== 'all');

      var filtered = base.filter(function (p) {
        var pidStr = String(p.id);
        var subCnt = self.submittedByPid[pidStr] || 0;
        var pendCnt = self.pendingByPid[pidStr] || 0;
        var met = self.getProjectMetrics(p);
        if (self.studentFilter === 'pending' && pendCnt === 0) return false;
        if (self.studentFilter === 'submitted' && subCnt === 0) return false;
        if (self.studentFilter === 'late' && !met.isLateOrOverdue) return false;
        if (activeColors.length > 0 && activeColors.indexOf(met.trafficLight) === -1) return false;
        if (colGvhd.length > 0) {
          var mgr = String(p.manager || '').trim() || 'Chưa chỉ định';
          if (colGvhd.indexOf(mgr) === -1) return false;
        }
        if (colEval.length > 0 && colEval.indexOf(getEvalKey(met)) === -1) return false;
        if (qStudent) {
          var stus = self.getProjStudents(p);
          var hitStu = stus.some(function (s) {
            return (s.employee_name && s.employee_name.toLowerCase().indexOf(qStudent) !== -1) ||
              (s.employee_no && s.employee_no.toLowerCase().indexOf(qStudent) !== -1);
          });
          if (!hitStu) return false;
        }
        return true;
      });

      if (self.sortField && (self.sortDir === 'asc' || self.sortDir === 'desc')) {
        filtered = app.sortItems(filtered, self.sortField, self.sortDir, function (p, key) {
          var met = self.getProjectMetrics(p);
          if (key === 'student') {
            var stus = self.getProjStudents(p);
            var nm = stus.length ? stus[0].employee_name : '';
            return app.viNameSortKey(nm);
          }
          if (key === 'project') return (p.code || '') + ' ' + (p.name || '');
          if (key === 'week') return met.currentWeekInfo ? met.currentWeekInfo.week : (met.latestSubWeek || 0);
          if (key === 'traffic') {
            var rankMap = { red: 0, yellow: 1, green: 2, gray: 3 };
            return rankMap[met.trafficLight] !== undefined ? rankMap[met.trafficLight] : 9;
          }
          if (key === 'progress') return met.pct;
          if (key === 'eval') {
            var eOrder = { pending: 1, needs_work: 2, approved: 3, none: 4 };
            return eOrder[getEvalKey(met)] || 9;
          }
          return '';
        });
      }

      self.filteredProjects = filtered;

      var pg = filtered.length > 0
        ? app.paginateList(filtered, self.currentPage || 1, self.pageSize || 10)
        : { items: [], total: 0, page: 1, pageSize: self.pageSize || 10, totalPages: 1, startIdx: 0 };
      self.currentPage = pg.page;

      var isAdmin = !!(app && app.isAdmin && app.isAdmin());
      var pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      var fmtTime = function (ms) {
        if (!ms) return '';
        var d = new Date(ms);
        if (isNaN(d.getTime())) return '';
        return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' • ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
      };

      var rowsHtml = '';
      if (filtered.length === 0) {
        rowsHtml = (
          '<tr class="v3-table-empty-row">' +
          '<td colspan="8">' +
          '<div class="v3-review-table-empty">' +
          '<i class="fa-solid fa-user-slash"></i>' +
          '<div class="empty-title">Không có sinh viên</div>' +
          '</div>' +
          '</td>' +
          '</tr>'
        );
      } else {
        rowsHtml = (pg.items || []).map(function (p, idx) {
        var pidStr = String(p.id);
        var isActive = (pidStr === String(self.activeProjectId));
        var stus = self.getProjStudents(p);
        var stuNames = stus.map(function (m) { return m.employee_name; }).filter(Boolean);
        var stuNos = stus.map(function (m) { return m.employee_no; }).filter(Boolean);
        var primaryName = stuNames.length ? stuNames.join(', ') : 'Chưa gán sinh viên';
        var initials = stuNames.length ? self.getInitials(stuNames[0]) : 'ĐT';
        var met = self.getProjectMetrics(p);

        var weekColHtml = '';
        if (met.currentWeekInfo) {
          weekColHtml =
            '<div class="v3-review-tbl-wk">Tuần ' + met.currentWeekInfo.week + ' / ' + met.totalWeeks + '</div>' +
            (met.currentWeekInfo.short_label ? ('<div class="v3-review-tbl-sub">' + app.escapeHtml(met.currentWeekInfo.short_label) + '</div>') : '');
        } else if (met.latestSubWeek > 0) {
          weekColHtml =
            '<div class="v3-review-tbl-wk">Tuần ' + met.latestSubWeek + ' / ' + met.totalWeeks + '</div>' +
            '<div class="v3-review-tbl-sub">Mới nộp gần nhất</div>';
        } else {
          weekColHtml = '<div class="v3-review-tbl-sub">Chưa nộp tuần nào</div>';
        }

        var deadlineBadge = '';
        if (met.trafficLight === 'red') {
          const reasons = [];
          if (met.overdueWeeks.length) reasons.push('Quá hạn ' + met.overdueWeeks.length + ' tuần');
          if (met.overdueGates.length) reasons.push('Trễ mốc ' + met.overdueGates.map(g => g.code).join(', '));
          const ovTxt = reasons.join(' • ');
          deadlineBadge = '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-circle"></i> ' + app.escapeHtml(ovTxt) + '</span>';
        } else if (met.trafficLight === 'yellow') {
          var yParts = [];
          if (met.lateWeeks.length > 0) yParts.push('Muộn ' + met.lateWeeks.length + 't');
          if (met.nwCnt > 0) yParts.push(met.nwCnt + ' cần sửa');
          if (met.missingEvidenceWeeks.length > 0) yParts.push('Thiếu minh chứng T' + met.missingEvidenceWeeks[0]);
          if (met.pendingGates.length) yParts.push(met.pendingGates.map(g => g.code + (g.status === 'pending' ? ' chờ duyệt' : ' cần bổ sung')).join(', '));
          deadlineBadge = '<span class="v3-badge v3-badge-warning"><i class="fa-solid fa-circle"></i> ' + app.escapeHtml(yParts.join(' • ') || 'Lưu ý') + '</span>';
        } else if (met.trafficLight === 'green') {
          deadlineBadge = '<span class="v3-badge v3-badge-success"><i class="fa-solid fa-circle"></i> Đủ minh chứng</span>';
        } else {
          deadlineBadge = '<span class="v3-badge v3-badge-gray">Chưa tới hạn</span>';
        }
        var lastSubLine = met.latestSubMs ? ('<div class="v3-review-tbl-sub">Nộp T' + met.latestSubWeek + ': ' + app.escapeHtml(fmtTime(met.latestSubMs)) + '</div>') : '';

        var statusPill = '';
        if (met.pendCnt > 0) {
          statusPill = '<span class="v3-badge v3-badge-orange">' + met.pendCnt + ' chờ duyệt</span>';
        } else if (met.nwCnt > 0) {
          statusPill = '<span class="v3-badge v3-badge-warning">' + met.nwCnt + ' cần sửa</span>';
        } else if (met.subCnt > 0) {
          statusPill = '<span class="v3-badge v3-badge-green">✓ Đã duyệt (' + met.approvedCnt + ')</span>';
        } else {
          statusPill = '<span class="v3-badge v3-badge-gray">Chưa nộp</span>';
        }

        return (
          '<tr class="v3-review-tbl-row' + (isActive ? ' is-selected' : '') + (met.pendCnt > 0 ? ' has-pending' : '') + '" data-project-id="' + app.escapeHtml(pidStr) + '">' +
          '<td class="v3-review-col-idx">' + (pg.startIdx + idx + 1) + '</td>' +
          '<td>' +
          '<div class="v3-review-stu-top">' +
          '<div class="v3-review-stu-avatar">' + app.escapeHtml(initials) + '</div>' +
          '<div class="v3-review-stu-meta">' +
          '<div class="v3-review-stu-name">' + app.escapeHtml(primaryName) + '</div>' +
          (stuNos.length ? ('<div class="v3-review-stu-code">MSSV: ' + app.escapeHtml(stuNos.join(', ')) + '</div>') : '') +
          '</div>' +
          '</div>' +
          '</td>' +
          '<td>' +
          '<div class="v3-review-tbl-proj">' +
          '<span class="v3-badge v3-badge-code">' + app.escapeHtml(p.code || 'ĐATN') + '</span>' +
          '<span class="v3-review-tbl-proj-name" title="' + app.escapeHtml(p.name || '') + '">' + app.escapeHtml(p.name || 'Chưa đặt tên đề tài') + '</span>' +
          '</div>' +
          (isAdmin && p.manager ? ('<div class="v3-review-tbl-sub"><i class="fa-solid fa-chalkboard-user"></i> GVHD: ' + app.escapeHtml(p.manager) + '</div>') : '') +
          '</td>' +
          '<td>' + weekColHtml + '</td>' +
          '<td><div class="v3-review-tbl-deadline">' + deadlineBadge + lastSubLine + '</div></td>' +
          '<td>' +
          '<div class="v3-review-tbl-prog">' +
          '<div class="v3-review-tbl-prog-top"><span>' + met.approvedCnt + '/' + met.totalWeeks + ' tuần đạt</span><strong>' + met.pct + '%</strong></div>' +
          '<div class="v3-review-tbl-bar"><span style="width:' + met.pct + '%"></span></div>' +
          '<div class="v3-review-tbl-sub">Đã nộp: ' + met.subCnt + '/' + met.totalWeeks + ' tuần</div>' +
          '</div>' +
          '</td>' +
          '<td>' + statusPill + '</td>' +
          '<td class="v3-review-col-act">' +
          '<button type="button" class="v3-btn v3-btn-eye v3-review-row-open" data-project-id="' + app.escapeHtml(pidStr) + '" title="Xem báo cáo tuần" aria-label="Xem báo cáo tuần"><i class="fa-regular fa-eye"></i></button>' +
          '</td>' +
          '</tr>'
        );
      }).join('');
      }

      var trafficOpts = [
        { value: 'red', label: 'Đỏ • Quá hạn', dotCls: 'is-red', count: countsByColor.red || 0 },
        { value: 'yellow', label: 'Vàng • Muộn / Thiếu link', dotCls: 'is-yellow', count: countsByColor.yellow || 0 },
        { value: 'green', label: 'Xanh • Đủ minh chứng', dotCls: 'is-green', count: countsByColor.green || 0 },
        { value: 'gray', label: 'Chưa tới hạn', dotCls: 'is-gray', count: countsByColor.gray || 0 }
      ];
      var evalOpts = [
        { value: 'pending', label: 'Chờ duyệt', count: countsByEval.pending || 0 },
        { value: 'needs_work', label: 'Cần sửa', count: countsByEval.needs_work || 0 },
        { value: 'approved', label: 'Đã duyệt', count: countsByEval.approved || 0 },
        { value: 'none', label: 'Chưa nộp', count: countsByEval.none || 0 }
      ];
      var gvhdOpts = isAdmin
        ? app.buildDistinctFilterOptions(base, function (p) { return p.manager || ''; }, 'Chưa chỉ định')
        : [];

      $list.html(
        '<div class="v3-table-wrap">' +
        '<table class="v3-table v3-review-dir-table">' +
        '<thead>' +
        '<tr>' +
        '<th>#</th>' +
        app.renderAntTh({
          label: 'Sinh viên',
          sortKey: 'student',
          activeField: self.sortField,
          activeDir: self.sortDir,
          filterKey: 'student_search',
          filterType: 'search',
          filterPlaceholder: 'Tìm tên hoặc MSSV sinh viên...',
          activeSearch: self.colFilters.student_search || ''
        }) +
        app.renderAntTh({
          label: 'Dự án / Đề tài',
          sortKey: 'project',
          activeField: self.sortField,
          activeDir: self.sortDir,
          filterKey: isAdmin ? 'gvhd' : '',
          filterOptions: gvhdOpts,
          activeFilters: colGvhd
        }) +
        app.renderAntTh({ label: 'Tuần hiện tại', sortKey: 'week', activeField: self.sortField, activeDir: self.sortDir }) +
        app.renderAntTh({
          label: 'Hạn nộp',
          sortKey: 'traffic',
          activeField: self.sortField,
          activeDir: self.sortDir,
          filterKey: 'traffic',
          filterOptions: trafficOpts,
          activeFilters: activeColors
        }) +
        app.renderAntTh({ label: 'Tiến độ', sortKey: 'progress', activeField: self.sortField, activeDir: self.sortDir }) +
        app.renderAntTh({
          label: 'Trạng thái',
          sortKey: 'eval',
          activeField: self.sortField,
          activeDir: self.sortDir,
          filterKey: 'eval',
          filterOptions: evalOpts,
          activeFilters: colEval
        }) +
        '<th>Thao tác</th>' +
        '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
        '</div>' +
        '<div id="review-pagination-footer"></div>'
      );

      app.bindAntTable($list, {
        state: self,
        sortFieldKey: 'sortField',
        sortDirKey: 'sortDir',
        filtersKey: 'colFilters',
        pageKey: 'currentPage',
        onChange: function (meta) {
          if (meta && meta.type === 'filter' && meta.key === 'traffic') {
            var picked = Array.isArray(meta.values) ? meta.values : [];
            if (picked.length === 1 && (picked[0] === 'red' || picked[0] === 'yellow' || picked[0] === 'green')) {
              self.studentFilter = picked[0];
            } else {
              self.studentFilter = 'all';
            }
            self.syncTrafficToolbarDropdown();
          }
          self.renderStudentsList();
        }
      });

      if (pg.total > 0) {
        app.renderPaginationFooter($list.find('#review-pagination-footer'), {
          total: pg.total,
          page: pg.page,
          pageSize: pg.pageSize,
          totalPages: pg.totalPages,
          itemLabel: 'sinh viên',
          onPageChange: function (nextPage) {
            self.currentPage = nextPage;
            self.renderStudentsList();
          },
          onPageSizeChange: function (nextSize) {
            self.pageSize = nextSize;
            self.currentPage = 1;
            self.renderStudentsList();
          }
        });
      } else {
        $list.find('#review-pagination-footer').empty();
      }

      var lateItems = [];
      (self.filteredProjects || []).forEach(function (p) {
        var m = self.getProjectMetrics(p);
        var repMap = self.reportsByProject[String(p.id)] || {};
        var nwWks = Object.keys(repMap).filter(function (k) {
          return repMap[k] && repMap[k].evalStatus === 'needs_work';
        }).map(function (k) { return parseInt(k, 10); });
        if (m.overdueWeeks.length > 0 || m.overdueGates.length > 0 || nwWks.length > 0) {
          var stus = self.getProjStudents(p);
          lateItems.push({
            project_id: String(p.id),
            code: p.code || 'ĐATN',
            name: p.name || '',
            students: stus.length ? stus.map(function (s) { return s.employee_name || 'SV'; }).join(', ') : 'Sinh viên',
            overdue_weeks: m.overdueWeeks || [],
            overdue_gates: m.overdueGates.map(g => g.code),
            needs_work_weeks: nwWks
          });
        }
      });
      self._reviewLateItems = lateItems;
      var $remBtn = self.$('#btn-review-remind-late');
      if (lateItems.length > 0) {
        $remBtn.removeClass('v3-hidden').html('<i class="fa-solid fa-bell v3-text-danger"></i> Nhắc SV trễ hạn (' + lateItems.length + ')');
      } else {
        $remBtn.addClass('v3-hidden');
      }
    },

    renderActiveStudentStrip: function () {
      var self = this;
      var app = gonrinApp();
      var $strip = self.$('#review-active-student-strip');
      var $stats = self.$('#review-active-student-stats');
      if (!$strip.length) return;
      var proj = (self.projects || []).find(function (p) { return String(p.id) === String(self.activeProjectId); });
      if (!proj) {
        $strip.empty();
        if ($stats.length) $stats.empty();
        return;
      }
      var stus = self.getProjStudents(proj);
      var stuLabel = stus.length
        ? stus.map(function (m) {
          return m.employee_name + (m.employee_no ? (' (' + m.employee_no + ')') : '');
        }).join(', ')
        : 'Chưa gán sinh viên';
      var initials = stus.length ? self.getInitials(stus[0].employee_name) : 'ĐT';
      var totalWeeks = (self.termSchedule && self.termSchedule.weeks && self.termSchedule.weeks.length) || 12;
      var pidStr = String(proj.id);
      var subCnt = self.submittedByPid[pidStr] || 0;
      var pendCnt = self.pendingByPid[pidStr] || 0;
      const repMap = self.reportsByProject[pidStr] || {};
      var approvedCnt = 0;
      Object.keys(repMap).forEach(function (k) {
        var r = repMap[k];
        if (r && (r.goal || r.result || r.issues || r.github || r.docs) && (r.evalStatus === 'passed' || r.evalStatus === 'excellent')) {
          approvedCnt += 1;
        }
      });

      $strip.html(
        '<div class="v3-review-stu-avatar">' + app.escapeHtml(initials) + '</div>' +
        '<div class="v3-review-strip-text">' +
        '<div class="v3-review-strip-stu">' + app.escapeHtml(stuLabel) + '</div>' +
        '<div class="v3-review-strip-proj"><strong>' + app.escapeHtml(proj.code || 'ĐATN') + '</strong> • ' + app.escapeHtml(proj.name || '') + '</div>' +
        '</div>'
      );

      if ($stats.length) {
        $stats.html(
          '<span class="v3-badge v3-badge-green">Đạt ' + approvedCnt + '/' + totalWeeks + ' tuần</span>' +
          '<span class="v3-badge v3-badge-blue">Đã nộp ' + subCnt + '/' + totalWeeks + '</span>' +
          (pendCnt > 0 ? ('<span class="v3-badge v3-badge-orange">' + pendCnt + ' chờ duyệt</span>') : '')
        );
      }

      var list = self.filteredProjects && self.filteredProjects.length ? self.filteredProjects : (self.projects || []);
      var idx = list.findIndex(function (p) { return String(p.id) === pidStr; });
      self.$('#btn-review-prev-stu').prop('disabled', idx <= 0);
      self.$('#btn-review-next-stu').prop('disabled', idx < 0 || idx >= list.length - 1);
    },

    openStudentDetail: function (pid) {
      var self = this;
      if (!pid) return;
      self.activeProjectId = String(pid);
      self.viewMode = 'detail';
      sessionStorage.setItem('datn_active_project_id', self.activeProjectId);
      var matched = (self.projects || []).find(function (p) { return String(p.id) === self.activeProjectId; });
      self.$('#review-project-badge').text((matched && matched.code) || 'ĐATN');
      self.selectedWeek = 1;
      self.viewRevisionMode = 'auto';
      self.pickBestWeekForProject(self.activeProjectId);
      self.syncViewMode();
      self.renderStudentsList();
      self.renderActiveStudentStrip();
      self.renderWeeksList();
      self.renderWeekDetail();
    },

    syncTrafficToolbarDropdown: function () {
      var self = this;
      var $sel = self.$('#review-status-filter');
      if (!$sel.length) return;
      $sel.val(self.studentFilter || 'all');
      if ($sel[0] && typeof $sel[0]._v3SyncDropdown === 'function') {
        $sel[0]._v3SyncDropdown();
      }
    },

    bindEvents: function () {
      var self = this;

      self.$('#review-status-filter').off('change').on('change', function () {
        var val = $(this).val() || 'all';
        self.studentFilter = val;
        if (!self.colFilters || typeof self.colFilters !== 'object') self.colFilters = {};
        if (val === 'red' || val === 'yellow' || val === 'green') {
          self.colFilters.traffic = [val];
        } else {
          self.colFilters.traffic = [];
        }
        self.currentPage = 1;
        self.renderStudentsList();
      });

      self.$('#review-students-list').off('click', '#btn-review-clear-filters').on('click', '#btn-review-clear-filters', function (e) {
        e.stopPropagation();
        self.colFilters = {};
        self.sortField = '';
        self.sortDir = '';
        self.studentFilter = 'all';
        self.currentPage = 1;
        self.syncTrafficToolbarDropdown();
        self.renderStudentsList();
      });

      self.$('#btn-review-export-excel').off('click').on('click', function () {
        const app = gonrinApp();
        const termId = (app && typeof app.getSelectedTermId === 'function') ? app.getSelectedTermId() : '';
        const params = ['review=1'];
        if (termId) params.push('term_id=' + encodeURIComponent(termId));
        if (self.studentFilter && self.studentFilter !== 'all') {
          params.push('status_filter=' + encodeURIComponent(self.studentFilter));
        }
        const colors = self.colFilters && self.colFilters.traffic;
        if (Array.isArray(colors) && colors.length) {
          params.push('traffic_filter=' + encodeURIComponent(colors.join(',')));
        }
        window.location.href = '/api/v1/datn/export-progress' + (params.length ? ('?' + params.join('&')) : '');
      });

      self.$('#btn-review-remind-late').off('click').on('click', function () {
        var app = gonrinApp();
        var term = (app && typeof app.getSelectedTerm === 'function') ? app.getSelectedTerm() : null;
        var termLbl = term ? ((term.cohort ? (term.cohort + ' • ') : '') + (term.batch || '')) : '';
        ReminderModal.open({
          items: self._reviewLateItems || [],
          termId: (term && term.id) ? String(term.id) : '',
          termLabel: termLbl,
          onSuccess: function () {
            self.loadData();
          }
        });
      });

      self.$('#review-students-list').off('click', '.v3-review-tbl-row, .v3-review-row-open').on('click', '.v3-review-tbl-row, .v3-review-row-open', function (e) {
        e.stopPropagation();
        var pid = $(this).attr('data-project-id') || $(this).closest('.v3-review-tbl-row').attr('data-project-id');
        self.openStudentDetail(pid);
      });

      self.$('#btn-review-back-students').off('click').on('click', function () {
        self.viewMode = 'directory';
        self.syncViewMode();
        self.renderStudentsList();
      });

      self.$('#btn-review-prev-stu').off('click').on('click', function () {
        var list = self.filteredProjects && self.filteredProjects.length ? self.filteredProjects : (self.projects || []);
        var idx = list.findIndex(function (p) { return String(p.id) === String(self.activeProjectId); });
        if (idx > 0) self.openStudentDetail(String(list[idx - 1].id));
      });

      self.$('#btn-review-next-stu').off('click').on('click', function () {
        var list = self.filteredProjects && self.filteredProjects.length ? self.filteredProjects : (self.projects || []);
        var idx = list.findIndex(function (p) { return String(p.id) === String(self.activeProjectId); });
        if (idx >= 0 && idx < list.length - 1) self.openStudentDetail(String(list[idx + 1].id));
      });

      self.$('#btn-approve-report').off('click').on('click', function () {
        self.submitReview('passed', 'Đã phê duyệt Đạt yêu cầu cho Tuần ' + self.selectedWeek + ' & gửi thông báo cho sinh viên!');
      });

      self.$('#btn-approve-excellent').off('click').on('click', function () {
        self.submitReview('excellent', 'Đã đánh giá Xuất sắc cho Tuần ' + self.selectedWeek + ' & gửi thông báo cho sinh viên!');
      });

      self.$('#btn-request-revise').off('click').on('click', function () {
        self.submitReview('needs_work', 'Đã gửi yêu cầu bổ sung Tuần ' + self.selectedWeek + ' đến sinh viên!');
      });

      self.$('#btn-toggle-extend-panel').off('click').on('click', function () {
        self.$('#review-extend-panel').toggleClass('v3-hidden');
      });

      self.$('#btn-cancel-week-extension').off('click').on('click', function () {
        self.$('#review-extend-panel').addClass('v3-hidden');
      });

      self.$('#btn-save-week-extension').off('click').on('click', function () {
        self.saveWeekExtension(false);
      });

      self.$('#btn-revoke-week-extension').off('click').on('click', function () {
        self.saveWeekExtension(true);
      });
    },

    getReviewNowMs: function () {
      return Date.now() + (this.serverClockOffsetMs || 0);
    },

    getWeekExtension: function (projectId, weekNum) {
      const pid = String(projectId || this.getActiveProjectId());
      const wk = String(parseInt(weekNum, 10));
      if (this.extensionsByProject && this.extensionsByProject[pid] && this.extensionsByProject[pid][wk]) {
        return this.extensionsByProject[pid][wk];
      }
      const rep = this.getReportData(pid, weekNum);
      return (rep && rep.extension) || null;
    },

    parseWeekDeadlineTs: function (endDateIso) {
      if (!endDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(String(endDateIso))) return 0;
      const parts = String(endDateIso).split('-').map(function (v) { return parseInt(v, 10); });
      return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2], 16, 59, 59) / 1000);
    },

    formatTsVi: function (ts) {
      if (!ts) return '';
      const d = new Date(Number(ts) * 1000);
      const vnMs = d.getTime() + (7 * 3600 * 1000);
      const v = new Date(vnMs);
      const pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      return pad(v.getUTCHours()) + ':' + pad(v.getUTCMinutes()) + ' ' + pad(v.getUTCDate()) + '/' + pad(v.getUTCMonth() + 1) + '/' + v.getUTCFullYear();
    },

    renderExtensionBar: function (projectId, weekNum, wkInfo, schedule) {
      const self = this;
      const app = gonrinApp();
      const esc = function (s) { return app.escapeHtml ? app.escapeHtml(s || '') : String(s || ''); };
      const ext = self.getWeekExtension(projectId, weekNum);
      const deadlineTs = self.parseWeekDeadlineTs(wkInfo && wkInfo.end_date);
      const nowTs = Math.floor(self.getReviewNowMs() / 1000);
      const lockEnabled = (schedule && schedule.term && typeof schedule.term.lock_weekly_after_deadline === 'boolean')
        ? schedule.term.lock_weekly_after_deadline
        : ((schedule && schedule.term && schedule.term.id && self.termLockMap && typeof self.termLockMap[schedule.term.id] === 'boolean')
          ? self.termLockMap[schedule.term.id]
          : (typeof self.lockWeeklyAfterDeadline === 'boolean' ? self.lockWeeklyAfterDeadline : true));

      const extUntil = ext ? Number(ext.extended_until || 0) : 0;
      const hasActiveExt = (extUntil > 0 && nowTs <= extUntil);
      const isPastDeadline = (deadlineTs > 0 && nowTs > deadlineTs);
      const statusEl = self.$('#review-ext-status-text');
      const revokeBtn = self.$('#btn-revoke-week-extension');
      const toggleBtn = self.$('#btn-toggle-extend-panel');

      if (hasActiveExt) {
        statusEl.html(
          '<span class="v3-badge v3-badge-green"><i class="fa-solid fa-unlock-keyhole"></i> Đang mở gia hạn đến ' +
          esc(self.formatTsVi(extUntil)) + '</span>' +
          (ext.reason ? (' <span class="v3-ext-reason-inline">— Lý do: ' + esc(ext.reason) + '</span>') : '') +
          (ext.extended_by_name ? (' <span class="v3-text-muted v3-text-11">(' + esc(ext.extended_by_name) + ')</span>') : '')
        );
        revokeBtn.removeClass('v3-hidden');
        toggleBtn.html('<i class="fa-regular fa-pen-to-square"></i> Sửa gia hạn');
      } else if (lockEnabled && isPastDeadline) {
        statusEl.html(
          '<span class="v3-badge v3-badge-danger"><i class="fa-solid fa-lock"></i> Cổng nộp đã tự động khóa (Quá hạn ' +
          esc(self.formatTsVi(deadlineTs)) + ')</span>' +
          (extUntil > 0 ? (' <span class="v3-text-muted v3-text-11">(Gia hạn cũ ' + esc(self.formatTsVi(extUntil)) + ' đã hết)</span>') : '')
        );
        revokeBtn.addClass('v3-hidden');
        toggleBtn.html('<i class="fa-solid fa-unlock-keyhole"></i> Mở gia hạn cho SV');
      } else {
        const dlLabel = deadlineTs > 0 ? ('Hạn nộp: ' + self.formatTsVi(deadlineTs)) : 'Chưa đặt hạn tuần';
        const lockTag = lockEnabled ? ' • Tự động khóa khi quá hạn' : ' • Đang tắt khóa tự động';
        statusEl.html('<i class="fa-regular fa-clock"></i> <span>' + esc(dlLabel + lockTag) + '</span>');
        revokeBtn.addClass('v3-hidden');
        toggleBtn.html('<i class="fa-regular fa-clock"></i> Gia hạn nộp bài');
      }

      const dBase = new Date((nowTs + 3 * 86400 + 7 * 3600) * 1000);
      const pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      let defDate = dBase.getUTCFullYear() + '-' + pad(dBase.getUTCMonth() + 1) + '-' + pad(dBase.getUTCDate());
      if (hasActiveExt && ext.extended_until_iso) {
        defDate = String(ext.extended_until_iso).slice(0, 10) || defDate;
      }
      self.$('#review-extend-date').val(defDate);
      self.$('#review-extend-reason').val(hasActiveExt ? (ext.reason || '') : '');
      self.$('#review-extend-panel').addClass('v3-hidden');

      const histEl = self.$('#review-extension-history');
      const hist = (ext && Array.isArray(ext.history)) ? ext.history : [];
      if (hist.length > 0) {
        const rowsHtml = hist.slice().reverse().map(function (h) {
          const isRev = (h.action === 'revoke');
          const actLbl = isRev
            ? '<span class="v3-text-danger">Thu hồi gia hạn</span>'
            : ('<span class="v3-text-success">Gia hạn đến ' + esc(self.formatTsVi(h.extended_until)) + '</span>');
          return (
            '<div class="v3-ext-hist-item">' +
              '<strong>' + esc(h.by_name || 'GVHD') + '</strong> • ' + actLbl +
              ' <span class="v3-text-muted">(' + esc(self.formatTsVi(h.at)) + ')</span>' +
              (h.reason ? (' — <em>' + esc(h.reason) + '</em>') : '') +
            '</div>'
          );
        }).join('');
        histEl.removeClass('v3-hidden').html(
          '<div class="v3-ext-hist-title"><i class="fa-solid fa-clock-rotate-left"></i> Lịch sử lưu vết gia hạn Tuần ' + weekNum + ':</div>' +
          rowsHtml
        );
      } else {
        histEl.addClass('v3-hidden').empty();
      }
    },

    saveWeekExtension: function (isRevoke) {
      const self = this;
      const app = gonrinApp();
      const projectId = self.getActiveProjectId();
      const weekNum = self.selectedWeek;
      if (!projectId || projectId === 'default') return;

      const dateVal = (self.$('#review-extend-date').val() || '').trim();
      const timeVal = (self.$('#review-extend-time').val() || '23:59').trim();
      const reasonVal = (self.$('#review-extend-reason').val() || '').trim();

      if (!isRevoke) {
        if (!dateVal) {
          app.showToast && app.showToast('Vui lòng chọn ngày kết thúc gia hạn.', 'warning');
          return;
        }
        if (!reasonVal) {
          app.showToast && app.showToast('Vui lòng nhập lý do gia hạn để hệ thống lưu vết.', 'warning');
          self.$('#review-extend-reason').focus();
          return;
        }
      }

      const payload = {
        project_id: projectId,
        week: weekNum,
        revoke: !!isRevoke,
        reason: isRevoke ? (reasonVal || 'GVHD thu hồi gia hạn') : reasonVal
      };
      if (!isRevoke) {
        payload.extended_until = dateVal + 'T' + timeVal + ':59+07:00';
      }

      const $btn = isRevoke ? self.$('#btn-revoke-week-extension') : self.$('#btn-save-week-extension');
      $btn.prop('disabled', true);

      $.ajax({
        url: '/api/v1/datn/weekly-reports/extend',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify(payload),
        success: function (res) {
          $btn.prop('disabled', false);
          if (!self.extensionsByProject) self.extensionsByProject = {};
          if (!self.extensionsByProject[projectId]) self.extensionsByProject[projectId] = {};
          if (res && res.extension) {
            self.extensionsByProject[projectId][String(weekNum)] = res.extension;
          }
          app.showToast && app.showToast((res && res.message) || 'Đã cập nhật gia hạn!', 'success');
          sessionStorage.setItem('datn_target_project_id', projectId);
          sessionStorage.setItem('datn_target_week', String(weekNum));
          self.loadData();
        },
        error: function (xhr) {
          $btn.prop('disabled', false);
          const msg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu gia hạn.';
          app.showToast && app.showToast(msg, 'error');
        }
      });
    },

    renderWeeksList: function () {
      const self = this;
      const app = gonrinApp();
      const schedule = self.termSchedule || app.getCachedTermSchedule();
      const weeks = schedule.weeks || [];
      const activeProjectId = self.getActiveProjectId();
      const container = self.$('#review-weeks-list');
      let html = '';

      for (let idx = 0; idx < weeks.length; idx++) {
        const wkInfo = weeks[idx];
        const i = wkInfo.week;
        const isActive = (i === self.selectedWeek);
        const jData = self.getReportData(activeProjectId, i);
        let badgeText = 'Chưa nộp';
        let badgeCls = 'v3-badge-gray';

        if (jData) {
          var wRevs = Array.isArray(jData.revisions) ? jData.revisions : [];
          var wLat = wRevs.length ? wRevs[wRevs.length - 1] : null;
          var wPrev = wRevs.length >= 2 ? wRevs[wRevs.length - 2] : null;
          var wAfterNw = !!(wLat && wLat.afterNeedsWork) || !!(wPrev && wPrev.evalStatus === 'needs_work');
          if (jData.evalStatus === 'passed') {
            badgeText = '✓ Đã duyệt';
            badgeCls = 'v3-badge-green';
          } else if (jData.evalStatus === 'excellent') {
            badgeText = '★ Xuất sắc';
            badgeCls = 'v3-badge-green';
          } else if (jData.evalStatus === 'needs_work') {
            badgeText = '⚠ Cần sửa';
            badgeCls = 'v3-badge-warning';
          } else if (jData.goal || jData.result || jData.issues || jData.github || jData.docs) {
            if (wAfterNw) {
              badgeText = '↻ Nộp lại (L' + wRevs.length + ')';
              badgeCls = 'v3-badge-blue';
            } else if (wRevs.length >= 2) {
              badgeText = '↻ Cập nhật (L' + wRevs.length + ')';
              badgeCls = 'v3-badge-blue';
            } else {
              badgeText = 'Chờ duyệt';
              badgeCls = 'v3-badge-orange';
            }
          }
        }

        const milestoneFull = weekMilestoneMap[i] || app.getMilestoneForWeek(i, weeks.length);
        const milestoneShort = (milestoneFull.split(':')[1] || milestoneFull).trim();
        const dateLineHtml = wkInfo.label
          ? '<div class="v3-week-dates"><i class="fa-regular fa-calendar"></i> ' + app.escapeHtml(wkInfo.label) + '</div>'
          : '';

        html += (
          '<div class="v3-week-item ' + (isActive ? 'v3-week-item-active' : '') + '" data-week="' + i + '">' +
          '<div class="v3-week-item-main">' +
          '<div class="v3-week-title ' + (isActive ? 'v3-week-title-active' : '') + '">Tuần ' + i + '</div>' +
          dateLineHtml +
          '<div class="v3-week-sub">' + app.escapeHtml(milestoneShort) + '</div>' +
          '</div>' +
          '<span class="v3-badge ' + badgeCls + ' v3-text-10 v3-week-item-badge">' + badgeText + '</span>' +
          '</div>'
        );
      }

      container.html(html);

      container.find('.v3-week-item').on('click', function () {
        const w = parseInt($(this).attr('data-week'), 10);
        self.selectedWeek = w;
        self.renderWeeksList();
        self.renderWeekDetail();
      });
    },

    formatDateTimeVi: function (isoStr) {
      if (!isoStr) return '';
      var d = new Date(isoStr);
      if (isNaN(d.getTime())) return '';
      var pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) +
        ' • ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
    },

    updateEvalStatusUI: function (data, hasSubmission) {
      var self = this;
      var evalStatus = (data && data.evalStatus) || 'pending';

      var $pill = self.$('#review-eval-pill');
      var $btnRev = self.$('#btn-request-revise');
      var $btnPass = self.$('#btn-approve-report');
      var $btnExc = self.$('#btn-approve-excellent');

      $btnRev.removeClass('is-chosen-decision').html('<i class="fa-solid fa-rotate-left"></i> Yêu cầu báo cáo lại');
      $btnPass.removeClass('is-chosen-decision').html('<i class="fa-solid fa-circle-check"></i> Phê duyệt Đạt yêu cầu');
      $btnExc.removeClass('is-chosen-decision').html('<i class="fa-solid fa-star"></i> Đánh giá Xuất sắc');

      if (!hasSubmission) {
        $pill.attr('class', 'v3-badge v3-badge-gray').text('Chưa có báo cáo');
        return;
      }

      var revsMeta = Array.isArray(data && data.revisions) ? data.revisions : [];
      var latRevMeta = revsMeta.length ? revsMeta[revsMeta.length - 1] : null;
      var prevRevMeta = revsMeta.length >= 2 ? revsMeta[revsMeta.length - 2] : null;
      var isAfterNwMeta = !!(latRevMeta && latRevMeta.afterNeedsWork) || !!(prevRevMeta && prevRevMeta.evalStatus === 'needs_work');

      if (evalStatus === 'passed') {
        $pill.attr('class', 'v3-badge v3-badge-green').text('✓ Đã duyệt Đạt yêu cầu');
        $btnPass.addClass('is-chosen-decision').html('<i class="fa-solid fa-circle-check"></i> Đã duyệt Đạt yêu cầu');
      } else if (evalStatus === 'excellent') {
        $pill.attr('class', 'v3-badge v3-badge-green').text('★ Đánh giá Xuất sắc');
        $btnExc.addClass('is-chosen-decision').html('<i class="fa-solid fa-star"></i> Đã đánh giá Xuất sắc');
      } else if (evalStatus === 'needs_work') {
        $pill.attr('class', 'v3-badge v3-badge-warning').text('⚠ Cần sửa lại');
        $btnRev.addClass('is-chosen-decision').html('<i class="fa-solid fa-rotate-left"></i> Đã yêu cầu sửa lại');
      } else if (isAfterNwMeta) {
        $pill.attr('class', 'v3-badge v3-badge-blue').text('↻ SV đã nộp lại (Lần ' + revsMeta.length + ') • Chờ duyệt');
      } else if (revsMeta.length >= 2) {
        $pill.attr('class', 'v3-badge v3-badge-blue').text('↻ SV đã cập nhật (Lần ' + revsMeta.length + ') • Chờ duyệt');
      } else {
        $pill.attr('class', 'v3-badge v3-badge-orange').text('⏳ Chờ GVHD duyệt');
      }
    },

    renderWeekDetail: function () {
      const self = this;
      const app = gonrinApp();
      const w = self.selectedWeek;
      const schedule = self.termSchedule || app.getCachedTermSchedule();
      const weeks = schedule.weeks || [];
      const wkInfo = weeks.find(function (item) { return item.week === w; });
      const dateSuffix = (wkInfo && wkInfo.label) ? (' (' + wkInfo.label + ')') : '';
      const milestoneFull = weekMilestoneMap[w] || app.getMilestoneForWeek(w, weeks.length);
      const activeProjectId = self.getActiveProjectId();

      self.$('#review-header-title').text('Nội dung Báo cáo & Phê duyệt Tuần ' + w + dateSuffix);
      self.$('#review-header-sub').text(milestoneFull);
      self.renderExtensionBar(activeProjectId, w, wkInfo, schedule);

      var data = self.getReportData(activeProjectId, w);
      var contentEl = self.$('#review-submission-content');
      var statusBadge = self.$('#review-status-badge');
      var feedbackInput = self.$('#review-feedback-input');
      var revTabsEl = self.$('#review-revision-tabs');

      if (!data || (!data.goal && !data.result && !data.issues && !data.github && !data.docs && !data.video)) {
        statusBadge.text('Chưa có báo cáo').attr('class', 'v3-badge v3-badge-gray');
        revTabsEl.addClass('v3-hidden').empty();
        feedbackInput.val((data && data.evalFeedback) || '');
        self.updateEvalStatusUI(data, false);
        contentEl.html(
          '<div class="v3-empty-state v3-p-16">' +
          '<i class="fa-regular fa-clipboard empty-icon"></i>' +
          '<div class="empty-title">Sinh viên chưa gửi báo cáo tiến độ cho Tuần ' + w + '</div>' +
          '<div class="empty-desc">Khi sinh viên cập nhật mục tiêu, kết quả và mã nguồn tại menu Viết Báo cáo 12 Tuần, dữ liệu sẽ tự động hiển thị tại đây để GVHD nghiệm thu.</div>' +
          '</div>'
        );
        return;
      }

      var evalStatus = data.evalStatus || 'pending';
      var revisions = Array.isArray(data.revisions) ? data.revisions : [];
      var latestRevForBadge = revisions.length ? revisions[revisions.length - 1] : null;
      var prevRevForBadge = revisions.length >= 2 ? revisions[revisions.length - 2] : null;
      var isResubAfterNw = !!(latestRevForBadge && latestRevForBadge.afterNeedsWork) || !!(prevRevForBadge && prevRevForBadge.evalStatus === 'needs_work');
      if (evalStatus === 'passed') {
        statusBadge.text('✓ Đã phê duyệt').attr('class', 'v3-badge v3-badge-green');
      } else if (evalStatus === 'excellent') {
        statusBadge.text('★ Xuất sắc').attr('class', 'v3-badge v3-badge-green');
      } else if (evalStatus === 'needs_work') {
        statusBadge.text('⚠ Yêu cầu sửa lại').attr('class', 'v3-badge v3-badge-warning');
      } else if (isResubAfterNw) {
        statusBadge.text('↻ Nộp lại sau yêu cầu sửa (Lần ' + revisions.length + ')').attr('class', 'v3-badge v3-badge-blue');
      } else if (revisions.length >= 2) {
        statusBadge.text('↻ Đã cập nhật Lần ' + revisions.length + ' • Chờ duyệt').attr('class', 'v3-badge v3-badge-blue');
      } else {
        statusBadge.text('⏳ Đang chờ phê duyệt').attr('class', 'v3-badge v3-badge-orange');
      }

      feedbackInput.val(data.evalFeedback || '');
      self.updateEvalStatusUI(data, true);

      var esc = function (s) { return app.escapeHtml ? app.escapeHtml(s || '') : String(s || ''); };
      var formatTime = function (iso) { return self.formatDateTimeVi(iso) || 'Gần đây'; };
      var studentLine = data.student_name
        ? ('<span class="v3-font-semibold"><i class="fa-solid fa-user-graduate"></i> ' + esc(data.student_name) + '</span> &nbsp;•&nbsp; ')
        : '';

      var hasMultiRev = revisions.length >= 2;
      var activeMode = self.viewRevisionMode || 'auto';
      if (activeMode === 'auto') {
        activeMode = 'latest';
      }
      if (!hasMultiRev) {
        revTabsEl.addClass('v3-hidden').empty();
      } else {
        var latestVer = revisions[revisions.length - 1];
        var prevVer = revisions[revisions.length - 2];
        var tabsHtml = (
          '<button type="button" class="v3-rev-tab ' + (activeMode === 'latest' ? 'active' : '') + '" data-mode="latest">' +
          'Bản mới nhất (Lần ' + latestVer.version + ')' +
          '</button>' +
          '<button type="button" class="v3-rev-tab ' + (activeMode === 'diff' ? 'active' : '') + '" data-mode="diff">' +
          '<i class="fa-solid fa-code-compare"></i> So sánh Lần ' + prevVer.version + ' → Lần ' + latestVer.version +
          '</button>' +
          '<button type="button" class="v3-rev-tab ' + (activeMode === 'first' ? 'active' : '') + '" data-mode="first">' +
          'Bản đầu (Lần ' + revisions[0].version + ')' +
          '</button>' +
          '<select id="review-revision-select" class="v3-rev-tab" aria-label="Xem phiên bản báo cáo">' +
          '<option value="">Chọn phiên bản đã nộp</option>' +
          revisions.map(function (revision) {
            const mode = 'version:' + revision.version;
            return '<option value="' + esc(mode) + '"' + (activeMode === mode ? ' selected' : '') + '>Lần ' + esc(revision.version) + '</option>';
          }).join('') + '</select>'
        );
        revTabsEl.removeClass('v3-hidden').html(tabsHtml);
        revTabsEl.find('button.v3-rev-tab').off('click').on('click', function () {
          self.viewRevisionMode = $(this).attr('data-mode') || 'latest';
          self.renderWeekDetail();
        });
        revTabsEl.find('#review-revision-select').on('change', function () {
          self.viewRevisionMode = $(this).val() || 'latest';
          self.renderWeekDetail();
        });
      }

      var renderLinkHtml = function (url, iconCls) {
        if (url && !app.isValidEvidenceUrl(url)) {
          return '<span class="v3-text-danger">Link không hợp lệ: ' + esc(url) + '</span>';
        }
        return url
          ? '<a href="' + esc(url) + '" target="_blank" rel="noopener" class="v3-text-primary"><i class="' + iconCls + '"></i> ' + esc(url) + '</a>'
          : '<span class="v3-text-muted">Chưa đính kèm</span>';
      };

      var renderSingleSnapshot = function (snap, verBadgeText) {
        var g = snap.goal || '';
        var r = snap.result || '';
        var iss = snap.issues || '';
        var gh = snap.github || '';
        var dc = snap.docs || '';
        var vd = snap.video || '';
        var tStr = formatTime(snap.submittedAt || snap.updatedAt || data.updatedAt);
        return (
          '<div class="v3-flex-col v3-gap-16">' +
          (verBadgeText ? '<div class="v3-rev-snap-meta"><span class="v3-badge v3-badge-blue">' + esc(verBadgeText) + '</span> <span class="v3-text-muted v3-text-12">Nộp lúc: ' + esc(tStr) + '</span></div>' : '') +
          '<div>' +
          '<div class="v3-journal-label">1. Mục tiêu sinh viên đặt ra:</div>' +
          '<div class="v3-journal-box">' + esc(g || 'Không có ghi chú').replace(/\n/g, '<br>') + '</div>' +
          '</div>' +
          '<div>' +
          '<div class="v3-journal-label">2. Kết quả thực tế đạt được:</div>' +
          '<div class="v3-journal-box">' + esc(r || 'Không có ghi chú').replace(/\n/g, '<br>') + '</div>' +
          '</div>' +
          (iss ? (
            '<div>' +
            '<div class="v3-journal-label">3. Khó khăn / Vướng mắc:</div>' +
            '<div class="v3-journal-box">' + esc(iss).replace(/\n/g, '<br>') + '</div>' +
            '</div>'
          ) : '') +
          '<div class="v3-grid-form-2col">' +
          '<div>' +
          '<div class="v3-journal-label">Mã nguồn:</div>' +
          '<div>' + renderLinkHtml(gh, 'fa-brands fa-github') + '</div>' +
          '</div>' +
          '<div>' +
          '<div class="v3-journal-label">Tài liệu / Slide báo cáo:</div>' +
          '<div>' + renderLinkHtml(dc, 'fa-solid fa-file-pdf') + '</div>' +
          '</div>' +
          '</div>' +
          '<div>' +
          '<div class="v3-journal-label">Video demo (60–90 giây):</div>' +
          '<div>' + renderLinkHtml(vd, 'fa-solid fa-video') + '</div>' +
          '</div>' +
          '<div class="v3-text-muted v3-text-12">' +
          studentLine + '<i class="fa-regular fa-clock"></i> Thời gian sinh viên nộp báo cáo: ' + esc(tStr) +
          '</div>' +
          '</div>'
        );
      };

      if (hasMultiRev && activeMode === 'diff') {
        var oldRev = revisions[revisions.length - 2];
        var newRev = revisions[revisions.length - 1];
        var fields = [
          { key: 'goal', label: '1. Mục tiêu công việc tuần' },
          { key: 'result', label: '2. Kết quả thực tế đạt được' },
          { key: 'issues', label: '3. Khó khăn / Vướng mắc' },
          { key: 'github', label: '4. Link Mã nguồn', isLink: true, icon: 'fa-brands fa-github' },
          { key: 'docs', label: '5. Link Tài liệu / Báo cáo', isLink: true, icon: 'fa-solid fa-file-pdf' },
          { key: 'video', label: '6. Link Video demo (60–90s)', isLink: true, icon: 'fa-solid fa-video' }
        ];
        var changedCount = 0;
        var diffCardsHtml = fields.map(function (f) {
          var ov = String(oldRev[f.key] || '').trim();
          var nv = String(newRev[f.key] || '').trim();
          var changed = (ov !== nv);
          if (changed) changedCount++;
          var formatVal = function (val) {
            if (!val) return '<span class="v3-text-muted">Trống</span>';
            if (f.isLink) return renderLinkHtml(val, f.icon);
            return esc(val).replace(/\n/g, '<br>');
          };
          if (!changed && !ov && !nv) return '';
          if (!changed) {
            return (
              '<div class="v3-diff-field is-unchanged">' +
              '<div class="v3-diff-field-head"><span>' + f.label + '</span><span class="v3-diff-tag is-same">Không đổi</span></div>' +
              '<div class="v3-journal-box v3-m-0">' + formatVal(nv) + '</div>' +
              '</div>'
            );
          }
          return (
            '<div class="v3-diff-field is-changed">' +
            '<div class="v3-diff-field-head"><span>' + f.label + '</span><span class="v3-diff-tag is-modified"><i class="fa-solid fa-pen"></i> Đã chỉnh sửa</span></div>' +
            '<div class="v3-diff-cols">' +
            '<div class="v3-diff-col is-old">' +
            '<div class="v3-diff-col-lbl">Bản trước (Lần ' + oldRev.version + ' • ' + esc(formatTime(oldRev.submittedAt)) + ')</div>' +
            '<div class="v3-diff-col-body">' + formatVal(ov) + '</div>' +
            '</div>' +
            '<div class="v3-diff-col is-new">' +
            '<div class="v3-diff-col-lbl">Bản mới nộp (Lần ' + newRev.version + ' • ' + esc(formatTime(newRev.submittedAt)) + ')</div>' +
            '<div class="v3-diff-col-body">' + formatVal(nv) + '</div>' +
            '</div>' +
            '</div>' +
            '</div>'
          );
        }).join('');

        var prevFbHtml = oldRev.evalFeedback
          ? ('<div class="v3-diff-prev-fb"><i class="fa-solid fa-comment-dots"></i> <strong>Góp ý GVHD ở Lần ' + oldRev.version + ':</strong> ' + esc(oldRev.evalFeedback) + '</div>')
          : '';

        contentEl.html(
          '<div class="v3-flex-col v3-gap-16">' +
          '<div class="v3-diff-summary-bar">' +
          '<span><i class="fa-solid fa-clock-rotate-left v3-text-primary"></i> Sinh viên đã nộp <strong>' + revisions.length + ' phiên bản</strong> — có <strong>' + changedCount + ' mục được chỉnh sửa</strong> so với Lần ' + oldRev.version + '.</span>' +
          '</div>' +
          prevFbHtml +
          diffCardsHtml +
          '<div class="v3-text-muted v3-text-12">' +
          studentLine + '<i class="fa-regular fa-clock"></i> Lần nộp mới nhất: ' + esc(formatTime(newRev.submittedAt || data.updatedAt)) +
          '</div>' +
          '</div>'
        );
      } else if (hasMultiRev && activeMode.indexOf('version:') === 0) {
        const selected = revisions.find(function (revision) { return 'version:' + revision.version === activeMode; });
        const snapshot = selected || revisions[revisions.length - 1];
        contentEl.html(renderSingleSnapshot(snapshot, 'Bản nộp Lần ' + snapshot.version));
      } else if (hasMultiRev && activeMode === 'first') {
        contentEl.html(renderSingleSnapshot(revisions[0], 'Bản nộp đầu tiên (Lần ' + revisions[0].version + ')'));
      } else if (hasMultiRev) {
        var lat = revisions[revisions.length - 1];
        contentEl.html(renderSingleSnapshot(lat, 'Bản mới nhất (Lần ' + lat.version + ')'));
      } else {
        contentEl.html(renderSingleSnapshot(data, ''));
      }
    },

    submitReview: function (evalStatus, successMsg) {
      var self = this;
      var app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      var activeProjectId = self.getActiveProjectId();
      var weekNum = self.selectedWeek;
      var feedback = (self.$('#review-feedback-input').val() || '').trim();
      if (evalStatus === 'passed' || evalStatus === 'excellent') {
        const evidenceError = app.getWeeklyEvidenceError(self.getReportData(activeProjectId, weekNum));
        if (evidenceError) {
          app.showToast(evidenceError.message + ' Vui lòng yêu cầu sinh viên bổ sung.', 'warning');
          return;
        }
      }
      var u = app && (app.currentUser || app.backendUser);
      var currentUserName = 'Giảng viên';
      if (u) {
        currentUserName = (typeof u.get === 'function' ? (u.get('full_name') || u.get('name') || u.get('display_name')) : (u.full_name || u.name || u.display_name)) ||
          currentUserName;
      }

      var $btns = self.$('#btn-approve-report, #btn-approve-excellent, #btn-request-revise');
      $btns.prop('disabled', true);

      $.ajax({
        url: '/api/v1/datn/weekly-reports/evaluate',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
          project_id: activeProjectId,
          week: weekNum,
          evalStatus: evalStatus,
          evalLecturer: currentUserName,
          evalFeedback: feedback
        }),
        success: function (res) {
          $btns.prop('disabled', false);
          var saved = (res && res.data) || $.extend({}, self.getReportData(activeProjectId, weekNum) || {}, {
            evalStatus: evalStatus,
            evalLecturer: currentUserName,
            evalFeedback: feedback,
            evaluatedAt: new Date().toISOString()
          });
          if (!self.reportsByProject[activeProjectId]) self.reportsByProject[activeProjectId] = {};
          self.reportsByProject[activeProjectId][weekNum] = saved;
          try {
            localStorage.setItem('datn_journal_' + activeProjectId + '_week_' + weekNum, JSON.stringify(saved));
          } catch (e) { }

          if (app && app.showToast) {
            app.showToast(successMsg, 'success');
          }
          sessionStorage.setItem('datn_target_project_id', activeProjectId);
          sessionStorage.setItem('datn_target_week', String(weekNum));
          self.loadData();
          if (app && app.refreshNotifications) {
            app.refreshNotifications();
          }
        },
        error: function (xhr) {
          $btns.prop('disabled', false);
          var errMsg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu phê duyệt báo cáo. Vui lòng thử lại.';
          if (app && app.showToast) {
            app.showToast(errMsg, 'error');
          }
        }
      });
    }
  });
});
