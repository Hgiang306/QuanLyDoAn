define(function (require) {
  "use strict";

  var $ = require('jquery'),
      _ = require('underscore'),
      Gonrin = require('gonrin');
  var template = require('text!./tpl/dashboard.html');

  return Gonrin.View.extend({
    template: template,
    projects: [],
    employees: [],
    terms: [],
    lecturersOverview: [],
    tasks: [],
    myManagedStudents: [],
    myPendingRequests: [],
    activeTerm: null,
    settings: {
      max_topics_per_gvhd: 5,
      max_students_per_topic: 2,
      max_students_per_gvhd: 8,
      term_start_date: ''
    },
    _lineChart: null,
    _donutChart: null,
    _classChart: null,
    _workloadChart: null,
    _typeChart: null,
    _termChart: null,
    _coverageChart: null,
    _lastMetrics: null,

    render: function () {
      var self = this;
      self.$el.html(self.template);

      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var $groupSel = self.$('#dashboard-chart-groupby');
      if (isLecturer) {
        $groupSel.find('option[value="top_gvhd"]').remove();
        self.chartGroupBy = localStorage.getItem('datn_dash_groupby_lec') || 'stage';
        if (self.chartGroupBy === 'top_gvhd') self.chartGroupBy = 'stage';
      } else {
        self.chartGroupBy = localStorage.getItem('datn_dash_groupby_admin') || 'top_gvhd';
      }
      $groupSel.val(self.chartGroupBy);

      $groupSel.off('change').on('change', function () {
        self.chartGroupBy = $(this).val() || 'stage';
        if (isLecturer) {
          localStorage.setItem('datn_dash_groupby_lec', self.chartGroupBy);
        } else {
          localStorage.setItem('datn_dash_groupby_admin', self.chartGroupBy);
        }
        if (self._lastMetrics) {
          self.renderBarChart(self._lastMetrics);
        }
      });


      self.loadData();
      return this;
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
      var app = gonrinApp();
      var currUser = (window.App && window.App.backendUser) || {};
      var uid = currUser.employee_id || currUser.id || '';
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var savedTermId = (app && typeof app.getSelectedTermId === 'function') ? app.getSelectedTermId() : '';
      var ovParams = [];
      if (isLecturer && uid) ovParams.push('lecturer_id=' + encodeURIComponent(uid));
      if (savedTermId) ovParams.push('term_id=' + encodeURIComponent(savedTermId));
      var overviewQs = ovParams.length ? ('?' + ovParams.join('&')) : '';

      $.when(
        self.safeGetJson('/api/v1/project?results_per_page=1000'),
        self.safeGetJson('/api/v1/employee?results_per_page=1000'),
        self.safeGetJson('/api/v1/system_settings'),
        self.safeGetJson('/api/v1/datn/overview' + overviewQs),
        self.safeGetJson('/api/v1/task?results_per_page=500'),
        self.safeGetJson('/api/v1/datn/announcements'),
        self.safeGetJson('/api/v1/datn/tickets'),
        self.safeGetJson('/api/v1/datn/terms'),
        self.safeGetJson('/api/v1/datn/weekly-reports')
      ).done(function (projRes, empRes, settRes, ovRes, taskRes, postRes, ticketRes, termsRes, weeklyRes) {
        if (app && app.currentView && app.currentView !== self) return;

        self.projects = (projRes && projRes.objects) || [];
        self.employees = (empRes && empRes.objects) || [];
        self.terms = (termsRes && termsRes.terms) || [];
        self.weeklyReportsByProject = {};
        ((weeklyRes && weeklyRes.objects) || []).forEach(function (rep) {
          if (!rep || !rep.project_id) return;
          var rpid = String(rep.project_id);
          var rwk = parseInt(rep.week, 10);
          if (!self.weeklyReportsByProject[rpid]) self.weeklyReportsByProject[rpid] = {};
          if (rwk >= 1) self.weeklyReportsByProject[rpid][rwk] = rep;
        });
        if (settRes && settRes.settings) {
          $.extend(self.settings, settRes.settings);
        }
        self.lecturersOverview = (ovRes && ovRes.lecturers) || [];
        self.myManagedStudents = (ovRes && ovRes.my_students) || [];
        self.myPendingRequests = (ovRes && ovRes.my_pending_requests) || [];
        self.tasks = (taskRes && taskRes.objects) || [];

        self.activeTerm = (app && typeof app.getSelectedTerm === 'function')
          ? app.getSelectedTerm(self.terms)
          : null;

        var posts = (postRes && postRes.objects) || [];
        var tickets = (ticketRes && ticketRes.objects) || [];
        self.posts = posts;

        self.refreshViewAll();
        self.renderPosts(posts);
        self.renderTickets(tickets);

        // If default activeTerm wasn't in sessionStorage yet, re-fetch term-scoped overview for accurate per-term lecturer quotas
        if (self.activeTerm && String(self.activeTerm.id) !== String(savedTermId)) {
          self.refreshOverviewForTerm(self.activeTerm.id);
        }
      });
    },

    refreshOverviewForTerm: function (termId) {
      var self = this;
      var currUser = (window.App && window.App.backendUser) || {};
      var uid = currUser.employee_id || currUser.id || '';
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var ovParams = [];
      if (isLecturer && uid) ovParams.push('lecturer_id=' + encodeURIComponent(uid));
      if (termId) ovParams.push('term_id=' + encodeURIComponent(termId));
      var qs = ovParams.length ? ('?' + ovParams.join('&')) : '';
      self.safeGetJson('/api/v1/datn/overview' + qs).done(function (ovRes) {
        var appRef = gonrinApp();
        if (!ovRes || (appRef && appRef.currentView && appRef.currentView !== self)) return;
        self.lecturersOverview = ovRes.lecturers || [];
        self.myManagedStudents = ovRes.my_students || [];
        self.myPendingRequests = ovRes.my_pending_requests || [];
        self.refreshViewAll();
      });
    },

    applyTermSelection: function (term) {
      var self = this;
      self.activeTerm = term || null;
      self.refreshViewAll();
      self.renderPosts(self.posts || []);
      self.refreshOverviewForTerm(term && term.id ? term.id : '');
    },

    refreshViewAll: function () {
      var metrics = this.computeMetrics();
      this._lastMetrics = metrics;
      this.renderChartSummary(metrics);
      this.renderCharts(metrics);
    },

    getTodayIsoDate: function () {
      var now = new Date();
      return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    },

    getProjectStartIsoDate: function (p) {
      if (p && p.start_date) {
        var num = Number(p.start_date);
        if (num && !isNaN(num)) {
          var d = new Date(num > 1000000000000 ? num : num * 1000);
          if (!isNaN(d.getTime())) {
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          }
        }
      }
      return (this.settings && this.settings.term_start_date) ? String(this.settings.term_start_date).slice(0, 10) : '';
    },

    getYearKey: function (p) {
      if (p && p.product_name && String(p.product_name).trim()) {
        return String(p.product_name).trim();
      }
      var iso = this.getProjectStartIsoDate(p);
      var m = String(iso || '').match(/^(\d{4})-(\d{2})/);
      if (m) {
        var y = parseInt(m[1], 10);
        var mo = parseInt(m[2], 10);
        return mo >= 8 ? (y + '-' + (y + 1)) : ((y - 1) + '-' + y);
      }
      return '';
    },

    getCohortKey: function (p) {
      if (p && p.client_name && String(p.client_name).trim()) {
        return String(p.client_name).trim();
      }
      var self = this;
      var members = (p && p.members) || [];
      var stuMem = members.find(function (m) {
        return m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1);
      });
      if (stuMem) {
        var emp = (self.employees || []).find(function (e) {
          return String(e.id) === String(stuMem.employee_id);
        });
        var cls = (emp && emp.work_location) ? String(emp.work_location) : '';
        var mCls = cls.match(/(?:^|[^\d])(\d{2})(?:\s*[-–_]|\s*$|\s+[A-Za-z0-9])/);
        if (mCls && parseInt(mCls[1], 10) >= 10) {
          return 'K' + mCls[1];
        }
        var stuNo = String(stuMem.employee_no || (emp && emp.employee_no) || '').replace(/\D/g, '');
        if (stuNo.length >= 6) {
          var pref = parseInt(stuNo.slice(0, 2), 10);
          if (pref >= 10) return 'K' + pref;
        }
      }
      return 'Chưa gán khóa';
    },

    getBatchKey: function (p) {
      return (p && p.client_no && String(p.client_no).trim()) ? String(p.client_no).trim() : 'Chưa phân đợt';
    },

    matchesTerm: function (p, termObj) {
      if (!termObj) return true;
      if (termObj.academic_year && String(this.getYearKey(p)).toLowerCase() !== String(termObj.academic_year).toLowerCase()) return false;
      if (termObj.cohort && String(this.getCohortKey(p)).toLowerCase() !== String(termObj.cohort).toLowerCase()) return false;
      if (termObj.batch && String(this.getBatchKey(p)).toLowerCase() !== String(termObj.batch).toLowerCase()) return false;
      return true;
    },

    getTopicType: function (p) {
      var raw = p && p.client_type ? String(p.client_type).toLowerCase() : '';
      if (raw === 'group') return 'group';
      var members = (p && p.members) || [];
      var stuCount = 0;
      members.forEach(function (m) {
        if (m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1)) {
          stuCount++;
        }
      });
      return stuCount > 1 ? 'group' : 'individual';
    },

    classifyProject: function (p, todayIso) {
      var stNum = Number(p.status);
      var isPending = (stNum === 0);
      var isRejected = (stNum === 4);
      var isCompleted = (stNum === 2 || stNum === 3);

      var gvhdList = [];
      var studentList = [];
      if (p.members && p.members.length > 0) {
        p.members.forEach(function (m) {
          if (m.role_code === 'lecturer' || (m.role_name && m.role_name.toLowerCase().indexOf('hướng dẫn') !== -1)) {
            gvhdList.push(m);
          } else if (m.role_code === 'student' || (m.role_name && m.role_name.toLowerCase().indexOf('sinh viên') !== -1)) {
            studentList.push(m);
          }
        });
      }

      var hasGvhd = gvhdList.length > 0 || (p.manager && p.manager !== 'Chưa chỉ định' && p.manager !== 'Chờ GVHD nhận' && p.manager.trim() !== '');
      var hasStudent = studentList.length > 0;
      var startIso = this.getProjectStartIsoDate(p);
      var isFutureStart = !!(startIso && startIso > todayIso);

      var stage = 'in_progress';
      if (isPending) stage = 'pending';
      else if (isRejected) stage = 'rejected';
      else if (isCompleted) stage = 'completed';
      else if (!hasGvhd || !hasStudent || stNum === 0 || isFutureStart) stage = 'open';

      var progressPct = 0;
      if (stage === 'completed') {
        progressPct = 100;
      } else if (stage !== 'pending' && stage !== 'rejected') {
        var pid = String(p.id || '');
        var projTasks = (this.tasks || []).filter(function (t) { return t && String(t.project_id) === pid; });
        var tasksByWk = {};
        projTasks.forEach(function (t) {
          var w = 1;
          if (t.week) w = parseInt(t.week, 10) || 1;
          else if (t.tags && t.tags.week) w = parseInt(t.tags.week, 10) || 1;
          else if (t.component_name && /Tuần\s*(\d+)/i.test(t.component_name)) w = parseInt(RegExp.$1, 10) || 1;
          w = Math.max(1, Math.min(12, w));
          if (!tasksByWk[w]) tasksByWk[w] = [];
          tasksByWk[w].push(t);
        });
        var scoreSum = 0;
        var activeWks = 0;
        for (var w = 1; w <= 12; w++) {
          var j = (this.weeklyReportsByProject && this.weeklyReportsByProject[pid] && this.weeklyReportsByProject[pid][w]) || null;
          if (!j) {
            try {
              var raw = localStorage.getItem('datn_journal_' + pid + '_week_' + w);
              if (raw) j = JSON.parse(raw);
            } catch (e) {}
          }
          var wt = tasksByWk[w] || [];
          var wd = wt.filter(function (t) { return t.status === 3 || t.status === 4 || t.status === 'done'; }).length;
          var hasJ = !!(j && ((j.goal && j.goal.trim()) || (j.result && j.result.trim()) || (j.issues && j.issues.trim()) || (j.github && j.github.trim()) || (j.docs && j.docs.trim())));
          var ev = (j && j.evalStatus) || '';
          if (ev === 'excellent' || ev === 'passed' || (wt.length > 0 && wd === wt.length)) {
            scoreSum += 1; activeWks++;
          } else if (ev === 'needs_work') {
            scoreSum += 0.25; activeWks++;
          } else if (hasJ || wt.length > 0) {
            scoreSum += wt.length > 0 ? Math.max(0.35, wd / wt.length) : 0.5;
            activeWks++;
          }
        }
        progressPct = activeWks === 0 ? 0 : Math.min(100, Math.max(1, Math.round((scoreSum / 12) * 100)));
      }

      return {
        stage: stage,
        hasGvhd: hasGvhd,
        isRejected: isRejected,
        isFutureStart: isFutureStart,
        gvhdList: gvhdList,
        studentList: studentList,
        progressPct: progressPct
      };
    },

    getRoleScopedProjects: function (todayIso, ignoreActiveTerm) {
      var self = this;
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var currUser = (window.App && window.App.backendUser) || {};
      var currId = currUser.employee_id || currUser.id || '';
      var currName = (currUser.name || currUser.display_name || '').toLowerCase().trim();

      var list = (self.projects || []).filter(function (p) {
        if (localStorage.getItem('datn_deleted_' + p.id) === 'true') return false;
        if (!ignoreActiveTerm && self.activeTerm && !self.matchesTerm(p, self.activeTerm)) return false;
        return true;
      });

      return list.filter(function (p) {
        var meta = self.classifyProject(p, todayIso);
        p._dashMeta = meta;
        if (!isLecturer) return true;

        if (!meta.hasGvhd) {
          return !meta.isRejected;
        }
        var isMine = false;
        if (meta.gvhdList.length > 0) {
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
    },

    computeMetrics: function () {
      var self = this;
      var isLecturer = window.App && window.App.isLecturer && window.App.isLecturer();
      var todayIso = self.getTodayIsoDate();
      var scoped = self.getRoleScopedProjects(todayIso, false);
      var allRoleProjects = self.getRoleScopedProjects(todayIso, true);

      var empById = {};
      (self.employees || []).forEach(function (e) { empById[String(e.id)] = e; });

      var counts = { total: scoped.length, in_progress: 0, pending: 0, open: 0, completed: 0, rejected: 0 };
      var individualCount = 0;
      var groupCount = 0;
      var assignedTopicsCount = 0;
      var unassignedTopicsCount = 0;
      var sumPct = 0;
      var studentSet = {};
      var lecturerSet = {};
      var classCounts = {};

      scoped.forEach(function (p) {
        var m = p._dashMeta;
        if (counts[m.stage] !== undefined) counts[m.stage]++;
        sumPct += m.progressPct;
        if (self.getTopicType(p) === 'group') groupCount++;
        else individualCount++;

        if (m.studentList && m.studentList.length > 0) assignedTopicsCount++;
        else unassignedTopicsCount++;

        m.studentList.forEach(function (s) {
          var sid = s.employee_id || s.employee_name;
          if (!sid) return;
          if (!studentSet[sid]) {
            studentSet[sid] = true;
            var emp = empById[String(s.employee_id)] || {};
            var cls = (emp.work_location || '').trim() || 'Chưa phân lớp';
            classCounts[cls] = (classCounts[cls] || 0) + 1;
          }
        });
        m.gvhdList.forEach(function (g) {
          if (g.employee_id || g.employee_name) lecturerSet[g.employee_id || g.employee_name] = true;
        });
      });

      var totalStudents = Object.keys(studentSet).length;
      if (isLecturer && !self.activeTerm && (self.myManagedStudents || []).length > totalStudents) {
        totalStudents = self.myManagedStudents.length;
      }
      var totalLecturers = isLecturer ? 1 : Object.keys(lecturerSet).length;
      var pendingStudentsCount = isLecturer ? (self.myPendingRequests || []).length : 0;

      var scopedProjIds = {};
      scoped.forEach(function (p) { scopedProjIds[String(p.id)] = true; });
      var scopedTasks = self.activeTerm
        ? (self.tasks || []).filter(function (t) { return !t.project_id || scopedProjIds[String(t.project_id)]; })
        : (self.tasks || []);
      var taskTotal = scopedTasks.length;
      var taskDone = scopedTasks.filter(function (t) {
        return t.status === 'done' || t.status === 3 || t.status === 4;
      }).length;
      var taskInProg = scopedTasks.filter(function (t) {
        return t.status === 'in_progress' || t.status === 2;
      }).length;
      var taskOverdue = scopedTasks.filter(function (t) {
        return t.status === 'overdue';
      }).length;
      var taskTodo = Math.max(0, taskTotal - taskDone - taskInProg - taskOverdue);

      var avgProgress = counts.total > 0 ? Math.round(sumPct / counts.total) : 0;

      return {
        isLecturer: isLecturer,
        scoped: scoped,
        allRoleProjects: allRoleProjects,
        counts: counts,
        individualCount: individualCount,
        groupCount: groupCount,
        assignedTopicsCount: assignedTopicsCount,
        unassignedTopicsCount: unassignedTopicsCount,
        classCounts: classCounts,
        totalStudents: totalStudents,
        totalLecturers: totalLecturers,
        pendingStudentsCount: pendingStudentsCount,
        taskTotal: taskTotal,
        taskDone: taskDone,
        taskInProg: taskInProg,
        taskTodo: taskTodo,
        taskOverdue: taskOverdue,
        avgProgress: avgProgress
      };
    },

    renderChartSummary: function (metrics) {
      var c = metrics.counts;
      var rateText = 'TB tiến độ: ' + metrics.avgProgress + '%';
      if (metrics.taskTotal > 0) {
        rateText += ' • ' + metrics.taskDone + '/' + metrics.taskTotal + ' việc';
      }
      this.$('#progress-rate-badge').text(rateText);
      this.$('#donut-total-badge').text(c.total + ' đề tài');
      this.$('#donut-center-num').text(c.total);
      this.$('#donut-completed').text(c.completed);
      this.$('#donut-in-progress').text(c.in_progress);
      this.$('#donut-open').text(c.open);
      this.$('#donut-pending').text(c.pending);
      if (c.rejected > 0) {
        this.$('#donut-rejected').text(c.rejected);
        this.$('#donut-rejected-item').removeClass('v3-hidden');
      } else {
        this.$('#donut-rejected-item').addClass('v3-hidden');
      }
    },

    buildBarSeries: function (metrics) {
      var self = this;
      var mode = self.chartGroupBy || (metrics.isLecturer ? 'stage' : 'top_gvhd');
      var list = metrics.scoped || [];

      if (mode === 'stage') {
        var stages = [
          { key: 'completed', label: 'Hoàn thành', color: '#10b981', val: metrics.counts.completed },
          { key: 'in_progress', label: 'Đang thực hiện', color: '#1677ff', val: metrics.counts.in_progress },
          { key: 'open', label: 'Chưa BĐ / Mở', color: '#6366f1', val: metrics.counts.open },
          { key: 'pending', label: 'Chờ duyệt', color: '#f59e0b', val: metrics.counts.pending }
        ];
        if (metrics.counts.rejected > 0) {
          stages.push({ key: 'rejected', label: 'Từ chối', color: '#ef4444', val: metrics.counts.rejected });
        }
        return {
          title: 'Phân bố Đề tài theo Giai đoạn',
          sub: 'Số lượng đề tài thực tế theo từng trạng thái',
          stacked: false,
          labels: stages.map(function (s) { return s.label; }),
          datasets: [{
            label: 'Số đề tài',
            data: stages.map(function (s) { return s.val; }),
            backgroundColor: stages.map(function (s) { return s.color; }),
            maxBarThickness: 42
          }]
        };
      }

      var groups = {};
      var keyFn = function (p) {
        if (mode === 'batch') return [self.getBatchKey(p)];
        if (mode === 'cohort') return [self.getCohortKey(p)];
        var names = [];
        var m = p._dashMeta;
        if (m && m.gvhdList && m.gvhdList.length > 0) {
          m.gvhdList.forEach(function (g) {
            if (g.employee_name) names.push(g.employee_name.trim());
          });
        } else if (p.manager && p.manager !== 'Chưa chỉ định' && p.manager !== 'Chờ GVHD nhận') {
          names.push(p.manager.trim());
        }
        return names.length ? names : ['Chưa gán GVHD'];
      };

      list.forEach(function (p) {
        var st = p._dashMeta.stage;
        keyFn(p).forEach(function (k) {
          if (!groups[k]) {
            groups[k] = { label: k, total: 0, completed: 0, in_progress: 0, open: 0, pending: 0 };
          }
          groups[k].total++;
          if (groups[k][st] !== undefined) groups[k][st]++;
        });
      });

      var sortedKeys = Object.keys(groups).sort(function (a, b) {
        if (mode === 'top_gvhd') return groups[b].total - groups[a].total;
        if (a.indexOf('Chưa') === 0) return 1;
        if (b.indexOf('Chưa') === 0) return -1;
        return a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' });
      });
      if (mode === 'top_gvhd') sortedKeys = sortedKeys.slice(0, 8);

      var titleMap = {
        top_gvhd: 'Top Giảng viên Hướng dẫn',
        batch: 'Phân bố Đề tài theo Đợt ĐATN',
        cohort: 'Phân bố Đề tài theo Khóa Sinh viên'
      };
      var subMap = {
        top_gvhd: (sortedKeys.length || 0) + ' Giảng viên phụ trách nhiều đề tài nhất',
        batch: 'Số lượng đề tài phân bổ theo từng đợt & giai đoạn',
        cohort: 'Số lượng đề tài phân bổ theo từng khóa & giai đoạn'
      };

      return {
        title: titleMap[mode] || 'Phân bố Đề tài ĐATN',
        sub: subMap[mode] || 'Thống kê thực tế',
        stacked: true,
        labels: sortedKeys,
        datasets: [
          { label: 'Hoàn thành', data: sortedKeys.map(function (k) { return groups[k].completed; }), backgroundColor: '#10b981', maxBarThickness: 38, categoryPercentage: 0.66, barPercentage: 0.72 },
          { label: 'Đang thực hiện', data: sortedKeys.map(function (k) { return groups[k].in_progress; }), backgroundColor: '#1677ff', maxBarThickness: 38, categoryPercentage: 0.66, barPercentage: 0.72 },
          { label: 'Chưa BĐ / Mở', data: sortedKeys.map(function (k) { return groups[k].open; }), backgroundColor: '#6366f1', maxBarThickness: 38, categoryPercentage: 0.66, barPercentage: 0.72 },
          { label: 'Chờ duyệt', data: sortedKeys.map(function (k) { return groups[k].pending; }), backgroundColor: '#f59e0b', maxBarThickness: 38, categoryPercentage: 0.66, barPercentage: 0.72 }
        ]
      };
    },

    destroyChart: function (prop) {
      if (this[prop]) {
        try { this[prop].destroy(); } catch (e) {}
        this[prop] = null;
      }
    },

    renderBarChart: function (metrics) {
      var ctxLine = this.$('#progressLineChart')[0];
      if (!ctxLine || !window.Chart) return;

      var series = this.buildBarSeries(metrics);
      this.$('#dashboard-bar-title').text(series.title);
      this.$('#dashboard-bar-sub').text(series.sub);

      var maxBarVal = 0;
      if (series.labels.length) {
        if (series.stacked) {
          for (var li = 0; li < series.labels.length; li++) {
            var stackSum = 0;
            series.datasets.forEach(function (ds) { stackSum += Number((ds.data && ds.data[li]) || 0); });
            if (stackSum > maxBarVal) maxBarVal = stackSum;
          }
        } else {
          (series.datasets[0].data || []).forEach(function (v) { if (Number(v) > maxBarVal) maxBarVal = Number(v); });
        }
      }

      this.destroyChart('_lineChart');
      this._lineChart = new Chart(ctxLine, {
        type: 'bar',
        data: {
          labels: series.labels.length ? series.labels : ['Chưa có dữ liệu'],
          datasets: series.labels.length ? series.datasets : [{ label: 'Số đề tài', data: [0], backgroundColor: '#e2e8f0', maxBarThickness: 38 }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            xAxes: [{
              stacked: series.stacked,
              gridLines: { display: false, drawBorder: false },
              ticks: {
                autoSkip: false,
                maxRotation: 0,
                minRotation: 0,
                padding: 6,
                fontSize: 11,
                fontColor: '#475569',
                callback: function (val) {
                  var s = String(val || '');
                  var m = s.match(/^(TS\.|ThS\.|PGS\.TS\.|PGS\.|GS\.)\s+(.+)$/);
                  if (m) return [m[1], m[2]];
                  var parts = s.split(' ');
                  if (s.length > 15 && parts.length >= 3) {
                    var mid = Math.ceil(parts.length / 2);
                    return [parts.slice(0, mid).join(' '), parts.slice(mid).join(' ')];
                  }
                  return s;
                }
              }
            }],
            yAxes: [{
              stacked: series.stacked,
              ticks: {
                beginAtZero: true,
                precision: 0,
                stepSize: maxBarVal <= 6 ? 1 : undefined,
                suggestedMax: maxBarVal <= 2 ? 3 : undefined,
                padding: 8,
                fontSize: 11,
                fontColor: '#64748b'
              },
              gridLines: {
                color: '#e2e8f0',
                zeroLineColor: '#cbd5e1',
                borderDash: [4, 4],
                drawBorder: false
              }
            }]
          },
          legend: {
            display: series.stacked,
            position: 'top',
            align: 'end',
            labels: {
              usePointStyle: true,
              boxWidth: 8,
              padding: 14,
              fontSize: 11.5,
              fontColor: '#334155'
            }
          },
          tooltips: {
            mode: series.stacked ? 'index' : 'nearest',
            intersect: false,
            backgroundColor: 'rgba(255, 255, 255, 0.98)',
            titleFontColor: '#0f172a',
            bodyFontColor: '#334155',
            footerFontColor: '#1677ff',
            borderColor: '#e2e8f0',
            borderWidth: 1,
            cornerRadius: 8,
            xPadding: 12,
            yPadding: 10,
            titleMarginBottom: 6,
            bodySpacing: 5,
            footerMarginTop: 6,
            displayColors: true,
            filter: function (item) {
              return !series.stacked || Number(item.yLabel) > 0;
            },
            callbacks: {
              footer: function (items) {
                if (!series.stacked || !items || !items.length) return '';
                var sum = items.reduce(function (acc, it) { return acc + Number(it.yLabel || 0); }, 0);
                return 'Tổng cộng: ' + sum + ' đề tài';
              }
            }
          }
        }
      });
    },

    renderStageDonutChart: function (metrics) {
      var ctxDonut = this.$('#taskStatusDonut')[0];
      if (!ctxDonut || !window.Chart) return;
      this.destroyChart('_donutChart');

      var c = metrics.counts;
      var hasData = c.total > 0;
      var dataArr = hasData ? [c.completed, c.in_progress, c.open, c.pending] : [1];
      var colorArr = hasData ? ['#10b981', '#1677ff', '#6366f1', '#f59e0b'] : ['#e2e8f0'];
      var labels = hasData ? ['Hoàn thành', 'Đang thực hiện', 'Chưa BĐ / Mở', 'Chờ duyệt'] : ['Chưa có đề tài'];
      if (hasData && c.rejected > 0) {
        dataArr.push(c.rejected);
        colorArr.push('#ef4444');
        labels.push('Từ chối');
      }

      this._donutChart = new Chart(ctxDonut, {
        type: 'doughnut',
        data: {
          labels: labels,
          datasets: [{
            data: dataArr,
            backgroundColor: colorArr,
            borderWidth: hasData ? 2 : 0,
            borderColor: '#ffffff',
            hoverBorderWidth: 3
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutoutPercentage: 74,
          legend: { display: false },
          tooltips: {
            enabled: hasData,
            backgroundColor: 'rgba(255, 255, 255, 0.98)',
            titleFontColor: '#0f172a',
            bodyFontColor: '#334155',
            borderColor: '#e2e8f0',
            borderWidth: 1,
            cornerRadius: 8,
            xPadding: 12,
            yPadding: 9,
            callbacks: {
              label: function (item, data) {
                var ds = data.datasets[item.datasetIndex];
                var val = Number(ds.data[item.index] || 0);
                var lbl = data.labels[item.index] || '';
                var pct = c.total > 0 ? Math.round((val / c.total) * 100) : 0;
                return ' ' + lbl + ': ' + val + ' đề tài (' + pct + '%)';
              }
            }
          }
        }
      });
    },

    renderClassDistChart: function (metrics) {
      var ctx = this.$('#classDistChart')[0];
      if (!ctx || !window.Chart) return;
      this.destroyChart('_classChart');

      var countsMap = metrics.classCounts || {};
      var keys = Object.keys(countsMap).sort(function (a, b) {
        if (a === 'Chưa phân lớp') return 1;
        if (b === 'Chưa phân lớp') return -1;
        return countsMap[b] - countsMap[a];
      });
      this.$('#dash-class-badge').text(keys.length + ' lớp');

      var topKeys = keys.slice(0, 8);
      var values = topKeys.map(function (k) { return countsMap[k]; });
      var palette = ['#073b6a', '#1d4ed8', '#226bda', '#2563eb', '#3b82f6', '#60a5fa', '#38bdf8', '#93c5fd'];

      this._classChart = new Chart(ctx, {
        type: 'horizontalBar',
        data: {
          labels: topKeys.length ? topKeys : ['Chưa có sinh viên'],
          datasets: [{
            label: 'Số sinh viên',
            data: values.length ? values : [0],
            backgroundColor: topKeys.length ? topKeys.map(function (_, i) { return palette[i % palette.length]; }) : ['#e2e8f0'],
            barPercentage: 0.68
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          legend: { display: false },
          scales: {
            xAxes: [{
              ticks: { beginAtZero: true, precision: 0, fontSize: 11 },
              gridLines: { color: '#f1f5f9' }
            }],
            yAxes: [{
              gridLines: { display: false },
              ticks: { fontSize: 11 }
            }]
          }
        }
      });
    },

    renderWorkloadChart: function (metrics) {
      var ctx = this.$('#quotaUtilChart')[0];
      if (!ctx || !window.Chart) return;
      this.destroyChart('_workloadChart');

      if (metrics.isLecturer) {
        this.$('#dash-workload-title').text('Sinh viên theo từng Đề tài của tôi');
        this.$('#dash-workload-sub').text('Số lượng sinh viên gắn vào các đề tài đang phụ trách');
        var myTopics = (metrics.scoped || []).slice(0, 8);
        this.$('#dash-workload-badge').text(myTopics.length + ' đề tài');
        this._workloadChart = new Chart(ctx, {
          type: 'horizontalBar',
          data: {
            labels: myTopics.length ? myTopics.map(function (p) { return p.code || (p.name || '').slice(0, 18); }) : ['Chưa có đề tài'],
            datasets: [{
              label: 'Số SV thực hiện',
              data: myTopics.length ? myTopics.map(function (p) { return (p._dashMeta && p._dashMeta.studentList) ? p._dashMeta.studentList.length : 0; }) : [0],
              backgroundColor: '#226bda',
              barPercentage: 0.62
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            legend: { display: false },
            scales: {
              xAxes: [{ ticks: { beginAtZero: true, precision: 0, fontSize: 11 }, gridLines: { color: '#f1f5f9' } }],
              yAxes: [{ gridLines: { display: false }, ticks: { fontSize: 11 } }]
            }
          }
        });
        return;
      }

      this.$('#dash-workload-title').text('Tải hướng dẫn vs Hạn mức GVHD');
      this.$('#dash-workload-sub').text('So sánh Đề tài, Sinh viên và Chỉ tiêu tối đa theo đợt');

      var defaultMaxTopics = (this.activeTerm && this.activeTerm.max_topics_per_gvhd) || this.settings.max_topics_per_gvhd || 5;
      var lecs = (this.lecturersOverview || []).slice().sort(function (a, b) {
        return (b.topic_count || 0) - (a.topic_count || 0);
      }).slice(0, 8);

      var overQuotaCnt = (this.lecturersOverview || []).filter(function (l) {
        return (l.topic_count || 0) >= (l.max_topics || defaultMaxTopics) && (l.topic_count || 0) > 0;
      }).length;
      this.$('#dash-workload-badge').text(overQuotaCnt + ' GV đủ/vượt chỉ tiêu');

      var labels = lecs.length ? lecs.map(function (l) { return l.name || 'GVHD'; }) : ['Chưa có dữ liệu'];
      var topicData = lecs.length ? lecs.map(function (l) { return l.topic_count || 0; }) : [0];
      var studentData = lecs.length ? lecs.map(function (l) { return l.student_count || 0; }) : [0];
      var limitData = lecs.length ? lecs.map(function (l) { return l.max_topics || defaultMaxTopics; }) : [defaultMaxTopics];

      this._workloadChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [
            {
              type: 'line',
              label: 'Chỉ tiêu ĐT tối đa',
              data: limitData,
              borderColor: '#334155',
              backgroundColor: 'rgba(51, 65, 85, 0.08)',
              borderDash: [5, 4],
              borderWidth: 2,
              pointRadius: 3,
              pointBackgroundColor: '#334155',
              fill: false
            },
            {
              label: 'Số đề tài',
              data: topicData,
              backgroundColor: '#226bda',
              barPercentage: 0.72
            },
            {
              label: 'Số sinh viên',
              data: studentData,
              backgroundColor: '#93c5fd',
              barPercentage: 0.72
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          legend: { display: true, position: 'top', align: 'end', labels: { boxWidth: 12, fontSize: 11 } },
          tooltips: { mode: 'index', intersect: false },
          scales: {
            xAxes: [{
              gridLines: { display: false },
              ticks: {
                autoSkip: false,
                maxRotation: 22,
                fontSize: 10.5,
                callback: function (val) {
                  return val && val.length > 14 ? val.slice(0, 13) + '…' : val;
                }
              }
            }],
            yAxes: [{
              ticks: { beginAtZero: true, precision: 0, fontSize: 11 },
              gridLines: { color: '#f1f5f9' }
            }]
          }
        }
      });
    },

    renderTopicTypeChart: function (metrics) {
      var ctx = this.$('#topicTypeChart')[0];
      if (!ctx || !window.Chart) return;
      this.destroyChart('_typeChart');

      var ind = metrics.individualCount || 0;
      var grp = metrics.groupCount || 0;
      var total = ind + grp;
      var indPct = total > 0 ? Math.round((ind / total) * 100) : 0;

      this.$('#type-center-pct').text(indPct + '%');
      this.$('#type-ind-cnt').text(ind);
      this.$('#type-grp-cnt').text(grp);

      this._typeChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: total > 0 ? ['Cá nhân', 'Theo nhóm'] : ['Chưa có dữ liệu'],
          datasets: [{
            data: total > 0 ? [ind, grp] : [1],
            backgroundColor: total > 0 ? ['#226bda', '#93c5fd'] : ['#e2e8f0'],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutoutPercentage: 70,
          legend: { display: false },
          tooltips: { enabled: total > 0 }
        }
      });
    },

    renderTermCompareChart: function (metrics) {
      var ctx = this.$('#termCompareChart')[0];
      if (!ctx || !window.Chart) return;
      this.destroyChart('_termChart');

      var self = this;
      var allProjs = metrics.allRoleProjects || [];
      var terms = self.terms || [];
      var activeId = self.activeTerm ? String(self.activeTerm.id) : '';
      this.$('#term-compare-badge').text(terms.length + ' đợt');

      var labels = [];
      var projCounts = [];
      var stuCounts = [];
      var barColors = [];

      if (terms.length > 0) {
        terms.forEach(function (t) {
          var matched = allProjs.filter(function (p) { return self.matchesTerm(p, t); });
          var svSet = {};
          matched.forEach(function (p) {
            var list = (p._dashMeta && p._dashMeta.studentList) || [];
            list.forEach(function (s) { svSet[s.employee_id || s.employee_name] = true; });
          });
          labels.push((t.cohort ? (t.cohort + ' ') : '') + (t.batch || 'Đợt'));
          projCounts.push(matched.length);
          stuCounts.push(Object.keys(svSet).length);
          barColors.push((activeId && String(t.id) === activeId) ? '#226bda' : '#bfdbfe');
        });
      } else {
        labels = ['Chưa có đợt'];
        projCounts = [0];
        stuCounts = [0];
        barColors = ['#e2e8f0'];
      }

      this._termChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [
            {
              type: 'line',
              label: 'Sinh viên',
              data: stuCounts,
              borderColor: '#073b6a',
              backgroundColor: 'rgba(7, 59, 106, 0.08)',
              borderWidth: 2,
              pointRadius: 3,
              pointBackgroundColor: '#073b6a',
              fill: false
            },
            {
              label: 'Đề tài',
              data: projCounts,
              backgroundColor: barColors,
              barPercentage: 0.56
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          legend: { display: true, position: 'top', align: 'end', labels: { boxWidth: 10, fontSize: 10.5 } },
          tooltips: { mode: 'index', intersect: false },
          scales: {
            xAxes: [{ gridLines: { display: false }, ticks: { fontSize: 10.5 } }],
            yAxes: [{ ticks: { beginAtZero: true, precision: 0, fontSize: 10.5 }, gridLines: { color: '#f1f5f9' } }]
          }
        }
      });
    },

    renderCoverageChart: function (metrics) {
      var ctx = this.$('#coverageChart')[0];
      if (!ctx || !window.Chart) return;
      this.destroyChart('_coverageChart');

      if (metrics.taskTotal > 0) {
        this.$('#dash-coverage-title').text('Tiến độ Công việc ĐATN');
        this.$('#dash-coverage-sub').text('Tỷ lệ hoàn thành đầu việc trong đợt');
        var donePct = Math.round((metrics.taskDone / metrics.taskTotal) * 100);
        this.$('#cov-center-pct').text(donePct + '%');
        this.$('#cov-center-lbl').text('hoàn thành');
        this.$('#cov-legend-wrap').html(
          '<div class="v3-dash-legend-item"><span class="v3-dash-dot dot-green"></span><span>Hoàn thành</span><strong>' + metrics.taskDone + '</strong></div>' +
          '<div class="v3-dash-legend-item"><span class="v3-dash-dot dot-coral"></span><span>Đang làm</span><strong>' + metrics.taskInProg + '</strong></div>' +
          '<div class="v3-dash-legend-item"><span class="v3-dash-dot dot-peach"></span><span>Chưa làm</span><strong>' + metrics.taskTodo + '</strong></div>'
        );
        this._coverageChart = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: ['Hoàn thành', 'Đang làm', 'Chưa làm', 'Quá hạn'],
            datasets: [{
              data: [metrics.taskDone, metrics.taskInProg, metrics.taskTodo, metrics.taskOverdue],
              backgroundColor: ['#10b981', '#226bda', '#bfdbfe', '#dc2626'],
              borderWidth: 0
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutoutPercentage: 70,
            legend: { display: false }
          }
        });
        return;
      }

      this.$('#dash-coverage-title').text('Tỷ lệ Gắn Sinh viên');
      this.$('#dash-coverage-sub').text('Tình trạng phân bổ SV vào đề tài');
      var assigned = metrics.assignedTopicsCount || 0;
      var unassigned = metrics.unassignedTopicsCount || 0;
      var tot = assigned + unassigned;
      var pct = tot > 0 ? Math.round((assigned / tot) * 100) : 0;

      this.$('#cov-center-pct').text(pct + '%');
      this.$('#cov-center-lbl').text('đã gắn SV');
      this.$('#cov-legend-wrap').html(
        '<div class="v3-dash-legend-item"><span class="v3-dash-dot dot-coral"></span><span>Đã gắn SV</span><strong>' + assigned + '</strong></div>' +
        '<div class="v3-dash-legend-item"><span class="v3-dash-dot dot-slate"></span><span>Chưa gắn SV</span><strong>' + unassigned + '</strong></div>'
      );

      this._coverageChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: tot > 0 ? ['Đã gắn SV', 'Chưa gắn SV'] : ['Chưa có dữ liệu'],
          datasets: [{
            data: tot > 0 ? [assigned, unassigned] : [1],
            backgroundColor: tot > 0 ? ['#226bda', '#bfdbfe'] : ['#e2e8f0'],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutoutPercentage: 70,
          legend: { display: false },
          tooltips: { enabled: tot > 0 }
        }
      });
    },

    renderCharts: function (metrics) {
      if (window.Chart && Chart.defaults && Chart.defaults.global) {
        Chart.defaults.global.defaultFontFamily = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      }
      this.renderBarChart(metrics);
      this.renderStageDonutChart(metrics);
      this.renderClassDistChart(metrics);
      this.renderWorkloadChart(metrics);
      this.renderTopicTypeChart(metrics);
      this.renderTermCompareChart(metrics);
      this.renderCoverageChart(metrics);
    },

    renderPosts: function (posts) {
      var self = this;
      var container = this.$('#dashboard-posts-container');
      var esc = (window.App && window.App.escapeHtml) ? window.App.escapeHtml.bind(window.App) : function (s) { return String(s || ''); };
      var activeTerm = self.activeTerm;
      var scopedPosts = (posts || []).filter(function (p) {
        if (!activeTerm) return true;
        var pCohort = String(p.cohort || '').trim().toLowerCase();
        var pBatch = String(p.batch || '').trim().toLowerCase();
        var pYear = String(p.academic_year || '').trim().toLowerCase();
        if (!pCohort && !pBatch && !pYear) return false;
        var aCohort = String(activeTerm.cohort || '').trim().toLowerCase();
        var aBatch = String(activeTerm.batch || '').trim().toLowerCase();
        var aYear = String(activeTerm.academic_year || '').trim().toLowerCase();
        if (aCohort && pCohort !== aCohort) return false;
        if (aBatch && pBatch !== aBatch) return false;
        if (aYear && pYear !== aYear) return false;
        return true;
      });
      if (scopedPosts.length === 0) {
        container.html(
          '<div class="v3-empty-state v3-p-24">' +
            '<i class="fa-regular fa-bell-slash empty-icon v3-text-28"></i>' +
            '<div class="empty-title">Chưa có thông báo nào</div>' +
            '<div class="empty-desc">Thông báo từ Khoa / GVHD sẽ được hiển thị tại đây</div>' +
          '</div>'
        );
        return;
      }
      var html = scopedPosts.slice(0, 3).map(function (p) {
        return (
          '<div class="v3-post-card-compact">' +
            '<div class="v3-title-12">' + esc(p.title || 'Thông báo') + '</div>' +
            '<div class="v3-text-11 v3-text-muted v3-mt-2">' + esc((p.content || '').substring(0, 90)) + '</div>' +
          '</div>'
        );
      }).join('');
      container.html(html);
    },

    renderTickets: function (tickets) {
      var container = this.$('#dashboard-tickets-container');
      var esc = (window.App && window.App.escapeHtml) ? window.App.escapeHtml.bind(window.App) : function (s) { return String(s || ''); };
      if (tickets.length === 0) {
        container.html(
          '<div class="v3-empty-state v3-p-24">' +
            '<i class="fa-regular fa-comments empty-icon v3-text-28"></i>' +
            '<div class="empty-title">Không có câu hỏi nào đang chờ</div>' +
            '<div class="empty-desc">Tất cả các thắc mắc kỹ thuật đã được phản hồi</div>' +
          '</div>'
        );
        return;
      }
      var html = tickets.slice(0, 3).map(function (tk) {
        return (
          '<div class="v3-ticket-card-compact">' +
            '<div>' +
              '<div class="v3-title-12">' + esc(tk.title || 'Thắc mắc') + '</div>' +
              '<div class="v3-text-11 v3-text-muted">' + esc(tk.sender || 'Người gửi') + '</div>' +
            '</div>' +
            '<span class="v3-badge priority-' + esc(tk.priority || 'medium') + '">' + esc(tk.priority || 'Thường') + '</span>' +
          '</div>'
        );
      }).join('');
      container.html(html);
    }
  });
});
