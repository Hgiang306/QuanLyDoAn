define(function (require) {
  "use strict";

  var $ = require('jquery'),
    _ = require('underscore'),
    Gonrin = require('gonrin');
  var template = require('text!./tpl/weekly.html');
  var TaskDialog = require('app/task/TaskDialog');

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
    tasksPage: 1,
    tasksPageSize: 10,
    tasks: [],
    activeProjectId: null,
    activeProjectCode: '',
    advisorName: '',

    getActiveProjectId: function () {
      return this.activeProjectId || sessionStorage.getItem('datn_active_project_id') || 'default';
    },

    formatDateTimeVi: function (isoStr) {
      if (!isoStr) return '';
      var d = new Date(isoStr);
      if (isNaN(d.getTime())) return '';
      var pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) +
        ' • ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();
    },

    hasJournalContent: function (jData) {
      if (!jData || typeof jData !== 'object') return false;
      return !!(
        (jData.goal && String(jData.goal).trim()) ||
        (jData.result && String(jData.result).trim()) ||
        (jData.issues && String(jData.issues).trim()) ||
        (jData.github && String(jData.github).trim()) ||
        (jData.docs && String(jData.docs).trim()) ||
        (jData.video && String(jData.video).trim())
      );
    },

    render: function () {
      var self = this;
      var app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      var isStudent = app && app.isStudent && app.isStudent();
      if (!isStudent && app && typeof app.getRouter === 'function') {
        app.getRouter().navigate('review', { trigger: true, replace: true });
        return self;
      }

      self.activeProjectId = sessionStorage.getItem('datn_active_project_id') || null;
      self.activeProjectCode = '';
      self.advisorName = '';
      self._userPickedWeek = false;
      self.$el.html(self.template);

      var isStudent = window.App && window.App.isStudent && window.App.isStudent();
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      if (isStudent) {
        self.$('#weekly-top-toolbar').addClass('v3-hidden');
        self.$('#weekly-project-picker-wrap').hide();
        self.$('#btn-create-weekly-task, #btn-add-task-top').hide();
        self.$('#weekly-task-count-badge').hide();
        self.$('#section-weekly-tasks').hide();
        self.$('#section-weekly-eval').hide();
      } else if (isLecturer) {
        // GVHD xem báo cáo & chọn đề tài ở thanh trên, không tự sửa nội dung hay tạo việc thay SV
        self.$('#weekly-top-toolbar').removeClass('v3-hidden');
        self.$('#weekly-project-picker-wrap').show();
        self.$('#btn-create-weekly-task, #btn-add-task-top').hide();
        self.$('#weekly-task-count-badge').show();
        self.$('#section-weekly-tasks').show();
        self.$('#weekly-goal-input, #weekly-result-input, #weekly-issues-input, #weekly-github-input, #weekly-docs-input, #weekly-video-input').prop('readonly', true);
        self.$('#btn-save-weekly-journal').hide();
      } else {
        self.$('#weekly-top-toolbar').removeClass('v3-hidden');
        self.$('#weekly-project-picker-wrap').show();
        self.$('#btn-create-weekly-task, #btn-add-task-top').show();
        self.$('#weekly-task-count-badge').show();
        self.$('#section-weekly-tasks').show();
      }

      self.bindEvents();
      self.loadData();
      return this;
    },

    applyTermSelection: function () {
      var self = this;
      var app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      if (app && app.isStudent && app.isStudent()) return;
      self.activeProjectId = null;
      self.activeProjectCode = '';
      self.advisorName = '';
      sessionStorage.removeItem('datn_active_project_id');
      self.loadData();
    },

    bindEvents: function () {
      var self = this;

      self.$('#weekly-project-select').off('change').on('change', function () {
        var newPid = $(this).val();
        if (!newPid) return;
        self.activeProjectId = String(newPid);
        sessionStorage.setItem('datn_active_project_id', self.activeProjectId);
        var matched = (self.allScopedProjects || []).find(function (p) { return String(p.id) === self.activeProjectId; });
        self.activeProjectCode = (matched && matched.code) || '';
        self.advisorName = (matched && (matched.manager || matched.lecturer_name || matched.owner_name)) || '';
        self.$('#weekly-active-proj-code').text(self.activeProjectCode || 'ĐATN');
        self.applyActiveProjectData();
        self.renderWeeksList();
        self.renderWeekDetail();
      });

      self.$('#btn-create-weekly-task, #btn-add-task-top').off('click').on('click', function () {
        TaskDialog.open({
          week: self.selectedWeek,
          onSuccess: function () {
            self.loadData();
          }
        });
      });

      self.$('#btn-save-weekly-journal').off('click').on('click', function () {
        self.saveJournal();
      });

      self.$('#weekly-github-input, #weekly-docs-input, #weekly-video-input').off('input.weeklyEvidence').on('input.weeklyEvidence', function () {
        const app = gonrinApp();
        const error = app.getWeeklyEvidenceError({
          github: self.$('#weekly-github-input').val(),
          docs: self.$('#weekly-docs-input').val(),
          video: self.$('#weekly-video-input').val()
        });
        self.$(this).removeAttr('aria-invalid');
        if (!error) self.$('#weekly-evidence-error').addClass('v3-hidden').text('');
      });

      self.$('#btn-save-weekly-eval').off('click').on('click', function () {
        self.saveEvaluation();
      });
    },

    loadData: function () {
      const self = this;
      const app = gonrinApp();
      const isStudent = app && app.isStudent && app.isStudent();

      if (isStudent) {
        const currUser = (app && app.backendUser) || {};
        const uid = currUser.employee_id || currUser.id || '';
        $.getJSON('/api/v1/datn/overview?student_id=' + encodeURIComponent(uid)).done(function (ov) {
          const reg = (ov && ov.my_registration) || null;
          if (!reg || reg.status !== 'approved') {
            $('#nav-student-weekly').addClass('v3-hidden');
            const stMsg = (reg && reg.status === 'pending')
              ? 'Yêu cầu đăng ký của bạn đang chờ GVHD <strong>' + app.escapeHtml(reg.lecturer_name || '') + '</strong> phê duyệt.'
              : 'Bạn chưa chọn Đề tài Đồ án hoặc Giảng viên hướng dẫn.';
            self.$el.html(
              '<div class="v3-card">' +
              '<div class="v3-empty-state-olatelink">' +
              '<div class="olatelink-circle-wrap"><i class="fa-solid fa-lock olatelink-file-icon"></i></div>' +
              '<div class="empty-title">Chưa mở quyền Viết Báo cáo 12 Tuần</div>' +
              '<div class="empty-desc">' + stMsg + ' Sau khi được GVHD phê duyệt đề tài / hướng dẫn, bạn mới có thể viết báo cáo 12 tuần tại đây.</div>' +
              '<div class="v3-flex v3-gap-10 v3-justify-center v3-mt-16">' +
              '<a href="#projects" class="v3-btn v3-btn-primary"><i class="fa-solid fa-folder-tree"></i> Chọn Đề tài Đồ án</a>' +
              '<a href="#lecturers" class="v3-btn v3-btn-outline"><i class="fa-solid fa-chalkboard-user"></i> Chọn Giảng viên HD</a>' +
              '</div>' +
              '</div>' +
              '</div>'
            );
            return;
          }
          $('#nav-student-weekly').removeClass('v3-hidden');
          if (reg.project_id) {
            self.activeProjectId = String(reg.project_id);
            sessionStorage.setItem('datn_active_project_id', self.activeProjectId);
          }
          if (reg.project_code) {
            self.activeProjectCode = String(reg.project_code);
          }
          if (reg.lecturer_name) {
            self.advisorName = String(reg.lecturer_name);
          }
          self._loadScheduleAndTasks();
        }).fail(function () {
          self._loadScheduleAndTasks();
        });
      } else {
        self._loadScheduleAndTasks();
      }
    },

    _loadScheduleAndTasks: function () {
      const self = this;
      const app = gonrinApp();
      const isStudent = app && app.isStudent && app.isStudent();
      self.reportsByWeek = {};
      self.allTasksList = [];
      self.allReportsList = [];
      self.allScopedProjects = [];

      const targetPid = sessionStorage.getItem('datn_target_project_id') || '';
      if (targetPid) {
        self.activeProjectId = targetPid;
        sessionStorage.removeItem('datn_target_project_id');
      }

      const targetWk = parseInt(sessionStorage.getItem('datn_target_week') || '', 10);
      if (targetWk >= 1 && targetWk <= 24) {
        self.selectedWeek = targetWk;
        self._userPickedWeek = true;
        sessionStorage.removeItem('datn_target_week');
      }

      app.loadTermSchedule(function (schedule) {
        self.termSchedule = schedule;
        if (schedule && schedule.weeks && schedule.weeks.length > 0) {
          if (!self._userPickedWeek) {
            const curWk = schedule.weeks.find(function (item) { return !!item.isCurrent; });
            if (curWk && curWk.week) {
              self.selectedWeek = parseInt(curWk.week, 10) || 1;
            }
          }
          if (self.selectedWeek > schedule.weeks.length) {
            self.selectedWeek = 1;
          }
        }

        const tasksDef = $.Deferred();
        gonrinApp().fetchAllPages('/api/v1/task?results_per_page=500').done(function (res) {
          tasksDef.resolve((res && res.objects) || []);
        }).fail(function () {
          tasksDef.resolve([]);
        });

        const projDef = $.Deferred();
        gonrinApp().fetchAllPages('/api/v1/project?results_per_page=500').done(function (res) {
          projDef.resolve((res && res.objects) || []);
        }).fail(function () {
          projDef.resolve([]);
        });

        const reportsDef = $.Deferred();
        $.getJSON('/api/v1/datn/weekly-reports').done(function (res) {
          self.extensionsByProject = (res && res.extensions) || {};
          self.lockWeeklyAfterDeadline = (res && typeof res.lock_weekly_after_deadline === 'boolean') ? res.lock_weekly_after_deadline : true;
          self.termLockMap = (res && res.term_locks) || {};
          self.serverNow = (res && res.server_now) || Math.floor(Date.now() / 1000);
          reportsDef.resolve((res && res.objects) || []);
        }).fail(function () {
          reportsDef.resolve([]);
        });

        $.when(tasksDef, projDef, reportsDef).done(function (taskList, projList, reportList) {
          self.allTasksList = taskList || [];
          self.allReportsList = reportList || [];
          const rawProjs = projList || [];

          const repCountByPid = {};
          self.allReportsList.forEach(function (rep) {
            const pidStr = String(rep.project_id || 'default');
            if (rep.goal || rep.result || rep.issues || rep.github || rep.docs || rep.video) {
              repCountByPid[pidStr] = (repCountByPid[pidStr] || 0) + 1;
            }
          });

          let scopedProjs = (app && typeof app.filterProjectsForCurrentUser === 'function')
            ? app.filterProjectsForCurrentUser(rawProjs)
            : rawProjs;
          const activeTerm = (app && typeof app.getSelectedTerm === 'function') ? app.getSelectedTerm() : null;
          if (!isStudent && activeTerm) {
            const termMatched = scopedProjs.filter(function (p) {
              const pidStr = String(p.id);
              return app.projectMatchesTerm(p, activeTerm) || repCountByPid[pidStr] > 0 || (targetPid && pidStr === String(targetPid));
            });
            if (termMatched.length > 0) scopedProjs = termMatched;
          }

          if (!isStudent) {
            scopedProjs.sort(function (a, b) {
              const ra = repCountByPid[String(a.id)] || 0;
              const rb = repCountByPid[String(b.id)] || 0;
              if (rb !== ra) return rb - ra;
              return String(a.code || a.name || '').localeCompare(String(b.code || b.name || ''), 'vi', { numeric: true });
            });
          }
          self.allScopedProjects = scopedProjs;

          const targetProjId = self.getActiveProjectId();
          let matchedProj = null;
          if (targetProjId && targetProjId !== 'default') {
            matchedProj = (isStudent ? rawProjs : scopedProjs).find(function (p) { return String(p.id) === String(targetProjId); }) || null;
          }
          if (!matchedProj && !isStudent && scopedProjs.length > 0) {
            matchedProj = scopedProjs.find(function (p) { return (repCountByPid[String(p.id)] || 0) > 0; }) || scopedProjs[0];
          }
          if (matchedProj) {
            self.activeProjectId = String(matchedProj.id);
            sessionStorage.setItem('datn_active_project_id', self.activeProjectId);
            if (!self.activeProjectCode && matchedProj.code) {
              self.activeProjectCode = String(matchedProj.code);
            }
            if (!self.advisorName) {
              self.advisorName = matchedProj.manager || matchedProj.lecturer_name || matchedProj.owner_name || '';
            }
          }

          if (!isStudent) {
            const $sel = self.$('#weekly-project-select');
            if ($sel.length) {
              if (scopedProjs.length === 0) {
                $sel.html('<option value="">Chưa có đề tài nào</option>');
              } else {
                const opts = scopedProjs.map(function (p) {
                  const pidStr = String(p.id);
                  const stus = (p.members || []).filter(function (m) {
                    return m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1);
                  }).map(function (m) { return m.employee_name; }).filter(Boolean);
                  const rCnt = repCountByPid[pidStr] || 0;
                  const lbl = (p.code ? (p.code + ' • ') : '') + (p.name || 'Đề tài') + (stus.length ? (' (SV: ' + stus.join(', ') + ')') : '') + (rCnt > 0 ? (' — ' + rCnt + ' báo cáo') : '');
                  return '<option value="' + app.escapeHtml(pidStr) + '">' + app.escapeHtml(lbl) + '</option>';
                }).join('');
                $sel.html(opts).val(self.activeProjectId || '');
              }
            }
          }

          const codeText = self.activeProjectCode || (matchedProj && matchedProj.code) || 'ĐATN';
          self.$('#weekly-active-proj-code').text(codeText);

          self.applyActiveProjectData();
          self.renderWeeksList();
          self.renderWeekDetail();
        });
      });
    },

    applyActiveProjectData: function () {
      const self = this;
      const activePid = self.getActiveProjectId();
      self.reportsByWeek = {};
      (self.allReportsList || []).forEach(function (rep) {
        if (String(rep.project_id) === String(activePid)) {
          const wkNum = parseInt(rep.week, 10);
          if (wkNum >= 1) {
            self.reportsByWeek[wkNum] = rep;
            try {
              localStorage.setItem('datn_journal_' + activePid + '_week_' + wkNum, JSON.stringify(rep));
            } catch (e) { }
          }
        }
      });

      self.tasks = (self.allTasksList || []).filter(function (t) {
        if (!activePid || activePid === 'default' || !t.project_id) return true;
        return String(t.project_id) === String(activePid);
      });
    },

    getWeekJournalData: function (weekNum) {
      const self = this;
      const w = parseInt(weekNum, 10);
      if (self.reportsByWeek && self.reportsByWeek[w]) {
        return self.reportsByWeek[w];
      }
      const activeProjectId = self.getActiveProjectId();
      const jKey = 'datn_journal_' + activeProjectId + '_week_' + w;
      const jStr = localStorage.getItem(jKey);
      if (jStr) {
        try {
          return JSON.parse(jStr);
        } catch (e) { }
      }
      return null;
    },

    getWeekExtension: function (weekNum) {
      const pid = String(this.getActiveProjectId());
      const wk = String(parseInt(weekNum, 10));
      if (this.extensionsByProject && this.extensionsByProject[pid] && this.extensionsByProject[pid][wk]) {
        return this.extensionsByProject[pid][wk];
      }
      const rep = this.getWeekJournalData(weekNum);
      return (rep && rep.extension) || null;
    },

    parseWeekStartTs: function (startDateIso) {
      if (!startDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(String(startDateIso))) return 0;
      const parts = String(startDateIso).split('-').map(function (v) { return parseInt(v, 10); });
      return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2], 0, 0, 0) / 1000) - (7 * 3600);
    },

    parseWeekDeadlineTs: function (endDateIso) {
      if (!endDateIso || !/^\d{4}-\d{2}-\d{2}$/.test(String(endDateIso))) return 0;
      const parts = String(endDateIso).split('-').map(function (v) { return parseInt(v, 10); });
      return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2], 16, 59, 59) / 1000);
    },

    formatTsVi: function (ts) {
      if (!ts) return '';
      const d = new Date(Number(ts) * 1000);
      const v = new Date(d.getTime() + (7 * 3600 * 1000));
      const pad = function (n) { return n < 10 ? ('0' + n) : String(n); };
      return pad(v.getUTCHours()) + ':' + pad(v.getUTCMinutes()) + ' ' + pad(v.getUTCDate()) + '/' + pad(v.getUTCMonth() + 1) + '/' + v.getUTCFullYear();
    },

    getWeekLockState: function (weekNum, data) {
      const self = this;
      const app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      const schedule = self.termSchedule || (app && app.getCachedTermSchedule ? app.getCachedTermSchedule() : null) || {};
      const weeks = schedule.weeks || [];
      const wkInfo = weeks.find(function (item) { return Number(item.week) === Number(weekNum); });
      const startTs = self.parseWeekStartTs(wkInfo && wkInfo.start_date);
      const deadlineTs = self.parseWeekDeadlineTs(wkInfo && wkInfo.end_date);
      const lockEnabled = (schedule.term && typeof schedule.term.lock_weekly_after_deadline === 'boolean')
        ? schedule.term.lock_weekly_after_deadline
        : ((schedule.term && schedule.term.id && self.termLockMap && typeof self.termLockMap[schedule.term.id] === 'boolean')
          ? self.termLockMap[schedule.term.id]
          : (typeof self.lockWeeklyAfterDeadline === 'boolean' ? self.lockWeeklyAfterDeadline : true));
      const nowTs = self.serverNow || Math.floor(Date.now() / 1000);
      const ext = self.getWeekExtension(weekNum) || (data && data.extension) || null;
      const extUntil = ext ? Number(ext.extended_until || 0) : 0;
      const isNotOpenYet = (startTs > 0 && nowTs < startTs);
      const isPastDeadline = (deadlineTs > 0 && nowTs > deadlineTs);
      const hasActiveExt = (extUntil > 0 && nowTs <= extUntil);
      const isDeadlineLocked = !isNotOpenYet && !!(lockEnabled && isPastDeadline && !hasActiveExt);
      return {
        lockEnabled: lockEnabled,
        startTs: startTs,
        deadlineTs: deadlineTs,
        ext: ext,
        extUntil: extUntil,
        isNotOpenYet: isNotOpenYet,
        isPastDeadline: isPastDeadline,
        hasActiveExt: hasActiveExt,
        isDeadlineLocked: isDeadlineLocked
      };
    },

    renderWeeksList: function () {
      const self = this;
      const app = gonrinApp();
      const container = self.$('#weekly-nav-list');
      const schedule = self.termSchedule || app.getCachedTermSchedule();
      const weeks = schedule.weeks || [];
      let html = '';
      const isStudent = app && app.isStudent && app.isStudent();

      for (let idx = 0; idx < weeks.length; idx++) {
        const wkInfo = weeks[idx];
        const i = wkInfo.week;
        const isActive = (i === self.selectedWeek);
        const weekTasks = self.tasks.filter(function (t) {
          return TaskDialog.getTaskWeek(t) === i;
        });
        const count = weekTasks.length;
        let badgeText = count > 0 ? (count + ' việc') : (isStudent ? 'Chưa nộp' : '0 việc');
        let badgeCls = count > 0 ? 'v3-badge-orange' : 'v3-badge-gray';

        // Check saved weekly journal & lecturer evaluation (PostgreSQL first, localStorage fallback)
        const jData = self.getWeekJournalData(i);
        let journalMatched = false;
        if (jData) {
          if (jData.evalStatus === 'passed') {
            badgeText = '✓ Đạt';
            badgeCls = 'v3-badge-green';
            journalMatched = true;
          } else if (jData.evalStatus === 'excellent') {
            badgeText = '★ Xuất sắc';
            badgeCls = 'v3-badge-green';
            journalMatched = true;
          } else if (jData.evalStatus === 'needs_work') {
            badgeText = '⚠ Sửa lại';
            badgeCls = 'v3-badge-warning';
            journalMatched = true;
          } else if (self.hasJournalContent(jData)) {
            var wkRevs = Array.isArray(jData.revisions) ? jData.revisions : [];
            var wkLat = wkRevs.length ? wkRevs[wkRevs.length - 1] : null;
            var wkAfterNw = !!(wkLat && wkLat.afterNeedsWork);
            badgeText = wkAfterNw ? ('↻ Đã nộp lại (L' + wkRevs.length + ')') : (wkRevs.length >= 2 ? ('↻ Cập nhật (L' + wkRevs.length + ')') : '✓ Đã nộp');
            badgeCls = 'v3-badge-blue';
            journalMatched = true;
          }
        }

        const lockSt = self.getWeekLockState(i, jData);
        const isNotOpenLocked = !!(isStudent && !journalMatched && lockSt.isNotOpenYet);
        if (!journalMatched) {
          if (isNotOpenLocked) {
            badgeText = 'Chưa mở';
            badgeCls = 'v3-badge-gray';
          } else if (isStudent && lockSt.hasActiveExt) {
            badgeText = 'Gia hạn';
            badgeCls = 'v3-badge-blue';
          } else if (isStudent && lockSt.isDeadlineLocked) {
            badgeText = 'Hết hạn';
            badgeCls = 'v3-badge-danger';
          } else {
            const allDone = count > 0 && weekTasks.every(function (t) {
              return t.status === 3 || t.status === 4 || t.status === 'done';
            });
            if (allDone) {
              badgeText = '✓ Xong';
              badgeCls = 'v3-badge-green';
            }
          }
        }

        const milestoneFull = weekMilestoneMap[i] || app.getMilestoneForWeek(i, weeks.length);
        const milestoneShort = (milestoneFull.split(':')[1] || milestoneFull).trim();
        const dateLineHtml = wkInfo.label
          ? '<div class="v3-week-dates"><i class="fa-regular fa-calendar"></i> ' + app.escapeHtml(wkInfo.label) + '</div>'
          : '';
        const currentTagHtml = wkInfo.isCurrent
          ? ' <span class="v3-badge v3-badge-blue v3-text-10">Tuần này</span>'
          : '';
        const lockedItemCls = isNotOpenLocked ? ' v3-week-item-locked' : '';

        html += (
          '<div class="v3-week-item ' + (isActive ? 'v3-week-item-active' : '') + lockedItemCls + '" data-week="' + i + '">' +
          '<div class="v3-week-item-main">' +
          '<div class="v3-week-title ' + (isActive ? 'v3-week-title-active' : '') + '">Tuần ' + i + currentTagHtml + '</div>' +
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
        if (isStudent) {
          const clickData = self.getWeekJournalData(w);
          const clickLock = self.getWeekLockState(w, clickData);
          if (clickLock.isNotOpenYet && !self.hasJournalContent(clickData)) {
            const openStr = clickLock.startTs ? self.formatTsVi(clickLock.startTs) : 'thời gian bắt đầu tuần';
            if (app && app.showToast) {
              app.showToast('Tuần ' + w + ' chưa đến hạn mở. Cổng nộp sẽ mở vào ' + openStr + '.', 'warning');
            }
            return;
          }
        }
        self._userPickedWeek = true;
        self.selectedWeek = w;
        self.tasksPage = 1;
        self.renderWeeksList();
        self.renderWeekDetail();
      });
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

      self.$('#weekly-detail-title').text('Kế hoạch & Công việc Tuần ' + w + dateSuffix);
      self.$('#weekly-milestone-sub').text(milestoneFull);

      var weekTasks = self.tasks.filter(function (t) {
        return TaskDialog.getTaskWeek(t) === w;
      });

      self.$('#weekly-task-count-badge').text(weekTasks.length + ' công việc');

      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var taskContainer = self.$('#weekly-tasks-table-container');

      if (weekTasks.length === 0) {
        var createFirstBtnHtml = isLecturer ? '' : (
          '<div class="v3-mt-12">' +
          '<button class="v3-btn v3-btn-primary v3-btn-sm btn-create-first-task" data-week="' + w + '">' +
          '<i class="fa-solid fa-plus"></i> Tạo công việc đầu tiên cho Tuần ' + w +
          '</button>' +
          '</div>'
        );
        taskContainer.html(
          '<div class="v3-empty-state v3-p-24">' +
          '<i class="fa-solid fa-clipboard-list empty-icon"></i>' +
          '<div class="empty-title">Chưa có công việc nào trong Tuần ' + w + '</div>' +
          '<div class="empty-desc">' + (isLecturer ? 'Sinh viên chưa cập nhật công việc nào cho tuần này.' : 'Lên kế hoạch công việc để theo dõi tiến độ tuần này.') + '</div>' +
          createFirstBtnHtml +
          '</div>'
        );

        taskContainer.find('.btn-create-first-task').on('click', function () {
          TaskDialog.open({
            week: w,
            onSuccess: function () {
              self.loadData();
            }
          });
        });
      } else {
        const pg = (app && typeof app.paginateList === 'function')
          ? app.paginateList(weekTasks, self.tasksPage, self.tasksPageSize)
          : { items: weekTasks, total: weekTasks.length, page: 1, pageSize: weekTasks.length || 10, totalPages: 1, startIdx: 0 };
        self.tasksPage = pg.page;

        var rowsHtml = pg.items.map(function (t, idx) {
          var p = t.priority;
          var prioText = 'Vừa';
          var prioCls = 'priority-medium';
          if (p === 1 || p === 'urgent') { prioText = 'Khẩn cấp'; prioCls = 'priority-urgent'; }
          else if (p === 2 || p === 'high') { prioText = 'Cao'; prioCls = 'priority-high'; }
          else if (p === 3 || p === 'medium') { prioText = 'Vừa'; prioCls = 'priority-medium'; }
          else if (p === 4 || p === 'low') { prioText = 'Thấp'; prioCls = 'priority-low'; }

          var s = t.status;
          var statusText = 'Chưa bắt đầu';
          var statusCls = 'badge-todo';
          if (s === 1 || s === 'todo') { statusText = 'Chưa bắt đầu'; statusCls = 'badge-todo'; }
          else if (s === 2 || s === 'in_progress') { statusText = 'Đang làm'; statusCls = 'badge-in_progress'; }
          else if (s === 3 || s === 4 || s === 'done') { statusText = 'Hoàn thành'; statusCls = 'badge-done'; }
          else if (s === 5 || s === 'review') { statusText = 'Chờ duyệt'; statusCls = 'badge-review'; }

          var dueDate = t.due_date || (t.end_time ? new Date(t.end_time * 1000).toISOString().split('T')[0] : '-');

          return (
            '<tr>' +
            '<td>' + (pg.startIdx + idx + 1) + '</td>' +
            '<td><span class="v3-task-id-text">' + (t.code || '-') + '</span></td>' +
            '<td class="v3-font-semibold">' + (t.name || t.title) + '</td>' +
            '<td class="v3-text-primary">' + (t.assignee_name || 'Chưa chỉ định') + '</td>' +
            '<td><span class="v3-badge ' + prioCls + '">' + prioText + '</span></td>' +
            '<td><span class="v3-badge ' + statusCls + '">' + statusText + '</span></td>' +
            '<td>' + dueDate + '</td>' +
            (isLecturer ? '' : (
              '<td>' +
              '<button class="v3-btn v3-btn-sm v3-btn-outline btn-edit-week-task" data-id="' + t.id + '">' +
              '<i class="fa-solid fa-pen"></i> Sửa' +
              '</button>' +
              '</td>'
            )) +
            '</tr>'
          );
        }).join('');

        taskContainer.html(
          '<table class="v3-table">' +
          '<thead>' +
          '<tr>' +
          '<th class="v3-w-40">#</th>' +
          '<th class="v3-w-90">Mã Task</th>' +
          '<th>Tên công việc</th>' +
          '<th class="v3-w-140">Sinh viên thực hiện</th>' +
          '<th class="v3-w-90">Độ ưu tiên</th>' +
          '<th class="v3-w-110">Trạng thái</th>' +
          '<th class="v3-w-100">Hạn nộp</th>' +
          (isLecturer ? '' : '<th class="v3-w-70">Thao tác</th>') +
          '</tr>' +
          '</thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
          '<div id="weekly-tasks-pagination-footer"></div>'
        );

        if (app && typeof app.renderPaginationFooter === 'function') {
          app.renderPaginationFooter(taskContainer.find('#weekly-tasks-pagination-footer'), {
            total: pg.total,
            page: pg.page,
            pageSize: pg.pageSize,
            totalPages: pg.totalPages,
            itemLabel: 'công việc',
            onPageChange: function (nextPage) {
              self.tasksPage = nextPage;
              self.renderWeekDetail();
            },
            onPageSizeChange: function (nextSize) {
              self.tasksPageSize = nextSize;
              self.tasksPage = 1;
              self.renderWeekDetail();
            }
          });
        }

        taskContainer.find('.btn-edit-week-task').on('click', function () {
          var id = $(this).attr('data-id');
          var task = weekTasks.find(function (item) { return item.id === id; });
          if (task) {
            TaskDialog.open({
              task: task,
              week: w,
              onSuccess: function () {
                self.loadData();
              }
            });
          }
        });
      }

      self.loadJournal();
    },

    updateJournalStatusUI: function (data, justSaved) {
      var self = this;
      var hasContent = self.hasJournalContent(data);
      var statusBadge = self.$('#weekly-journal-status-badge');
      var saveBtn = self.$('#btn-save-weekly-journal');
      var savedTime = self.formatDateTimeVi(data && data.updatedAt);

      var revSuffix = (data && Array.isArray(data.revisions) && data.revisions.length >= 2)
        ? (' • Lần nộp #' + data.revisions.length)
        : '';

      if (data && data.evalStatus === 'passed') {
        statusBadge.attr('class', 'v3-badge v3-badge-green').text('✓ GVHD đã duyệt (Đạt)' + revSuffix);
      } else if (data && data.evalStatus === 'excellent') {
        statusBadge.attr('class', 'v3-badge v3-badge-green').text('★ Đánh giá Xuất sắc' + revSuffix);
      } else if (data && data.evalStatus === 'needs_work') {
        statusBadge.attr('class', 'v3-badge v3-badge-warning').text('⚠ Cần bổ sung / Sửa lại' + revSuffix);
      } else if (hasContent) {
        statusBadge.attr('class', 'v3-badge v3-badge-blue').text('✓ Đã nộp • Chờ GVHD duyệt' + revSuffix);
      } else {
        statusBadge.attr('class', 'v3-badge v3-badge-gray').text('Chưa nộp báo cáo');
      }

      if (!justSaved) {
        if (hasContent && savedTime) {
          saveBtn.html('<i class="fa-solid fa-paper-plane"></i> Cập nhật Báo Cáo Tuần');
        } else {
          saveBtn.html('<i class="fa-solid fa-paper-plane"></i> Gửi / Lưu Báo Cáo Tuần');
        }
      }
    },

    loadJournal: function () {
      this.$('#weekly-evidence-error').addClass('v3-hidden').text('');
      this.$('#weekly-github-input, #weekly-docs-input, #weekly-video-input').removeAttr('aria-invalid');
      var self = this;
      var app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      var isStudent = app && app.isStudent && app.isStudent();
      var data = self.getWeekJournalData(self.selectedWeek) || {};

      self.$('#weekly-goal-input').val(data.goal || '');
      self.$('#weekly-result-input').val(data.result || '');
      self.$('#weekly-issues-input').val(data.issues || '');
      self.$('#weekly-github-input').val(data.github || '');
      self.$('#weekly-docs-input').val(data.docs || '');
      self.$('#weekly-video-input').val(data.video || '');

      self.$('#weekly-eval-status').val(data.evalStatus || 'pending');
      self.$('#weekly-eval-feedback').val(data.evalFeedback || '');

      var u = app && (app.currentUser || app.backendUser);
      var currentUserName = 'Giảng viên';
      if (u) {
        currentUserName = (typeof u.get === 'function' ? (u.get('full_name') || u.get('name') || u.get('display_name')) : (u.full_name || u.name || u.display_name)) ||
          currentUserName;
      }
      var lecturerDisplay = data.evalLecturer || data.lecturer_name || self.advisorName || (isStudent ? 'Chưa gán GVHD' : currentUserName);
      self.$('#weekly-eval-lecturer').val(lecturerDisplay);

      self.updateJournalStatusUI(data, false);

      const lockSt = self.getWeekLockState(self.selectedWeek, data);
      const isApprovedLocked = !!(isStudent && (data.evalStatus === 'passed' || data.evalStatus === 'excellent'));
      const isNotOpenLocked = !!(isStudent && lockSt.isNotOpenYet);
      const lockInputs = !!(isStudent && (isNotOpenLocked || lockSt.isDeadlineLocked || isApprovedLocked));

      const $inputs = self.$('#weekly-goal-input, #weekly-result-input, #weekly-issues-input, #weekly-github-input, #weekly-docs-input, #weekly-video-input');
      $inputs.prop('readonly', lockInputs).prop('disabled', isNotOpenLocked);
      self.$('#weekly-journal-form-wrap').toggleClass('v3-weekly-form-locked', isNotOpenLocked);

      const $lockNotice = self.$('#weekly-lock-notice');
      if (isNotOpenLocked) {
        const openAtText = lockSt.startTs ? self.formatTsVi(lockSt.startTs) : 'ngày bắt đầu tuần';
        self.$('#weekly-journal-status-badge').attr('class', 'v3-badge v3-badge-gray').text('Chưa mở cổng nộp');
        $lockNotice.removeClass('v3-hidden is-danger').addClass('is-pending')
          .html('<i class="fa-solid fa-lock"></i> <div><strong>Tuần ' + self.selectedWeek + ' chưa đến hạn thực hiện.</strong> Cổng nộp báo cáo sẽ tự động mở từ <strong>' + ((app && app.escapeHtml) ? app.escapeHtml(openAtText) : openAtText) + '</strong>.</div>');
      } else if (isStudent && lockSt.isDeadlineLocked) {
        const dlText = lockSt.deadlineTs ? self.formatTsVi(lockSt.deadlineTs) : '';
        $lockNotice.removeClass('v3-hidden is-pending').addClass('is-danger')
          .html('<i class="fa-solid fa-lock"></i> <div><strong>Cổng nộp Tuần ' + self.selectedWeek + ' đã khóa sau hạn' + (dlText ? (' (' + ((app && app.escapeHtml) ? app.escapeHtml(dlText) : dlText) + ')') : '') + '.</strong> Vui lòng liên hệ GVHD để được gia hạn nếu cần nộp bổ sung.</div>');
      } else {
        $lockNotice.addClass('v3-hidden').removeClass('is-pending is-danger').empty();
      }

      const $saveBtn = self.$('#btn-save-weekly-journal');
      $saveBtn.prop('disabled', lockInputs);
      if (isNotOpenLocked) {
        const openShort = lockSt.startTs ? self.formatTsVi(lockSt.startTs) : '';
        $saveBtn.attr('class', 'v3-btn v3-btn-outline').html('<i class="fa-solid fa-lock"></i> Chưa mở cổng nộp' + (openShort ? (' (' + openShort + ')') : ''));
      } else if (isStudent && lockSt.isDeadlineLocked) {
        $saveBtn.attr('class', 'v3-btn v3-btn-danger').html('<i class="fa-solid fa-lock"></i> Cổng Tuần ' + self.selectedWeek + ' đã khóa hạn');
      } else if (isApprovedLocked) {
        $saveBtn.attr('class', 'v3-btn v3-btn-success').html('<i class="fa-solid fa-circle-check"></i> Báo cáo đã được duyệt');
      } else {
        $saveBtn.attr('class', 'v3-btn v3-btn-primary');
      }

      // Enforce Role Permissions in UI
      var evalTime = self.formatDateTimeVi(data.evaluatedAt);
      var esc = function (s) { return (app && app.escapeHtml) ? app.escapeHtml(s || '') : String(s || ''); };
      var hasLecturerEval = !!(
        (data.evalStatus && data.evalStatus !== 'pending') ||
        (data.evalFeedback && String(data.evalFeedback).trim()) ||
        data.evaluatedAt
      );
      if (isStudent) {
        self.$('#weekly-eval-form-wrap').hide();
        if (hasLecturerEval) {
          self.$('#section-weekly-eval').show();
          var stMeta = {
            passed: { text: '✓ Đạt yêu cầu', cls: 'v3-badge-green', boxCls: 'is-passed', emptyNote: 'Báo cáo tuần này đã được GVHD phê duyệt đạt yêu cầu.' },
            excellent: { text: '★ Đánh giá Xuất sắc', cls: 'v3-badge-green', boxCls: 'is-passed', emptyNote: 'Báo cáo tuần này được GVHD đánh giá Xuất sắc.' },
            needs_work: { text: '⚠ Cần bổ sung / Sửa lại', cls: 'v3-badge-warning', boxCls: 'is-warning', emptyNote: 'GVHD yêu cầu bổ sung / sửa lại nội dung tuần này. Bạn hãy chỉnh sửa ở biểu mẫu phía trên và bấm "Cập nhật Báo Cáo Tuần" để gửi bản mới cho GVHD đối chiếu.' },
            pending: { text: '⏳ Đang xem xét', cls: 'v3-badge-orange', boxCls: 'is-pending', emptyNote: 'GVHD đã ghi nhận phản hồi cho báo cáo tuần này.' }
          }[data.evalStatus || 'pending'] || { text: 'Đã đánh giá', cls: 'v3-badge-blue', boxCls: 'is-pending', emptyNote: '' };

          self.$('#weekly-student-eval-badge').removeClass('v3-hidden').attr('class', 'v3-badge ' + stMeta.cls).text(stMeta.text);
          var fbText = (data.evalFeedback || '').trim();
          var fbHtml = fbText
            ? '<div class="v3-stu-eval-feedback">' + esc(fbText).replace(/\n/g, '<br>') + '</div>'
            : '<div class="v3-stu-eval-feedback is-muted">' + esc(stMeta.emptyNote) + '</div>';
          var reviseHint = (data.evalStatus === 'needs_work' && fbText)
            ? '<div class="v3-stu-eval-hint"><i class="fa-solid fa-circle-info"></i> Hãy chỉnh sửa nội dung ở trên rồi bấm <strong>Cập nhật Báo Cáo Tuần</strong> — hệ thống sẽ giữ lại bản cũ để GVHD so sánh điểm thay đổi.</div>'
            : '';

          self.$('#weekly-student-eval-view').removeClass('v3-hidden').show().html(
            '<div class="v3-stu-eval-card ' + stMeta.boxCls + '">' +
            '<div class="v3-stu-eval-meta">' +
            '<span><i class="fa-solid fa-chalkboard-user"></i> <strong>Người đánh giá:</strong> ' + esc(lecturerDisplay) + '</span>' +
            (evalTime ? '<span><i class="fa-regular fa-clock"></i> ' + esc(evalTime) + '</span>' : '') +
            '</div>' +
            fbHtml +
            reviseHint +
            '</div>'
          );
        } else {
          self.$('#weekly-student-eval-badge').addClass('v3-hidden');
          self.$('#weekly-student-eval-view').addClass('v3-hidden').empty();
          self.$('#section-weekly-eval').hide();
        }
      } else {
        self.$('#section-weekly-eval').show();
        self.$('#weekly-student-eval-badge').addClass('v3-hidden');
        self.$('#weekly-student-eval-view').addClass('v3-hidden').empty();
        self.$('#weekly-eval-form-wrap').show();
        self.$('#weekly-eval-status').prop('disabled', false);
        self.$('#weekly-eval-feedback').prop('readonly', false);
        self.$('#btn-save-weekly-eval').show();
        self.$('#weekly-eval-notice')
          .text(evalTime ? ('Đã lưu đánh giá lần cuối: ' + evalTime) : 'Đánh giá và duyệt tiến độ tuần này');
      }
    },

    saveJournal: function () {
      var self = this;
      var app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      var activeProjectId = self.getActiveProjectId();
      var weekNum = self.selectedWeek;
      var key = 'datn_journal_' + activeProjectId + '_week_' + weekNum;
      var prevDataBeforeSave = self.getWeekJournalData(weekNum);
      var prevEvalBeforeSave = (prevDataBeforeSave && prevDataBeforeSave.evalStatus) || 'pending';
      const isStudent = app && app.isStudent && app.isStudent();
      const lockState = self.getWeekLockState(weekNum, prevDataBeforeSave);
      if (isStudent && lockState.isNotOpenYet) {
        const openStr = lockState.startTs ? self.formatTsVi(lockState.startTs) : 'ngày bắt đầu tuần';
        app && app.showToast && app.showToast('Tuần ' + weekNum + ' chưa tới hạn mở. Cổng nộp sẽ mở vào ' + openStr + '.', 'warning');
        return;
      }
      if (isStudent && lockState.isDeadlineLocked) {
        app && app.showToast && app.showToast('Cổng nộp Tuần ' + weekNum + ' đã khóa sau hạn. Vui lòng liên hệ GVHD để gia hạn.', 'error');
        return;
      }

      var goal = (self.$('#weekly-goal-input').val() || '').trim();
      var result = (self.$('#weekly-result-input').val() || '').trim();
      var issues = (self.$('#weekly-issues-input').val() || '').trim();
      var github = (self.$('#weekly-github-input').val() || '').trim();
      var docs = (self.$('#weekly-docs-input').val() || '').trim();
      var video = (self.$('#weekly-video-input').val() || '').trim();

      const evidenceError = app.getWeeklyEvidenceError({ github: github, docs: docs, video: video });
      self.$('#weekly-evidence-error').addClass('v3-hidden').text('');
      self.$('#weekly-github-input, #weekly-docs-input, #weekly-video-input').removeAttr('aria-invalid');
      if (evidenceError) {
        self.$('#weekly-evidence-error').removeClass('v3-hidden').text(evidenceError.message);
        self.$('#weekly-' + evidenceError.field + '-input').attr('aria-invalid', 'true').focus();
        app.showToast(evidenceError.message, 'warning');
        return;
      }

      const $btn = self.$('#btn-save-weekly-journal');
      $btn.prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin"></i> Đang gửi báo cáo...');

      $.ajax({
        url: '/api/v1/datn/weekly-reports',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
          project_id: activeProjectId,
          week: weekNum,
          goal: goal,
          result: result,
          issues: issues,
          github: github,
          docs: docs,
          video: video
        }),
        success: function (res) {
          var saved = (res && res.data) || {
            project_id: activeProjectId,
            week: weekNum,
            goal: goal,
            result: result,
            issues: issues,
            github: github,
            docs: docs,
            video: video,
            updatedAt: new Date().toISOString(),
            evalStatus: 'pending'
          };
          if (saved.project_id && saved.project_id !== 'default') {
            self.activeProjectId = String(saved.project_id);
            sessionStorage.setItem('datn_active_project_id', self.activeProjectId);
            key = 'datn_journal_' + self.activeProjectId + '_week_' + weekNum;
          }
          self.reportsByWeek = self.reportsByWeek || {};
          self.reportsByWeek[weekNum] = saved;
          try { localStorage.setItem(key, JSON.stringify(saved)); } catch (e) { }

          self.updateJournalStatusUI(saved, true);
          self.renderWeeksList();

          $btn.prop('disabled', false).addClass('v3-btn-saved-flash').html('<i class="fa-solid fa-check"></i> Đã gửi báo cáo!');
          clearTimeout(self._saveBtnTimer);
          self._saveBtnTimer = setTimeout(function () {
            $btn.removeClass('v3-btn-saved-flash').html('<i class="fa-solid fa-paper-plane"></i> Cập nhật Báo Cáo Tuần');
          }, 2200);

          var revsAfter = Array.isArray(saved.revisions) ? saved.revisions : [];
          var latAfter = revsAfter.length ? revsAfter[revsAfter.length - 1] : null;
          var isResubNw = !!(latAfter && latAfter.afterNeedsWork) || (prevEvalBeforeSave === 'needs_work');
          var revVer = revsAfter.length || 1;
          var toastMsg = isResubNw
            ? ('Đã chỉnh sửa & nộp lại báo cáo Tuần ' + weekNum + ' (Lần ' + revVer + ')! Đã gửi thông báo đến GVHD.')
            : (revVer >= 2
              ? ('Đã cập nhật báo cáo Tuần ' + weekNum + ' (Lần ' + revVer + ')! Đã gửi thông báo đến GVHD.')
              : ('Đã nộp báo cáo Tuần ' + weekNum + ' thành công! Đã gửi thông báo đến GVHD.'));

          if (app && app.showToast) {
            app.showToast(toastMsg, 'success');
          }
          if (app && app.refreshNotifications) {
            app.refreshNotifications();
          }
        },
        error: function (xhr) {
          $btn.prop('disabled', false).html('<i class="fa-solid fa-paper-plane"></i> Gửi / Lưu Báo Cáo Tuần');
          var errMsg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể gửi báo cáo lên máy chủ. Vui lòng thử lại.';
          const field = xhr && xhr.responseJSON && xhr.responseJSON.field;
          if (['github', 'docs', 'video'].indexOf(field) !== -1) {
            self.$('#weekly-evidence-error').removeClass('v3-hidden').text(errMsg);
            self.$('#weekly-' + field + '-input').attr('aria-invalid', 'true').focus();
          }
          if (app && app.showToast) {
            app.showToast(errMsg, 'error');
          }
        }
      });
    },

    saveEvaluation: function () {
      var self = this;
      var app = (typeof gonrinApp === 'function' ? gonrinApp() : null) || window.App;
      var activeProjectId = self.getActiveProjectId();
      var weekNum = self.selectedWeek;
      var key = 'datn_journal_' + activeProjectId + '_week_' + weekNum;
      var prevDataBeforeSave = self.getWeekJournalData(weekNum);
      var prevEvalBeforeSave = (prevDataBeforeSave && prevDataBeforeSave.evalStatus) || 'pending';
      const isStudent = app && app.isStudent && app.isStudent();
      const lockState = self.getWeekLockState(weekNum, prevDataBeforeSave);
      if (isStudent && lockState.isNotOpenYet) {
        const openStr = lockState.startTs ? self.formatTsVi(lockState.startTs) : 'ngày bắt đầu tuần';
        app && app.showToast && app.showToast('Tuần ' + weekNum + ' chưa tới hạn mở. Cổng nộp sẽ mở vào ' + openStr + '.', 'warning');
        return;
      }
      if (isStudent && lockState.isDeadlineLocked) {
        app && app.showToast && app.showToast('Cổng nộp Tuần ' + weekNum + ' đã khóa sau hạn. Vui lòng liên hệ GVHD để gia hạn.', 'error');
        return;
      }

      var status = self.$('#weekly-eval-status').val();
      var lecturer = (self.$('#weekly-eval-lecturer').val() || '').trim();
      var feedback = (self.$('#weekly-eval-feedback').val() || '').trim();

      if (status === 'passed' || status === 'excellent') {
        const evidenceError = app.getWeeklyEvidenceError(prevDataBeforeSave);
        if (evidenceError) {
          app.showToast(evidenceError.message + ' Vui lòng yêu cầu sinh viên bổ sung.', 'warning');
          return;
        }
      }

      var $btn = self.$('#btn-save-weekly-eval');
      $btn.prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin"></i> Đang lưu đánh giá...');

      $.ajax({
        url: '/api/v1/datn/weekly-reports/evaluate',
        type: 'POST',
        contentType: 'application/json',
        data: JSON.stringify({
          project_id: activeProjectId,
          week: weekNum,
          evalStatus: status,
          evalLecturer: lecturer,
          evalFeedback: feedback
        }),
        success: function (res) {
          var saved = (res && res.data) || $.extend({}, self.getWeekJournalData(weekNum) || {}, {
            evalStatus: status,
            evalLecturer: lecturer,
            evalFeedback: feedback,
            evaluatedAt: new Date().toISOString()
          });
          self.reportsByWeek = self.reportsByWeek || {};
          self.reportsByWeek[weekNum] = saved;
          try { localStorage.setItem(key, JSON.stringify(saved)); } catch (e) { }

          self.updateJournalStatusUI(saved, false);
          var evalTime = self.formatDateTimeVi(saved.evaluatedAt);
          self.$('#weekly-eval-notice')
            .attr('class', 'v3-weekly-save-status is-saved is-just-saved')
            .html('<i class="fa-solid fa-circle-check"></i> Đã lưu đánh giá & phê duyệt Tuần ' + weekNum + ' (' + evalTime + ')');

          $btn.prop('disabled', false).addClass('v3-btn-saved-flash').html('<i class="fa-solid fa-check"></i> Đã lưu đánh giá!');
          clearTimeout(self._evalBtnTimer);
          self._evalBtnTimer = setTimeout(function () {
            $btn.removeClass('v3-btn-saved-flash').html('<i class="fa-solid fa-signature"></i> Lưu Nhận Xét & Duyệt Báo Cáo');
          }, 2200);

          if (app && app.showToast) {
            app.showToast('Đã lưu đánh giá Tuần ' + weekNum + ' & gửi thông báo đến sinh viên!', 'success');
          }
          self.renderWeeksList();
          if (app && app.refreshNotifications) {
            app.refreshNotifications();
          }
        },
        error: function (xhr) {
          $btn.prop('disabled', false).html('<i class="fa-solid fa-signature"></i> Lưu Nhận Xét & Duyệt Báo Cáo');
          var errMsg = (xhr && xhr.responseJSON && xhr.responseJSON.error_message) || 'Không thể lưu đánh giá. Vui lòng thử lại.';
          if (app && app.showToast) {
            app.showToast(errMsg, 'error');
          }
        }
      });
    }
  });
});
